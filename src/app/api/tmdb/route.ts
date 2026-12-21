import { admit, cachedJson, tmdbError, upstream } from "~/lib/tmdb-server";
import { MovieDb } from "moviedb-promise";
import { createActorLookups, searchTitles } from "~/lib/actor-search";
import { env } from "~/env";

const actors = createActorLookups();

type MediaType = "movie" | "tv";
type SortMode = "trending" | "popular" | "top_rated";
type TimeWindow = "day" | "week";

function isMediaType(v: string | null): v is MediaType {
  return v === "movie" || v === "tv";
}

function isSortMode(v: string | null): v is SortMode {
  return v === "trending" || v === "popular" || v === "top_rated";
}

function isTimeWindow(v: string | null): v is TimeWindow {
  return v === "day" || v === "week";
}

function parseGenreIds(v: string | null): number[] {
  if (!v) return [];
  return v
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function parsePage(v: string | null): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return Math.min(500, Math.max(1, Math.floor(n)));
}

function parseOptionalInt(v: string | null): number | undefined {
  if (!v) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) return undefined;
  const i = Math.floor(n);
  return i > 0 ? i : undefined;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const typeParam = url.searchParams.get("type");
  const sortParam = url.searchParams.get("sort");
  const timeParam = url.searchParams.get("timeWindow");
  const genresParam = url.searchParams.get("genres");
  const pageParam = url.searchParams.get("page");
  const queryParam = url.searchParams.get("q");
  const castIdParam = url.searchParams.get("castId");

  const type: MediaType = isMediaType(typeParam) ? typeParam : "movie";
  const sort: SortMode = isSortMode(sortParam) ? sortParam : "trending";
  const timeWindow: TimeWindow = isTimeWindow(timeParam) ? timeParam : "week";
  const genreIds = parseGenreIds(genresParam);
  const page = parsePage(pageParam);
  const q = queryParam?.trim();
  const castId = parseOptionalInt(castIdParam);

  const moviedb = new MovieDb(env.TMDB_API_KEY);

  try {
    admit(req);
    if (q || castId) {
      let complete = true;
      const data = await searchTitles(
        moviedb,
        type,
        q ?? "",
        page,
        castId,
        () => {
          complete = false;
        },
        actors,
      );
      return cachedJson(data, complete ? 300 : 0);
    }

    if (sort === "trending") {
      const trending = {
        media_type: type,
        time_window: timeWindow,
        page,
      };
      const res = await upstream(() => moviedb.trending(trending));
      return cachedJson(res, 900);
    }

    const with_genres = genreIds.length > 0 ? genreIds.join(",") : undefined;
    const sort_by =
      sort === "popular" ? "popularity.desc" : "vote_average.desc";

    const res =
      type === "movie"
        ? await upstream(() =>
            moviedb.discoverMovie({
              sort_by,
              with_genres,
              include_adult: false,
              include_video: false,
              page,
              "vote_count.gte": 200,
            }),
          )
        : await upstream(() =>
            moviedb.discoverTv({
              sort_by,
              with_genres,
              page,
              "vote_count.gte": 200,
            }),
          );

    return cachedJson(res, sort === "popular" ? 3600 : 21600);
  } catch (err) {
    return tmdbError(err);
  }
}
