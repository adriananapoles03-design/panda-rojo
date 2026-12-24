import { describe, expect, it } from 'vitest';
import { formatDate, shortDate } from './dates';

describe('formatDate', () => {
  it('dice la misma fecha aunque cambie la zona horaria con la app abierta', () => {
    const zone = process.env.TZ;
    for (const tz of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Europe/Madrid']) {
      process.env.TZ = tz;
      expect(shortDate('2026-12-24')).toBe('24 dic');
      expect(shortDate('2026-01-01', true)).toBe('1 ene 2026');
      expect(formatDate('2026-03-29', { weekday: 'long', day: 'numeric' })).toBe('domingo 29');
    }
    if (zone) process.env.TZ = zone;
    else delete process.env.TZ;
  });
});
