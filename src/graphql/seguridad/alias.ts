import { Kind, type DocumentNode, type FragmentDefinitionNode, type OperationDefinitionNode, type SelectionSetNode } from 'graphql';

export function contarAliasOperacion(documento: DocumentNode, operacion: OperationDefinitionNode): number {
  const fragmentos = new Map<string, FragmentDefinitionNode>();
  for (const definicion of documento.definitions) {
    if (definicion.kind === Kind.FRAGMENT_DEFINITION) fragmentos.set(definicion.name.value, definicion);
  }
  const visitados = new Set<string>();
  function contar(seleccion: SelectionSetNode): number {
    let total = 0;
    for (const nodo of seleccion.selections) {
      if (nodo.kind === Kind.FIELD) total += (nodo.alias ? 1 : 0) + (nodo.selectionSet ? contar(nodo.selectionSet) : 0);
      else if (nodo.kind === Kind.INLINE_FRAGMENT) total += contar(nodo.selectionSet);
      else if (!visitados.has(nodo.name.value)) {
        const fragmento = fragmentos.get(nodo.name.value);
        if (fragmento) { visitados.add(nodo.name.value); total += contar(fragmento.selectionSet); }
      }
    }
    return total;
  }
  return contar(operacion.selectionSet);
}
