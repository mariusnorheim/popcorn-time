import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { titleDetails } from "~/lib/title-details";
import { Details } from "@components/detail-modal";
import Watchlist from "./watchlist";

export const revalidate = 86400;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ type: string; id: string }> };

const load = cache(async (type: string, id: string) => {
  if (
    (type !== "movie" && type !== "tv") ||
    !/^[1-9]\d*$/.test(id) ||
    !Number.isSafeInteger(Number(id))
  )
    notFound();
  try {
    return await titleDetails(type, Number(id));
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404)
      notFound();
    throw new Error("Title details unavailable");
  }
});

async function getTitle(params: Props["params"]) {
  const { type, id } = await params;
  const data = await load(type, id);
  const url = `https://popcorntonight.com/${type}/${id}`;
  const image = data.poster_path
    ? `https://image.tmdb.org/t/p/w500${data.poster_path}`
    : undefined;
  return { data, url, image };
}

export async function generateMetadata({ params }: Props) {
  const { data, url, image } = await getTitle(params);
  const title = `${data.title}${data.release_year ? " (" + data.release_year + ")" : ""} - ${data.media_type === "movie" ? "Movie" : "TV Series"} | Popcorn Tonight`;
  const description =
    data.overview ||
    `Explore the cast and details of ${data.title} on Popcorn Tonight.`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: "Popcorn Tonight",
      images: image ? [image] : [],
    },
  };
}

export default async function TitlePage({ params }: Props) {
  const { data, url, image } = await getTitle(params);
  const schema = {
    "@context": "https://schema.org",
    "@type": data.media_type === "movie" ? "Movie" : "TVSeries",
    name: data.title,
    url,
    image,
    description: data.overview || undefined,
    actor: data.cast.map(({ name }) => ({ "@type": "Person", name })),
    numberOfSeasons: data.number_of_seasons,
    numberOfEpisodes: data.number_of_episodes,
  };
  return (
    <main className="mx-auto max-w-4xl sm:py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
        }}
      />
      <article className="overflow-hidden bg-[#0e1723] sm:rounded-3xl">
        <div className="relative z-10 -mb-16 flex items-center justify-between gap-2 p-4 sm:px-9">
          <Link
            className="rounded-full bg-slate-950/70 px-3 py-2 text-sm font-bold sm:text-base tracking-tight backdrop-blur-md hover:text-[var(--ice)]"
            href="/"
          >
            ← Popcorn Tonight
          </Link>
          <Watchlist
            movie={{
              id: data.id,
              type: data.media_type,
              name: data.title,
              year: data.release_year,
              poster: data.poster_path,
              genre: data.genre,
              rating: data.vote_average,
            }}
          />
        </div>
        <Details data={data} standalone />
      </article>
      <footer className="px-5 py-5 text-center text-xs text-slate-400">
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </main>
  );
}
