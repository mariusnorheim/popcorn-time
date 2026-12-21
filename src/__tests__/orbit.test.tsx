import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import Home from "../app/page";
import { clearDetailsCache } from "~/lib/media-details";

const fetchMock = vi.fn();
const result = { id: 157336, title: "Interstellar", genre_ids: [1] };

beforeEach(() => {
  localStorage.clear();
  clearDetailsCache();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes("/genres"))
      return Response.json({ genres: [{ id: 1, name: "Sci-Fi" }] });
    if (url.includes("/details"))
      return Response.json({
        ...(url.includes("type=tv&id=60574")
          ? { id: 60574, title: "Peaky Blinders", media_type: "tv" }
          : result),
        cast: [],
        vote_average: 8.5,
        vote_count: 10,
      });
    const items = url.includes("type=tv")
      ? [{ id: result.id, name: "Twin Peaks" }]
      : [result, { id: 42, title: "Past Lives", genre_ids: [2] }];
    return Response.json({ results: items, total_pages: 1 });
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

it("offers the right genres immediately, even if TMDB fails", async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 502 }));
  render(<Home />);
  const menu = screen.getByText("All genres", { selector: "summary" });
  fireEvent.click(menu);
  expect(screen.getByRole("checkbox", { name: "Action" })).toBeInTheDocument();
  await screen.findByText("Past Lives");
  expect(menu).toBeInTheDocument();
  fireEvent.click(screen.getByText("Series"));
  expect(screen.getByText("Action & Adventure")).toBeInTheDocument();
  await screen.findByText("Twin Peaks");
});

it("reuses refreshed genres when returning to a section", async () => {
  render(<Home />);
  await screen.findByText("Past Lives");
  fireEvent.click(screen.getByText("Series"));
  await screen.findByText("Twin Peaks");
  fireEvent.click(screen.getByText("Movies"));
  await screen.findByText("Past Lives");
  expect(
    fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("/genres?type=movie"),
    ),
  ).toHaveLength(1);
});

it("keeps saved movies and series with the same numeric ID separate after reload", async () => {
  const { unmount } = render(<Home />);
  fireEvent.click(await screen.findByText("Watchlist", { selector: ".save" }));
  fireEvent.click(screen.getByText("Series"));
  fireEvent.click(await screen.findByText("Twin Peaks"));
  await screen.findByText("Overview");
  fireEvent.click(within(screen.getByRole("dialog")).getByText("Watchlist"));
  unmount();
  render(<Home />);
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "Library" })).getByText(
      "Watchlist",
    ),
  );
  expect(screen.getAllByRole("article")).toHaveLength(2);
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "peaks" },
  });
  expect(screen.getByText("Twin Peaks")).toBeInTheDocument();
  expect(screen.getAllByRole("article")).toHaveLength(1);
});

it("opens and saves the featured series independently of the movie", async () => {
  render(<Home />);
  fireEvent.click(screen.getByText("Series"));
  expect(await screen.findByText("6 seasons")).toBeInTheDocument();
  fireEvent.click(await screen.findByText("Watchlist", { selector: ".save" }));
  fireEvent.click(screen.getByText("View details"));
  const dialog = await screen.findByRole("dialog", { name: "Peaky Blinders" });
  expect(within(dialog).getByText("Saved")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("Close modal"));
  fireEvent.click(screen.getByText("Movies"));
  expect(await screen.findByText("2h 49m")).toBeInTheDocument();
  expect(screen.queryByText("Saved")).toBeNull();
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "Library" })).getByText(
      "Watchlist",
    ),
  );
  expect(
    within(screen.getByRole("article")).getByText("Peaky Blinders"),
  ).toBeInTheDocument();
  expect(screen.queryByText("Tonight’s pick")).toBeNull();
});

it("hides the featured series during search and genre filtering", async () => {
  render(<Home />);
  fireEvent.click(screen.getByText("Series"));
  await screen.findByText("Twin Peaks");
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "Twin" } });
  expect(screen.queryByText("Tonight’s pick")).toBeNull();
  fireEvent.change(search, { target: { value: "" } });
  expect(screen.getByText("Tonight’s pick")).toBeInTheDocument();
  fireEvent.click(screen.getByText("All genres", { selector: "summary" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Sci-Fi" }));
  expect(screen.queryByText("Tonight’s pick")).toBeNull();
});

it("filters trending titles locally and offers manual paging for sparse matches", async () => {
  fetchMock
    .mockResolvedValueOnce(
      Response.json({ genres: [{ id: 1, name: "Sci-Fi" }] }),
    )
    .mockResolvedValueOnce(
      Response.json({
        results: [result, { id: 42, title: "Past Lives" }],
        total_pages: 2,
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        results: [result, { ...result, id: 10, title: "Arrival" }],
        total_pages: 2,
      }),
    );
  render(<Home />);
  await screen.findByText("Past Lives");
  fireEvent.click(screen.getByText("All genres", { selector: "summary" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Sci-Fi" }));
  expect(screen.queryByText("Past Lives")).toBeNull();
  fireEvent.click(screen.getByText("Load more"));
  await screen.findByText("Arrival");
  expect(screen.getAllByRole("article")).toHaveLength(2);
});

it("retries the first page after a failed request", async () => {
  fetchMock
    .mockResolvedValueOnce(Response.json({ genres: [] }))
    .mockResolvedValueOnce(new Response(null, { status: 502 }));
  render(<Home />);
  fireEvent.click(await screen.findByText("Retry"));
  await screen.findByText("Past Lives");
  expect(fetchMock.mock.calls[2]?.[0]).toBe(fetchMock.mock.calls[1]?.[0]);
});

it("preserves unreadable watchlist data when saving another title", async () => {
  const key = "popcorn-time.watchlist";
  const stored = "invalid JSON";
  localStorage.setItem(key, stored);
  render(<Home />);
  await screen.findByText("Past Lives");
  fireEvent.click(await screen.findByText("Watchlist", { selector: ".save" }));
  expect(screen.getByText("Saved")).toBeInTheDocument();
  expect(localStorage.getItem(key)).toBe(stored);
});

it("loads valid titles and preserves unfamiliar entries on save", async () => {
  const key = "popcorn-time.watchlist";
  const old = { id: 42, title: "An earlier format" };
  const valid = { id: 12, type: "tv", name: "Taboo", year: 2017, poster: null };
  localStorage.setItem(key, JSON.stringify([old, valid]));
  render(<Home />);
  await screen.findByText("Past Lives");
  fireEvent.click(await screen.findByText("Watchlist", { selector: ".save" }));
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "Library" })).getByText(
      "Watchlist",
    ),
  );
  expect(screen.getAllByRole("article")).toHaveLength(2);
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual([
    expect.objectContaining({ name: "Interstellar" }),
    valid,
    old,
  ]);
});

it("returns focus to the library after the opening card is removed", async () => {
  render(<Home />);
  fireEvent.click(await screen.findByText("Watchlist", { selector: ".save" }));
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "Library" })).getByText(
      "Watchlist",
    ),
  );
  const card = within(screen.getByRole("article")).getByRole("button");
  card.focus();
  fireEvent.click(card);
  await screen.findByText("Overview");
  fireEvent.click(screen.getByText("Saved"));
  fireEvent.click(screen.getByLabelText("Close modal"));
  expect(screen.queryByRole("article")).toBeNull();
  expect(screen.getByRole("heading", { name: "Watchlist" })).toHaveFocus();
});

it("offers a broader search only when results are exhausted", async () => {
  fetchMock
    .mockResolvedValueOnce(
      Response.json({ genres: [{ id: 1, name: "Sci-Fi" }] }),
    )
    .mockResolvedValueOnce(
      Response.json({
        results: [{ id: 42, title: "Past Lives" }],
        total_pages: 2,
      }),
    )
    .mockResolvedValueOnce(Response.json({ results: [], total_pages: 2 }));
  render(<Home />);
  await screen.findByText("Past Lives");
  fireEvent.click(screen.getByText("All genres", { selector: "summary" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Sci-Fi" }));
  expect(screen.getByRole("status")).toHaveTextContent(
    "No matches in the titles loaded so far.",
  );
  fireEvent.click(screen.getByText("Load more"));
  expect(
    await screen.findByText(/No matches found. Try a broader search/),
  ).toBeInTheDocument();
  expect(screen.queryByText("Load more")).toBeNull();
});

it("shares weekly trends with the grid and refreshes a live pick at local midnight", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 19, 23, 59, 59));
  try {
    const results = [1, 2].map((id) => ({
      id,
      media_type: "movie",
      title: "Pick " + id,
      poster_path: "/poster.jpg",
      backdrop_path: "/scene.jpg",
      release_date: "2000-01-01",
      vote_average: 8,
      vote_count: 200,
      overview: "A story.",
    }));
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("/genres")) return Response.json({ genres: [] });
      if (url.includes("/details"))
        return Response.json({ runtime: 120, genre: "Drama" });
      return Response.json({ results, total_pages: 1 });
    });
    await act(async () => {
      render(<Home />);
    });
    const banner = within(screen.getByRole("banner"));
    const title = banner.getByRole("heading").textContent;
    expect(title).toMatch(/^Pick [12]$/);
    expect(banner.getByText("2h")).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(([url]) => url.includes("sort=trending")),
    ).toHaveLength(1);
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(banner.getByRole("heading").textContent).not.toBe(title);
    fireEvent.click(banner.getByText("Watchlist", { selector: ".save" }));
    const [saved] = JSON.parse(localStorage.getItem("popcorn-time.watchlist")!);
    expect(saved.name).toBe(banner.getByRole("heading").textContent);
  } finally {
    vi.useRealTimers();
  }
});

it("renders the backdrop and loads the first six posters before details arrive", async () => {
  let finishDetails!: (response: Response) => void;
  const details = new Promise<Response>((resolve) => {
    finishDetails = resolve;
  });
  const results = Array.from({ length: 7 }, (_, i) => ({
    id: i + 1,
    media_type: "movie",
    title: "Pick " + i,
    poster_path: "/poster.jpg",
    backdrop_path: "/scene.jpg",
    release_date: "2000-01-01",
    vote_average: 8,
    vote_count: 200,
    overview: "A story.",
  }));
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes("/genres")) return Response.json({ genres: [] });
    if (url.includes("/details")) return details;
    return Response.json({ results, total_pages: 1 });
  });

  const { container } = render(<Home />);
  await screen.findByRole("heading", { name: /^Pick / });
  const backdrop = container.querySelector(".daily-art img");
  expect(backdrop).toHaveAttribute(
    "src",
    expect.stringContaining("/scene.jpg"),
  );
  const posters = container.querySelectorAll(".posters img");
  expect(posters[5]).toHaveAttribute("loading", "eager");
  expect(posters[6]).toHaveAttribute("loading", "lazy");

  const save = screen.getByText("Watchlist", { selector: ".save" });
  expect(save).toBeDisabled();
  finishDetails(Response.json({ runtime: 120, genre: "Drama" }));
  await screen.findByText("2h");
  expect(save).toBeEnabled();
  expect(container.querySelector(".daily-art img")).toBe(backdrop);
});
