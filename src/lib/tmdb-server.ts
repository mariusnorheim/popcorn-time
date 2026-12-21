import { retrySeconds } from "./tmdb-client";

const clients = new Map<string, number[]>();
const outbound: number[] = [];
let resumeAt = 0;

class Limited extends Error {
  constructor(readonly seconds: number) {
    super("Too many requests");
  }
}

function charge(times: number[], limit: number, window: number) {
  const now = Date.now();
  while (times.length && times[0]! <= now - window) times.shift();
  if (times.length >= limit)
    throw new Limited(Math.ceil((times[0]! + window - now) / 1000));
  times.push(now);
}

export function admit(req: Request) {
  const ip = req.headers.get("x-real-ip") ?? "local";
  const times = clients.get(ip) ?? [];
  clients.delete(ip);
  if (clients.size >= 4096) clients.delete(clients.keys().next().value!);
  clients.set(ip, times);
  charge(times, 60, 60000);
}

export async function upstream<T>(load: () => Promise<T>): Promise<T> {
  const remaining = resumeAt - Date.now();
  if (remaining > 0) throw new Limited(Math.ceil(remaining / 1000));
  charge(outbound, 30, 1000);
  try {
    return await load();
  } catch (error) {
    const response = (
      error as {
        response?: { status: number; headers?: Record<string, string> };
      } | null
    )?.response;
    if (response?.status !== 429) throw error;
    const seconds = retrySeconds(response.headers?.["retry-after"] ?? null);
    resumeAt = Math.max(resumeAt, Date.now() + seconds * 1000);
    throw new Limited(Math.max(1, Math.ceil((resumeAt - Date.now()) / 1000)));
  }
}

export function cachedJson(data: unknown, seconds: number) {
  return Response.json(data, {
    headers: {
      "Cache-Control": seconds
        ? `public, max-age=${seconds}, s-maxage=${seconds}, stale-while-revalidate=60`
        : "no-store",
    },
  });
}

export function tmdbError(error: unknown) {
  const limited = error instanceof Limited;
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (limited) headers.set("Retry-After", String(error.seconds));
  return Response.json(
    {
      ok: false,
      error: limited ? "RATE_LIMITED" : "TMDB_REQUEST_FAILED",
      message: limited
        ? "Please try again later."
        : "The service is temporarily unavailable.",
    },
    { status: limited ? 429 : 502, headers },
  );
}

export function memoizeLookup<T>(ttl: number, capacity: number) {
  const cache = new Map<string, { expires: number; promise: Promise<T> }>();
  return (key: string, load: () => Promise<T>) => {
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) return hit.promise;
    cache.delete(key);
    if (cache.size >= capacity) cache.delete(cache.keys().next().value!);
    const promise = upstream(load);
    cache.set(key, { expires: Date.now() + ttl * 1000, promise });
    void promise.catch(() => {
      if (cache.get(key)?.promise === promise) cache.delete(key);
    });
    return promise;
  };
}

export function optionalFailure(error: unknown) {
  if (error instanceof Limited) throw error;
  return null;
}
