import { admit, cachedJson, tmdbError } from "~/lib/tmdb-server";
import { NextResponse } from "next/server";
import { titleDetails } from "~/lib/title-details";

type MediaType = "movie" | "tv";

function isMediaType(v: string | null): v is MediaType {
  return v === "movie" || v === "tv";
}

function parseId(v: string | null): number | null {
  if (!v) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.floor(n);
}

export type CastMember = {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
};

export type MediaDetails = {
  id: number;
  title: string;
  original_title?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  release_year: number | null;
  media_type: MediaType;
  runtime?: number;
  genre?: string;
  number_of_seasons?: number;
  number_of_episodes?: number;
  cast: CastMember[];
};

export async function GET(req: Request) {
  const url = new URL(req.url);
  const typeParam = url.searchParams.get("type");
  const idParam = url.searchParams.get("id");

  const type: MediaType = isMediaType(typeParam) ? typeParam : "movie";
  const id = parseId(idParam);

  if (!id) {
    return NextResponse.json(
      {
        ok: false,
        error: "INVALID_ID",
        message: "Missing or invalid id parameter",
      },
      { status: 400 },
    );
  }

  try {
    admit(req);
    return cachedJson(await titleDetails(type, id), 86400);
  } catch (err) {
    return tmdbError(err);
  }
}
