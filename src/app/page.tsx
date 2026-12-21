"use client";

import { Cooldown, fetchTmdb } from "~/lib/tmdb-client";
import { useEffect, useRef, useState } from "react";
import type { MovieResult, TvResult } from "moviedb-promise";
import Header, { SaveButton, type Section } from "@components/header";
import PosterGroup from "@components/poster-group";
import Card from "@components/card";
import Curtain from "@components/curtain";
import DetailModal from "@components/detail-modal";
import FilterBar, {
  type Genre,
  type SortMode,
  type TimeWindow,
} from "@components/filter-bar";
import type Movie from "@models/movie";
import { keyFor, movieSchema } from "@models/movie";
import {
  createWeeklyLoader,
  type DailyPick,
  loadDailyPick,
  localDay,
} from "~/lib/daily-pick";
import initialGenres from "~/lib/genres.json";
import { extractYear } from "~/lib/format-year";

type Title = MovieResult | TvResult;
type Open = (movie: Movie) => void;

function Posters({
  movies,
  open,
  current,
}: {
  movies: Movie[];
  open: Open;
  current?: Movie | null;
}) {
  // A full group ends on a row boundary at every grid width (2–6 columns).
  const groupSize = 60;
  return (
    <div className="posters">
      {Array.from(
        { length: Math.ceil(movies.length / groupSize) },
        (_, group) => {
          const start = group * groupSize;
          const cards = movies.slice(start, start + groupSize);
          return (
            <PosterGroup
              key={group}
              complete={cards.length === groupSize}
              pinned={cards.some(
                (m) => m.id === current?.id && m.type === current.type,
              )}
            >
              {() =>
                cards.map((movie, index) => (
                  <Card
                    key={keyFor(movie)}
                    eager={start + index < 6}
                    movie={movie}
                    imageUrl={
                      movie.poster
                        ? `https://image.tmdb.org/t/p/w400${movie.poster}`
                        : undefined
                    }
                    onClick={() => open(movie)}
                  />
                ))
              }
            </PosterGroup>
          );
        },
      )}
    </div>
  );
}

function Results({
  current,
  onLoaded,
  params,
  weekly,
  type,
  genres,
  filter,
  open,
}: {
  current: Movie | null;
  onLoaded: (loaded: boolean) => void;
  params: string;
  weekly?: ReturnType<typeof createWeeklyLoader>;
  type: Movie["type"];
  genres: Genre[];
  filter: number[];
  open: Open;
}) {
  const [items, setItems] = useState<Title[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [wait, setWait] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(
      () => setWait(0),
      Math.min(2147483647, Math.max(0, wait - Date.now())),
    );
    return () => clearTimeout(timer);
  }, [wait]);
  const sentinel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    async function load() {
      try {
        let data: { results: Title[]; total_pages?: number };
        if (weekly && page === 1) {
          data = await weekly(type, controller.signal);
        } else {
          const response = await fetchTmdb(`/api/tmdb?${params}&page=${page}`, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error("Request failed");
          data = await response.json();
        }
        if (controller.signal.aborted) return;
        if (!Array.isArray(data.results)) throw new Error("Missing results");
        setItems((previous) => {
          const ids = new Set(previous.map((m) => m.id));
          return previous.concat(
            data.results.filter((m) => {
              if (!m.id || ids.has(m.id)) return false;
              ids.add(m.id);
              return true;
            }),
          );
        });
        setHasMore(page < Math.min(500, data.total_pages ?? 1));
      } catch (error) {
        if (!controller.signal.aborted) {
          if (error instanceof Cooldown) setWait(error.until);
          setFailed(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          onLoaded(true);
        }
      }
    }
    const delay = new URLSearchParams(params).has("q") ? 250 : 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (weekly && page === 1) void load();
    else timer = setTimeout(() => void load(), delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loading, page, params, type, weekly, onLoaded]);

  const movies: Movie[] = [];
  for (const item of items) {
    if (!item.id || !filter.every((id) => item.genre_ids?.includes(id)))
      continue;
    const name =
      ("title" in item && item.title) || ("name" in item && item.name);
    const date =
      "release_date" in item
        ? item.release_date
        : "first_air_date" in item
          ? item.first_air_date
          : null;
    movies.push({
      id: item.id,
      type,
      name: name || "Untitled",
      year: extractYear(date),
      poster: item.poster_path ?? null,
      rating: item.vote_average,
      genre: genres.find((g) => g.id === item.genre_ids?.[0])?.name,
    });
  }
  function nextPage() {
    setPage(page + 1);
    setLoading(true);
  }
  const auto = filter.length === 0 && hasMore && !loading && !failed;
  useEffect(() => {
    const el = sentinel.current;
    if (!auto || !el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          observer.disconnect();
          setPage(page + 1);
          setLoading(true);
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [auto, page]);

  return (
    <>
      <Posters
        key={filter.join(",")}
        current={current}
        movies={movies}
        open={open}
      />
      <div className="catalog-status" role="status">
        {loading ? (
          page === 1 ? (
            "Loading…"
          ) : (
            "Loading more…"
          )
        ) : failed ? (
          <>
            {wait
              ? "Too many requests. Please wait before retrying."
              : "Couldn’t load results."}
            <button
              className="orbit-button save"
              disabled={!!wait}
              onClick={() => {
                setFailed(false);
                setLoading(true);
              }}
            >
              Retry
            </button>
          </>
        ) : (
          <>
            {!movies.length &&
              (hasMore ? (
                "No matches in the titles loaded so far."
              ) : (
                <p>No matches found. Try a broader search or adjust filters.</p>
              ))}
            {hasMore && (
              <button
                ref={sentinel}
                className="orbit-button save"
                onClick={nextPage}
              >
                Load more
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}

const storageKey = "popcorn-time.watchlist";

export default function HomePage() {
  const [gridReady, setGridReady] = useState(false);
  const [weekly] = useState(createWeeklyLoader);
  const [daily, setDaily] = useState<
    { day: number } & Partial<Record<Movie["type"], DailyPick | null>>
  >(() => ({ day: localDay(new Date()) }));
  const [section, setSection] = useState<Section>("movie");
  const [sort, setSort] = useState<SortMode>("trending");
  const [period, setPeriod] = useState<TimeWindow>("week");
  const [genreCache, setGenreCache] = useState<
    Partial<Record<Movie["type"], Genre[]>>
  >({});
  const genres =
    section === "watchlist"
      ? []
      : (genreCache[section] ?? initialGenres[section]);
  const [selected, setSelected] = useState<number[]>([]);
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState<Movie | null>(null);
  const [watchlist, setWatchlist] = useState<Movie[]>([]);
  const unknownEntries = useRef<unknown[]>([]);
  const [temporary, setTemporary] = useState(false);
  const saved = (movie: Movie) =>
    watchlist.some((m) => keyFor(m) === keyFor(movie));

  useEffect(() => {
    function read() {
      try {
        const entries: unknown = JSON.parse(
          localStorage.getItem(storageKey) ?? "[]",
        );
        if (!Array.isArray(entries))
          throw new Error("Unknown watchlist format");
        const titles: Movie[] = [];
        const unknown: unknown[] = [];
        for (const entry of entries) {
          const parsed = movieSchema.safeParse(entry);
          if (parsed.success) titles.push(parsed.data);
          else unknown.push(entry);
        }
        unknownEntries.current = unknown;
        setWatchlist(titles);
        setTemporary(false);
      } catch {
        setTemporary(true);
      }
    }
    read();
    function sync(e: StorageEvent) {
      if (!e.key || e.key === storageKey) read();
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function toggle(movie: Movie) {
    const next = saved(movie)
      ? watchlist.filter((m) => keyFor(m) !== keyFor(movie))
      : [movie, ...watchlist];
    setWatchlist(next);
    // Never replace a watchlist we couldn't read.
    if (temporary) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify([...next, ...unknownEntries.current]),
      );
    } catch {
      setTemporary(true);
    }
  }

  useEffect(() => {
    if (section === "watchlist" || genreCache[section]) return;
    const controller = new AbortController();
    fetchTmdb(`/api/tmdb/genres?type=${section}`, { signal: controller.signal })
      .then(async (res) =>
        res.ok ? (res.json() as Promise<{ genres: Genre[] }>) : null,
      )
      .then((data) => {
        const list = data?.genres;
        if (!controller.signal.aborted && Array.isArray(list) && list.length) {
          setGenreCache((cache) => ({ ...cache, [section]: list }));
          setSelected((ids) =>
            ids.filter((id) => list.some((genre) => genre.id === id)),
          );
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [section, genreCache]);

  function navigate(next: Section) {
    setSection(next);
    setSelected([]);
    setQuery("");
  }

  const search = query.trim();
  const featured =
    section !== "watchlist" && !search && !selected.length ? section : null;
  useEffect(() => {
    const now = new Date();
    const midnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    );
    function checkDay() {
      const day = localDay(new Date());
      if (day !== daily.day) setDaily({ day });
    }
    const timer = setTimeout(checkDay, midnight.getTime() - now.getTime());
    document.addEventListener("visibilitychange", checkDay);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkDay);
    };
  }, [daily.day]);

  useEffect(() => {
    if (!featured) return;
    const controller = new AbortController();
    const showPick = (pick: DailyPick | null) => {
      if (!controller.signal.aborted)
        setDaily((prev) =>
          prev.day === daily.day ? { ...prev, [featured]: pick } : prev,
        );
    };
    loadDailyPick(featured, daily.day, weekly, controller.signal, showPick)
      .catch(() => null)
      .then(showPick);
    return () => controller.abort();
  }, [daily.day, featured, weekly]);

  const params = new URLSearchParams({ type: section });
  if (search) params.set("q", search);
  else {
    params.set("sort", sort);
    if (sort === "trending") params.set("timeWindow", period);
    else if (selected.length)
      params.set("genres", [...selected].sort((a, b) => a - b).join(","));
  }
  const visibleSaved = watchlist.filter((m) =>
    m.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <Curtain ready={gridReady && daily.movie !== undefined} />
      <Header
        section={section}
        navigate={navigate}
        query={query}
        setQuery={setQuery}
        featured={!!featured}
        daily={featured ? daily[featured] : undefined}
        open={setCurrent}
        saved={saved}
        toggle={toggle}
      />
      <main className="orbit-wrap">
        {temporary && (
          <p role="status">
            Watchlist changes may only last until you reload this page.
          </p>
        )}
        {section === "watchlist" ? (
          <>
            <h1 className="library-heading" tabIndex={-1}>
              Watchlist
            </h1>
            <Posters
              key={search}
              current={current}
              open={setCurrent}
              movies={visibleSaved}
            />
            {!watchlist.length ? (
              <p>
                Open a movie or series and choose Watchlist to save it here.
              </p>
            ) : (
              !visibleSaved.length && <p>No matches found.</p>
            )}
          </>
        ) : (
          <>
            {search ? (
              <h1 className="library-heading">Search results</h1>
            ) : (
              <FilterBar
                sort={sort}
                setSort={setSort}
                period={period}
                setPeriod={setPeriod}
                genres={genres}
                selected={selected}
                setSelected={setSelected}
              />
            )}
            <Results
              current={current}
              key={params.toString()}
              onLoaded={setGridReady}
              params={params.toString()}
              weekly={
                !search && sort === "trending" && period === "week"
                  ? weekly
                  : undefined
              }
              type={section}
              genres={genres}
              filter={sort === "trending" && !search ? selected : []}
              open={setCurrent}
            />
          </>
        )}
      </main>
      <footer className="orbit-wrap py-8 text-center text-xs text-slate-400">
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
      {current && (
        <DetailModal
          isOpen
          onClose={() => setCurrent(null)}
          mediaType={current.type}
          mediaId={current.id}
          action={
            <SaveButton saved={saved(current)} toggle={() => toggle(current)} />
          }
        />
      )}
    </>
  );
}
