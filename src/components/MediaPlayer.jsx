import { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Settings2,
  Captions,
  PictureInPicture2,
  ListVideo,
  SkipForward,
  Server,
} from "lucide-react";
import { getProgress, saveProgress } from "../watchHistory";
import { TMDB_IMAGE } from "../tmdb";
import { subtitleAsVtt } from "../subtitles";
import { startAutomatically } from "../autoplay";
import { IS_TV, LOW_MEMORY } from "../device";
import { moveFocus } from "../tvRemote";


// hls.js keeps everything already watched unless told otherwise, which fills a
// TV's memory during long sessions.
const HLS_OPTIONS = LOW_MEMORY
  ? {
      maxBufferLength: 30,
      maxMaxBufferLength: 30,
      backBufferLength: 10,
      capLevelToPlayerSize: true,
    }
  : { backBufferLength: 90 };
// Playback this long without trouble earns a fresh set of retries.
const HEALTHY_MS = 60000;

const formatTime = (value) => {
  const seconds = Math.max(0, Math.floor(value || 0));
  const hours = Math.floor(seconds / 3600);
  return `${hours ? hours + ":" : ""}${hours ? String(Math.floor(seconds / 60) % 60).padStart(2, "0") : Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};
const preference = (key, fallback) => {
  try {
    return Number(localStorage.getItem(`chanduflix_${key}`) ?? fallback);
  } catch {
    return fallback;
  }
};

export default function MediaPlayer({
  source,
  id,
  mediaType,
  season,
  episode,
  title,
  poster_path,
  backdrop_path,
  audioOptions = [],
  audioValue = "1",
  onAudioChange,
  episodes = [],
  episodeValue,
  onEpisodeChange,
  servers = [],
  serverValue = 0,
  onServerChange,
  onRefreshSources,
}) {
  const video = useRef(null),
    shell = useRef(null),
    hlsRef = useRef(null),
    lastSaved = useRef(0),
    hideTimer = useRef(null),
    recoveryTimer = useRef(null),
    recoveryCount = useRef(0),
    lastRecovery = useRef(0),
    recoveryPosition = useRef(null),
    resumeAfterRecovery = useRef(false),
    uploadedTrackElement = useRef(null),
    autoplayAttempted = useRef(false);
  const [playing, setPlaying] = useState(false),
    [time, setTime] = useState(0),
    [duration, setDuration] = useState(0),
    [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(() =>
      Math.min(1, Math.max(0, preference("volume", 1))),
    ),
    [muted, setMuted] = useState(false),
    [speed, setSpeed] = useState(() => preference("speed", 1));
  const [menu, setMenu] = useState(null),
    [fullscreen, setFullscreen] = useState(false),
    [failure, setFailure] = useState(""),
    [retry, setRetry] = useState(0),
    [notice, setNotice] = useState(""),
    [buffering, setBuffering] = useState(false),
    [controlsVisible, setControlsVisible] = useState(true),
    [uploadedTrack, setUploadedTrack] = useState(null);
  const [captions, setCaptions] = useState([]),
    [caption, setCaption] = useState("off"),
    [internalAudio, setInternalAudio] = useState([]),
    [internalAudioValue, setInternalAudioValue] = useState("0");
  const [preparedSource, setPreparedSource] = useState(null),
    [trackPreparation, setTrackPreparation] = useState("");
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [levels, setLevels] = useState([]);
  const [level, setLevel] = useState(-1);
  const effectiveSource = preparedSource || source;

  useEffect(() => {
    if (!source.tracksUrl) return;
    let active = true, timer;
    const controller = new AbortController();
    const poll = async () => {
      try {
        const response = await fetch(source.tracksUrl, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        });
        if (!response.ok) throw new Error("Track preparation unavailable");
        const data = await response.json();
        if (!active) return;
        setTrackPreparation(data.state);
        if (data.state === "ready" && data.source) {
          recoveryPosition.current = video.current?.readyState > 0
            ? video.current.currentTime
            : getProgress(mediaType, id, season, episode);
          resumeAfterRecovery.current = Boolean(video.current && !video.current.paused);
          setPreparedSource({
            ...data.source,
            url: new URL(data.source.url, source.tracksUrl).href,
            subtitles: (data.source.subtitles || []).map((track) => ({
              ...track, url: new URL(track.url, source.tracksUrl).href,
            })),
          });
          return;
        }
        if (!["unavailable", "original"].includes(data.state)) timer = setTimeout(poll, 3000);
      } catch { if (active) setTrackPreparation("unavailable"); }
    };
    void poll();
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [source, mediaType, id, season, episode]);

  const revealControls = () => {
    setControlsVisible(true);
    clearTimeout(hideTimer.current);
    if (video.current && !video.current.paused && !menu)
      hideTimer.current = setTimeout(() => setControlsVisible(false), 2800);
  };

  useEffect(() => {
    clearTimeout(hideTimer.current);
    if (playing && !menu)
      hideTimer.current = setTimeout(() => setControlsVisible(false), 2800);
    return () => clearTimeout(hideTimer.current);
  }, [playing, menu]);

  useEffect(() => () => clearTimeout(recoveryTimer.current), []);
  useEffect(() => () => {
    if (uploadedTrack?.url) URL.revokeObjectURL(uploadedTrack.url);
  }, [uploadedTrack]);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    let active = true;
    element.volume = Math.min(1, Math.max(0, preference("volume", 1)));
    element.playbackRate = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].includes(
      preference("speed", 1),
    )
      ? preference("speed", 1)
      : 1;
    if (effectiveSource.type === "hls") {
      import("hls.js")
        .then(({ default: Hls }) => {
          if (!active) return;
          if (!Hls.isSupported()) {
            if (element.canPlayType("application/vnd.apple.mpegurl")) {
              element.src = effectiveSource.url;
              return;
            }
            setFailure("This browser cannot play this stream.");
            return;
          }
          const hls = new Hls(HLS_OPTIONS);
          let retries = 0, lastRetry = 0;
          hlsRef.current = hls;
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (!active) return;
            setLevels(hls.levels.map(({ width, height, bitrate }, index) => ({
              index, width, height, bitrate,
            })).filter(item => item.height > 0));
            setLevel(-1);
          });
          hls.loadSource(effectiveSource.url);
          hls.attachMedia(element);
          hls.on(Hls.Events.ERROR, (_, data) => {
            if (!data.fatal) return;
            if (Date.now() - lastRetry > HEALTHY_MS) retries = 0;
            const network = data.type === Hls.ErrorTypes.NETWORK_ERROR;
            if ((network || data.type === Hls.ErrorTypes.MEDIA_ERROR) && retries < 2) {
              retries += 1;
              lastRetry = Date.now();
              setBuffering(true);
              if (network) hls.startLoad();
              else hls.recoverMediaError();
            } else setFailure("The video could not be loaded. Please try again.");
          });
          hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
            setInternalAudio(
              hls.audioTracks.map((track, index) => ({
                id: String(index),
                name: track.name || track.lang || `Audio ${index + 1}`,
                language: track.lang || "",
              })),
            );
            try {
              const preferred = localStorage.getItem("chanduflix_audio_language");
              const index = hls.audioTracks.findIndex((track) => track.lang === preferred);
              if (index >= 0) { hls.audioTrack = index; setInternalAudioValue(String(index)); }
            } catch { /* Tracks remain selectable without local storage. */ }
          });
          hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => {
            setCaptions(
              hls.subtitleTracks.map((track, index) => ({
                id: `hls-${index}`,
                name: track.name || track.lang || `Subtitles ${index + 1}`,
                language: track.lang || "",
              })),
            );
          });
        })
        .catch(() => {
          if (active)
            setFailure("The player could not load. Please try again.");
        });
    } else element.src = effectiveSource.url;
    return () => {
      active = false;
      hlsRef.current?.destroy();
      hlsRef.current = null;
      element.removeAttribute("src");
      element.load();
    };
  }, [effectiveSource, retry]);
  useEffect(() => {
    const changed = () =>
      setFullscreen(document.fullscreenElement === shell.current);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  const storePreference = (key, value) => {
    try {
      localStorage.setItem(`chanduflix_${key}`, String(value));
    } catch {
      /* Controls still work without storage. */
    }
  };
  const persist = (force = false) => {
    const element = video.current;
    if (!element || !Number.isFinite(element.duration)) return;
    if (!force && Date.now() - lastSaved.current < 5000) return;
    lastSaved.current = Date.now();
    saveProgress({
      id,
      mediaType,
      season,
      episode,
      title,
      poster_path,
      backdrop_path,
      currentTime: element.currentTime,
      duration: element.duration,
    });
  };
  const syncTracks = () => {
    const element = video.current;
    if (!element) return;
    if (!hlsRef.current?.subtitleTracks?.length)
      setCaptions(
        Array.from(element.textTracks).flatMap((track, index) => track === uploadedTrackElement.current?.track ? [] : [{
          id: `native-${index}`,
          name: track.label || track.language || `Subtitles ${index + 1}`,
          language: track.language,
        }]),
      );
    try {
      const preferred = localStorage.getItem("chanduflix_subtitle_language");
      if (preferred && preferred !== "off" && !hlsRef.current?.subtitleTracks?.length) {
        Array.from(element.textTracks).forEach((track, index) => {
          if (track === uploadedTrackElement.current?.track) return;
          track.mode = track.language === preferred ? "showing" : "disabled";
          if (track.language === preferred) setCaption(`native-${index}`);
        });
      }
    } catch { /* Captions remain selectable without local storage. */ }
    if (element.audioTracks?.length && audioOptions.length < 2)
      setInternalAudio(
        Array.from(element.audioTracks).map((track, index) => ({
          id: String(index),
          name: track.label || track.language || `Audio ${index + 1}`,
        })),
      );
  };
  const loaded = () => {
    const element = video.current;
    const total = Number.isFinite(element.duration) ? element.duration : 0;
    setDuration(total);
    const saved = recoveryPosition.current ?? getProgress(mediaType, id, season, episode);
    recoveryPosition.current = null;
    if (saved > 0 && saved < total - 10) {
      element.currentTime = saved;
      setTime(saved);
    }
    syncTracks();
    if (resumeAfterRecovery.current) {
      resumeAfterRecovery.current = false;
      element.play().catch(() => setNotice("Press play to continue."));
    }
  };
  const handleMediaError = () => {
    if (Date.now() - lastRecovery.current > HEALTHY_MS) recoveryCount.current = 0;
    lastRecovery.current = Date.now();
    if (recoveryCount.current >= 2) {
      setBuffering(false);
      setFailure("The video could not be loaded after retrying. Please try again.");
      return;
    }
    recoveryCount.current += 1;
    recoveryPosition.current = video.current?.currentTime || 0;
    resumeAfterRecovery.current = playing || !video.current?.paused;
    setBuffering(true);
    setNotice(`Reconnecting video (${recoveryCount.current}/2)…`);
    clearTimeout(recoveryTimer.current);
    recoveryTimer.current = setTimeout(() => setRetry((value) => value + 1),
      recoveryCount.current * 700);
  };
  const togglePlay = async () => {
    const element = video.current;
    if (!element) return;
    try {
      if (element.paused) await element.play();
      else element.pause();
      setNotice("");
    } catch {
      setNotice("Press play again when the video is ready.");
    }
  };
  const seek = (value) => {
    const element = video.current;
    if (!element || !Number.isFinite(element.duration)) return;
    element.currentTime = Math.min(element.duration, Math.max(0, value));
    setTime(element.currentTime);
    persist(true);
  };
  const setPlayerVolume = (value) => {
    const next = Math.min(1, Math.max(0, value));
    video.current.volume = next;
    video.current.muted = next === 0;
    setVolume(next);
    setMuted(next === 0);
    storePreference("volume", next);
  };
  const changeSpeed = (value) => {
    video.current.playbackRate = value;
    setSpeed(value);
    storePreference("speed", value);
  };
  const changeCaption = (value) => {
    setCaption(value);
    const language = captions.find((track) => track.id === value)?.language;
    if (value === "off" || language) storePreference("subtitle_language", value === "off" ? "off" : language);
    const hls = hlsRef.current;
    if (hls) {
      hls.subtitleTrack = value.startsWith("hls-")
        ? Number(value.slice(4))
        : -1;
      hls.subtitleDisplay = value !== "off";
    }
    Array.from(video.current.textTracks).forEach((track, index) => {
      track.mode = value === `native-${index}` ||
        (value === "uploaded" && track === uploadedTrackElement.current?.track)
        ? "showing" : "disabled";
    });
  };
  const loadSubtitleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice("Subtitle files must be smaller than 2 MB.");
      return;
    }
    try {
      const vtt = subtitleAsVtt(await file.text());
      setUploadedTrack({
        url: URL.createObjectURL(new Blob([vtt], { type: "text/vtt" })),
        name: file.name,
      });
      setCaption("uploaded");
      setNotice("Subtitles loaded from your device.");
    } catch (error) {
      setNotice(error.message);
    }
  };
  const changeAudio = (value) => {
    persist(true);
    if (useExternalAudio && audioOptions.length && onAudioChange) {
      onAudioChange(value);
      return;
    }
    setInternalAudioValue(value);
    if (hlsRef.current) {
      hlsRef.current.audioTrack = Number(value);
      const language = hlsRef.current.audioTracks[Number(value)]?.lang;
      if (language) storePreference("audio_language", language);
    }
    else if (video.current.audioTracks)
      Array.from(video.current.audioTracks).forEach((track, index) => {
        track.enabled = index === Number(value);
      });
  };
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (shell.current.requestFullscreen)
        await shell.current.requestFullscreen();
      else if (video.current.webkitEnterFullscreen)
        video.current.webkitEnterFullscreen();
      else setNotice("Fullscreen is unavailable in this browser.");
    } catch {
      setNotice("Fullscreen is unavailable in this browser.");
    }
  };
  const togglePip = async () => {
    try {
      if (document.pictureInPictureElement)
        await document.exitPictureInPicture();
      else await video.current.requestPictureInPicture();
      setNotice("");
    } catch {
      setNotice("Picture-in-picture is unavailable for this video.");
    }
  };
  const selectEpisode = (value) => {
    persist(true);
    setMenu(null);
    onEpisodeChange?.(value);
  };
  const currentIndex = episodes.findIndex(
    (item) => String(item.id) === String(episodeValue),
  );
  const nextEpisode = currentIndex >= 0 ? episodes[currentIndex + 1] : null;
  const turnSoundOn = () => {
    video.current.muted = false;
    setMuted(false);
    setAutoplayMuted(false);
  };
  // Remote control: with the controls hidden the arrows seek and OK pauses. Up or
  // down opens controls in fullscreen. In the dialog, Up reaches Close.
  const remote = (event) => {
    const { key, target } = event;
    const step = key === "ArrowLeft" ? -10 : key === "ArrowRight" ? 10 : 0;
    if (target === shell.current) {
      if (step) seek(video.current.currentTime + step);
      else if (key === "Enter") {
        if (autoplayMuted) turnSoundOn();
        else togglePlay();
      } else if (key === "ArrowUp" && !document.fullscreenElement)
        shell.current.closest("dialog")?.querySelector(".watch-dialog-header button")?.focus();
      else if (key === "ArrowUp" || key === "ArrowDown")
        shell.current.querySelector(".primary-control").focus();
      else return false;
    } else if (target.matches(".player-volume input") && (key === "ArrowUp" || key === "ArrowDown")) {
      setPlayerVolume(volume + (key === "ArrowUp" ? 0.1 : -0.1));
    } else if (step && target.matches(".timeline-track input")) {
      seek(video.current.currentTime + step);
    } else if (step || key === "ArrowUp" || key === "ArrowDown") {
      if (key === "ArrowUp" && target.matches(".timeline-track input") && !document.fullscreenElement)
        shell.current.closest("dialog")?.querySelector(".watch-dialog-header button")?.focus();
      else moveFocus(key);
    } else return false;
    event.preventDefault();
    return true;
  };
  const mediaKeys = {
    MediaPlayPause: togglePlay,
    MediaPlay: () => video.current.play().catch(() => {}),
    MediaPause: () => video.current.pause(),
    MediaStop: () => video.current.pause(),
    MediaRewind: () => seek(video.current.currentTime - 30),
    MediaFastForward: () => seek(video.current.currentTime + 30),
    MediaTrackNext: () => nextEpisode && selectEpisode(nextEpisode.id),
  };
  const keyboard = (event) => {
    if (mediaKeys[event.key]) {
      event.preventDefault();
      mediaKeys[event.key]();
      return;
    }
    if (IS_TV && remote(event)) return;
    if (event.key === "Escape") {
      setMenu(null);
      return;
    }
    if (event.target.matches("input,select")) return;
    if (event.target.closest("button")) {
      if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
      ) {
        const controls = Array.from(
          shell.current.querySelectorAll(
            "button:not(:disabled),input:not(:disabled),select",
          ),
        );
        const index = controls.indexOf(event.target.closest("button"));
        const direction = ["ArrowRight", "ArrowDown"].includes(event.key)
          ? 1
          : -1;
        controls[
          Math.max(0, Math.min(controls.length - 1, index + direction))
        ]?.focus();
        event.preventDefault();
      }
      return;
    }
    const key = event.key.toLowerCase();
    if (
      [
        " ",
        "k",
        "arrowleft",
        "arrowright",
        "arrowup",
        "arrowdown",
        "m",
        "f",
        "c",
      ].includes(key)
    )
      event.preventDefault();
    if (key === " " || key === "k") togglePlay();
    else if (key === "arrowleft") seek(video.current.currentTime - 10);
    else if (key === "arrowright") seek(video.current.currentTime + 10);
    else if (key === "arrowup") setPlayerVolume(volume + 0.05);
    else if (key === "arrowdown") setPlayerVolume(volume - 0.05);
    else if (key === "m") video.current.muted = !video.current.muted;
    else if (key === "f") toggleFullscreen();
    else if (key === "c")
      changeCaption(
        caption === "off" && captions.length ? captions[0].id : "off",
      );
  };
  const useExternalAudio = audioOptions.length > 1 || !internalAudio.length;
  const availableAudio = useExternalAudio ? audioOptions : internalAudio;
  const availableCaptions = uploadedTrack
    ? [...captions, { id: "uploaded", name: `Local: ${uploadedTrack.name}` }]
    : captions;
  const controlsShown = buffering || !playing || Boolean(menu) || controlsVisible;
  useEffect(() => {
    // Hidden buttons must not keep the focus, or OK would press one unseen.
    if (IS_TV && !controlsShown && shell.current?.contains(document.activeElement)) shell.current.focus();
  }, [controlsShown]);
  const menuTrigger = useRef(null);
  useEffect(() => {
    if (!IS_TV) return;
    if (menu) {
      menuTrigger.current = shell.current?.querySelector('[aria-expanded="true"]');
      shell.current?.querySelector(".menu-close")?.focus();
    } else {
      menuTrigger.current?.focus();
      menuTrigger.current = null;
    }
  }, [menu]);
  const serverPicker = servers.length > 1 && (
    <label>
      Server and quality
      <select value={serverValue} onChange={(event) => {
        persist(true);
        onServerChange(Number(event.target.value));
      }}>
        {servers.map((server, index) => (
          <option key={server.url} value={index}>
            {server.name}{server.quality ? ` · ${server.quality}` : ""}
          </option>
        ))}
      </select>
    </label>
  );
  if (failure)
    return (
      <div className="player-empty" role="alert">
        <h2>Playback unavailable</h2>
        <p>{failure}</p>
        {serverPicker}
        <button
          className="primary-button"
          onClick={() => {
            if (onRefreshSources) return onRefreshSources();
            setFailure("");
            recoveryCount.current = 0;
            recoveryPosition.current = null;
            setRetry((value) => value + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  return (
    <div
      className={`native-player enhanced-player ${controlsShown ? "controls-visible" : "controls-hidden"}`}
      ref={shell}
      tabIndex={0}
      onKeyDown={(event) => { revealControls(); keyboard(event); }}
      onPointerMove={revealControls}
      onPointerDown={revealControls}
      onFocusCapture={(event) => { if (!IS_TV || event.target !== shell.current) revealControls(); }}
      aria-label={`${title} video player`}
    >
      <div className="video-stage">
        <video
          ref={video}
          playsInline
          crossOrigin={effectiveSource.subtitles?.length || effectiveSource.type === "hls" ? "anonymous" : undefined}
          preload="metadata"
          aria-label={title}
          poster={
            TMDB_IMAGE.backdrop(backdrop_path || poster_path) || undefined
          }
          onClick={IS_TV && autoplayMuted ? turnSoundOn : togglePlay}
          onLoadedMetadata={loaded}
          onDurationChange={() => {
            const value = video.current?.duration;
            if (Number.isFinite(value)) setDuration(value);
          }}
          onLoadedData={syncTracks}
          onPlay={() => {
            setPlaying(true);
            setControlsVisible(true);
            setBuffering(video.current.readyState < 3);
            shell.current?.focus();
          }}
          onPlaying={() => {
            setBuffering(false);
            setNotice("");
          }}
          onWaiting={() => setBuffering(true)}
          // "stalled" only means no data arrived just now. Old TV engines send it
          // every few seconds while the video plays on from its buffer.
          onStalled={() => setBuffering(video.current.readyState < 3)}
          onCanPlay={() => {
            setBuffering(false);
            if (autoplayAttempted.current) return;
            autoplayAttempted.current = true;
            const element = video.current;
            void startAutomatically(element).then((state) => {
              if (state === "muted") { setMuted(true); setAutoplayMuted(true); }
              if (state === "blocked") setNotice("Press play to start this video.");
              if (state === "deferred") autoplayAttempted.current = false;
            });
          }}
          onPause={() => {
            setPlaying(false);
            setBuffering(false);
            persist(true);
          }}
          onEnded={() => {
            setPlaying(false);
            persist(true);
          }}
          onTimeUpdate={() => {
            setTime(video.current.currentTime);
            if (video.current.readyState > 2) setBuffering(false);
            persist();
          }}
          onProgress={() => {
            const element = video.current;
            if (element.buffered.length)
              setBuffered(element.buffered.end(element.buffered.length - 1));
          }}
          onVolumeChange={() => {
            setVolume(video.current.volume);
            setMuted(video.current.muted);
            if (!video.current.muted) setAutoplayMuted(false);
          }}
          onError={handleMediaError}
        >
          {(effectiveSource.subtitles || []).map((track) => (
            <track
              key={track.url}
              kind="subtitles"
              src={track.url}
              srcLang={track.language}
              label={track.label}
              onLoad={syncTracks}
            />
          ))}
          {uploadedTrack && (
            <track
              key={uploadedTrack.url}
              ref={(node) => {
                uploadedTrackElement.current = node;
                if (node && caption === "uploaded") node.track.mode = "showing";
              }}
              kind="subtitles"
              src={uploadedTrack.url}
              srcLang="und"
              label={uploadedTrack.name}
              onLoad={() => {
                syncTracks();
                if (uploadedTrackElement.current?.track)
                  uploadedTrackElement.current.track.mode = "showing";
              }}
            />
          )}
        </video>
        {buffering && (
          <div className="video-buffering" role="status" aria-live="polite">
            <span className="loading-spinner" aria-hidden="true" />
            <span>{notice.startsWith("Reconnecting") ? notice : "Buffering video…"}</span>
          </div>
        )}
        {!playing && !buffering && (
          <button
            className="video-center-play"
            aria-label="Play video"
            onClick={togglePlay}
          >
            <Play size={32} fill="currentColor" />
          </button>
        )}
      </div>
      {autoplayMuted && <button className="autoplay-sound" onClick={turnSoundOn}><Volume2 size={17} /> Playing muted · {IS_TV ? "Press OK for sound" : "Turn sound on"}</button>}
      <div className="player-controls" inert={!controlsShown}>
        <div className="player-timeline">
          <span>{formatTime(time)}</span>
          <div className="timeline-track">
            <div
              className="timeline-buffer"
              style={{
                width: `${duration ? Math.min(100, (buffered / duration) * 100) : 0}%`,
              }}
            />
            <input
              aria-label="Seek video"
              aria-valuetext={`${formatTime(time)} of ${formatTime(duration)}`}
              type="range"
              min="0"
              max={duration || 1}
              step="0.1"
              value={Math.min(time, duration || 1)}
              disabled={!duration}
              onChange={(event) => seek(Number(event.target.value))}
            />
          </div>
          <span>{formatTime(duration)}</span>
        </div>
        <div className="player-control-row">
          <div className="player-transport">
            <button
              className="control-button"
              aria-label="Rewind 10 seconds"
              title="Back 10 seconds (←)"
              onClick={() => seek(video.current.currentTime - 10)}
            >
              <RotateCcw size={23} />
              <small>10</small>
            </button>
            <button
              className="control-button primary-control"
              aria-label={playing ? "Pause" : "Play"}
              title="Play / pause (Space)"
              onClick={togglePlay}
            >
              {playing ? (
                <Pause fill="currentColor" size={23} />
              ) : (
                <Play fill="currentColor" size={23} />
              )}
            </button>
            <button
              className="control-button"
              aria-label="Forward 10 seconds"
              title="Forward 10 seconds (→)"
              onClick={() => seek(video.current.currentTime + 10)}
            >
              <RotateCw size={23} />
              <small>10</small>
            </button>
            {nextEpisode && (
              <button
                className="control-button"
                aria-label="Next episode"
                title="Next episode"
                onClick={() => selectEpisode(nextEpisode.id)}
              >
                <SkipForward size={22} />
              </button>
            )}
          </div>
          <div className="player-volume">
            <button
              className="control-button"
              aria-label={muted || volume === 0 ? "Unmute" : "Mute"}
              onClick={() => {
                video.current.muted = !video.current.muted;
              }}
            >
              {muted || volume === 0 ? (
                <VolumeX size={21} />
              ) : (
                <Volume2 size={21} />
              )}
            </button>
            <input
              aria-label="Volume"
              type="range"
              min="0"
              max="1"
              step=".05"
              value={muted ? 0 : volume}
              onChange={(event) => setPlayerVolume(Number(event.target.value))}
            />
          </div>
          <div className="player-tools">
            {servers.length > 1 && (
              <button
                className="control-button"
                aria-label="Servers" title="Servers and quality"
                aria-expanded={menu === "servers"}
                onClick={() => setMenu(menu === "servers" ? null : "servers")}
              >
                <Server size={21} /><span className="server-name">{source.quality || "Servers"}</span>
              </button>
            )}
            {episodes.length > 1 && (
              <button
                className={`control-button ${menu === "episodes" ? "selected" : ""}`}
                aria-label="Choose episode" title="Episodes"
                aria-expanded={menu === "episodes"}
                onClick={() => setMenu(menu === "episodes" ? null : "episodes")}
              >
                <ListVideo size={22} />
              </button>
            )}
            <button
              className={`control-button ${caption !== "off" ? "selected" : ""}`}
              aria-label="Subtitles"
              aria-expanded={menu === "subtitles"}
              onClick={() => setMenu(menu === "subtitles" ? null : "subtitles")}
            >
              <Captions size={23} />
            </button>
            <button
              className={`control-button speed-control ${menu === "settings" ? "selected" : ""}`}
              aria-label="Player settings" title="Player settings"
              aria-expanded={menu === "settings"}
              onClick={() => setMenu(menu === "settings" ? null : "settings")}
            >
              <Settings2 size={21} />
              <span>{speed}×</span>
            </button>
            {document.pictureInPictureEnabled && (
              <button
                className="control-button pip-control"
                aria-label="Picture in picture" title="Picture in picture"
                onClick={togglePip}
              >
                <PictureInPicture2 size={21} />
              </button>
            )}
            <button
              className="control-button"
              aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
              onClick={toggleFullscreen}
            >
              {fullscreen ? <Minimize size={22} /> : <Maximize size={22} />}
            </button>
          </div>
        </div>
        {menu && (
          <div
            className="player-menu"
            role="region"
            aria-label={
              menu === "servers" ? "Servers" : menu === "episodes"
                ? "Episodes"
                : menu === "subtitles"
                  ? "Subtitle settings"
                  : "Player settings"
            }
          >
            <div className="player-menu-heading">
              <strong>
                {menu === "servers" ? "Servers" : menu === "episodes"
                  ? "Episodes"
                  : menu === "subtitles"
                    ? "Subtitles"
                    : "Playback settings"}
              </strong>
              <button
                className="menu-close"
                aria-label="Close player menu"
                onClick={() => setMenu(null)}
              >
                Done
              </button>
            </div>
            {menu === "servers" ? serverPicker : menu === "episodes" ? (
              <div className="player-episode-list">
                {episodes.map((item) => (
                  <button
                    key={item.id}
                    className={
                      String(item.id) === String(episodeValue) ? "selected" : ""
                    }
                    onClick={() => selectEpisode(item.id)}
                  >
                    <span>Episode {item.title}</span>
                    <span>{item.duration}</span>
                  </button>
                ))}
              </div>
            ) : menu === "subtitles" ? (
              <>
                <label>
                  Subtitle track
                  <select
                    aria-label="Subtitle track"
                    value={caption}
                    onChange={(event) => changeCaption(event.target.value)}
                  >
                    <option value="off">Off</option>
                    {availableCaptions.map((track) => (
                      <option key={track.id} value={track.id}>
                        {track.name}
                      </option>
                    ))}
                  </select>
                </label>
                {!availableCaptions.length && <p>{["queued", "probing", "preparing"].includes(trackPreparation) ? "Preparing embedded language tracks for this title. Original playback remains available." : "No browser subtitle track is available. You can load an SRT or VTT file below."}</p>}
                <label className="subtitle-file-label">
                  Load subtitle file
                  <input type="file" accept=".srt,.vtt,text/vtt,text/plain" onChange={loadSubtitleFile} />
                </label>
              </>
            ) : (
              <>
                {["queued", "probing", "preparing"].includes(trackPreparation) && <p>Preparing embedded audio and subtitles once for this title. Original playback remains available.</p>}
                {trackPreparation === "unavailable" && <p>Embedded tracks could not be prepared. Original playback and local subtitle files remain available.</p>}
                <label>
                  Playback speed
                  <select
                    aria-label="Playback speed"
                    value={speed}
                    onChange={(event) =>
                      changeSpeed(Number(event.target.value))
                    }
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((value) => (
                      <option key={value} value={value}>
                        {value === 1 ? "Normal (1×)" : `${value}×`}
                      </option>
                    ))}
                  </select>
                </label>
                {effectiveSource.type === "hls" && levels.length > 1 && (
                  <label>
                    Video quality
                    <select aria-label="Video quality" value={level} onChange={event => {
                      const next = Number(event.target.value);
                      if (!hlsRef.current) return;
                      hlsRef.current.currentLevel = next;
                      setLevel(next);
                    }}>
                      <option value={-1}>Auto</option>
                      {levels.map(({ index, width, height, bitrate }) => (
                        <option key={index} value={index}>
                          {width >= 3840 ? "4K · " : ""}{width} × {height}
                          {bitrate > 0 ? " · " + (bitrate / 1e6).toFixed(1) + " Mbps" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {availableAudio.length > 1 ? <label>
                  Audio track
                  <select
                    aria-label="Audio track"
                    value={
                      useExternalAudio && audioOptions.length
                        ? String(audioValue)
                        : internalAudioValue
                    }
                    onChange={(event) => changeAudio(event.target.value)}
                  >
                    {availableAudio.length ? (
                      availableAudio.map((track) => (
                        <option key={track.id} value={track.id}>
                          {track.name}
                        </option>
                      ))
                    ) : (
                      <option value="0">Original</option>
                    )}
                  </select>
                </label> : <p>Only Original audio is supplied for this title. Other languages require an alternate audio source.</p>}
                <label>
                  Subtitles
                  <select
                    aria-label="Subtitles in settings"
                    value={caption}
                    onChange={(event) => changeCaption(event.target.value)}
                  >
                    <option value="off">
                      Off{!availableCaptions.length ? " — no tracks available" : ""}
                    </option>
                    {availableCaptions.map((track) => (
                      <option key={track.id} value={track.id}>
                        {track.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
        )}
        {notice && (
          <p className="player-notice" role="status">
            {notice}
          </p>
        )}
      </div>
      <p className="player-caption">
        <span>
          {title}
          {episodes.length > 1
            ? ` · Episode ${episodes.find((item) => String(item.id) === String(episodeValue))?.title || episodeValue}`
            : ""}
        </span>
        <span>
          {formatTime(time)} / {formatTime(duration)}
        </span>
      </p>
    </div>
  );
}
