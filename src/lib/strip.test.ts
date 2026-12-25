import { describe, expect, it } from 'vitest';
import { newDoubt, onStrip } from './strip';

describe('orden de la franja', () => {
  const all = { dirty: true, notice: true, ask: true, won: true, done: true, copy: true };

  it('una cosa cada vez: lo que se edita, «Deshacer», la duda, el pandito nuevo, lo guardado y la copia', () => {
    const order = ['dirty', 'notice', 'ask', 'won', 'done', 'copy'] as const;
    const now = { ...all };
    for (const key of order) {
      expect(onStrip(now)).toBe(key);
      now[key] = false;
    }
    expect(onStrip(now)).toBe('idle');
  });
});

describe('duda nueva al guardar', () => {
  const now = '¿Es una regla?';
  const born = { now, hidden: true, waiting: false, busy: false };

  it('se dice si acaba de nacer y no se ve', () => {
    expect(newDoubt(born)).toEqual({ ask: true, waiting: false });
    expect(newDoubt({ ...born, was: '¿Faltó alguna?' })).toEqual({ ask: true, waiting: false });
    expect(newDoubt({ ...born, hidden: false })).toEqual({ ask: false, waiting: false });
    expect(newDoubt({ ...born, now: undefined })).toEqual({ ask: false, waiting: false });
  });

  it('la que ya estaba no insiste, salvo que quedara sin decir', () => {
    expect(newDoubt({ ...born, was: now })).toEqual({ ask: false, waiting: false });
    expect(newDoubt({ ...born, was: now, waiting: true })).toEqual({ ask: true, waiting: false });
  });

  it('con la franja ocupada espera, y si entretanto se ve, deja de esperar', () => {
    expect(newDoubt({ ...born, busy: true })).toEqual({ ask: false, waiting: true });
    expect(newDoubt({ ...born, was: now, waiting: true, busy: true })).toEqual({ ask: false, waiting: true });
    expect(newDoubt({ ...born, was: now, waiting: true, hidden: false, busy: true })).toEqual({ ask: false, waiting: false });
  });
});
