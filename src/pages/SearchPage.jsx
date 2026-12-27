import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, X } from "lucide-react";
import requests, { searchMulti } from "../tmdb";
import TitleCard from "../components/TitleCard";
import Row from "../components/Row";
import { IS_TV } from "../device";
import "./SearchPage.css";

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || "";
  const type = params.get("type") || "all";
  const [draft, setDraft] = useState(query);
  useEffect(() => {
    const value = draft.trim();
    if (value === query) return;
    const timer = setTimeout(() => {
      setParams(value.length >= 2 ? { q: value, type } : {}, {replace:true});
    }, 320);
    return () => clearTimeout(timer);
  }, [draft, query, type, setParams]);

  return <main className="search-page">
    <div className="search-page-header">
      <h1 className="browse-title">Search</h1>
      <form className="search-page-form" role="search" onSubmit={event => {
        event.preventDefault();
        if (draft.trim().length >= 2) setParams({ q: draft.trim(), type }, { replace:true });
      }}>
        <Search size={23}/>
        <input type="search" autoFocus={!IS_TV && !navigator.maxTouchPoints} autoComplete="off" aria-label="Search movies and series" placeholder="Movies and series" value={draft}
          maxLength={120} onChange={event => setDraft(event.target.value)}/>
        {draft && <button type="button" aria-label="Clear search" onClick={event => {
          event.currentTarget.form.querySelector("input").focus();
          setDraft("");
          setParams({}, {replace:true});
        }}><X size={19}/></button>}
      </form>
      {IS_TV && <div className="remote-keys" role="group" aria-label="Search keyboard">
        {"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split("").map(key =>
          <button key={key} autoFocus={key === "A"} type="button"
            onClick={() => setDraft(text => (text + key).slice(0, 120))}>{key}</button>)}
        <button onClick={() => setDraft(text => (text + " ").slice(0, 120))}>Space</button>
        <button onClick={() => setDraft(text => text.slice(0, -1))}>Delete</button>
        <button onClick={() => setDraft("")}>Clear</button>
        <button onClick={() => document.querySelector(".search-page .browse-card, .search-page .row-poster-container[tabindex], .search-page .browse-genre-chip")?.focus()}>Results ↓</button>
      </div>}
      {query && <div className="browse-genres">
        {[["all","All"],["movie","Movies"],["tv","Series"]].map(([value,label]) =>
          <button key={value} aria-pressed={type === value} className={"browse-genre-chip" + (type === value ? " active" : "")}
            onClick={() => setParams({q:query,type:value},{replace:true})}>{label}</button>)}
      </div>}
    </div>
    {query ? <Results key={type+query} query={query} type={type}/> :
      <Row title={draft.trim().length === 1 ? "Type at least two characters" : "Popular right now"} fetchUrl={requests.fetchTrending} isLargeRow/>}
  </main>;
}

function Results({ query, type }) {
  const [result, setResult] = useState({ items: [], page: 0, total: 1 });
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const loading = result.page < page && !result.error;

  useEffect(() => {
    const controller = new AbortController();
    searchMulti(query, { type, page, signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        const incoming = (data.results || []).flatMap((item) => {
          const mediaType = type === "all" ? item.media_type : type;
          return ["movie", "tv"].includes(mediaType) ? [{ ...item, media_type: mediaType }] : [];
        });
        setResult((previous) => ({
          items: [...new Map([...previous.items, ...incoming].map((item) => [`${item.media_type}:${item.id}`, item])).values()],
          page,
          total: Math.min(data.total_pages || 1, 500),
        }));
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult((previous) => ({ ...previous, error: true }));
      });
    return () => controller.abort();
  }, [query, type, page, retry]);

  const results = result.items;
  return (
    <>
      {result.error && <div className="row-error" role="alert">
        <p>Search results could not be loaded.</p>
        <button className="row-retry-btn" onClick={() => {
          setResult((current) => ({ ...current, error: false }));
          setRetry((value) => value + 1);
        }}>Try again</button>
      </div>}
      {!result.error && !loading && !results.length && (
        <div className="search-empty"><h2>No results for “{query}”</h2></div>
      )}
      {results.length > 0 && (
        <div className="browse-grid">{results.map(item => <TitleCard key={item.media_type + item.id} item={item}/>)}</div>
      )}
      {loading && <div className="search-loading" role="status" aria-label="Loading results"><div className="loading-spinner" /></div>}
      {!loading && !result.error && result.page < result.total && (
        <div className="browse-load-more">
          <button className="browse-load-more-btn" onClick={() => setPage((value) => value + 1)}>Load more</button>
        </div>
      )}
    </>
  );
}
