import { MovieDb, type PersonResult } from "moviedb-promise";
import { describe, it, expect, vi } from "vitest";
import { searchTitles } from "../lib/actor-search";

const hardy: PersonResult = {
  media_type: "person",
  id: 2524,
  name: "Tom Hardy",
  known_for_department: "Acting",
  known_for: [{ id: 2, media_type: "movie", title: "Mad Max: Fury Road" }],
};

function mockDb(people: PersonResult[] = [hardy]) {
  const db = new MovieDb("unused");
  vi.spyOn(db, "searchMovie").mockResolvedValue({
    results: [{ id: 90, title: "Tom Hardy on set", media_type: "movie" }],
    total_pages: 1,
    total_results: 1,
  });
  vi.spyOn(db, "searchTv").mockResolvedValue({ results: [] });
  vi.spyOn(db, "searchPerson").mockResolvedValue({ results: people });
  vi.spyOn(db, "personMovieCredits").mockResolvedValue({
    cast: [
      {
        id: 1,
        title: "Spider-Man",
        character: "Eddie (uncredited)",
        vote_count: 10000,
      },
      { id: 2, title: "Mad Max: Fury Road", vote_count: 500 },
      { id: 3, title: "Warrior", vote_count: 1000 },
      { id: 2, title: "Mad Max: Fury Road", vote_count: 500 },
      { id: 4, adult: true, title: "Excluded" },
    ],
  });
  vi.spyOn(db, "personTvCredits").mockResolvedValue({
    cast: [
      {
        id: 5,
        name: "Talk show",
        character: "Self",
        episode_count: 8,
        vote_count: 5000,
      },
      { id: 6, name: "Peaky Blinders", episode_count: 13, vote_count: 1000 },
      { id: 7, name: "Guest appearance", episode_count: 1, vote_count: 2000 },
    ],
  });
  return db;
}

describe("title and actor relevance", () => {
  it("uses the matching actor even if a different person is first, then prioritizes known roles over cameos", async () => {
    const db = mockDb([{ ...hardy, id: 9, name: "Thomas Hardy" }, hardy]);
    const data = await searchTitles(db, "movie", " TOM   Hárdy ", 1);
    expect(db.personMovieCredits).toHaveBeenCalledWith(hardy.id);
    expect(data?.results?.map((m) => m.id)).toEqual([2, 3, 1, 90]);
  });
  it("uses actual TV credits with recurring acting roles before guest and self appearances", async () => {
    const db = mockDb();
    const data = await searchTitles(db, "tv", "Tom Hardy", 1);
    expect(db.personTvCredits).toHaveBeenCalledWith(hardy.id);
    expect(data?.results?.map((m) => m.id)).toEqual([6, 7, 5]);
  });
  it("keeps an exact title ahead of a matching person", async () => {
    const db = mockDb([{ ...hardy, name: "Tom Hardy on set" }]);
    const data = await searchTitles(db, "movie", "Tom Hardy on set", 1);
    expect(data?.results?.[0]?.id).toBe(90);
  });
  it("does not append an unrelated person's credits to a title search", async () => {
    const db = mockDb();
    vi.mocked(db.searchMovie).mockResolvedValue({
      results: [{ media_type: "movie", id: 42, title: "Avatar" }],
    });
    const data = await searchTitles(db, "movie", "Avatar", 1);
    expect(data?.results?.map((m) => m.id)).toEqual([42]);
    expect(db.personMovieCredits).not.toHaveBeenCalled();
  });
  it("keeps title results available if credits fail", async () => {
    const db = mockDb();
    vi.mocked(db.personMovieCredits).mockRejectedValue(new Error("offline"));
    expect(
      (await searchTitles(db, "movie", "Tom Hardy", 1))?.results?.map(
        (m) => m.id,
      ),
    ).toEqual([90]);
  });
  it("allows a unique partial name but avoids guessing between actors", async () => {
    const db = mockDb();
    await searchTitles(db, "movie", "Tom Har", 1);
    expect(db.personMovieCredits).toHaveBeenCalledOnce();
    const ambiguous = mockDb([hardy, { ...hardy, id: 10, name: "Tom Hanks" }]);
    await searchTitles(ambiguous, "movie", "Tom Ha", 1);
    expect(ambiguous.personMovieCredits).not.toHaveBeenCalled();
  });
  it("paginates the full filmography even without a second title page", async () => {
    const db = mockDb();
    vi.mocked(db.personMovieCredits).mockResolvedValue({
      cast: Array.from({ length: 21 }, (_, i) => ({
        id: 100 + i,
        title: "Film " + i,
      })),
    });
    vi.mocked(db.searchMovie).mockResolvedValue({
      results: [],
      total_pages: 0,
    });
    const data = await searchTitles(db, "movie", "Tom Hardy", 2);
    expect(data?.total_pages).toBe(2);
    expect(data?.results?.map((m) => m.id)).toEqual([120]);
  });
});
