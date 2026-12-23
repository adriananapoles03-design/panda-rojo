import { describe, expect, it } from 'vitest';
import type { DayLog } from './cycle';
import { parseDrafts, pendingDrafts, sameDraft, stringifyDrafts, toDraft } from './drafts';

const log = (date: string, extra: Partial<DayLog> = {}): DayLog => ({ date, flow: 'none', symptoms: [], updatedAt: 0, ...extra });

describe('borradores', () => {
  it('sobreviven a guardarlos y leerlos', () => {
    const draft = { ...toDraft(undefined), pain: 0, sleepHours: 99, symptoms: [{ id: 's-1', severity: 2 as const }], notes: 'Con té' };
    const read = parseDrafts(stringifyDrafts(new Map([['2026-12-22', draft]])));
    expect(read.get('2026-12-22')).toEqual(draft);
    expect(sameDraft(read.get('2026-12-22')!, draft)).toBe(true);
  });

  it('un texto dañado o ausente no rompe nada', () => {
    for (const text of [null, '', '{mal', 'null', '7', '"hola"', '[1,null]', '{"2026-12-22":null}'])
      expect(parseDrafts(text).size).toBe(0);
  });

  it('de un borrador dañado conserva lo que se entiende', () => {
    const text = JSON.stringify({
      '2026-12-22': { flow: 'rojo', pain: 99, energy: '4', mood: 3, symptoms: [null, { id: 's-1', severity: 9 }, { id: 's-2', severity: 1 }], medication: 5, notes: 'Sigue aquí' },
      ayer: { flow: 'none' },
    });
    const read = parseDrafts(text);
    expect([...read.keys()]).toEqual(['2026-12-22']);
    expect(read.get('2026-12-22')).toEqual({ ...toDraft(undefined), mood: 3, symptoms: [{ id: 's-2', severity: 1 }], notes: 'Sigue aquí' });
  });

  it('avisa solo de los que cambian algo y se pueden abrir', () => {
    const note = { ...toDraft(undefined), notes: 'x' };
    const drafts = new Map([
      ['2026-12-22', note],
      ['2026-12-20', note],
      ['2026-12-21', toDraft(log('2026-12-21', { pain: 3 }))], // igual que lo guardado
      ['2026-12-24', note], // futuro sin registro: no hay formulario que abrir
      ['2026-12-25', note], // futuro ya registrado: se puede corregir
    ]);
    const logs = [log('2026-12-21', { pain: 3 }), log('2026-12-25')];
    expect(pendingDrafts(drafts, logs, '2026-12-23')).toEqual(['2026-12-20', '2026-12-22', '2026-12-25']);
  });
});
