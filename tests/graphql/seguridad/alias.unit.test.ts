import { Kind, parse } from 'graphql';
import { describe, expect, test } from 'vitest';
import { contarAliasOperacion } from '../../../src/graphql/seguridad/alias.js';

function contar(query: string, indice = 0): number {
  const documento = parse(query);
  const operaciones = documento.definitions.filter(definicion => definicion.kind === Kind.OPERATION_DEFINITION);
  const operacion = operaciones[indice];
  if (!operacion) throw new Error('Falta la operación fixture.');
  return contarAliasOperacion(documento, operacion);
}

describe('presupuesto de alias', () => {
  test('CA-1: acepta cero alias', () => expect(contar('{ estado }')).toBe(0));
  test('CA-1: acepta un alias', () => expect(contar('{ uno: estado }')).toBe(1));
  test('CA-1: acepta cinco alias', () => expect(contar('{ a: estado b: estado c: estado d: estado e: estado }')).toBe(5));
  test('CA-2: rechaza seis alias', () => expect(contar('{ a: estado b: estado c: estado d: estado e: estado f: estado }')).toBe(6));
  test('CA-3: cuenta alias en campos anidados', () => expect(contar('{ a: grupo { b: estado } }')).toBe(2));
  test('CA-3: cuenta alias en fragmento inline', () => expect(contar('{ ... on Query { a: estado } }')).toBe(1));
  test('CA-3: cuenta fragmento nombrado alcanzable una sola vez', () => expect(contar('query { ...F ...F } fragment F on Query { a: estado }')).toBe(1));
  test('CA-3: ignora fragmentos no usados', () => expect(contar('query { estado } fragment F on Query { a: estado b: estado }')).toBe(0));
  test('CA-3: cuenta solo la operación seleccionada', () => expect(contar('query A { estado } query B { a: estado b: estado }', 1)).toBe(2));
});
