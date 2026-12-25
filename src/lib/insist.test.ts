import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { insist } from './insist';

describe('insist', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('si sale a la primera, no espera', async () => {
    const read = vi.fn(async () => 'diario');
    expect(await insist(read)).toBe('diario');
    expect(read).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('un fallo pasajero no se nota: prueba otra vez al rato', async () => {
    let fails = 2;
    const read = vi.fn(async () => {
      if (fails--) throw new Error('cerrada');
      return 'diario';
    });
    const got = insist(read, [100, 300]);
    await vi.advanceTimersByTimeAsync(399);
    expect(read).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(await got).toBe('diario');
  });

  it('si no hay manera, da el último fallo', async () => {
    let n = 0;
    const got = insist(async () => { throw new Error(`${++n}`); }, [100, 300]).catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(400);
    expect(await got).toBe('3');
  });
});
