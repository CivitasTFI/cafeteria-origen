import { z } from 'zod';

export const esquemaIdPedido = z.union([
  z.string().regex(/^[0-9]+$/).transform(Number),
  z.number(),
]).pipe(z.number().int().min(1).max(2_147_483_647));
