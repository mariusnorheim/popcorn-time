import Image from "next/image";
import { useState } from "react";
import type { DailyPick } from "~/lib/daily-pick";
import type Movie from "@models/movie";
import { Rating } from "./card";

export type Section = Movie["type"] | "watchlist";

type Spotlight = {
  title: Movie;
  length: string;
  summary: string;
};

const fallbackPicks: Record<Movie["type"], Spotlight> = {
  movie: {
    title: {
      type: "movie",
      id: 157336,
      name: "Interstellar",
      year: 2014,
      poster: "/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg",
      genre: "Sci-Fi",
      rating: 8.5,
    },
    length: "2h 49m",
    summary:
      "As Earth becomes uninhabitable, a team of explorers travels through a wormhole in search of a new home for humanity.",
  },
  tv: {
    title: {
      type: "tv",
      id: 60574,
      name: "Peaky Blinders",
      year: 2013,
      poster: "/vUUqzWa2LnHIVqkaKVlVGkVcZIW.jpg",
      genre: "Crime",
      rating: 8.5,
    },
    length: "6 seasons",
    summary:
      "In 1919 Birmingham, Tommy Shelby plans to turn his family’s street gang into an empire.",
  },
};

type HeaderProps = {
  section: Section;
  navigate: (section: Section) => void;
  query: string;
  setQuery: (query: string) => void;
  featured: boolean;
  daily?: DailyPick | null;
  open: (title: Movie) => void;
  saved: (title: Movie) => boolean;
  toggle: (title: Movie) => void;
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

function PickBackdrop({ pick }: { pick: DailyPick }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="daily-art">
      <Image
        fill
        unoptimized
        loading="eager"
        fetchPriority="high"
        alt=""
        className={failed ? "scale-110 opacity-40 blur-2xl" : undefined}
        src={
          failed
            ? `https://image.tmdb.org/t/p/w500${pick.title.poster}`
            : `https://image.tmdb.org/t/p/w1280${pick.backdrop}`
        }
        onError={(event) => {
          if (failed) event.currentTarget.hidden = true;
          else setFailed(true);
        }}
      />
    </div>
  );
}

export default function Header({
  section,
  navigate,
  query,
  setQuery,
  featured,
  daily,
  open,
  saved,
  toggle,
}: HeaderProps) {
  const loading = featured && daily === undefined;
  const pick =
    featured && !loading && section !== "watchlist"
      ? (daily ?? fallbackPicks[section])
      : null;
  const placeholder =
    section === "watchlist"
      ? "Search your watchlist"
      : "Search by title or actor";
  return (
    <header
      className={daily ? "daily-space" : pick ? "space" : undefined}
      data-section={section}
    >
      {daily && <PickBackdrop key={daily.backdrop} pick={daily} />}
      <div className="orbit-wrap topbar">
        <button
          className="wordmark"
          onClick={() => navigate("movie")}
          aria-label="Popcorn Tonight home"
        >
          <Image src="/popcorn.svg" width={41} height={41} alt="" unoptimized />
          <span>
            Popcorn <span>Tonight</span>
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
      {loading && (
        <div
          className="orbit-wrap spotlight"
          role="status"
          aria-label="Loading tonight’s pick"
        >
          <div className="flex h-64 max-w-md flex-col justify-center gap-5 motion-safe:animate-pulse">
            <div className="h-3 w-28 rounded bg-white/10" />
            <div className="h-12 w-4/5 rounded-lg bg-white/10" />
            <div className="h-4 w-1/2 rounded bg-white/5" />
            <div className="h-14 rounded-lg bg-white/5" />
            <div className="h-11 w-40 rounded-full bg-white/10" />
          </div>
        </div>
      )}
      {pick && (
        <div className="orbit-wrap spotlight">
          <div className="kicker">
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M11 4C9.6 11 9 11.6 2 13c7 1.4 7.6 2 9 9 1.4-7 2-7.6 9-9-7-1.4-7.6-2-9-9ZM19 2v6m-3-3h6" />
            </svg>
            Tonight’s pick
          </div>
          <h1>
            <a href={`/${pick.title.type}/${pick.title.id}`}>
              {pick.title.name}
            </a>
          </h1>
          <div className="metadata">
            <Rating value={pick.title.rating} />
            <span>{pick.title.year}</span>
            {pick.length && <span>{pick.length}</span>}
            {pick.title.genre && <span>{pick.title.genre}</span>}
          </div>
          <p>{pick.summary}</p>
          <fieldset
            className="actions disabled:opacity-50"
            disabled={daily?.pendingDetails}
          >
            <button
              className="orbit-button primary"
              onClick={() => open(pick.title)}
            >
              View details
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M7 17 17 7M7 7h10v10" />
              </svg>
            </button>
            <SaveButton
              saved={saved(pick.title)}
              toggle={() => toggle(pick.title)}
            />
          </fieldset>
        </div>
      )}
    </header>
  );
}
