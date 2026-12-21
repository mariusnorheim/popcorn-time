import { afterEach, expect, it, vi } from "vitest";
import { MovieDb } from "moviedb-promise";
import { GET } from "~/app/sitemap.xml/route";
import { generateMetadata } from "~/app/[type]/[id]/page";

vi.mock("~/env", () => ({ env: { TMDB_API_KEY: "fixture" } }));
afterEach(() => {
  vi.restoreAllMocks();
});

it("keeps the same numeric ID separate for movies and series in the sitemap and canonical tags", async () => {
  vi.spyOn(MovieDb.prototype, "trending").mockResolvedValue({
    results: [{ id: 42, media_type: "movie" }],
  });
  vi.spyOn(MovieDb.prototype, "movieInfo").mockResolvedValue({
    id: 42,
    title: "Film",
  });
  vi.spyOn(MovieDb.prototype, "tvInfo").mockResolvedValue({
    id: 42,
    name: "Show",
  });
  const xml = await (await GET()).text();
  for (const type of ["movie", "tv"]) {
    const metadata = await generateMetadata({
      params: Promise.resolve({ type, id: "42" }),
    });
    const url = `https://popcorntonight.com/${type}/42`;
    expect(xml).toContain(`<loc>${url}</loc>`);
    expect(metadata.alternates.canonical).toBe(url);
    expect(metadata.title).toContain(type === "tv" ? "Show" : "Film");
  }
});

it("does not cache a partial sitemap during a catalog outage", async () => {
  vi.spyOn(MovieDb.prototype, "trending")
    .mockResolvedValueOnce({ results: [{ id: 42, media_type: "movie" }] })
    .mockRejectedValueOnce(new Error("offline"));
  const response = await GET();
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
});
