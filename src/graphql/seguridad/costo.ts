import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  Kind,
  buildSchema,
  type DocumentNode,
  type FieldNode,
  type FragmentDefinitionNode,
  type GraphQLField,
  type GraphQLList,
  type OperationDefinitionNode,
  type GraphQLObjectType,
  type GraphQLSchema,
  type GraphQLType,
  type SelectionSetNode,
  type ValidationContext,
  type ValidationRule,
  getArgumentValues,
  getNamedType,
  getNullableType,
  isEnumType,
  isListType,
  isObjectType,
  isScalarType,
} from 'graphql';
import { getVariableValues } from 'graphql/execution';

import { ErrorPublicoGraphQL } from '../errores';

export const COSTO_MAXIMO = 10_000;
export const mensajeCostoExcedido = 'La operación supera el límite de costo permitido.';

const CARDINALIDAD_LISTA_SIN_LIMIT = 20;
const CARDINALIDAD_TOPE_LIMIT = 50;

function tipoLista(campo: GraphQLType): GraphQLList<GraphQLType> | undefined {
  const sinNulidad = getNullableType(campo);
  return isListType(sinNulidad) ? sinNulidad : undefined;
}

function variablesOperacion(
  schema: GraphQLSchema,
  operacion: OperationDefinitionNode,
  peticion: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const resultado = getVariableValues(
    schema,
    operacion.variableDefinitions ?? [],
    peticion ?? Object.create(null),
  );
  return resultado.errors ? (peticion ?? Object.create(null)) : resultado.coerced;
}

function argumentosCampo(
  schema: GraphQLSchema,
  operacion: OperationDefinitionNode,
  peticion: Record<string, unknown> | undefined,
  campo: GraphQLField<unknown, unknown>,
  nodo: FieldNode,
): Record<string, unknown> {
  const variables = variablesOperacion(schema, operacion, peticion);
  try {
    return getArgumentValues(campo, nodo, variables);
  } catch {
    const respaldo = Object.create(null) as Record<string, unknown>;
    if (campo.args.some(arg => arg.name === 'limit')) {
      respaldo.limit = CARDINALIDAD_TOPE_LIMIT;
    }
    return respaldo;
  }
}

function cardinalidadCampoLista(
  campo: GraphQLField<unknown, unknown>,
  argumentos: Record<string, unknown>,
): number {
  const declaraLimit = campo.args.some(arg => arg.name === 'limit');
  if (!declaraLimit) return CARDINALIDAD_LISTA_SIN_LIMIT;
  const limite = argumentos.limit;
  if (limite === undefined || limite === null) return CARDINALIDAD_LISTA_SIN_LIMIT;
  const numero = typeof limite === 'number' ? limite : Number(limite);
  if (!Number.isFinite(numero)) return CARDINALIDAD_LISTA_SIN_LIMIT;
  return Math.min(Math.max(0, Math.trunc(numero)), CARDINALIDAD_TOPE_LIMIT);
}

function costoSeleccion(
  schema: GraphQLSchema,
  operacion: OperationDefinitionNode,
  peticionVariables: Record<string, unknown> | undefined,
  tipoPadre: GraphQLObjectType,
  seleccion: SelectionSetNode | undefined,
  fragmentos: ReadonlyMap<string, FragmentDefinitionNode>,
): number {
  if (!seleccion) return 0;

  let total = 0;
  for (const nodo of seleccion.selections) {
    if (nodo.kind === Kind.FIELD) {
      if (nodo.name.value === '__typename') continue;
      const campo = tipoPadre.getFields()[nodo.name.value];
      if (!campo) continue;

      const argumentos = argumentosCampo(schema, operacion, peticionVariables, campo, nodo);
      const lista = tipoLista(campo.type);

      if (lista) {
        const factor = cardinalidadCampoLista(campo, argumentos);
        const tipoElemento = getNamedType(lista.ofType);
        let costoElemento = 0;
        if (isScalarType(tipoElemento) || isEnumType(tipoElemento)) {
          costoElemento = 1;
        } else if (isObjectType(tipoElemento)) {
          costoElemento = costoSeleccion(
            schema,
            operacion,
            peticionVariables,
            tipoElemento,
            nodo.selectionSet,
            fragmentos,
          );
        }
        total += factor * costoElemento;
        continue;
      }

      const tipoNombrado = getNamedType(campo.type);
      if (isScalarType(tipoNombrado) || isEnumType(tipoNombrado)) {
        total += 1;
      } else if (isObjectType(tipoNombrado)) {
        total += costoSeleccion(schema, operacion, peticionVariables, tipoNombrado, nodo.selectionSet, fragmentos);
      }
      continue;
    }

    if (nodo.kind === Kind.INLINE_FRAGMENT) {
      let tipo = tipoPadre;
      if (nodo.typeCondition) {
        const condicion = schema.getType(nodo.typeCondition.name.value);
        if (condicion && isObjectType(condicion)) tipo = condicion;
      }
      total += costoSeleccion(schema, operacion, peticionVariables, tipo, nodo.selectionSet, fragmentos);
      continue;
    }

    if (nodo.kind === Kind.FRAGMENT_SPREAD) {
      const fragmento = fragmentos.get(nodo.name.value);
      if (!fragmento) continue;
      const condicion = schema.getType(fragmento.typeCondition.name.value);
      if (!condicion || !isObjectType(condicion)) continue;
      total += costoSeleccion(schema, operacion, peticionVariables, condicion, fragmento.selectionSet, fragmentos);
    }
  }

  return total;
}

function mapaFragmentos(documento: DocumentNode): ReadonlyMap<string, FragmentDefinitionNode> {
  const fragmentos = new Map<string, FragmentDefinitionNode>();
  for (const definicion of documento.definitions) {
    if (definicion.kind === Kind.FRAGMENT_DEFINITION) {
      fragmentos.set(definicion.name.value, definicion);
    }
  }
  return fragmentos;
}

function costoOperacion(
  schema: GraphQLSchema,
  documento: DocumentNode,
  operacion: OperationDefinitionNode,
  valoresVariables: Record<string, unknown> | undefined,
): number {
  const fragmentos = mapaFragmentos(documento);
  const tipoRaiz = operacion.operation === 'query'
    ? schema.getQueryType()
    : operacion.operation === 'mutation'
      ? schema.getMutationType()
      : schema.getSubscriptionType();
  if (!tipoRaiz) return 0;
  return costoSeleccion(schema, operacion, valoresVariables, tipoRaiz, operacion.selectionSet, fragmentos);
}

function costoDocumento(
  schema: GraphQLSchema,
  documento: DocumentNode,
  valoresPorOperacion: ReadonlyArray<Record<string, unknown> | undefined>,
): number {
  const operaciones = documento.definitions.filter(
    (definicion): definicion is OperationDefinitionNode => definicion.kind === Kind.OPERATION_DEFINITION,
  );
  let total = 0;
  for (const [indice, operacion] of operaciones.entries()) {
    total += costoOperacion(schema, documento, operacion, valoresPorOperacion[indice]);
  }
  return total;
}

let esquemaPublicoCache: GraphQLSchema | undefined;

function esquemaPublico(): GraphQLSchema {
  if (!esquemaPublicoCache) {
    esquemaPublicoCache = buildSchema(
      readFileSync(path.join(__dirname, '..', 'schema.graphql'), 'utf8'),
    );
  }
  return esquemaPublicoCache;
}

export function estimarCostoOperacion(
  documento: DocumentNode,
  valoresVariables?: Record<string, unknown>,
  schema?: GraphQLSchema,
): number {
  const esquema = schema ?? esquemaPublico();
  const operaciones = documento.definitions.filter(
    (definicion): definicion is OperationDefinitionNode => definicion.kind === Kind.OPERATION_DEFINITION,
  );
  const variables = operaciones.map((_, indice) => (indice === 0 ? valoresVariables : undefined));
  return costoDocumento(esquema, documento, variables);
}

export function costoDocumentoSinVariables(schema: GraphQLSchema, documento: DocumentNode): number {
  const operaciones = documento.definitions.filter(
    (definicion): definicion is OperationDefinitionNode => definicion.kind === Kind.OPERATION_DEFINITION,
  );
  const valores = operaciones.map(() => Object.create(null) as Record<string, unknown>);
  return costoDocumento(schema, documento, valores);
}

export function crearReglaPresupuestoCosto(schema: GraphQLSchema): ValidationRule {
  return function reglaPresupuestoCosto(context: ValidationContext) {
    return {
      Document: {
        leave(documento) {
          const costo = costoDocumentoSinVariables(schema, documento);
          if (costo > COSTO_MAXIMO) {
            context.reportError(new ErrorPublicoGraphQL('TOO_MANY_REQUESTS', mensajeCostoExcedido));
          }
        },
      },
    };
  };
}