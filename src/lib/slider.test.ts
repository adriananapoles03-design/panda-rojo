import { describe, expect, it } from 'vitest';
import { zeroEdge } from './slider';

describe('zeroEdge', () => {
  it('llega justo hasta donde empieza el 1, sea cual sea el ancho', () => {
    // Con 28 px de tirador, el 1 está en 14 + (ancho - 28) / 10: el límite es la mitad de ese paso.
    expect(zeroEdge(328, 28)).toBe(29);
    expect(zeroEdge(458, 28)).toBe(35.5);
  });
});
