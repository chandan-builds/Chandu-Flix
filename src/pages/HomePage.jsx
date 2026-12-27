import { useState } from "react";
import Banner from "../components/Banner";
import Row from "../components/Row";
import ContinueWatching from "../components/ContinueWatching";
import GenreChips from "../components/GenreChips";
import requests, { recentReleases } from "../tmdb";

const feeds = {
  All: requests.fetchTrending,
  Movies: requests.fetchTrendingMovies,
  Series: requests.fetchTrendingTV,
};

export default function HomePage() {
  const [feed, setFeed] = useState("All");
  return (
    <main>
      <Banner />
      <div className="rows-container">
        <ContinueWatching />
        <div className="trends">
          <div className="feed-tabs" role="group" aria-label="Trending filter">
            {Object.keys(feeds).map(name => <button key={name} aria-pressed={name === feed}
              onClick={() => setFeed(name)}>{name}</button>)}
          </div>
          <Row key={feed} title="Trending Now" fetchUrl={feeds[feed]} />
        </div>
        <GenreChips />
        <Row title="New digital releases" fetchUrl={recentReleases("movie")} isLargeRow />
        <Row title="New episodes this week" fetchUrl={recentReleases("tv")} />
        <Row title="From the Internet Archive" fetchUrl="/archive-titles.json" isLargeRow />
        <Row title="Top rated movies" fetchUrl={requests.fetchTopRated} isLargeRow />
        <Row title="Popular series" fetchUrl={requests.fetchPopularTV} isLargeRow />
        <Row title="Bollywood" fetchUrl={requests.fetchBollywood} />
        <Row title="Action movies" fetchUrl={requests.fetchActionMovies} isLargeRow />
        <Row title="Anime" fetchUrl={requests.fetchAnime} isLargeRow />
      </div>
    </main>
  );
}
