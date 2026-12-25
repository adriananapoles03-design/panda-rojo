import { describe, expect, it } from 'vitest';
import { formatDate, shortDate, shortRange, spokenRange } from './dates';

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

describe('rango de fechas', () => {
  it('dice el mes una vez si es el mismo', () => {
    expect(shortRange('2027-01-08', '2027-01-14')).toEqual(['8', '14 ene']);
    expect(shortRange('2026-12-29', '2027-01-04')).toEqual(['29 dic', '4 ene']);
    expect(shortRange('2026-01-08', '2027-01-08')).toEqual(['8 ene', '8 ene']);
  });

  it('con año, lo dice una vez si es el mismo', () => {
    expect(shortRange('2026-12-01', '2026-12-05', true)).toEqual(['1', '5 dic 2026']);
    expect(shortRange('2026-11-28', '2026-12-05', true)).toEqual(['28 nov', '5 dic 2026']);
    expect(shortRange('2026-12-29', '2027-01-04', true)).toEqual(['29 dic 2026', '4 ene 2027']);
  });

  it('para los lectores de pantalla, con palabras', () => {
    expect(spokenRange('2027-01-08', '2027-01-14')).toBe('del 8 al 14 de enero');
    expect(spokenRange('2026-12-29', '2027-01-04')).toBe('del 29 de diciembre al 4 de enero');
  });
});
