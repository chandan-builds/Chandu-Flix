import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Info, Play, Star } from "lucide-react";
import { fetchTrendingAll, fetchLogo, MOVIE_GENRES, TV_GENRES, TMDB_IMAGE } from "../tmdb";
import SaveButton from "./SaveButton";
import { IS_TV } from "../device";
import "./Banner.css";

function focusPlay(node) {
  if (node && IS_TV && document.activeElement === document.body)
    node.focus({ preventScroll: true });
}

function FeatureTitle({ item }) {
  const [logo, setLogo] = useState("");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetchLogo(item.media_type, item.id, controller.signal).then(setLogo).catch(() => {});
    return () => controller.abort();
  }, [item]);
  const title = item.title || item.name;
  return <h1>
    {!loaded && title}
    {logo && <img src={logo} alt={title} hidden={!loaded} onLoad={() => setLoaded(true)}
      onError={() => { setLoaded(false); setLogo(""); }}/>}
  </h1>;
}

export default function Banner() {
  const [titles, setTitles] = useState(null);
  const [index, setIndex] = useState(0);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    fetchTrendingAll().then(({ results }) => {
      if (active) setTitles(results.filter(item =>
        item.backdrop_path && item.overview && ["tv", "movie"].includes(item.media_type)
      ).slice(0, 5));
    }).catch(() => { if (active) setTitles([]); });
    return () => { active = false; };
  }, [retry]);

  const item = titles?.[index];
  if (!item) return <header className="feature" role="status">
    {titles ? <div>Featured titles unavailable. <button className="primary-button" onClick={() => {
      setTitles(null);
      setRetry(value => value + 1);
    }}>Retry</button></div> : <div className="loading-spinner" aria-label="Loading featured titles"/>}
  </header>;

  const tv = item.media_type === "tv";
  const genres = item.genre_ids.map(id => (tv ? TV_GENRES : MOVIE_GENRES).find(g => g.id === id)?.name)
    .filter(Boolean).slice(0, 2);
  const path = "/" + item.media_type + "/" + item.id;
  const step = delta => setIndex(i => (i + delta + titles.length) % titles.length);
  return <header className="feature" aria-label="Featured titles">
    <img key={path} className="feature-art" src={TMDB_IMAGE.feature(item.backdrop_path)} style={{backgroundImage: "url(" + TMDB_IMAGE.thumbnail(item.backdrop_path) + ")"}} alt="" fetchPriority="high" />
    <div className="feature-copy" aria-live="polite">
      <div className="feature-tag"><b>CF</b> {tv ? "Series" : "Film"}</div>
      <FeatureTitle key={path} item={item}/>
      <div className="feature-meta">
        {item.vote_average > 0 && <strong><Star size={15} fill="currentColor" />{item.vote_average.toFixed(1)}</strong>}
        <span>{(item.release_date || item.first_air_date)?.slice(0,4)}</span>
        {genres.map(name => <span key={name}>{name}</span>)}
      </div>
      <p>{item.overview}</p>
      <div className="feature-actions">
        <Link ref={focusPlay} className="primary-button" to={path} state={{ play: true }}><Play size={22} fill="currentColor" />Play</Link>
        <Link className="info-button" to={path}><Info size={22} />More Info</Link>
        <SaveButton item={item} path={path}/>
      </div>
    </div>
    <div className="feature-controls">
      <button aria-label="Previous feature" onClick={() => step(-1)}><ChevronLeft /></button>
      {titles.map((title, n) => <button className="dot" key={title.media_type + title.id}
        aria-label={title.title || title.name} aria-pressed={n === index} onClick={() => setIndex(n)} />)}
      <button aria-label="Next feature" onClick={() => step(1)}><ChevronRight /></button>
    </div>
  </header>;
}
