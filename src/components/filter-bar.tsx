import { useRef, useEffect } from "react";

export type SortMode = "trending" | "popular" | "top_rated";
export type TimeWindow = "day" | "week";
export type Genre = { id: number; name: string };

type Props = {
  sort: SortMode;
  setSort: (sort: SortMode) => void;
  period: TimeWindow;
  setPeriod: (period: TimeWindow) => void;
  genres: Genre[];
  selected: number[];
  setSelected: (ids: number[]) => void;
};

function Chevron() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export default function FilterBar({
  sort,
  setSort,
  period,
  setPeriod,
  genres,
  selected,
  setSelected,
}: Props) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (
        menu.current &&
        event.target instanceof Node &&
        !menu.current.contains(event.target)
      )
        menu.current.open = false;
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  const label =
    selected.length > 1
      ? `${selected.length} genres`
      : (genres.find((g) => g.id === selected[0])?.name ?? "All genres");
  return (
    <div className="toolbar">
      <nav aria-label="Sort titles">
        <button
          aria-pressed={sort === "trending"}
          onClick={() => setSort("trending")}
        >
          Trending
        </button>
        <button
          aria-pressed={sort === "popular"}
          onClick={() => setSort("popular")}
        >
          Popular
        </button>
        <button
          aria-pressed={sort === "top_rated"}
          onClick={() => setSort("top_rated")}
        >
          Top rated
        </button>
      </nav>
      <div className="filters">
        {sort === "trending" && (
          <label className="period">
            <select
              aria-label="Time period"
              value={period}
              onChange={(e) =>
                setPeriod(e.target.value === "day" ? "day" : "week")
              }
            >
              <option value="week">This week</option>
              <option value="day">Today</option>
            </select>
            <Chevron />
          </label>
        )}
        {genres.length > 0 && (
          <details
            ref={menu}
            className="genres"
            onBlur={(e) => {
              if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
                e.currentTarget.open = false;
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.currentTarget.open = false;
                e.currentTarget.querySelector("summary")?.focus();
              }
            }}
          >
            <summary>
              {label}
              <Chevron />
            </summary>
            <div className="genre-menu">
              <button type="button" onClick={() => setSelected([])}>
                All genres
              </button>
              {genres.map((g) => (
                <label key={g.id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(g.id)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, g.id]
                          : selected.filter((id) => id !== g.id),
                      )
                    }
                  />
                  {g.name}
                </label>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
