import { admit, tmdbError } from "~/lib/tmdb-server";

export function proxy(request: Request) {
  try {
    admit(request);
  } catch (error) {
    return tmdbError(error);
  }
}

export const config = {
  matcher: ["/movie/:id", "/tv/:id", "/sitemap.xml"],
};
