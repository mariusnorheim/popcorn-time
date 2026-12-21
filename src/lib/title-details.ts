import { upstream } from "./tmdb-server";
import { MovieDb } from "moviedb-promise";
import { env } from "~/env";
import type { CastMember, MediaDetails } from "~/app/api/tmdb/details/route";

export async function titleDetails(
  type: MediaDetails["media_type"],
  id: number,
) {
  const moviedb = new MovieDb(env.TMDB_API_KEY);

  if (type === "movie") {
    const res = await upstream(() =>
      moviedb.movieInfo({
        id,
        append_to_response: "credits",
      }),
    );

    const credits = (res as { credits?: { cast?: CastMember[] } }).credits;
    const cast: CastMember[] = (credits?.cast ?? []).slice(0, 12).map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character ?? "",
      profile_path: c.profile_path,
    }));

    const releaseYear = res.release_date
      ? parseInt(res.release_date.slice(0, 4), 10)
      : null;

    const details: MediaDetails = {
      id: res.id!,
      title: res.title ?? "",
      original_title: res.original_title,
      overview: res.overview ?? "",
      poster_path: res.poster_path ?? null,
      backdrop_path: res.backdrop_path ?? null,
      vote_average: res.vote_average ?? 0,
      vote_count: res.vote_count ?? 0,
      release_year: Number.isFinite(releaseYear) ? releaseYear : null,
      media_type: "movie",
      runtime: res.runtime ?? undefined,
      genre: res.genres?.[0]?.name,
      cast,
    };

    return details;
  }

  const res = await upstream(() =>
    moviedb.tvInfo({
      id,
      append_to_response: "credits",
    }),
  );

  const credits = (res as { credits?: { cast?: CastMember[] } }).credits;
  const cast: CastMember[] = (credits?.cast ?? []).slice(0, 12).map((c) => ({
    id: c.id,
    name: c.name,
    character: c.character ?? "",
    profile_path: c.profile_path,
  }));

  const releaseYear = res.first_air_date
    ? parseInt(res.first_air_date.slice(0, 4), 10)
    : null;

  const details: MediaDetails = {
    id: res.id!,
    title: res.name ?? "",
    original_title: res.original_name,
    overview: res.overview ?? "",
    poster_path: res.poster_path ?? null,
    backdrop_path: res.backdrop_path ?? null,
    vote_average: res.vote_average ?? 0,
    vote_count: res.vote_count ?? 0,
    release_year: Number.isFinite(releaseYear) ? releaseYear : null,
    media_type: "tv",
    genre: res.genres?.[0]?.name,
    number_of_seasons: res.number_of_seasons,
    number_of_episodes: res.number_of_episodes,
    cast,
  };

  return details;
}
