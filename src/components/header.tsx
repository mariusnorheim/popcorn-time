import Image from "next/image";
import type Movie from "@models/movie";
import { Rating } from "./card";

export type Section = Movie["type"] | "watchlist";

export const pick: Movie = {
  type: "movie",
  id: 157336,
  name: "Interstellar",
  year: 2014,
  poster: "/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg",
  genre: "Sci-Fi",
  rating: 8.5,
};

type HeaderProps = {
  section: Section;
  navigate: (section: Section) => void;
  query: string;
  setQuery: (query: string) => void;
  featured: boolean;
  open: () => void;
  saved: boolean;
  toggle: () => void;
};

export function SaveButton({
  saved,
  toggle,
}: {
  saved: boolean;
  toggle: () => void;
}) {
  return (
    <button className="orbit-button save" aria-pressed={saved} onClick={toggle}>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d={saved ? "m4 12 5 5L20 6" : "M5 12h14M12 5v14"} />
      </svg>
      {saved ? "Saved" : "Watchlist"}
    </button>
  );
}

export default function Header({
  section,
  navigate,
  query,
  setQuery,
  featured,
  open,
  saved,
  toggle,
}: HeaderProps) {
  const placeholder =
    section === "watchlist"
      ? "Search your watchlist"
      : "Search by title or actor";
  return (
    <header className={featured ? "space" : undefined}>
      <div className="orbit-wrap topbar">
        <button
          className="wordmark"
          onClick={() => navigate("movie")}
          aria-label="Popcorn Time home"
        >
          <Image src="/popcorn.svg" width={41} height={41} alt="" unoptimized />
          <span>
            Popcorn <span>Time</span>
          </span>
        </button>
        <nav aria-label="Library">
          <button
            aria-pressed={section === "movie"}
            onClick={() => navigate("movie")}
          >
            Movies
          </button>
          <button
            aria-pressed={section === "tv"}
            onClick={() => navigate("tv")}
          >
            Series
          </button>
          <button
            aria-pressed={section === "watchlist"}
            onClick={() => navigate("watchlist")}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" />
            </svg>
            Watchlist
          </button>
        </nav>
        <label className="orbit-search">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="10.5" cy="10.5" r="7.5" />
            <path d="m16 16 5 5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
          />
        </label>
      </div>
      {featured && (
        <div className="orbit-wrap spotlight">
          <div className="kicker">
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M11 4C9.6 11 9 11.6 2 13c7 1.4 7.6 2 9 9 1.4-7 2-7.6 9-9-7-1.4-7.6-2-9-9ZM19 2v6m-3-3h6" />
            </svg>
            Tonight’s pick
          </div>
          <h1>{pick.name}</h1>
          <div className="metadata">
            <Rating value={pick.rating} />
            <span>{pick.year}</span>
            <span>2h 49m</span>
            <span>{pick.genre}</span>
          </div>
          <p>
            As Earth becomes uninhabitable, a team of explorers travels through
            a wormhole in search of a new home for humanity.
          </p>
          <div className="actions">
            <button className="orbit-button primary" onClick={open}>
              View details
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M7 17 17 7M7 7h10v10" />
              </svg>
            </button>
            <SaveButton saved={saved} toggle={toggle} />
          </div>
        </div>
      )}
    </header>
  );
}
