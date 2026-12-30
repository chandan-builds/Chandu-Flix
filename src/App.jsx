import usePagePosition from "./usePagePosition";
import ListPage from "./pages/ListPage";
import NewPage from "./pages/NewPage";
import { Routes, Route, useParams, Link, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import HomePage from "./pages/HomePage";
import TitlePage from "./pages/TitlePage";
import BrowsePage from "./pages/BrowsePage";
import SearchPage from "./pages/SearchPage";
import "./App.css";
import "./cinema.css";
function DetailRoute({ mediaType }) {
  const { id } = useParams();
  if (!/^[1-9]\d*$/.test(id)) return <Navigate to="/search" replace />;
  return <TitlePage key={`${mediaType}:${id}`} mediaType={mediaType} />;
}
export default function App() {
  usePagePosition();
  return (
    <div className="app">
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <Navbar />
      <div id="content">
        <Routes>
          <Route path="/new" element={<NewPage />} />
          <Route path="/my-list" element={<ListPage />} />
          <Route path="/" element={<HomePage />} />
          <Route
            path="/movie/:id"
            element={<DetailRoute mediaType="movie" />}
          />
          <Route path="/tv/:id" element={<DetailRoute mediaType="tv" />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/movies" element={<BrowsePage />} />
          <Route path="/tv-shows" element={<BrowsePage />} />
          <Route
            path="*"
            element={
              <main className="detail-page">
                <div className="player-empty">
                  <h1>Page not found</h1>
                  <Link to="/">Back to Home</Link>
                </div>
              </main>
            }
          />
        </Routes>
      </div>
      <footer className="site-footer">
        <div>
          <Link to="/" className="brand">
            CHANDUFLIX
          </Link>
          <p>Movies and series</p>
        </div>
        <div className="footer-navigation">
          <Link to="/movies">Movies</Link>
          <Link to="/tv-shows">Series</Link>
          <Link to="/search">Search</Link>
          <a href="/frameguard/">FrameGuard</a>
        </div>
        <div className="footer-fine">
          <span>© {new Date().getFullYear()} ChanduFlix</span>
          <span>
            Metadata and imagery by
            TMDB. This product is not endorsed or certified by TMDB. Streaming
            availability varies by title.
          </span>
        </div>
      </footer>
    </div>
  );
}
