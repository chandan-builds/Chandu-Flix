import { useEffect, useRef, useState } from "react";
import { findMedia, librarySources, withAlias, isEmber, emberFailed } from "../mediaLibrary";
import { Play, RefreshCw, Server } from "lucide-react";
import { IS_TV } from "../device";
import MediaPlayer from "./MediaPlayer";

async function fetchServers(query, signal) {
  const response = await fetch(`/api/sources?${query}`, { signal });
  if (!response.ok) throw new Error("Stream provider unavailable");
  return response.json();
}

function mergeServers(current, incoming) {
  const sources = [...current];
  for (const source of incoming) {
    if (!sources.some(existing => existing.url === source.url))
      sources.push(withAlias(source, sources.length));
  }
  return sources;
}

export default function NativePlayer({ source, ...props }) {
  if (source) return <MediaPlayer key={source.url} source={source} {...props} />;
  return <DiscoveredPlayer key={JSON.stringify([props.mediaType, props.id, props.season, props.episode])} {...props} />;
}

function DiscoveredPlayer({ mediaType, id, season, episode, imdbId, title, ...props }) {
  const [result, setResult] = useState({ loading: true, sources: [] });
  const [selected, setSelected] = useState(0);
  const [openedEmbed, setOpenedEmbed] = useState(null);
  const [checking, setChecking] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const params = new URLSearchParams({ type: mediaType, id, season, episode });
  if (imdbId) params.set("imdb", imdbId);
  const query = params.toString();

  useEffect(() => {
    const controller = new AbortController();
    const remote = fetchServers(query, controller.signal);
    // Start a known direct file while the optional servers are still resolving.
    const library = findMedia({ mediaType, id, season, episode }, controller.signal)
      .then(item => {
        if (!item || controller.signal.aborted) return null;
        const sources = librarySources(item).map(withAlias);
        setResult({ sources, pending: true });
        return sources;
      });
    Promise.allSettled([library, remote])
      .then(([local, provider]) => {
        if (controller.signal.aborted) return;
        const sources = mergeServers(local.value || [], provider.value?.sources || []);
        setResult({ sources, error: local.status === "rejected" || provider.status === "rejected" });
      });
    return () => controller.abort();
  }, [mediaType, id, season, episode, query, attempt]);

  const checkMore = async () => {
    setChecking(true);
    try {
      const remote = await fetchServers(query, AbortSignal.timeout(15000));
      const sources = mergeServers(result.sources, remote.sources);
      setResult({ sources, notice: sources.length === result.sources.length ? "No more servers" : "" });
    } catch {
      setResult({ ...result, notice: "Try again" });
    } finally {
      setChecking(false);
    }
  };

  const reload = () => {
    setSelected(0);
    setResult({ loading: true, sources: [] });
    setAttempt((value) => value + 1);
  };
  const media = result.sources[selected];
  const frame = useRef(null);
  const activeServer = useRef(null);
  const [emberNotice, setEmberNotice] = useState("");
  const [frameAttempt, setFrameAttempt] = useState(0);
  const keyboardStart = isEmber(media) && !IS_TV && window.matchMedia("(any-pointer: fine)").matches;
  useEffect(() => {
    if (IS_TV && frame.current) activeServer.current?.focus();
  }, [openedEmbed, media?.url]);
  useEffect(() => {
    if (!isEmber(media) || openedEmbed !== media.url) return;
    const onMessage = event => {
      if (!emberFailed(event, frame.current?.contentWindow)) return;
      setEmberNotice(event.data.type === "blocked"
        ? keyboardStart && event.data.reason === "popups"
          ? "Retry Ember, then press Tab and Enter to play."
          : "Ember blocked playback."
        : "Ember is unavailable.");
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [media, openedEmbed, keyboardStart]);

  if (!media) return (
    <div className="player-empty" role="status">
      {result.loading ? <>
        <div className="loading-spinner" />
        <p>Finding video sources…</p>
      </> : <>
        <h2>{result.error ? "Unable to check stream availability" : "No stream available for this title"}</h2>
        {result.error && <button className="primary-button" onClick={reload}>Try again</button>}
      </>}
    </div>
  );
  const ember = isEmber(media);
  const frameHelp = IS_TV && media.type === "embed" && openedEmbed === media.url;
  const onlyEmbeds = result.sources.every(item => item.type === "embed");
  const switchServer = (index) => {
    if (index === selected && ember) {
      if (emberNotice) {
        setEmberNotice("");
        setFrameAttempt(value => value + 1);
      }
      return;
    }
    setEmberNotice("");
    setSelected(index);
    const target = result.sources[index];
    setOpenedEmbed(isEmber(target) ? null : target.url);
  };

  return <>
    {media.type === "embed" ? (
      <section className="embed-player" aria-label="Embedded video player">
        {(ember || new URL(media.url).origin === "https://cinesrc.st") && openedEmbed !== media.url ? (
          <div className="embed-choice">
            <span className="eyebrow">{media.name} Cinema</span>
            <h2>{title}</h2>
            <p>{ember
              ? keyboardStart
                ? "Popups are blocked. Once Ember loads, press Tab to highlight Play, then Enter to start."
                : "Popups are blocked. You can change servers below."
              : <>{onlyEmbeds && "Built-in playback is unavailable for this title. "}This stream may contain ads. ChanduFlix blocks popups.</>}
            </p>
            {IS_TV && ember && <p>Ember may need a pointer to start. For a five-button remote, try another server.</p>}
            <button autoFocus={IS_TV} className="primary-button" onClick={() => setOpenedEmbed(media.url)}>
              <Play size={18} fill="currentColor" /> Play on {media.name}
            </button>
          </div>
        ) : <iframe
          ref={frame}
          key={`${media.url}:${frameAttempt}`}
          src={media.url}
          onLoad={keyboardStart ? event => {
            const focused = document.activeElement;
            if (focused === document.body || focused === event.currentTarget.closest("dialog") || focused === activeServer.current)
              event.currentTarget.focus();
          } : undefined}
          title={`${title} on ${media.name}`}
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
          referrerPolicy={ember ? "origin" : "no-referrer"}
          sandbox="allow-scripts allow-same-origin allow-presentation"
        />}
      </section>
    ) : (
      <MediaPlayer
        key={media.url}
        source={media}
        title={title}
        mediaType={mediaType}
        id={id}
        season={season}
        episode={episode}
        servers={result.sources}
        serverValue={selected}
        onServerChange={switchServer}
        onRefreshSources={reload}
        {...props}
      />
    )}
    <div className="server-strip" role="group" aria-label="Playback servers">
      <span><Server size={18} /> Servers</span>
      {frameHelp && (
        <button aria-describedby="frame-help" onClick={() => frame.current?.focus()}>Enter player</button>
      )}
      {emberNotice && <small role="status">{emberNotice}</small>}
      {result.sources.map((source, index) => (
        <button key={source.url} ref={selected === index ? activeServer : null} aria-pressed={selected === index} onClick={() => switchServer(index)}>
          {selected === index && <Play size={13} fill="currentColor" />}
          {selected === index && emberNotice ? "Retry Ember" : source.name}
          {source.quality && <small>{source.quality}</small>}
        </button>
      ))}
      {(onlyEmbeds || result.sources.length === 1) && !result.pending && (
        <button disabled={checking} onClick={checkMore}>
          <RefreshCw size={14} /> <span aria-live="polite">{checking ? "Checking…" : result.notice || "Check for more"}</span>
        </button>
      )}
      {frameHelp && <small id="frame-help">External controls may require a pointer or Back. Press ↑ to reach Close before entering.</small>}
      {media.type === "mp4" && new URL(media.url).origin === "https://video.blender.org" && (
        <small>CC BY · Blender Foundation · studio.blender.org</small>
      )}
    </div>
  </>;
}
