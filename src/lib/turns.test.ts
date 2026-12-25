import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inTurn, isSlow, onSlow, SLOW } from './turns';

describe('inTurn', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const takes = (ms: number, then: () => void) => () => new Promise<void>((ok) => setTimeout(() => (then(), ok()), ms));

  it('va en orden, aunque lo segundo sea más rápido, y un fallo no frena lo siguiente', async () => {
    const done: string[] = [];
    const first = inTurn(takes(50, () => done.push('uno')));
    const bad = inTurn(async () => { throw new Error('dos'); }).catch((e: Error) => done.push(e.message));
    const third = inTurn(takes(1, () => done.push('tres')));
    await vi.advanceTimersByTimeAsync(60);
    await Promise.all([first, bad, third]);
    expect(done).toEqual(['uno', 'dos', 'tres']);
  });

  it('si algo se cuelga, se sabe, y deja de decirse al terminar', async () => {
    const look = vi.fn();
    const stop = onSlow(look);
    let free = () => {};
    const stuck = inTurn(() => new Promise<void>((ok) => (free = ok)));
    const next = inTurn(async () => 'hecho');
    await vi.advanceTimersByTimeAsync(SLOW - 1);
    expect(isSlow()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(isSlow()).toBe(true);
    free();
    await stuck;
    expect(await next).toBe('hecho');
    await vi.advanceTimersByTimeAsync(0);
    expect(isSlow()).toBe(false);
    expect(look).toHaveBeenCalled();
    stop();
  });

  it('lo que va rápido no dice nada', async () => {
    const look = vi.fn();
    const stop = onSlow(look);
    await inTurn(async () => 1);
    await vi.advanceTimersByTimeAsync(SLOW * 2);
    expect(look).not.toHaveBeenCalled();
    stop();
  });
});
