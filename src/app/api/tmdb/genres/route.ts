import { admit, cachedJson, tmdbError, upstream } from "~/lib/tmdb-server";
import { MovieDb } from "moviedb-promise";
import { env } from "~/env";

type MediaType = "movie" | "tv";

function isMediaType(v: string | null): v is MediaType {
  return v === "movie" || v === "tv";
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const typeParam = url.searchParams.get("type");
  const type: MediaType = isMediaType(typeParam) ? typeParam : "movie";

  const moviedb = new MovieDb(env.TMDB_API_KEY);

  try {
    admit(req);
    const res = await upstream(() =>
      type === "movie" ? moviedb.genreMovieList() : moviedb.genreTvList(),
    );
    return cachedJson(res, 86400);
  } catch (err) {
    return tmdbError(err);
  }
}
