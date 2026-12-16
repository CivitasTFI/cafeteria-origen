/** Registra consultas SQL durante una ventana de medición (fase A/B 011). */
export interface ConteoSql {
  reiniciar(): void;
  registrar(sql: string): void;
  totalSelects(): number;
  selectsSobreTabla(tabla: string): number;
  consultas(): readonly string[];
}

export function crearConteoSql(): ConteoSql {
  const registradas: string[] = [];

  function esSelect(sql: string): boolean {
    return /^\s*SELECT\b/i.test(sql.trim()) || /\bSELECT\b/i.test(sql);
  }

  return {
    reiniciar() {
      registradas.length = 0;
    },
    registrar(sql: string) {
      registradas.push(sql);
    },
    totalSelects() {
      return registradas.filter(esSelect).length;
    },
    selectsSobreTabla(tabla: string) {
      const patron = new RegExp(`\\b${tabla}\\b`, 'i');
      return registradas.filter(sql => esSelect(sql) && patron.test(sql)).length;
    },
    consultas() {
      return registradas;
    },
  };
}

/** Espía `db.query` y alimenta un contador reutilizable en tests HTTP/resolver. */
export function enlazarConteoConQuery(
  conteo: ConteoSql,
  queryFn: (text: string, params?: unknown[]) => Promise<unknown>,
): (text: string, params?: unknown[]) => Promise<unknown> {
  return async (text: string, params?: unknown[]) => {
    conteo.registrar(text);
    return queryFn(text, params);
  };
}