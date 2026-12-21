import { describe, expect, test } from 'vitest';
import { crearLimitadorIntentosLogin } from '../../../src/graphql/seguridad/intentos-login.js';

describe('límite de intentos de login', () => {
  test('CA-7: admite nueve fallos por IP', () => {
    let ahora = 0;
    const limite = crearLimitadorIntentosLogin(() => ahora);
    for (let i = 0; i < 9; i += 1) {
      const reserva = limite.reservar('ip');
      expect(reserva).toBeDefined();
      if (reserva) limite.confirmarFallo('ip', reserva);
    }
    expect(limite.reservar('ip')).toBeUndefined();
    ahora = 15 * 60 * 1000 + 1;
    expect(limite.reservar('ip')).toBeDefined();
  });

  test('CA-7: rechaza el décimo intento simultáneo', () => {
    const limite = crearLimitadorIntentosLogin(() => 100);
    const reservas = Array.from({ length: 9 }, () => limite.reservar('ip'));
    expect(reservas.every(Boolean)).toBe(true);
    expect(limite.reservar('ip')).toBeUndefined();
  });

  test('CA-10: expira solo marcas anteriores a la ventana', () => {
    let ahora = 0;
    const limite = crearLimitadorIntentosLogin(() => ahora);
    const primera = limite.reservar('ip');
    if (!primera) throw new Error('No se reservó el intento.');
    limite.confirmarFallo('ip', primera);
    ahora = 15 * 60 * 1000;
    const vigente = limite.reservar('ip');
    expect(vigente).toBeDefined();
    for (let i = 0; i < 8; i += 1) {
      const reserva = limite.reservar('ip');
      if (reserva) limite.confirmarFallo('ip', reserva);
    }
    expect(limite.reservar('ip')).toBeUndefined();
  });
});
