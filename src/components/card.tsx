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
      <button className="poster-card" onClick={onClick}>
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
      </button>
    </article>
  );
}
