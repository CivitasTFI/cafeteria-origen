import type { Response } from 'express';

export function responderErrorGraphQL(
  res: Response,
  estado: number,
  codigo: 'BAD_USER_INPUT' | 'INTERNAL_SERVER_ERROR',
  mensaje: string,
): void {
  res.status(estado).json({ errors: [{ message: mensaje, extensions: { code: codigo } }] });
}
