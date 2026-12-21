import { memoizeLookup, upstream, optionalFailure } from "./tmdb-server";
import type { MovieDb, PersonResult } from "moviedb-promise";
import type { MediaItem } from "./search-filter";

type Credit = MediaItem & {
  id?: number;
  adult?: boolean;
  character?: string;
  episode_count?: number;
  popularity?: number;
  vote_count?: number;
  order?: number;
};

function normalize(value?: string | null) {
  return (value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function exactTitle(item: MediaItem, query: string) {
  return [item.title, item.original_title, item.name, item.original_name].some(
    (title) => normalize(title) === query,
  );
}

function matchingActor(
  people: PersonResult[],
  query: string,
  hasExactTitle: boolean,
) {
  if (!query) return;
  const candidates = people.filter(
    (person) =>
      person.id &&
      !person.adult &&
      (!person.known_for_department ||
        person.known_for_department === "Acting"),
  );
  const exact = candidates.find((person) =>
    [person.name, person.original_name].some(
      (name) => normalize(name) === query,
    ),
  );
  if (exact || hasExactTitle) return exact;
  // Only expand a partial name when it identifies one actor.
  const words = query.split(" ");
  if (words.length < 2 || (words.at(-1)?.length ?? 0) < 2) return;
  const matches = candidates.filter((person) =>
    normalize(person.name).startsWith(query),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

function unique(items: Credit[]) {
  const seen = new Set<number>();
  return items.filter((item) => {
    if (!item.id || item.adult || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function rankCredits(
  credits: Credit[],
  actor: PersonResult,
  type: "movie" | "tv",
) {
  const known = new Set(
    actor.known_for
      ?.filter((item) => item.media_type === type)
      .map((item) => item.id),
  );
  function tier(item: Credit) {
    if (
      /\b(self|himself|herself|themselves|cameo|uncredited|archive footage)\b/i.test(
        item.character ?? "",
      )
    )
      return 3;
    if (known.has(item.id) || (item.order != null && item.order < 3)) return 0;
    if (type === "tv" && (item.episode_count ?? 0) <= 1) return 2;
    return 1;
  }
  return unique(
    [...credits].sort(
      (a, b) =>
        tier(a) - tier(b) ||
        (b.vote_count ?? 0) - (a.vote_count ?? 0) ||
        (b.popularity ?? 0) - (a.popularity ?? 0),
    ),
  );
}

export function createActorLookups() {
  return {
    people: memoizeLookup<Awaited<ReturnType<MovieDb["searchPerson"]>>>(
      300,
      128,
    ),
    credits: memoizeLookup<
      Awaited<ReturnType<MovieDb["personMovieCredits" | "personTvCredits"]>>
    >(86400, 64),
  };
}

export async function searchTitles(
  db: MovieDb,
  type: "movie" | "tv",
  q: string,
  page: number,
  castId?: number,
  onPartial = () => {},
  cache = createActorLookups(),
) {
  function fallback(error: unknown) {
    onPartial();
    return optionalFailure(error);
  }
  const [titles, people] = await Promise.all([
    castId
      ? null
      : type === "movie"
        ? upstream(() =>
            db.searchMovie({ query: q, page, include_adult: false }),
          )
        : upstream(() => db.searchTv({ query: q, page })),
    castId
      ? null
      : cache
          .people(q, () =>
            db.searchPerson({ query: q, page: 1, include_adult: false }),
          )
          .catch(fallback),
  ]);
  const query = normalize(q);
  const results: Credit[] = titles?.results ?? [];
  const exact = results.filter((item) => exactTitle(item, query));
  const actor = castId
    ? { id: castId, media_type: "person" as const }
    : matchingActor(people?.results ?? [], query, exact.length > 0);
  if (!actor?.id) return titles;

  const id = actor.id;
  const response = await cache
    .credits(`${type}:${id}`, () =>
      type === "movie" ? db.personMovieCredits(id) : db.personTvCredits(id),
    )
    .catch((error: unknown) => {
      if (castId) throw error;
      return fallback(error);
    });
  if (!response?.cast?.length && titles) return titles;
  const credits = rankCredits(response?.cast ?? [], actor, type);
  const start = (page - 1) * 20;
  const slice = credits.slice(start, start + 20);
  const castIds = new Set(credits.map((item) => item.id));
  const otherTitles = results.filter((item) => !castIds.has(item.id));
  const combined = unique([...exact, ...slice, ...otherTitles]);
  return {
    page,
    results: combined,
    total_pages: Math.max(
      titles?.total_pages ?? 0,
      Math.ceil(credits.length / 20),
    ),
    total_results:
      (titles?.total_results ?? 0) +
      credits.length -
      (results.length - otherTitles.length),
  };
}
