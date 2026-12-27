import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { useSaved, toggleSaved } from "../saved";

export default function SaveButton({ item, path }) {
  const list = useSaved();
  const [error, setError] = useState(false);
  const saved = list.some(entry => entry.path === path);
  const label = saved ? "Remove from My List" : "Add to My List";
  const toggle = () => setError(!toggleSaved(list, {
    path, id: item.id, media_type: item.media_type || (path.startsWith("/tv/") ? "tv" : "movie"), title: item.title || item.name, poster_path: item.poster_path,
    backdrop_path: item.backdrop_path, year:(item.release_date || item.first_air_date || item.year || "").slice(0,4),
  }));
  return <><button className="save-button" type="button" aria-label={label} title={label} aria-pressed={saved} onClick={toggle}>
    {saved ? <Check/> : <Plus/>}
  </button>{error && <span role="alert">Device storage unavailable</span>}</>;
}
