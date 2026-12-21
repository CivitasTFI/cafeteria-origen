/**
 * Catálogo de la Cafetería Origen.
 *
 * Tabla de precios tomada de la consigna del parcial:
 *   Expreso  -> precioBase 2500   |  Pocillo 18g · Mediano 27g · Taza grande 36g
 *   Filtrado -> precioBase 3200   |  Pocillo  6g · Mediano 15g · Taza grande 25g
 *   Pastelería -> Muffin 2500 · Torta selva negra 4200
 *
 * Precio por gramo: Brasil 140 · Colombia 180 · Etiopía 240
 * Precio final de un café = gramos x precioPorGramo + precioBase
 */

import type { DatosProducto, Numerico, Producto, ProductoConPrecio, TipoProducto, Variedad } from './tipos';

interface Tamano {
  tamano: string;
  gramos: number;
}

export const PRECIO_POR_GRAMO: Record<Variedad, number> = {
  Brasil: 140,
  Colombia: 180,
  'Etiopía': 240,
};

export const NOTAS_ORIGEN: Record<Variedad, string> = {
  Brasil: 'Acidez baja, cuerpo denso, notas de avellana.',
  Colombia: 'Acidez media, cuerpo equilibrado, notas cítricas y florales.',
  'Etiopía': 'Acidez muy viva, cuerpo ligero, notas frutales.',
};

const TAMANOS_EXPRESO: Tamano[] = [
  { tamano: 'Pocillo', gramos: 18 },
  { tamano: 'Mediano', gramos: 27 },
  { tamano: 'Taza grande', gramos: 36 },
];

const TAMANOS_FILTRADO: Tamano[] = [
  { tamano: 'Pocillo', gramos: 6 },
  { tamano: 'Mediano', gramos: 15 },
  { tamano: 'Taza grande', gramos: 25 },
];

function construirCatalogo(): DatosProducto[] {
  const productos: DatosProducto[] = [];

  const cafes: [TipoProducto, number, Tamano[]][] = [
    ['espresso', 2500, TAMANOS_EXPRESO],
    ['filtrado', 3200, TAMANOS_FILTRADO],
  ];

  for (const [tipo, base, tamanos] of cafes) {
    for (const variedad of Object.keys(PRECIO_POR_GRAMO) as Variedad[]) {
      for (const t of tamanos) {
        const precioPorGramo = PRECIO_POR_GRAMO[variedad];
        const nombre = `${tipo === 'espresso' ? 'Espresso' : 'Filtrado'} ${t.tamano} ${variedad}`;
        productos.push({
          nombre,
          tipo,
          variedad,
          tamano: t.tamano,
          gramos: t.gramos,
          precio_base: base,
          precio_por_gramo: precioPorGramo,
          descripcion: `${t.gramos} g de café ${variedad}. ${NOTAS_ORIGEN[variedad]}`,
        });
      }
    }
  }

  productos.push({
    nombre: 'Muffin de chocolate',
    tipo: 'pasteleria',
    variedad: null,
    tamano: null,
    gramos: null,
    precio_base: 2500,
    precio_por_gramo: 0,
    descripcion: 'Muffin recién horneado con chips de chocolate.',
  });

  productos.push({
    nombre: 'Porción de torta selva negra',
    tipo: 'pasteleria',
    variedad: null,
    tamano: null,
    gramos: null,
    precio_base: 4200,
    precio_por_gramo: 0,
    descripcion: 'Porción de torta selva negra con crema y cereza.',
  });

  return productos;
}

type ComponentesPrecio = Pick<DatosProducto, 'gramos' | 'precio_por_gramo' | 'precio_base'>;
type Decimal = { coeficiente: bigint; escala: number };
const precioEnteroExacto = Symbol('precioEnteroExacto');

function descomponerDecimal(valor: Numerico): Decimal | undefined {
  const partes = String(valor).match(/^(-?\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/);
  if (!partes || (typeof valor === 'string' && partes[3] !== undefined) || !Number.isFinite(Number(valor))) return undefined;
  const [, entera, decimales = '', exponente = '0'] = partes;
  return { coeficiente: BigInt(entera + decimales), escala: decimales.length - Number(exponente) };
}

function calcularImporte(producto: ComponentesPrecio) {
  const gramos = Number(producto.gramos || 0);
  const porGramo = descomponerDecimal(producto.precio_por_gramo);
  const base = descomponerDecimal(producto.precio_base);
  if (!Number.isInteger(gramos) || !porGramo || !base) {
    // Conservar la conversión histórica para los consumidores REST de filas no canónicas.
    const precio = gramos * Number(producto.precio_por_gramo || 0) + Number(producto.precio_base || 0);
    return { precio, enteroExacto: false };
  }

  const escala = Math.max(porGramo.escala, base.escala, 0);
  const costoCafe = BigInt(gramos) * porGramo.coeficiente * 10n ** BigInt(escala - porGramo.escala);
  const costoBase = base.coeficiente * 10n ** BigInt(escala - base.escala);
  const total = costoCafe + costoBase;
  return { precio: Number(`${total}e-${escala}`), enteroExacto: total % 10n ** BigInt(escala) === 0n };
}

/** Calcula gramos por precio por gramo más precio base. */
export function calcularPrecio(producto: ComponentesPrecio): number {
  return calcularImporte(producto).precio;
}

export function conPrecioCalculado(producto: Producto): ProductoConPrecio {
  const { precio, enteroExacto } = calcularImporte(producto);
  // El símbolo conserva la exactitud del cálculo para GraphQL y omite ese dato del JSON REST.
  const calculado = { ...producto, precio, [precioEnteroExacto]: enteroExacto };
  return calculado;
}

function esImporteValido(valor: Numerico): boolean {
  if (typeof valor === 'string') {
    return /^\d+(?:\.\d+)?$/.test(valor) && Number.isFinite(Number(valor));
  }
  return Number.isFinite(valor) && valor >= 0;
}

/** Valida el precio ya calculado para exponerlo como pesos enteros. */
export function validarPrecioProducto(producto: ProductoConPrecio): number {
  const { gramos, tipo, precio_base, precio_por_gramo, precio } = producto;
  const gramosValidos = gramos === null
    ? tipo === 'pasteleria'
    : Number.isInteger(gramos) && gramos >= 0;

  if (!gramosValidos || !esImporteValido(precio_base) || !esImporteValido(precio_por_gramo)) {
    throw new Error('Componentes del precio inválidos.');
  }
  const enteroExacto = precioEnteroExacto in producto
    ? producto[precioEnteroExacto] === true
    : calcularImporte(producto).enteroExacto;
  if (!enteroExacto || !Number.isInteger(precio) || precio < 0 || precio > 2_147_483_647) {
    throw new Error('El precio no se puede representar en pesos enteros dentro del rango de Int.');
  }
  return precio;
}

export const CATALOGO = construirCatalogo();
