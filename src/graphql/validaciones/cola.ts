import { z } from 'zod';

import { esquemaIdPedido as idPositivo } from './ids';

export const esquemaEstadoPedido = z.enum(['PENDIENTE', 'EN_PREPARACION', 'LISTO', 'ENTREGADO', 'CANCELADO']);

export const esquemaCambiarEstadoPedido = z.object({
  id: idPositivo,
  estado: esquemaEstadoPedido,
}).strict();

export type EntradaCambiarEstadoPedido = z.output<typeof esquemaCambiarEstadoPedido>;

export const esquemaListarPedidos = z.object({
  mesaId: z.number().int().min(1).max(2_147_483_647).nullish(),
  estado: esquemaEstadoPedido.nullish(),
  limit: z.number().int().min(1).max(50).default(20),
  offset: z.number().int().min(0).default(0),
}).strict();

export type EntradaListarPedidos = z.output<typeof esquemaListarPedidos>;