const DURACION_VENTANA_MS = 15 * 60 * 1000;
const MAXIMO_INTENTOS = 9;

export interface LimitadorIntentosLogin {
  reservar(ip: string): string | undefined;
  confirmarFallo(ip: string, reserva: string): void;
  liberar(ip: string, reserva: string): void;
  cancelar(ip: string, reserva: string): void;
  limpiar(): void;
}

export function crearLimitadorIntentosLogin(ahora: () => number = Date.now): LimitadorIntentosLogin {
  const fallos = new Map<string, number[]>();
  const reservas = new Map<string, Set<string>>();

  function purgar(ip: string, instante: number): number[] {
    const vigentes = (fallos.get(ip) ?? []).filter(marca => instante - marca < DURACION_VENTANA_MS);
    if (vigentes.length) fallos.set(ip, vigentes);
    else fallos.delete(ip);
    return vigentes;
  }

  function terminar(ip: string, id: string, fallo: boolean): void {
    const pendientes = reservas.get(ip);
    if (!pendientes?.delete(id)) return;
    if (pendientes.size === 0) reservas.delete(ip);
    if (fallo) fallos.set(ip, [...purgar(ip, ahora()), ahora()]);
  }

  return {
    reservar(ip) {
      const vigentes = purgar(ip, ahora());
      const pendientes = reservas.get(ip)?.size ?? 0;
      if (vigentes.length + pendientes >= MAXIMO_INTENTOS) return undefined;
      const id = `${ahora()}-${Math.random()}-${pendientes}`;
      const porIp = reservas.get(ip) ?? new Set<string>();
      porIp.add(id);
      reservas.set(ip, porIp);
      return id;
    },
    confirmarFallo: (ip, reserva) => terminar(ip, reserva, true),
    liberar: (ip, reserva) => terminar(ip, reserva, false),
    cancelar: (ip, reserva) => terminar(ip, reserva, false),
    limpiar() { fallos.clear(); reservas.clear(); },
  };
}

export const intentosLogin = crearLimitadorIntentosLogin();
