"use client";
import { SaveButton } from "@components/header";
import type Movie from "@models/movie";
import { useWatchlist } from "~/lib/use-watchlist";

export default function Watchlist({ movie }: { movie: Movie }) {
  const { saved, toggle, temporary } = useWatchlist();
  return (
    <div className="rounded-full bg-slate-950/70 backdrop-blur-md">
      <SaveButton saved={saved(movie)} toggle={() => toggle(movie)} />
      {temporary && (
        <p
          role="status"
          className="absolute top-full right-0 mt-1 w-60 rounded-lg bg-slate-950 p-2 text-xs"
        >
          Watchlist changes may only last until you reload this page.
        </p>
      )}
    </div>
  );
}
