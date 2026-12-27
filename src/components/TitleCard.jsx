import { Link } from "react-router-dom";
import { Play, Star } from "lucide-react";
import SaveButton from "./SaveButton";
import { TMDB_IMAGE } from "../tmdb";

export default function TitleCard({ item, type = item.media_type }) {
  const path = item.path || "/" + type + "/" + item.id;
  const title = item.title || item.name;
  const year = item.year || (item.release_date || item.first_air_date || "").slice(0,4);
  const poster = TMDB_IMAGE.poster(item.poster_path || item.backdrop_path);
  return <article className="title-card">
    <Link className="browse-card" to={path}
      state={item.percentage ? { play:true } : undefined} aria-label={title}>
      <div className="card-art">
        {poster ? <img src={poster} alt="" loading="lazy"/> : <div className="poster-placeholder">{title}</div>}
        {item.percentage > 0 && <progress value={item.percentage} max="100"/>}
        <span className="card-open"><Play fill="currentColor" size={23}/></span>
      </div>
      <strong>{title}</strong>
      <div className="card-facts">
        {year && <span>{year}</span>}
        {type && <span>{type === "tv" ? "Series" : "Movie"}</span>}
        {item.episode && type === "tv" && <span>S{item.season} E{item.episode}</span>}
        {item.vote_average > 0 && <span><Star size={12} fill="currentColor"/>{item.vote_average.toFixed(1)}</span>}
      </div>
    </Link>
    {item.percentage == null && <SaveButton item={item} path={path}/>}
  </article>;
}
