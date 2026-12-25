import { describe, expect, it } from 'vitest';
import { collected, copied, copyAge, copyText, imported, isOwn, joined, leftOut, met, offerCopy, oldestSave, parseCare, postponed, recounted, remindCopy, shouldAsk, shown, undoCare, waiting, wrote, type Care } from './care';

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

  it('recuerda cuántos panditos se conocen, sin perderlo al hacer una copia', () => {
    for (const pandas of [0, 3]) expect(parseCare(`{"pandas":${pandas}}`)).toEqual({ pandas });
    for (const bad of ['"3"', '-1', '1.5', 'null']) expect(parseCare(`{"pandas":${bad}}`)).toEqual({});
    expect(copied({ asked: TODAY, pandas: 3 }, TODAY, TODAY)).toEqual({ last: TODAY, asked: TODAY, pandas: 3 });
    expect(copied({ pandas: 0 }, TODAY, TODAY).pandas).toBe(0);
  });

  it('recuerda desde qué día espera un pandito, también tras hacer una copia', () => {
    expect(waiting({ pandas: 1 }, TODAY)).toEqual({ pandas: 1, waits: TODAY });
    expect(parseCare(`{"waits":"${TODAY}"}`)).toEqual({ waits: TODAY });
    expect(parseCare('{"waits":"ayer"}')).toEqual({});
    expect(copied({ pandas: 1, waits: TODAY }, TODAY, TODAY)).toEqual({ last: TODAY, pandas: 1, waits: TODAY });
  });

  it('la primera vez da por conocidos los que haya; después, uno pendiente sigue pendiente', () => {
    expect(met({}, 5)).toEqual({ pandas: 5 });
    expect(met({}, 0)).toEqual({ pandas: 0 });
    const one = { pandas: 1 };
    expect(met(one, 2)).toBe(one);
  });

  it('guardar, importar y borrar nunca bajan la cuenta', () => {
    expect(collected({ asked: TODAY }, 3)).toEqual({ asked: TODAY, pandas: 3 });
    const three = { pandas: 3 };
    expect(collected(three, 2)).toBe(three);
  });

  it('corregir deja la cuenta que resulta, aunque baje: la regla de verdad se anunciará', () => {
    expect(recounted({ pandas: 2 }, 2, 1)).toEqual({ pandas: 1 });
    expect(recounted({ pandas: 1 }, 1, 2)).toEqual({ pandas: 2 }); // corregir tampoco gana uno
    expect(recounted({ pandas: 1 }, 2, 1)).toEqual({ pandas: 1 }); // el dudoso no se había dado por conocido
    const waiting = { pandas: 1 };
    expect(recounted(waiting, 2, 2)).toBe(waiting); // nada cambia: lo pendiente sigue pendiente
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
    const copy = { exportedAt: new Date(at('2026-12-01')).toISOString(), logs: [1] }; // mediodía de aquí, en cualquier zona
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

  it('la franja la ofrece al guardar una sola vez: no si hoy ya se vio, ahí o en la tarjeta', () => {
    const logs = saved('2026-10-01');
    expect(offerCopy({}, logs, TODAY)).toBe(true);
    expect(offerCopy(shown({}, TODAY), logs, TODAY)).toBe(false);
    expect(remindCopy(shown({}, TODAY), logs, TODAY)).toBe(true); // la tarjeta sigue
    expect(offerCopy(postponed({}, TODAY), logs, TODAY)).toBe(false);
    expect(offerCopy({ last: TODAY }, logs, TODAY)).toBe(false);
  });
});

describe('reglas añadidas del pasado', () => {
  it('sus panditos se dan por conocidos, y el que estaba pendiente sigue pendiente', () => {
    expect(joined({}, 0, 1).pandas).toBe(1);
    expect(joined({ pandas: 3 }, 3, 4).pandas).toBe(4);
    expect(joined({ pandas: 2 }, 3, 4).pandas).toBe(3);
    expect(joined({ pandas: 5 }, 3, 4).pandas).toBe(5);
  });

  it('«No me acuerdo» se recuerda, también tras hacer una copia', () => {
    expect(parseCare('{"forgot":true}')).toEqual({ forgot: true });
    expect(parseCare('{"forgot":"x"}')).toEqual({});
    expect(copied({ forgot: true }, TODAY, TODAY).forgot).toBe(true);
  });
});

describe('deshacer una importación', () => {
  it('devuelve lo que tocó, salvo lo que haya cambiado después', () => {
    const before = { seen: '2026-05-01', quiet: '2026-05-08', pandas: 1 };
    const after = { last: '2026-05-02', pandas: 5 };
    expect(undoCare(after, before, after)).toEqual(before);
    expect(undoCare({ ...after, pandas: 6, asked: '2026-05-03' }, before, after)).toEqual({ ...before, pandas: 6, asked: '2026-05-03' });
    expect(undoCare(after, {}, after)).toEqual({});
  });
});

describe('las copias hechas en este dispositivo', () => {
  const copy = (n: number) => ({ exportedAt: new Date(Date.UTC(2026, 0, n)).toISOString() });

  it('se reconocen por el momento exacto en que se hicieron, y se recuerdan las últimas', () => {
    let care: Care = { last: TODAY };
    for (let n = 1; n <= 40; n++) care = wrote(care, copy(n).exportedAt);
    expect(care.made).toHaveLength(24);
    expect(isOwn(care, copy(40))).toBe(true);
    expect(isOwn(care, copy(16))).toBe(false);
    expect(isOwn(care, { exportedAt: new Date(Date.UTC(2026, 0, 40) + 1).toISOString() })).toBe(false);
    expect(isOwn({}, copy(1))).toBe(false);
    expect(parseCare(JSON.stringify(care))).toEqual(care);
  });

  it('otra copia, importar y deshacer no las olvidan; lo dañado se ignora', () => {
    const care = wrote({}, copy(1).exportedAt);
    expect(copied(care, TODAY, TODAY).made).toEqual(care.made);
    const known = parseCare(JSON.stringify(care));
    expect(undoCare({ ...parseCare(JSON.stringify(care)), last: TODAY }, known, { ...care, last: TODAY })).toEqual(care);
    for (const made of ['x', {}, null, [1]]) expect(parseCare(JSON.stringify({ made }))).toEqual({});
  });
});

describe('una copia con cambios sin guardar', () => {
  const left = { at: 100, days: ['2026-12-19', TODAY] };

  it('dice qué día no va dentro, y es verdad también después de guardarlo', () => {
    expect(copyText([], TODAY)).toBe('Copia hecha. Guárdala donde solo tú la veas.');
    expect(copyText([TODAY], TODAY)).toBe('Copia hecha, sin los cambios del 24 dic, que estaban sin guardar.');
    expect(copyText(left.days, TODAY)).toBe('Copia hecha, sin los cambios del 24 dic y 1 día más, que estaban sin guardar.');
    expect(copyText(['2025-12-30'], TODAY)).toContain('30 dic 2025');
  });

  it('se recuerda hasta la siguiente copia; lo dañado se ignora', () => {
    expect(parseCare(JSON.stringify({ last: TODAY, left }))).toEqual({ last: TODAY, left });
    for (const bad of [3, null, {}, { at: 'x', days: [TODAY] }, { at: 1, days: ['ayer'] }, { at: 1, days: 'x' }]) expect(parseCare(JSON.stringify({ left: bad }))).toEqual({});
    expect(copied({ left }, TODAY, TODAY)).toEqual({ last: TODAY });
    expect(copied({}, TODAY, TODAY, left)).toEqual({ last: TODAY, left });
  });

  it('solo falta lo que sigue sin guardar o se guardó después; lo descartado, no', () => {
    const logs = [{ date: '2026-12-19', updatedAt: 50 }, { date: TODAY, updatedAt: 200 }];
    expect(leftOut({ left }, logs, [])).toEqual([TODAY]);
    expect(leftOut({ left }, [], ['2026-12-19', '2026-12-20'])).toEqual(['2026-12-19']);
    expect(leftOut({}, logs, [TODAY])).toEqual([]);
  });
});
