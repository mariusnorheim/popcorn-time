import type { MovieResult, TvResult } from "moviedb-promise";
import { z } from "zod";
import type { MediaDetails } from "~/app/api/tmdb/details/route";
import type Movie from "@models/movie";
import { movieSchema } from "@models/movie";
import { extractYear } from "./format-year";

type Type = Movie["type"];
type Title = MovieResult | TvResult;
type Page = { results: Title[]; total_pages?: number };

export function localDay(date: Date) {
  return (
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  );
}

// The grid and the featured title can request the same page in one render.
export function createWeeklyLoader() {
  const requests = new Map<Type, Promise<Page>>();
  return (type: Type) => {
    const cached = requests.get(type);
    if (cached) return cached;

    const page = Promise.resolve()
      .then(() =>
        fetch(`/api/tmdb?type=${type}&sort=trending&timeWindow=week&page=1`, {
          signal: AbortSignal.timeout(10000),
        }),
      )
      .then(async (response) => {
        if (!response.ok) throw new Error("Trending titles unavailable");
        const data: Page = await response.json();
        if (!Array.isArray(data.results)) throw new Error("Missing results");
        return data;
      })
      .finally(() => requests.delete(type));
    requests.set(type, page);
    return page;
  };
}

const pickSchema = z.object({
  title: movieSchema,
  summary: z.string().min(1),
  backdrop: z.string().regex(/^\/[\w.-]+$/),
  length: z.string().optional(),
});
export type DailyPick = z.infer<typeof pickSchema>;
const logSchema = z.object({
  day: z.number().int(),
  pick: pickSchema,
  recent: z.array(z.object({ day: z.number().int(), id: z.number().int() })),
});
type Log = z.infer<typeof logSchema>;

function readLog(type: Type): Log | undefined {
  try {
    const raw = localStorage.getItem(`popcorn-time.picks.${type}`);
    const log = raw && logSchema.parse(JSON.parse(raw));
    if (log && log.pick.title.type === type) return log;
  } catch {
    // Private browsing and malformed data should not prevent a pick.
  }
}

export function choosePick(
  type: Type,
  results: Title[],
  day: number,
  recent: Log["recent"],
) {
  const today = new Date(day * 86400000).toISOString().slice(0, 10);
  const candidates = results.flatMap((item, rank) => {
    if (item.media_type !== type) return [];
    const name = item.media_type === "movie" ? item.title : item.name;
    const date =
      item.media_type === "movie" ? item.release_date : item.first_air_date;
    const year = extractYear(date);
    if (
      !date ||
      !item.id ||
      !name?.trim() ||
      !year ||
      !item.poster_path ||
      !item.backdrop_path ||
      date > today ||
      !item.overview?.trim() ||
      ("adult" in item && item.adult) ||
      !item.vote_average ||
      item.vote_average < 7 ||
      (item.vote_count ?? 0) < 200
    )
      return [];

    const pick: DailyPick = {
      title: {
        type,
        id: item.id,
        name,
        year,
        poster: item.poster_path,
        rating: item.vote_average,
      },
      summary: item.overview.trim(),
      backdrop: item.backdrop_path,
    };
    // A half point of rating offsets ten places in the trending list.
    return [
      {
        pick,
        score: item.vote_average - rank * 0.05,
        last: recent.find((r) => r.id === item.id)?.day ?? -1,
      },
    ];
  });
  candidates.sort((a, b) => a.last - b.last || b.score - a.score);
  const fresh = candidates.filter((c) => c.last === -1).slice(0, 5);
  return fresh.length ? fresh[day % fresh.length]?.pick : candidates[0]?.pick;
}

export async function loadDailyPick(
  type: Type,
  day: number,
  weekly: ReturnType<typeof createWeeklyLoader>,
  signal: AbortSignal,
) {
  const log = readLog(type);
  if (log?.day === day) return log.pick;
  const recent = (log?.recent ?? []).filter(
    (r) => r.day >= day - 7 && r.day < day,
  );
  const { results } = await weekly(type);
  signal.throwIfAborted();
  const pick = choosePick(type, results, day, recent);
  if (!pick) return null;

  try {
    const response = await fetch(
      `/api/tmdb/details?type=${type}&id=${pick.title.id}`,
      { signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]) },
    );
    if (response.ok) {
      const {
        runtime,
        number_of_seasons: seasons,
        genre,
      }: MediaDetails = await response.json();
      pick.title.genre = genre;
      if (type === "tv" && seasons)
        pick.length = `${seasons} season${seasons === 1 ? "" : "s"}`;
      if (type === "movie" && runtime) {
        const hours = Math.floor(runtime / 60);
        const minutes = runtime % 60;
        pick.length = [hours && `${hours}h`, minutes && `${minutes}m`]
          .filter(Boolean)
          .join(" ");
      }
    }
  } catch {
    // The trending result is usable without runtime or genre.
  }
  signal.throwIfAborted();
  const entry: Log = {
    day,
    pick,
    recent: [{ day, id: pick.title.id }, ...recent],
  };
  try {
    localStorage.setItem(`popcorn-time.picks.${type}`, JSON.stringify(entry));
  } catch {
    // Selection still works without durable history.
  }
  return pick;
}
