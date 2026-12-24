import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { whenSeen } from './visto';

const page = Object.assign(new EventTarget(), { hidden: false });
const turn = (hidden: boolean) => {
  page.hidden = hidden;
  page.dispatchEvent(new Event('visibilitychange'));
};

describe('whenSeen', () => {
  beforeEach(() => {
    vi.stubGlobal('document', page);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 22) });
    page.hidden = false;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('con la pantalla encendida cuenta al momento, y una sola vez', () => {
    const seen = vi.fn();
    whenSeen('2026-12-24', seen);
    turn(true);
    turn(false);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('con la pantalla apagada espera a que se vea', () => {
    const seen = vi.fn();
    page.hidden = true;
    whenSeen('2026-12-24', seen);
    expect(seen).not.toHaveBeenCalled();
    turn(false);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('no cuenta si se retiró antes, ni si al volver ya es otro día', () => {
    const seen = vi.fn();
    page.hidden = true;
    whenSeen('2026-12-24', seen)();
    whenSeen('2026-12-24', seen);
    vi.setSystemTime(new Date(2026, 11, 25, 8));
    turn(false);
    expect(seen).not.toHaveBeenCalled();
  });
});
