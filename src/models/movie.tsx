import { z } from "zod";

export const movieSchema = z.object({
  id: z.number().int().positive(),
  type: z.enum(["movie", "tv"]),
  name: z.string(),
  year: z.number().nullable(),
  poster: z.string().nullable(),
  rating: z.number().optional(),
  genre: z.string().optional(),
});

type Movie = z.infer<typeof movieSchema>;
export default Movie;

export const keyFor = (movie: Movie) => `${movie.type}-${movie.id}`;
