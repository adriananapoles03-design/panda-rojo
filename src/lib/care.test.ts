import { describe, expect, it } from 'vitest';
import { copied, copyAge, oldestSave, parseCare, postponed, remindCopy, shouldAsk, shown } from './care';

const TODAY = '2026-12-24';

describe('cuidado de los datos', () => {
  it('lee lo guardado y de lo dañado conserva lo que se entiende', () => {
    expect(parseCare('{"last":"2026-12-01","quiet":"2027-01-01"}')).toEqual({ last: '2026-12-01', quiet: '2027-01-01' });
    expect(parseCare('{"last":"ayer","asked":"2026-12-01","otra":1}')).toEqual({ asked: '2026-12-01' });
    for (const text of [null, '', '{mal', 'null', '7']) expect(parseCare(text)).toEqual({});
  });

  it('dice con palabras cuándo fue la última copia', () => {
    expect(copyAge(undefined, TODAY)).toBe('nunca');
    expect(copyAge(TODAY, TODAY)).toBe('hoy');
    expect(copyAge('2026-12-23', TODAY)).toBe('ayer');
    expect(copyAge('2026-11-14', TODAY)).toBe('hace 40 días');
    expect(copyAge('2026-12-25', TODAY)).toBe('hoy'); // el reloj cambió
  });

  it('recuerda la copia solo pasados 30 días', () => {
    expect(remindCopy({ last: '2026-11-24' }, '2026-01-01', TODAY)).toBe(false); // 30 justos
    expect(remindCopy({ last: '2026-11-23' }, '2026-01-01', TODAY)).toBe(true);
  });

  it('sin copias, cuenta desde el primer guardado; sin datos, calla', () => {
    expect(remindCopy({}, '2026-12-01', TODAY)).toBe(false);
    expect(remindCopy({}, '2026-11-01', TODAY)).toBe(true);
    expect(remindCopy({}, null, TODAY)).toBe(false);
    expect(remindCopy({ last: '2026-01-01' }, null, TODAY)).toBe(false);
  });

  it('no sale a diario: visto un día, vuelve a la semana; con «Ahora no», a los 30 días', () => {
    const seen = shown({}, TODAY);
    expect(remindCopy(seen, '2026-01-01', TODAY)).toBe(true); // sigue ese mismo día
    expect(shown(seen, TODAY)).toBe(seen);
    expect(remindCopy(seen, '2026-01-01', '2026-12-25')).toBe(false);
    expect(remindCopy(seen, '2026-01-01', '2026-12-31')).toBe(true);
    const later = postponed(seen, TODAY);
    expect(remindCopy(later, '2026-01-01', TODAY)).toBe(false);
    expect(remindCopy(later, '2026-01-01', '2027-01-22')).toBe(false);
    expect(remindCopy(later, '2026-01-01', '2027-01-23')).toBe(true);
  });

  it('una copia no hace retroceder la fecha de otra más reciente', () => {
    expect(copied({ last: '2026-12-01', quiet: '2027-01-01' }, TODAY)).toEqual({ last: TODAY });
    expect(copied({ last: TODAY }, '2026-12-01').last).toBe(TODAY);
  });

  it('pide protección tras el primer guardado y, si no se concede, no insiste hasta 30 días después', () => {
    expect(shouldAsk({}, TODAY)).toBe(true);
    expect(shouldAsk({ asked: TODAY }, TODAY)).toBe(false);
    expect(shouldAsk({ asked: '2026-11-24' }, TODAY)).toBe(true);
  });

  it('el primer guardado es el del registro más antiguo por hora, no por fecha', () => {
    const at = (iso: string) => new Date(`${iso}T12:00`).getTime();
    expect(oldestSave([{ updatedAt: at('2026-12-02') }, { updatedAt: at('2026-12-01') }])).toBe('2026-12-01');
    expect(oldestSave([])).toBeNull();
  });
});
