import { clearDetailsCache } from "~/lib/media-details";
import type { MovieResult, TvResult } from "moviedb-promise";
import { afterEach, expect, it, vi } from "vitest";
import {
  choosePick,
  createWeeklyLoader,
  loadDailyPick,
  localDay,
} from "~/lib/daily-pick";

const day = localDay(new Date(2026, 11, 19));
const movie: MovieResult = {
  media_type: "movie",
  id: 1,
  title: "Movie",
  release_date: "2019-08-18",
  overview: "A journey.",
  poster_path: "/poster.jpg",
  backdrop_path: "/scene.jpg",
  vote_average: 8,
  vote_count: 300,
};
const series: TvResult = {
  ...movie,
  media_type: "tv",
  name: "Series",
  first_air_date: "2019-08-18",
};
const signal = new AbortController().signal;
afterEach(() => {
  clearDetailsCache();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("uses local calendar dates, including across daylight saving boundaries", () => {
  expect(localDay(new Date(2026, 2, 29, 23, 59))).toBe(
    localDay(new Date(2026, 2, 29)),
  );
  expect(
    localDay(new Date(2026, 2, 30)) - localDay(new Date(2026, 2, 29)),
  ).toBe(1);
});

it("requires released, non-adult, well-rated titles with artwork and an overview", () => {
  const invalid = [
    { release_date: "2099-01-01" },
    { adult: true },
    { vote_average: 6.9 },
    { vote_count: 199 },
    { overview: " " },
    { backdrop_path: "" },
    { backdrop_path: "invalid" },
    { poster_path: "/invalid file" },
    { poster_path: "" },
    { title: "" },
  ].map((fields) => ({ ...movie, ...fields }));
  expect(choosePick("movie", [...invalid, series], day, [])).toBeUndefined();
});

it("weights rating and trending order before rotating through the top five", () => {
  const list = Array.from({ length: 7 }, (_, i) => ({
    ...movie,
    id: i + 1,
    vote_average: i === 6 ? 9 : 8,
  }));
  const picks = Array.from(
    { length: 5 },
    (_, i) => choosePick("movie", list, day + i, [])?.title.id,
  );
  expect(new Set(picks)).toEqual(new Set([1, 2, 3, 4, 7]));
});

it("pins a pick across reloads, excludes the last seven days, then reuses the oldest", async () => {
  const weekly = vi.fn(async () => ({
    results: Array.from({ length: 8 }, (_, i) => ({ ...movie, id: i + 1 })),
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ runtime: 99, genre: "Drama" })),
  );
  const ids = [];
  for (let i = 0; i < 9; i++) {
    const pick = await loadDailyPick("movie", day + i, weekly, signal);
    expect(pick?.length).toBe("1h 39m");
    ids.push(pick?.title.id);
    expect(await loadDailyPick("movie", day + i, weekly, signal)).toEqual(pick);
  }
  expect(weekly).toHaveBeenCalledTimes(9);
  expect(new Set(ids.slice(0, 8)).size).toBe(8);
  expect(ids[0]).toBe(ids[8]);
  const small = [movie, { ...movie, id: 2 }];
  expect(
    choosePick("movie", small, day, [
      { id: 1, day: day - 1 },
      { id: 2, day: day - 2 },
    ])?.title.id,
  ).toBe(2);
});

it("keeps separate movie and series histories and tolerates missing metadata", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockRejectedValueOnce(new Error())
      .mockResolvedValueOnce(Response.json({ number_of_seasons: 1 })),
  );
  const weekly = async () => ({ results: [movie, series] });
  const film = await loadDailyPick("movie", day, weekly, signal);
  const tv = await loadDailyPick("tv", day, weekly, signal);
  expect(film?.title.name).toBe("Movie");
  expect(film?.length).toBeUndefined();
  expect(tv?.title.name).toBe("Series");
  expect(tv?.length).toBe("1 season");
});

it("can still select a title if storage is unavailable", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error();
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error();
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 502 })),
  );
  const pick = await loadDailyPick(
    "movie",
    day,
    async () => ({ results: [movie] }),
    signal,
  );
  expect(pick?.title.id).toBe(1);
});

it("does not record a pick if the user navigates away before details arrive", async () => {
  const controller = new AbortController();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      controller.abort();
      return Response.json({ runtime: 100 });
    }),
  );
  await expect(
    loadDailyPick(
      "movie",
      day,
      async () => ({ results: [movie] }),
      controller.signal,
    ),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(localStorage.getItem("popcorn-time.picks.movie")).toBeNull();
});

it("retries incomplete details without changing the pinned title", async () => {
  const weekly = vi.fn(async () => ({ results: [movie] }));
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(Response.json({ runtime: 90 })),
  );
  expect(
    (await loadDailyPick("movie", day, weekly, signal))?.length,
  ).toBeUndefined();
  expect((await loadDailyPick("movie", day, weekly, signal))?.length).toBe(
    "1h 30m",
  );
  expect(weekly).toHaveBeenCalledTimes(1);
});

it("cancels a shared weekly request only after both consumers have left", async () => {
  const grid = new AbortController();
  const header = new AbortController();
  const loader = createWeeklyLoader();
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    await new Promise<void>((resolve) =>
      init.signal?.addEventListener("abort", () => resolve()),
    );
    throw new Error("aborted");
  });
  vi.stubGlobal("fetch", fetch);
  const promises = [loader("tv", grid.signal), loader("tv", header.signal)];
  await Promise.resolve();
  expect(fetch).toHaveBeenCalledTimes(1);
  const shared = fetch.mock.calls[0]![1].signal!;
  header.abort();
  expect(shared.aborted).toBe(false);
  grid.abort();
  expect(shared.aborted).toBe(true);
  await Promise.allSettled(promises);
});
