import { fetchTmdb } from "./tmdb-client";
import type { MediaDetails } from "~/app/api/tmdb/details/route";
import type Movie from "@models/movie";

const detailsCache = new Map<string, { data: MediaDetails; expires: number }>();

export function clearDetailsCache() {
  detailsCache.clear();
}

export function cachedDetails(type: Movie["type"], id: number) {
  const key = `${type}-${id}`;
  const hit = detailsCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.data;
  detailsCache.delete(key);
}

export async function loadDetails(
  type: Movie["type"],
  id: number,
  signal: AbortSignal,
) {
  const cached = cachedDetails(type, id);
  if (cached) return cached;
  const response = await fetchTmdb(`/api/tmdb/details?type=${type}&id=${id}`, {
    signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || "Failed to load details");
  }
  const data: MediaDetails = await response.json();
  signal.throwIfAborted();
  if (detailsCache.size >= 64)
    detailsCache.delete(detailsCache.keys().next().value!);
  const age = Number(response.headers?.get("age") ?? 0);
  detailsCache.set(`${type}-${id}`, {
    data,
    expires: Date.now() + (86400 - age) * 1000,
  });
  return data;
}
