import type { MediaDetails } from "~/app/api/tmdb/details/route";
import type Movie from "@models/movie";

const detailsCache = new Map<string, MediaDetails>();

export function clearDetailsCache() {
  detailsCache.clear();
}

export function cachedDetails(type: Movie["type"], id: number) {
  return detailsCache.get(`${type}-${id}`);
}

export async function loadDetails(
  type: Movie["type"],
  id: number,
  signal: AbortSignal,
) {
  const cached = cachedDetails(type, id);
  if (cached) return cached;
  const response = await fetch(`/api/tmdb/details?type=${type}&id=${id}`, {
    signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || "Failed to load details");
  }
  const data: MediaDetails = await response.json();
  signal.throwIfAborted();
  detailsCache.set(`${type}-${id}`, data);
  return data;
}
