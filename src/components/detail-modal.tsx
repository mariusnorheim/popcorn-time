"use client";

import Image from "next/image";
import React, { useEffect, useRef, useCallback, useState } from "react";
import type { MediaDetails } from "~/app/api/tmdb/details/route";
import { formatReleaseInfo } from "~/lib/format-year";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  mediaType: "movie" | "tv";
  mediaId: number | null;
  action?: React.ReactNode;
};

type FetchState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; data: MediaDetails };

// Simple in-memory cache for fetched details
const detailsCache = new Map<string, MediaDetails>();

function getCacheKey(type: "movie" | "tv", id: number): string {
  return `${type}-${id}`;
}

// Export for testing purposes
export function clearDetailsCache(): void {
  detailsCache.clear();
}

export default function DetailModal({ isOpen, mediaId, ...props }: Props) {
  if (!isOpen || mediaId === null) return null;
  return (
    <OpenDialog
      key={getCacheKey(props.mediaType, mediaId)}
      mediaId={mediaId}
      {...props}
    />
  );
}

function OpenDialog({
  onClose,
  mediaType,
  mediaId,
  action,
}: Omit<Props, "isOpen" | "mediaId"> & { mediaId: number }) {
  const cacheKey = getCacheKey(mediaType, mediaId);
  const [fetchState, setFetchState] = useState<FetchState>(() => {
    const cached = detailsCache.get(cacheKey);
    return cached ? { status: "success", data: cached } : { status: "loading" };
  });
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (fetchState.status !== "loading") return;
    const controller = new AbortController();

    fetch(`/api/tmdb/details?type=${mediaType}&id=${mediaId}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message || `Failed to load details`);
        }
        return res.json() as Promise<MediaDetails>;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        detailsCache.set(cacheKey, data);
        setFetchState({ status: "success", data });
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setFetchState({
          status: "error",
          message:
            err instanceof Error ? err.message : "Failed to load details",
        });
      });

    return () => controller.abort();
  }, [cacheKey, fetchState.status, mediaId, mediaType]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      else document.querySelector<HTMLElement>("main h1")?.focus();
    };
  }, []);

  // Close on ESC (native dialog handles this, but we need to sync state)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };

    dialog.addEventListener("cancel", handleCancel);
    return () => dialog.removeEventListener("cancel", handleCancel);
  }, [onClose]);

  // Close on backdrop click
  const handleBackdropClick = useCallback(
    (e: React.MouseEvent<HTMLDialogElement>) => {
      if (e.target === dialogRef.current) {
        onClose();
      }
    },
    [onClose],
  );

  // Close on ESC key
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    },
    [onClose],
  );

  const details = fetchState.status === "success" ? fetchState.data : null;

  return (
    <dialog
      ref={dialogRef}
      className="m-0 h-dvh max-h-dvh w-full max-w-full overflow-hidden bg-[#0e1723] p-0 text-slate-50 shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm md:m-auto md:h-fit md:max-h-[90dvh] md:max-w-[min(52rem,94vw)] md:rounded-3xl"
      onClick={handleBackdropClick}
      onKeyDown={handleKeyDown}
      aria-labelledby="modal-title"
    >
      <div className="relative h-dvh max-h-[inherit] overflow-y-auto overscroll-contain md:h-auto">
        <div className="sticky top-0 z-10 -mb-14 flex gap-2 px-4 pt-4 sm:-mb-15 sm:justify-end sm:px-5 sm:pt-5">
          {action}
          <button
            type="button"
            onClick={onClose}
            className="ml-auto grid size-10 place-items-center rounded-full border border-white/20 bg-slate-950/65 backdrop-blur-md hover:bg-slate-950/90 sm:ml-0"
            aria-label="Close modal"
          >
            <svg
              className="size-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {details ? (
          <Details data={details} />
        ) : (
          <div className="px-6 pt-20 pb-12 text-center">
            <h2 id="modal-title" className="sr-only">
              {mediaType === "movie" ? "Movie Details" : "TV Show Details"}
            </h2>
            {fetchState.status === "error" ? (
              <div className="text-red-100">
                <div className="font-semibold">Couldn&apos;t load details</div>
                <div className="mt-1 text-sm">{fetchState.message}</div>
              </div>
            ) : (
              <div className="text-slate-400">Loading details…</div>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}

function Details({ data }: { data: MediaDetails }) {
  const [backdrop, setBackdrop] = useState(data.backdrop_path);
  const [poster, setPoster] = useState(data.poster_path);

  return (
    <div className="relative isolate space-y-6 overflow-hidden px-5 pb-8 wrap-anywhere sm:px-9">
      <div className="detail-art" aria-hidden="true">
        {backdrop ? (
          <Image
            fill
            unoptimized
            loading="eager"
            src={`https://image.tmdb.org/t/p/w1280${backdrop}`}
            alt=""
            className="object-cover object-[55%_35%]"
            onError={() => setBackdrop(null)}
          />
        ) : poster ? (
          <Image
            fill
            unoptimized
            src={`https://image.tmdb.org/t/p/w300${poster}`}
            alt=""
            className="scale-110 object-cover opacity-30 blur-2xl"
            onError={() => setPoster(null)}
          />
        ) : null}
      </div>

      <div
        className={`flex items-end gap-4 sm:gap-6 ${backdrop ? "pt-[clamp(5rem,30dvh,11rem)] sm:pt-[clamp(5rem,30dvh,13rem)]" : "pt-24"}`}
      >
        {poster && (
          <Image
            unoptimized
            width={112}
            height={168}
            src={`https://image.tmdb.org/t/p/w300${poster}`}
            alt={data.title}
            className="aspect-2/3 h-auto w-20 shrink-0 rounded-lg object-cover shadow-xl ring-1 ring-white/15 sm:w-28"
            onError={() => setPoster(null)}
          />
        )}
        <div className="min-w-0 space-y-2 pb-1 sm:space-y-3">
          <h2
            id="modal-title"
            className="text-[1.75rem] leading-[1.08] font-semibold tracking-[-0.045em] text-balance drop-shadow-md sm:text-5xl"
          >
            {data.title}
          </h2>
          {data.original_title && data.original_title !== data.title && (
            <p className="text-sm text-slate-300">{data.original_title}</p>
          )}
          <p className="text-sm text-slate-200 sm:text-base">
            {formatReleaseInfo(
              data.release_year,
              data.media_type,
              data.number_of_seasons,
              data.number_of_episodes,
            )}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 text-sm">
            <span className="font-bold text-amber-300">
              ★ {data.vote_average.toFixed(1)}
            </span>
            <span className="text-slate-300">
              ({data.vote_count.toLocaleString()} votes)
            </span>
          </div>
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-lg font-semibold tracking-tight">Overview</h3>
        <p className="leading-relaxed text-pretty text-slate-300">
          {data.overview || "No overview available."}
        </p>
      </div>

      {data.cast.length > 0 && (
        <div>
          <h3 className="mb-3 text-lg font-semibold tracking-tight">Cast</h3>
          <div className="grid gap-4 min-[360px]:grid-cols-2 sm:grid-cols-3">
            {data.cast.map((member) => (
              <div key={member.id} className="flex items-center gap-2 sm:gap-3">
                {member.profile_path ? (
                  <Image
                    unoptimized
                    width={40}
                    height={40}
                    src={`https://image.tmdb.org/t/p/w92${member.profile_path}`}
                    alt={member.name}
                    className="size-10 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="grid size-10 shrink-0 place-items-center rounded-full bg-slate-700 text-xs text-slate-400">
                    ?
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm leading-tight font-semibold text-slate-100">
                    {member.name}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-400">
                    {member.character}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
