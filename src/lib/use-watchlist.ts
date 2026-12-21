import { useState, useRef, useEffect } from "react";
import type Movie from "@models/movie";
import { keyFor, movieSchema } from "@models/movie";

const storageKey = "popcorn-time.watchlist";

export function useWatchlist() {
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

  return { watchlist, saved, toggle, temporary };
}
