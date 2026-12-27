import { Link, useSearchParams } from "react-router-dom";
import { Bookmark, Clock3 } from "lucide-react";
import { useSaved } from "../saved";
import { getRecentlyWatched } from "../watchHistory";
import TitleCard from "../components/TitleCard";

export default function ListPage() {
  const [params] = useSearchParams();
  const history = params.get("view") === "history";
  const saved = useSaved();
  const items = history ? getRecentlyWatched(100).map(entry => {
    const base = "/" + entry.mediaType;
    return { ...entry, media_type: entry.mediaType, path: base + "/" + entry.id +
      (entry.mediaType === "tv" ? "?season=" + entry.season + "&episode=" + entry.episode : "") };
  }) : saved;
  return <main className="browse-page">
    <div className="browse-header">
      <h1 className="browse-title">{history ? "Watch history" : "My List"}</h1>
      <Link className="info-button" to={history ? "/my-list" : "/my-list?view=history"}>
        {history ? <Bookmark size={17}/> : <Clock3 size={17}/>}
        {history ? "My List" : "Watch history"}
      </Link>
    </div>
    {items.length ? <div className="browse-grid">
      {items.map(item => <TitleCard item={item} key={item.path}/>)}
    </div> : <div className="empty-list">
      {history ? <Clock3 size={38}/> : <Bookmark size={38}/>}
      <h2>{history ? "No recent playback" : "Your list is empty"}</h2>
      <p>{history ? "Unfinished titles from the native player appear here." : "Select + on a movie or series to save it on this device."}</p>
      <Link to="/movies" className="primary-button">Browse movies</Link>
    </div>}
  </main>;
}
