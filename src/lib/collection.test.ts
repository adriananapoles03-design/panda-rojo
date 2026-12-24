import { describe, expect, it } from 'vitest';
import { outfit } from './collection';

describe('colección', () => {
  it('los accesorios se turnan y cada tres ciclos cambia la expresión', () => {
    expect([1, 2, 3].map(outfit)).toEqual([
      { mood: 'happy', wears: ['flor'] },
      { mood: 'happy', wears: ['bufanda'] },
      { mood: 'happy', wears: ['gorro'] },
    ]);
    expect(outfit(4)).toEqual({ mood: 'calm', wears: ['flor'] });
  });

  it('cada 6 ciclos hay un conjunto especial, y el de cada 12 es otro', () => {
    expect(outfit(6)).toEqual({ mood: 'happy', wears: ['bufanda', 'flor'], milestone: true });
    expect(outfit(12)).toEqual({ mood: 'happy', wears: ['bufanda', 'gorro'], milestone: true });
    expect(outfit(18)).toEqual(outfit(6));
    expect([1, 5, 7, 13].some((n) => outfit(n).milestone)).toBe(false);
  });
});
