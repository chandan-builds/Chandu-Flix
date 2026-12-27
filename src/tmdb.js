import { LOW_MEMORY } from "./device";

const API_KEY =
  import.meta.env.VITE_TMDB_API_KEY || "e1e4daa6fae8499bb36b579d3c7890d1";
const BASE_URL = "/tmdb";
const IMAGE_BASE = "https://image.tmdb.org/t/p";

const compact = LOW_MEMORY || navigator.connection?.saveData || window.innerWidth <= 600;
export const TMDB_IMAGE = {
  feature: (path) => path?.startsWith("https://") ? path : IMAGE_BASE + (compact ? "/w780" : "/w1280") + path,
  backdrop: (path) =>
    path
      ? path.startsWith("https://")
        ? path
        : `${IMAGE_BASE}/${compact ? "w780" : "w1280"}${path}`
      : null,
  poster: (path) =>
    path
      ? path.startsWith("https://")
        ? path
        : `${IMAGE_BASE}/${compact ? "w342" : "w500"}${path}`
      : null,
  thumbnail: (path) =>
    path
      ? path.startsWith("https://")
        ? path
        : `${IMAGE_BASE}/w300${path}`
      : null,
  profile: (path) => (path ? `${IMAGE_BASE}/w185${path}` : null),
};

async function catalogFetch(url, options) {
  const response = await fetch(url, options);
  if (!response.ok)
    throw new Error(`Catalog request failed (${response.status})`);
  return response;
}

// Restrict discovery to releases through today, including returning shows.
export function recentReleases(type, now = new Date()) {
  const movie = type === "movie";
  const date = movie ? "release_date" : "air_date";
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - (movie ? 29 : 6));
  const query = new URLSearchParams({
    api_key: API_KEY,
    language: "en-US",
    sort_by: "popularity.desc",
    [date + ".gte"]: start.toISOString().slice(0, 10),
    [date + ".lte"]: now.toISOString().slice(0, 10),
    ...(movie ? { with_release_type: "4" } : { without_genres: "10763,10767" }),
  });
  return BASE_URL + "/discover/" + type + "?" + query;
}

/* Category row endpoints */
const requests = {
  // Original categories
  fetchTrending: `${BASE_URL}/trending/all/week?api_key=${API_KEY}&language=en-US`,
  fetchTopRated: `${BASE_URL}/movie/top_rated?api_key=${API_KEY}&language=en-US`,
  fetchActionMovies: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=28`,
  fetchComedyMovies: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=35`,
  fetchHorrorMovies: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=27`,
  fetchRomanceMovies: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=10749`,
  fetchDocumentaries: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=99`,
  fetchSciFi: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=878`,
  fetchAnimation: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=16`,

  // ── NEW: MovieBox-inspired categories ──
  fetchUpcoming: `${BASE_URL}/movie/upcoming?api_key=${API_KEY}&language=en-US`,
  fetchNowPlaying: `${BASE_URL}/movie/now_playing?api_key=${API_KEY}&language=en-US`,
  fetchTrendingMovies: `${BASE_URL}/trending/movie/week?api_key=${API_KEY}&language=en-US`,
  fetchTrendingTV: `${BASE_URL}/trending/tv/week?api_key=${API_KEY}&language=en-US`,
  fetchTopRatedTV: `${BASE_URL}/tv/top_rated?api_key=${API_KEY}&language=en-US`,
  fetchPopularTV: `${BASE_URL}/tv/popular?api_key=${API_KEY}&language=en-US`,
  fetchBollywood: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_original_language=hi&sort_by=popularity.desc`,
  fetchKoreanDrama: `${BASE_URL}/discover/tv?api_key=${API_KEY}&with_original_language=ko&sort_by=popularity.desc`,
  fetchAnime: `${BASE_URL}/discover/tv?api_key=${API_KEY}&with_genres=16&with_original_language=ja&sort_by=popularity.desc`,
  fetchCrime: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=80&sort_by=popularity.desc`,
  fetchThriller: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=53&sort_by=popularity.desc`,
  fetchWar: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=10752&sort_by=popularity.desc`,
  fetchMystery: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=9648&sort_by=popularity.desc`,
  fetchFamily: `${BASE_URL}/discover/movie?api_key=${API_KEY}&with_genres=10751&sort_by=popularity.desc`,
};

/* ── Genre lists ── */
export const MOVIE_GENRES = [
  { id: 28, name: "Action" },
  { id: 12, name: "Adventure" },
  { id: 16, name: "Animation" },
  { id: 35, name: "Comedy" },
  { id: 80, name: "Crime" },
  { id: 99, name: "Documentary" },
  { id: 18, name: "Drama" },
  { id: 10751, name: "Family" },
  { id: 14, name: "Fantasy" },
  { id: 36, name: "History" },
  { id: 27, name: "Horror" },
  { id: 10402, name: "Music" },
  { id: 9648, name: "Mystery" },
  { id: 10749, name: "Romance" },
  { id: 878, name: "Sci-Fi" },
  { id: 53, name: "Thriller" },
  { id: 10752, name: "War" },
  { id: 37, name: "Western" },
];

export const TV_GENRES = [
  { id: 10759, name: "Action & Adventure" },
  { id: 16, name: "Animation" },
  { id: 35, name: "Comedy" },
  { id: 80, name: "Crime" },
  { id: 99, name: "Documentary" },
  { id: 18, name: "Drama" },
  { id: 10751, name: "Family" },
  { id: 10762, name: "Kids" },
  { id: 9648, name: "Mystery" },
  { id: 10763, name: "News" },
  { id: 10764, name: "Reality" },
  { id: 10765, name: "Sci-Fi & Fantasy" },
  { id: 10766, name: "Soap" },
  { id: 10767, name: "Talk" },
  { id: 10768, name: "War & Politics" },
  { id: 37, name: "Western" },
];

/* ── Detail page endpoints ── */

export async function fetchMovieDetails(id) {
  const res = await catalogFetch(
    `${BASE_URL}/movie/${id}?api_key=${API_KEY}&append_to_response=credits,similar,videos,external_ids`,
  );
  return res.json();
}

export async function fetchTvDetails(id) {
  const res = await catalogFetch(
    `${BASE_URL}/tv/${id}?api_key=${API_KEY}&append_to_response=credits,similar,videos,external_ids`,
  );
  return res.json();
}

export async function fetchTvSeason(tvId, seasonNum) {
  const res = await catalogFetch(
    `${BASE_URL}/tv/${tvId}/season/${seasonNum}?api_key=${API_KEY}`,
  );
  return res.json();
}

export async function searchMulti(query, { type = "all", page = 1, signal } = {}) {
  const endpoint = type === "movie" || type === "tv" ? type : "multi";
  const res = await catalogFetch(
    `${BASE_URL}/search/${endpoint}?api_key=${API_KEY}&query=${encodeURIComponent(query)}&language=en-US&include_adult=false&page=${page}`,
    { signal },
  );
  return res.json();
}

export async function fetchTrendingAll() {
  const res = await catalogFetch(requests.fetchTrending);
  return res.json();
}

/* Browse and discover endpoints */

export async function discoverMovies({
  genre,
  region,
  sortBy = "popularity.desc",
  page = 1,
  signal,
} = {}) {
  const params = new URLSearchParams({
    api_key: API_KEY,
    language: "en-US",
    sort_by: sortBy,
    page: String(page),
    "vote_count.gte": "50",
  });
  if (genre) params.set("with_genres", String(genre));
  if (region)
    params.set(
      "with_original_language",
      region === "IN" ? "hi" : region === "KR" ? "ko" : "en",
    );
  const res = await catalogFetch(
    `${BASE_URL}/discover/movie?${params.toString()}`,
    { signal },
  );
  return res.json();
}

export async function discoverTV({
  genre,
  region,
  sortBy = "popularity.desc",
  page = 1,
  signal,
} = {}) {
  const params = new URLSearchParams({
    api_key: API_KEY,
    language: "en-US",
    sort_by: sortBy.replace("primary_release_date", "first_air_date"),
    page: String(page),
    "vote_count.gte": "20",
  });
  if (genre) params.set("with_genres", String(genre));
  if (region)
    params.set(
      "with_original_language",
      region === "IN" ? "hi" : region === "KR" ? "ko" : "ja",
    );
  const res = await catalogFetch(
    `${BASE_URL}/discover/tv?${params.toString()}`,
    { signal },
  );
  return res.json();
}

export default requests;

export async function fetchLogo(type, id, signal) {
  const res = await catalogFetch(
    `${BASE_URL}/${type}/${id}/images?api_key=${API_KEY}&include_image_language=en`,
    { signal },
  );
  const { logos } = await res.json();
  const logo = logos?.find(image => image.width / image.height > 1.45 && image.file_path.endsWith(".png"));
  return logo ? IMAGE_BASE + "/w500" + logo.file_path : "";
}
