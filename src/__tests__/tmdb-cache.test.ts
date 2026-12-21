import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MovieDb } from "moviedb-promise";
import { GET } from "~/app/api/tmdb/route";
import { GET as details } from "~/app/api/tmdb/details/route";
import { GET as genres } from "~/app/api/tmdb/genres/route";
import { admit, tmdbError, upstream } from "~/lib/tmdb-server";
import { fetchTmdb, retrySeconds } from "~/lib/tmdb-client";
import { loadDetails, cachedDetails } from "~/lib/media-details";

vi.mock("~/env", () => ({ env: { TMDB_API_KEY: "fixture" } }));
const db = MovieDb.prototype;
const req = (params: string, ip = "test") =>
  new Request("https://example.org/api/tmdb?" + params, {
    headers: { "x-real-ip": ip },
  });
let now = Date.now();
beforeEach(() => {
  vi.useFakeTimers();
  now += 100000000;
  vi.setSystemTime(now);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("caches each public catalog for its specified lifetime", async () => {
  vi.spyOn(db, "trending").mockResolvedValue({ results: [] });
  vi.spyOn(db, "discoverMovie").mockResolvedValue({ results: [] });
  vi.spyOn(db, "genreMovieList").mockResolvedValue({ genres: [] });
  vi.spyOn(db, "movieInfo").mockResolvedValue({ id: 42 });
  for (const [route, params, ttl] of [
    [GET, "sort=trending", 900],
    [GET, "sort=popular", 3600],
    [GET, "sort=top_rated", 21600],
    [genres, "", 86400],
    [details, "id=42", 86400],
  ] as const) {
    const res = await route(req(params));
    expect(res.headers.get("cache-control")).toBe(
      `public, max-age=${ttl}, s-maxage=${ttl}, stale-while-revalidate=60`,
    );
  }
});
it("shares people and raw credits across pages, expires them independently and retries incomplete searches", async () => {
  vi.spyOn(db, "searchMovie").mockResolvedValue({ results: [] });
  const people = vi.spyOn(db, "searchPerson").mockResolvedValue({
    results: [
      {
        id: 23,
        name: "Tom Hardy",
        known_for_department: "Acting",
        media_type: "person",
      },
    ],
  });
  const credits = vi
    .spyOn(db, "personMovieCredits")
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ cast: [{ id: 123 }] });
  const search = (page: number) => GET(req("q=Tom+Hardy&page=" + page));
  expect((await search(1)).headers.get("Cache-Control")).toBe("no-store");
  const [a, b] = await Promise.all([search(1), search(2)]);
  expect(a.headers.get("cache-control")).toContain("s-maxage=300,");
  expect(b.status).toBe(200);
  expect(people).toHaveBeenCalledTimes(1);
  expect(credits).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(301000);
  await search(3);
  expect(people).toHaveBeenCalledTimes(2);
  expect(credits).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(86400000);
  await search(4);
  expect(credits).toHaveBeenCalledTimes(3);
});
it("isolates client windows and charges actual outbound calls", async () => {
  for (let i = 0; i < 60; i++) admit(req("", "one"));
  expect(() => admit(req("", "one"))).toThrow();
  admit(req("", "two"));
  const load = vi.fn(async () => 1);
  await Promise.all(Array.from({ length: 30 }, () => upstream(load)));
  await expect(upstream(load)).rejects.toThrow();
  expect(load).toHaveBeenCalledTimes(30);
  vi.advanceTimersByTime(60000);
  admit(req("", "one"));
  await upstream(load);
});
it("propagates optional lookup throttling and suppresses further calls until Retry-After", async () => {
  const title = vi.spyOn(db, "searchMovie").mockResolvedValue({ results: [] });
  vi.spyOn(db, "searchPerson").mockRejectedValue({
    response: { status: 429, headers: { "retry-after": "12" } },
  });
  const res = await GET(req("q=Example"));
  expect(res.status).toBe(429);
  expect(res.headers.get("Retry-After")).toBe("12");
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect((await GET(req("q=Another"))).status).toBe(429);
  expect(title).toHaveBeenCalledOnce();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(res)
    .mockResolvedValue(Response.json({ id: 47 }));
  vi.stubGlobal("fetch", fetch);
  await expect(fetchTmdb("/api/tmdb", {})).rejects.toThrow();
  await expect(
    loadDetails("movie", 47, new AbortController().signal),
  ).rejects.toThrow();
  expect(fetch).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(12000);
  await loadDetails("movie", 47, new AbortController().signal);
  expect(cachedDetails("movie", 47)).toBeDefined();
  vi.advanceTimersByTime(86400000);
  expect(cachedDetails("movie", 47)).toBeUndefined();
  expect(retrySeconds(new Date(Date.now() + 60000).toUTCString())).toBe(60);
  expect(tmdbError(new Error()).headers.get("Cache-Control")).toBe("no-store");
});

it("retains the longer cooldown when concurrent responses disagree", async () => {
  const fail = (seconds: string) =>
    upstream(async () => {
      throw { response: { status: 429, headers: { "retry-after": seconds } } };
    }).catch(tmdbError);
  const [, short] = await Promise.all([fail("60"), fail("1")]);
  expect(short.headers.get("Retry-After")).toBe("60");
});
