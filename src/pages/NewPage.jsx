import Row from "../components/Row";
import requests, { recentReleases } from "../tmdb";

export default function NewPage() {
  return <main className="new-page">
    <h1 className="browse-title">New &amp; Popular</h1>
    <Row title="New digital releases" fetchUrl={recentReleases("movie")} isLargeRow/>
    <Row title="New episodes this week" fetchUrl={recentReleases("tv")} />
    <Row title="In theaters" fetchUrl={requests.fetchNowPlaying} isLargeRow/>
    <Row title="Trending series" fetchUrl={requests.fetchTrendingTV} isLargeRow/>
  </main>;
}
