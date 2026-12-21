import Image from "next/image";
import type Movie from "@models/movie";

export function Rating({ value }: { value?: number }) {
  if (!value) return null;
  return (
    <span className="rating">
      <span aria-hidden="true">★</span>
      {value.toFixed(1)}
    </span>
  );
}

export default function Card({
  movie,
  imageUrl,
  eager,
  onClick,
}: {
  movie: Movie;
  imageUrl?: string;
  eager: boolean;
  onClick: () => void;
}) {
  const info = [
    movie.year,
    movie.genre ?? (movie.type === "tv" ? "Series" : "Movie"),
  ].filter(Boolean);
  return (
    <article>
      <a
        className="poster-card"
        href={`/${movie.type}/${movie.id}`}
        onClick={(event) => {
          if (
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.button !== 0
          )
            return;
          event.preventDefault();
          onClick();
        }}
      >
        {imageUrl ? (
          <Image
            unoptimized
            src={imageUrl}
            width={400}
            height={600}
            alt=""
            loading={eager ? "eager" : "lazy"}
          />
        ) : (
          <span className="missing">No poster</span>
        )}
        <span className="caption">
          <strong>{movie.name}</strong>
          <span>{info.join(" · ")}</span>
        </span>
        <Rating value={movie.rating} />
      </a>
    </article>
  );
}
