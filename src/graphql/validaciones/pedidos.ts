import { z } from 'zod';

import { esquemaIdPedido as idPositivo } from './ids';

const itemPedido = z.object({
  productoId: idPositivo,
  cantidad: z.number().int().min(1).max(20),
}).strict();

export const esquemaNuevoPedido = z.object({
  mesaId: z.number().int().min(1).max(2_147_483_647).nullish(),
  cliente: z.string().trim().min(2).max(40).optional(),
  items: z.array(itemPedido).min(1).max(20),
}).strict().transform(({ mesaId, ...pedido }) => ({
  ...pedido,
  ...(mesaId == null ? {} : { mesaId }),
}));

export type EntradaCrearPedido = z.output<typeof esquemaNuevoPedido>;
