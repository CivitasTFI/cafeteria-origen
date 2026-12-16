import type { PedidoConItems, Producto } from '../../src/tipos';

export const productoActivoSeguimiento: Producto = {
  id: 11,
  activo: true,
  nombre: 'Espresso Mediano Colombia',
  tipo: 'espresso',
  variedad: 'Colombia',
  tamano: 'Mediano',
  gramos: 27,
  precio_base: '2500.00',
  precio_por_gramo: '180.00',
  descripcion: 'Café de prueba de Colombia.',
};

export const productoInactivoSeguimiento: Producto = {
  id: 12,
  activo: false,
  nombre: 'Muffin histórico',
  tipo: 'pasteleria',
  variedad: null,
  tamano: 'Porción',
  gramos: null,
  precio_base: '2500.00',
  precio_por_gramo: '0.00',
  descripcion: 'Producto retirado del catálogo después de la compra.',
};

export const pedidoConMesaSeguimiento: PedidoConItems = {
  id: 44,
  mesa: '3',
  mesa_id: 3,
  cliente: 'Ana Prueba',
  estado: 'abierto',
  total: 19_720,
  creado_en: new Date('2026-12-10T12:30:00.000Z'),
  items: [
    {
      id: 801,
      pedido_id: 44,
      producto_id: 11,
      cantidad: 2,
      precio_unitario: 7360,
      subtotal: 14_720,
      producto_nombre: productoActivoSeguimiento.nombre,
    },
    {
      id: 802,
      pedido_id: 44,
      producto_id: 12,
      cantidad: 2,
      precio_unitario: 2500,
      subtotal: 5000,
      producto_nombre: productoInactivoSeguimiento.nombre,
    },
  ],
};

export const pedidoParaRetirarSeguimiento: PedidoConItems = {
  ...pedidoConMesaSeguimiento,
  id: 45,
  mesa: null,
  mesa_id: null,
  cliente: null,
  items: [
    {
      ...pedidoConMesaSeguimiento.items[0],
      id: 803,
      pedido_id: 45,
      cantidad: 1,
      subtotal: 7360,
    },
  ],
  total: 7360,
};

export const pedidosSeguimiento: Readonly<Record<string, PedidoConItems>> = {
  '44': pedidoConMesaSeguimiento,
  '45': pedidoParaRetirarSeguimiento,
};
