import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { findMedia, librarySources, withAlias, isEmber, emberFailed } from "../mediaLibrary";
import { Play, RefreshCw, Server } from "lucide-react";
import { IS_TV } from "../device";
import { sandboxFor } from "../../frameguard/frameguard.js";
import useEmberMode from "../useEmberMode";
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

// The phone helper needs site access on both origins. Keep the frame
// non-interactive until the helper inside this exact player answers.
function ScriptPlayer({ frameRef, onMissing, ...attributes }) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const timer = setTimeout(() => onMissing(true), 6000);
    const confirm = event => {
      if (event.origin !== "https://embed.thugtv.cc" || !frameRef.current ||
          event.source !== frameRef.current.contentWindow || event.data !== "frameguard:ember-ready") return;
      clearTimeout(timer);
      setReady(true);
    };
    window.addEventListener("message", confirm);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("message", confirm);
    };
  }, [frameRef, onMissing]);
  return <>
    {!ready && <div className="player-empty" role="status">Connecting to FrameGuard…</div>}
    <iframe {...attributes} ref={frameRef} name="frameguard-ember"
      style={ready ? undefined : { display: "none" }} />
  </>;
}

export default function NativePlayer({ source, ...props }) {
  if (source) return <MediaPlayer key={source.url} source={source} {...props} />;
  return <DiscoveredPlayer key={JSON.stringify([props.mediaType, props.id, props.season, props.episode])} {...props} />;
}

function DiscoveredPlayer({ mediaType, id, season, episode, imdbId, title, popupProtection, ...props }) {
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
  const ember = isEmber(media);
  const [scriptMissing, setScriptMissing] = useState(false);
  const helper = useEmberMode(popupProtection);
  const mode = !ember || (helper === "script" && scriptMissing) ? "block" : helper;
  // Reconfirm Ember when another tab changes its permissions. The old
  // document must go away before the new sandbox can take effect.
  const embedKey = ember ? `${media.url}|${mode}` : media?.url;
  const frame = useRef(null);
  const activeServer = useRef(null);
  useEffect(() => {
    if (IS_TV && frame.current) activeServer.current?.focus();
  }, [openedEmbed, media?.url]);
  const [fallbackNotice, setFallbackNotice] = useState("");
  useEffect(() => {
    if (!ember || openedEmbed !== embedKey) return;
    const onMessage = event => {
      if (!emberFailed(event, frame.current?.contentWindow)) return;
      // A provider warning can precede successful playback. Keep the same
      // iframe, playback position and selected server until the viewer acts.
      if (mode !== "off") {
        setFallbackNotice(mode === "extension" && event.data.reason === "popups"
          ? "Ember reported blocked pop-ups. Check the pop-up icon in your address bar and retry, or choose another server."
          : "Ember reported a playback issue. You can retry or choose another server.");
        return;
      }
      const next = result.sources.findIndex(source => !isEmber(source));
      if (next < 0) {
        setOpenedEmbed(null);
        setFallbackNotice("Ember is unavailable. Please try again.");
        return;
      }
      setFallbackNotice(`Ember unavailable. Switched to ${result.sources[next].name}.`);
      setSelected(next);
      setOpenedEmbed(result.sources[next].url);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [ember, embedKey, openedEmbed, result.sources, mode]);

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
  const frameHelp = IS_TV && media.type === "embed" && openedEmbed === embedKey;
  const onlyEmbeds = result.sources.every(item => item.type === "embed");
  const frameProps = media.type === "embed" && {
    src: media.url,
    "data-frameguard-ember": ember ? mode : undefined,
    title: `${title} on ${media.name}`,
    allow: "autoplay; fullscreen; picture-in-picture; encrypted-media",
    allowFullScreen: true,
    referrerPolicy: ember ? "origin" : "no-referrer",
    sandbox: sandboxFor("allow-scripts allow-same-origin allow-presentation allow-popups", mode === "block"),
  };
  const switchServer = (index) => {
    if (index === selected && ember) return;
    setFallbackNotice("");
    setSelected(index);
    const target = result.sources[index];
    setOpenedEmbed(isEmber(target) ? null : target.url);
  };

  return <>
    {media.type === "embed" ? (
      <section className="embed-player" aria-label="Embedded video player">
        {(ember || new URL(media.url).origin === "https://cinesrc.st") && openedEmbed !== embedKey ? (
          <div className="embed-choice">
            <span className="eyebrow">{media.name} Cinema</span>
            <h2>{title}</h2>
            <p>{mode === "off"
              ? "Ember may open ads in new tabs or windows. If playback fails, we’ll try another server."
              : mode === "extension" || mode === "script"
              ? "FrameGuard will close detected pop-ups and keep Ember open. A new tab may appear briefly."
              : ember && scriptMissing
              ? "FrameGuard couldn’t connect to Ember. Pop-ups will stay blocked. Check site access and reload to try again."
              : ember
              ? "FrameGuard will block pop-ups before they open. Connect a helper for automatic closing."
              : <>{onlyEmbeds && "Built-in playback is unavailable for this title. "}This stream may contain ads. ChanduFlix blocks pop-ups.</>}
            </p>
            {ember && mode === "block" && <a className="ember-guide" href="/frameguard/#ember" target="_blank" rel="noopener noreferrer">
              {scriptMissing ? "Check helper permissions" : "Set up auto-close"}
            </a>}
            {IS_TV && ember && <p>Ember may need a pointer to start. For a five-button remote, try another server.</p>}
            <button autoFocus={IS_TV} className="primary-button" onClick={() => {
              setFallbackNotice("");
              setOpenedEmbed(embedKey);
            }}>
              <Play size={18} fill="currentColor" /> Play on {media.name}
            </button>
          </div>
        ) : mode === "script"
          ? <ScriptPlayer key={embedKey} frameRef={frame} onMissing={setScriptMissing} {...frameProps} />
          : <iframe key={embedKey} ref={frame} {...frameProps} />}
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
      {fallbackNotice && <small role="status">{fallbackNotice}</small>}
      {fallbackNotice && ember && openedEmbed === embedKey && (
        <button onClick={() => { setOpenedEmbed(null); setFallbackNotice(""); }}>Retry Ember</button>
      )}
      {result.sources.map((source, index) => (
        <button key={source.url} ref={selected === index ? activeServer : null} aria-pressed={selected === index} onClick={() => switchServer(index)}>
          {selected === index && <Play size={13} fill="currentColor" />}
          {source.name}
          {source.quality && <small>{source.quality}</small>}
        </button>
      ))}
      {(onlyEmbeds || result.sources.length === 1) && !result.pending && (
        <button disabled={checking} onClick={checkMore}>
          <RefreshCw size={14} /> <span aria-live="polite">{checking ? "Checking…" : result.notice || "Check for more"}</span>
        </button>
      )}
      {frameHelp && <small id="frame-help">External controls may require a pointer or Back. Press ↑ to reach Close before entering.</small>}
    </div>
  </>;
}
