import { describe, expect, it } from 'vitest';
import { collected, copied, copyAge, imported, oldestSave, parseCare, postponed, remindCopy, shouldAsk, shown } from './care';

const TODAY = '2026-12-24';
const at = (iso: string) => new Date(`${iso}T12:00`).getTime();
/** `n` días guardados, el primero en `since`. */
const saved = (since: string, n = 7) => Array.from({ length: n }, () => ({ updatedAt: at(since) }));

describe('cuidado de los datos', () => {
  it('lee lo guardado y de lo dañado conserva lo que se entiende', () => {
    expect(parseCare('{"last":"2026-12-01","quiet":"2027-01-01"}')).toEqual({ last: '2026-12-01', quiet: '2027-01-01' });
    expect(parseCare('{"last":"ayer","asked":"2026-12-01","otra":1}')).toEqual({ asked: '2026-12-01' });
    for (const text of [null, '', '{mal', 'null', '7']) expect(parseCare(text)).toEqual({});
  });

  it('recuerda cuántos panditos se conocen, sin bajar nunca ni perderse al hacer una copia', () => {
    expect(parseCare('{"pandas":3}')).toEqual({ pandas: 3 });
    for (const bad of ['"3"', '-1', '1.5', 'null']) expect(parseCare(`{"pandas":${bad}}`)).toEqual({});
    const three = collected({ asked: TODAY }, 3);
    expect(three).toEqual({ asked: TODAY, pandas: 3 });
    expect(collected(three, 2)).toBe(three);
    expect(collected({}, 0)).toEqual({});
    expect(copied(three, TODAY, TODAY)).toEqual({ last: TODAY, asked: TODAY, pandas: 3 });
  });

  it('dice con palabras cuándo fue la última copia', () => {
    expect(copyAge(undefined, TODAY)).toBe('nunca');
    expect(copyAge(TODAY, TODAY)).toBe('hoy');
    expect(copyAge('2026-12-23', TODAY)).toBe('ayer');
    expect(copyAge('2026-11-14', TODAY)).toBe('hace 40 días');
    expect(copyAge('2026-12-25', TODAY)).toBe('hoy'); // el reloj cambió
  });

  it('recuerda la copia solo pasados 30 días', () => {
    expect(remindCopy({ last: '2026-11-24' }, saved('2026-01-01'), TODAY)).toBe(false); // 30 justos
    expect(remindCopy({ last: '2026-11-23' }, saved('2026-01-01'), TODAY)).toBe(true);
  });

  it('sin copias, cuenta desde el primer guardado; sin datos, calla', () => {
    expect(remindCopy({}, saved('2026-12-01'), TODAY)).toBe(false);
    expect(remindCopy({}, saved('2026-11-01'), TODAY)).toBe(true);
    expect(remindCopy({}, [], TODAY)).toBe(false);
    expect(remindCopy({ last: '2026-01-01' }, [], TODAY)).toBe(false);
  });

  it('con pocos días guardados no pide nada', () => {
    expect(remindCopy({}, saved('2026-01-01', 6), TODAY)).toBe(false);
    expect(remindCopy({}, saved('2026-01-01', 7), TODAY)).toBe(true);
  });

  it('no sale a diario: visto un día, vuelve a la semana; con «Ahora no», a los 30 días', () => {
    const seen = shown({}, TODAY);
    expect(remindCopy(seen, saved('2026-01-01'), TODAY)).toBe(true); // sigue ese mismo día
    expect(shown(seen, TODAY)).toBe(seen);
    expect(remindCopy(seen, saved('2026-01-01'), '2026-12-25')).toBe(false);
    expect(remindCopy(seen, saved('2026-01-01'), '2026-12-31')).toBe(true);
    const later = postponed(seen, TODAY);
    expect(remindCopy(later, saved('2026-01-01'), TODAY)).toBe(false);
    expect(remindCopy(later, saved('2026-01-01'), '2027-01-22')).toBe(false);
    expect(remindCopy(later, saved('2026-01-01'), '2027-01-23')).toBe(true);
  });

  it('una copia no hace retroceder la fecha de otra más reciente', () => {
    expect(copied({ last: '2026-12-01', quiet: '2027-01-01' }, TODAY, TODAY)).toEqual({ last: TODAY });
    expect(copied({ last: TODAY }, '2026-12-01', TODAY).last).toBe(TODAY);
  });

  it('la última copia nunca es de un día que no ha llegado', () => {
    expect(copied({}, '2027-06-01', TODAY).last).toBe(TODAY);
    expect(copied({ last: '2027-06-01' }, '2026-12-01', TODAY).last).toBe(TODAY);
  });

  it('una copia importada cuenta como última solo si trae datos y el dispositivo estaba vacío', () => {
    const copy = { exportedAt: '2026-12-01T12:00:00Z', logs: [1] };
    expect(imported({}, copy, true, TODAY).last).toBe('2026-12-01');
    expect(imported({}, copy, false, TODAY)).toEqual({});
    expect(imported({}, { ...copy, logs: [] }, true, TODAY)).toEqual({});
    expect(imported({}, { ...copy, exportedAt: 'ayer' }, true, TODAY)).toEqual({});
    expect(imported({}, { ...copy, exportedAt: '2027-06-01T10:00:00Z' }, true, TODAY).last).toBe(TODAY);
  });

  it('pide protección tras el primer guardado y, si no se concede, no insiste hasta 30 días después', () => {
    expect(shouldAsk({}, TODAY)).toBe(true);
    expect(shouldAsk({ asked: TODAY }, TODAY)).toBe(false);
    expect(shouldAsk({ asked: '2026-11-24' }, TODAY)).toBe(true);
  });

  it('el primer guardado es el del registro más antiguo por hora, no por fecha', () => {
    expect(oldestSave([{ updatedAt: at('2026-12-02') }, { updatedAt: at('2026-12-01') }])).toBe('2026-12-01');
    expect(oldestSave([])).toBeNull();
  });
});
