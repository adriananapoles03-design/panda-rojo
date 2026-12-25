/** Lo que se espera antes de cada nuevo intento, en ms: un tropiezo del móvil suele durar menos. */
const WAITS = [150, 500, 1500];

/** Lee algo que puede fallar un momento. Si sigue sin poder tras la última espera, da ese fallo. */
export async function insist<T>(read: () => Promise<T>, waits = WAITS): Promise<T> {
  for (const wait of waits) {
    try {
      return await read();
    } catch {
      await new Promise((ok) => setTimeout(ok, wait));
    }
  }
  return read();
}
