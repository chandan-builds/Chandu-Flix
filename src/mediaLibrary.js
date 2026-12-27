export function selectMedia(library, { mediaType, id, season, episode }) {
  const key =
    mediaType === "tv" ? `tv:${id}:${season}:${episode}` : `movie:${id}`;
  return normalizeMedia(library?.[key]);
}

export function normalizeMedia(media) {
  if (!media || !["mp4", "hls", "webm"].includes(media.type)) return null;
  try {
    if (new URL(media.url).protocol !== "https:") return null;
  } catch {
    return null;
  }
  return {
    ...media,
    subtitles: (Array.isArray(media.subtitles) ? media.subtitles : []).filter(
      (track) => {
        try {
          return (
            new URL(track.url).protocol === "https:" &&
            track.language &&
            track.label
          );
        } catch {
          return false;
        }
      },
    ),
  };
}

export function librarySources(item) {
  if (!item) return [];
  const { qualityVariants, ...base } = item;
  const source = { ...base, name: base.name || "My library" };
  const sources = [source];
  if (Array.isArray(qualityVariants)) {
    for (const variant of qualityVariants) {
      if (!variant?.label || sources.some(entry => entry.url === variant.url)) continue;
      const media = normalizeMedia({ ...source, url: variant.url, quality: variant.label });
      if (media) sources.push(media);
    }
  }
  return sources;
}

export async function findMedia(selection, signal) {
  const response = await fetch("/media-library.json", {
    signal,
    cache: "no-cache",
  });
  if (!response.ok) throw new Error("Video library request failed");
  return selectMedia(await response.json(), selection);
}

const aliases = ["Atlas", "Pulse", "Orbit", "Vega", "Luna", "Echo", "Sol", "Zenith"];

// Only the built-in, opt-in embed may load without a sandbox.
export function isEmber(source) {
  return source.type === "embed" && source.requiresPopupConsent === true &&
    new URL(source.url).origin === "https://embed.thugtv.cc";
}

export function withAlias(source, index) {
  const name = isEmber(source) ? "Ember" : source.type === "embed" && new URL(source.url).origin === "https://cinesrc.st"
    ? "Nova"
    : aliases[index] || `Relay ${index + 1}`;
  const quality = /^(\d{3,4}p|[248]K|HD|UHD|FHD|\d{3,4}×\d{3,4})(?: · (?:\d{3,4}p|\d{3,4}×\d{3,4}))?$/i.exec(source.quality)?.[1] || "";
  return { ...source, name, quality };
}
