import { MovieDb } from "moviedb-promise";
import { env } from "~/env";
import { upstream } from "~/lib/tmdb-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = new MovieDb(env.TMDB_API_KEY);
  try {
    const lists = await Promise.all(
      (["movie", "tv"] as const).map(async (type) => {
        const { results } = await upstream(() =>
          db.trending({ media_type: type, time_window: "week" }),
        );
        const paths = results?.flatMap(({ id }) =>
          id && Number.isSafeInteger(id) && id > 0 ? [`${type}/${id}`] : [],
        );
        if (!paths?.length) throw new Error("Empty trending list");
        return paths;
      }),
    );
    const urls = [...new Set(["", ...lists.flat()])].map(
      (path) => `<url><loc>https://popcorntonight.com/${path}</loc></url>`,
    );
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`,
      {
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control":
            "public, s-maxage=21600, stale-while-revalidate=86400",
        },
      },
    );
  } catch {
    return new Response(null, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
