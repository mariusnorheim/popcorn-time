import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import Home from "../app/page";
import { clearDetailsCache } from "../components/detail-modal";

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
        ...result,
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

it("keeps saved movies and series with the same numeric ID separate after reload", async () => {
  const { unmount } = render(<Home />);
  fireEvent.click(screen.getByText("Watchlist", { selector: ".save" }));
  fireEvent.click(screen.getByText("Series"));
  expect(screen.queryByText("Tonight’s pick")).toBeNull();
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
  fireEvent.click(screen.getByText("Watchlist", { selector: ".save" }));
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
  fireEvent.click(screen.getByText("Watchlist", { selector: ".save" }));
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
  fireEvent.click(screen.getByText("Watchlist", { selector: ".save" }));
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
