import { fetchTmdb } from "./tmdb-client";
import type { MovieResult, TvResult } from "moviedb-promise";
import { z } from "zod";
import { loadDetails } from "./media-details";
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

async function fetchWeekly(type: Type, signal: AbortSignal) {
  const response = await fetchTmdb(
    `/api/tmdb?type=${type}&sort=trending&timeWindow=week&page=1`,
    { signal },
  );
  if (!response.ok) throw new Error("Trending titles unavailable");
  const data: Page = await response.json();
  if (!Array.isArray(data.results)) throw new Error("Missing results");
  return data;
}

// The grid and the pick share a request until both have stopped using it.
export function createWeeklyLoader() {
  const requests = new Map<
    Type,
    { controller: AbortController; page: Promise<Page>; users: number }
  >();
  return (type: Type, signal: AbortSignal) => {
    signal.throwIfAborted();
    let pending = requests.get(type);
    if (!pending) {
      const controller = new AbortController();
      const page = Promise.resolve().then(() => {
        controller.signal.throwIfAborted();
        return fetchWeekly(type, controller.signal);
      });
      pending = { controller, page, users: 0 };
      requests.set(type, pending);
    }
    const request = pending;
    request.users++;
    function release() {
      if (--request.users === 0) {
        requests.delete(type);
        request.controller.abort();
      }
    }
    signal.addEventListener("abort", release, { once: true });
    return request.page.finally(() => {
      signal.removeEventListener("abort", release);
      if (!signal.aborted) release();
    });
  };
}

const artwork = z.string().regex(/^\/[\w.-]+$/);
const pickSchema = z.object({
  title: movieSchema.extend({
    poster: artwork,
    name: z.string().trim().min(1),
  }),
  summary: z.string().trim().min(1),
  backdrop: artwork,
  length: z.string().optional(),
});
export type DailyPick = z.infer<typeof pickSchema> & {
  pendingDetails?: boolean;
};
const logSchema = z.object({
  day: z.number().int(),
  pick: pickSchema,
  detailsLoaded: z.boolean(),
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
      !year ||
      date > today ||
      ("adult" in item && item.adult) ||
      !item.vote_average ||
      item.vote_average < 7 ||
      (item.vote_count ?? 0) < 200
    )
      return [];

    const parsed = pickSchema.safeParse({
      title: {
        type,
        id: item.id,
        name,
        year,
        poster: item.poster_path,
        rating: item.vote_average,
      },
      summary: item.overview,
      backdrop: item.backdrop_path,
    });
    if (!parsed.success) return [];
    // A half point of rating offsets ten places in the trending list.
    return [
      {
        pick: parsed.data,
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
  onSelected?: (pick: DailyPick) => void,
) {
  const log = readLog(type);
  const pinned = log?.day === day ? log : null;
  if (pinned?.detailsLoaded) return pinned.pick;
  const recent = (log?.recent ?? []).filter(
    (r) => r.day >= day - 7 && r.day < day,
  );
  const pick =
    pinned?.pick ??
    choosePick(type, (await weekly(type, signal)).results, day, recent);
  signal.throwIfAborted();
  if (!pick) return null;

  // Start rendering the backdrop while runtime and genre are in flight.
  onSelected?.({ ...pick, title: { ...pick.title }, pendingDetails: true });
  let detailsLoaded = false;
  try {
    const {
      runtime,
      number_of_seasons: seasons,
      genre,
    } = await loadDetails(
      type,
      pick.title.id,
      AbortSignal.any([signal, AbortSignal.timeout(3500)]),
    );
    detailsLoaded = true;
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
  } catch {
    // The trending result is usable without runtime or genre.
  }
  signal.throwIfAborted();
  const entry: Log = {
    day,
    pick,
    detailsLoaded,
    recent: [{ day, id: pick.title.id }, ...recent],
  };
  try {
    localStorage.setItem(`popcorn-time.picks.${type}`, JSON.stringify(entry));
  } catch {
    // Selection still works without durable history.
  }
  return pick;
}
