import { z } from 'zod';

export const esquemaArgsListarResenas = z.object({
  limit: z.number().int().min(1).max(50).default(20),
  offset: z.number().int().min(0).default(0),
});

export const esquemaCrearResena = z.object({
  texto: z
    .string()
    .transform(valor => valor.trim())
    .pipe(z.string().min(1).max(500).refine(valor => !valor.includes('\0'), {
      message: 'Texto de reseña inválido.',
    })),
  puntaje: z.number().int().min(1).max(5),
});