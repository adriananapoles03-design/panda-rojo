import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('preact/hooks', () => ({ useState: (f: () => unknown) => [f(), () => undefined], useEffect: (f: () => void) => f() }));
vi.mock('./lib/insist', () => ({ insist: (read: () => unknown) => read() }));

/** Una pantalla que ya leyó `logs`, con la base al otro lado. */
async function open(base: { read: () => Promise<unknown> }) {
  vi.resetModules();
  const hooks = await import('./hooks');
  hooks.prime('logs', ['ayer']);
  hooks.useAsync('logs', () => base.read(), []);
  await hooks.reload('logs');
  return { ...hooks, seen: () => hooks.useAsync('logs', () => base.read(), [])[0] };
}

describe('recargar', () => {
  let back: (() => void)[];
  beforeEach(() => {
    back = [];
    vi.stubGlobal('BroadcastChannel', class { addEventListener() {} postMessage() {} });
    vi.stubGlobal('document', { addEventListener: (_: string, f: () => void) => void back.push(f) });
  });

  it('si no se puede leer, se queda lo último leído y no falla nada', async () => {
    const base = { read: async () => ['ayer'] as unknown };
    const app = await open(base);
    base.read = async () => { throw new Error('cerrada'); };
    await expect(app.refresh('logs')).resolves.toBeUndefined();
    expect(app.seen()).toEqual(['ayer']);
  });

  it('al volver a la app se pone al día, y los borradores parten de lo nuevo', async () => {
    const base = { read: async () => ['ayer'] as unknown };
    const app = await open(base);
    const change = vi.fn();
    app.onRemote('logs', change);
    base.read = async () => { throw new Error('cerrada'); };
    await app.refresh('logs');
    base.read = async () => ['ayer', 'hoy'];
    back.forEach((f) => f());
    await vi.waitFor(() => expect(app.seen()).toEqual(['ayer', 'hoy']));
    expect(change).toHaveBeenCalledWith(['ayer'], ['ayer', 'hoy']);
  });
});
