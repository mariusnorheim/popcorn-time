export function retrySeconds(value: string | null) {
  if (value && /^\d+$/.test(value)) return Math.max(1, Number(value));
  const date = Date.parse(value ?? "");
  return Number.isFinite(date)
    ? Math.max(1, Math.ceil((date - Date.now()) / 1000))
    : 30;
}

export class Cooldown extends Error {
  constructor(readonly until: number) {
    super(
      `Please try again in ${Math.ceil((until - Date.now()) / 1000)} seconds.`,
    );
  }
}

let resumeAt = 0;

export async function fetchTmdb(url: string, options: RequestInit) {
  if (Date.now() < resumeAt) throw new Cooldown(resumeAt);
  const response = await fetch(url, options);
  if (response.status === 429) {
    resumeAt = Math.max(
      resumeAt,
      Date.now() + 1000 * retrySeconds(response.headers.get("Retry-After")),
    );
    throw new Cooldown(resumeAt);
  }
  return response;
}
