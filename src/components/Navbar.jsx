import { useEffect, useState } from "react";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import { Search, ChevronDown, Check, Clock3, Home, Clapperboard, Tv, Bookmark, Flame, ShieldCheck } from "lucide-react";
import { IS_TV, toggleTV } from "../device";
import usePopupProtection from "../usePopupProtection";
import { setProtection } from "../../frameguard/frameguard.js";
import "./Navbar.css";

const links = [
  ["/", "Home", Home], ["/tv-shows", "Series", Tv], ["/movies", "Movies", Clapperboard],
  ["/new", "New & Popular", Flame], ["/my-list", "My List", Bookmark],
];

export default function Navbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const protection = usePopupProtection();
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const scroll = () => setSolid(window.scrollY > 24);
    const close = event => {
      const menu = document.querySelector(".profile-menu");
      if (!menu || menu.contains(event.target) && event.type !== "keydown") return;
      if (event.type !== "keydown" || event.key === "Escape") menu.open = false;
    };
    const shortcut = event => {
      if (event.target.matches("input,textarea,select,[contenteditable]") || document.querySelector("dialog[open]")) return;
      if (event.key === "/" || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k")) {
        event.preventDefault();
        navigate("/search");
      }
    };
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
      window.removeEventListener("keydown", shortcut);
    };
  }, [navigate]);
  return <nav className={`site-nav ${solid || pathname !== "/" ? "solid" : ""}`} aria-label="Main navigation">
    <Link to="/" className="brand" aria-label="ChanduFlix home"><img src="/chanduflix.svg" width="32" height="32" alt="" />CHANDUFLIX</Link>
    <div className="main-links">
      {links.map(([url,label,Icon]) => <NavLink key={url} to={url} end={url==="/"}><Icon size={19}/>{url === "/new" ? <>New<span className="wide-label"> &amp; Popular</span></> : label}</NavLink>)}
    </div>
    <div className="nav-tools">
      <NavLink className="nav-icon" to="/search" aria-label="Search" title="Search (/)"><Search size={23}/></NavLink>
      <details onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }} key={pathname} className="profile-menu">
        <summary aria-label="Profile menu"><span className="avatar" aria-hidden="true"><i/></span><ChevronDown size={15}/></summary>
        <div onClick={event => { event.currentTarget.parentElement.open = false; }}>
          <strong><Check size={16}/> Chandu</strong>
          <Link to="/my-list"><Bookmark size={16}/> My List</Link>
          <button type="button" aria-pressed={IS_TV} onClick={toggleTV}><Tv size={16}/> TV mode {IS_TV ? "on" : "off"}</button>
          <Link to="/my-list?view=history"><Clock3 size={16}/> Watch history</Link>
          <button type="button" aria-pressed={protection === true} aria-label="Pop-up protection"
            onClick={event => {
              event.stopPropagation();
              setProtection(!protection);
            }}>
            <ShieldCheck size={16}/> Pop-up protection {protection ? "on" : "off"}
          </button>
        </div>
      </details>
    </div>
  </nav>;
}
