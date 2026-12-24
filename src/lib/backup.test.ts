import { describe, expect, it } from 'vitest';
import { makeBackup, parseBackup, readLog } from './backup';
import type { DayLog } from './cycle';
import type { Pause } from './pause';

const log = { date: '2026-01-05', flow: 'medium', symptoms: [{ id: 's-1', severity: 2 }], updatedAt: 1 };
const DAMAGED = 'Esta copia está dañada y no he importado nada. Prueba con otra.';
const sym = { id: 's-1', name: 'Cólicos', order: 0 };

describe('parseBackup', () => {
  it('acepta una copia generada por la propia app', () => {
    const text = JSON.stringify(makeBackup([log as never], [sym]));
    expect(parseBackup(text).logs).toHaveLength(1);
  });

  it('conserva los síntomas ocultos y acepta copias antiguas sin ese campo', () => {
    const hidden = { ...sym, id: 'c-1', hidden: true };
    const back = parseBackup(JSON.stringify(makeBackup([log as never], [sym, hidden])));
    expect(back.symptoms).toEqual([sym, hidden]);
  });

  it('rechaza un campo de oculto que no sea sí o no', () => {
    const text = JSON.stringify(makeBackup([], [sym, { ...sym, hidden: 'si' as never }]));
    expect(() => parseBackup(text)).toThrow(DAMAGED);
  });

  it('rechaza JSON roto', () => {
    expect(() => parseBackup('{nope')).toThrow('No pude leer');
  });

  it('rechaza archivos de otra app', () => {
    expect(() => parseBackup(JSON.stringify({ app: 'Otra', version: 1, logs: [], symptoms: [] }))).toThrow('no es una copia');
  });

  it('rechaza un registro con flujo inventado y no importa nada', () => {
    const bad = { ...log, flow: 'mucho' };
    expect(() => parseBackup(JSON.stringify({ app: 'Panda Rojo', version: 1, logs: [bad], symptoms: [sym] }))).toThrow(DAMAGED);
  });

  it('rechaza dolor fuera de rango', () => {
    const bad = { ...log, pain: 11 };
    expect(() => parseBackup(JSON.stringify({ app: 'Panda Rojo', version: 1, logs: [bad], symptoms: [] }))).toThrow(DAMAGED);
  });

  it('rechaza fechas que no son YYYY-MM-DD', () => {
    const bad = { ...log, date: '05/01/2026' };
    expect(() => parseBackup(JSON.stringify({ app: 'Panda Rojo', version: 1, logs: [bad], symptoms: [] }))).toThrow(DAMAGED);
  });

  it('dice qué hacer si la copia es de una versión más nueva o le faltan partes', () => {
    const copy = { app: 'Panda Rojo', version: 1, logs: [], symptoms: [] };
    expect(() => parseBackup(JSON.stringify({ ...copy, version: 9 }))).toThrow('Actualiza Panda Rojo');
    expect(() => parseBackup(JSON.stringify({ ...copy, version: 'x' }))).toThrow(DAMAGED);
    expect(() => parseBackup(JSON.stringify({ ...copy, logs: undefined }))).toThrow(DAMAGED);
  });
});

describe('sangrado sin anotar en la copia', () => {
  const unset = { date: '2026-01-06', pain: 4, symptoms: [], updatedAt: 2 };
  const none = { ...unset, date: '2026-01-07', flow: 'none' as const };

  it('va y vuelve sin confundirse con «Ninguno»', () => {
    const { logs } = parseBackup(JSON.stringify(makeBackup([unset, none], [])));
    expect(logs).toEqual([unset, none]);
    expect('flowUnset' in logs[0]).toBe(false);
  });

  it('la versión publicada exige un sangrado: lo lee como «none» y la marca aparte no le estorba', () => {
    const { version, logs } = JSON.parse(JSON.stringify(makeBackup([unset], [])));
    expect(version).toBe(1);
    expect(logs).toEqual([{ ...unset, flow: 'none', flowUnset: true }]);
  });

  it('al leer un registro con la marca vuelve a quedar sin anotar; si luego se anotó sangrado, manda el sangrado', () => {
    expect(readLog({ ...unset, flow: 'none', flowUnset: true })).toEqual(unset);
    expect(readLog({ ...unset, flow: 'light', flowUnset: true }).flow).toBe('light');
    expect(readLog(none)).toBe(none);
  });

  it('acepta también un registro sin el campo', () => {
    expect(parseBackup(JSON.stringify({ app: 'Panda Rojo', version: 1, logs: [unset], symptoms: [] })).logs).toEqual([unset]);
  });
});

describe('correcciones y pausas en la copia', () => {
  const fixed = { ...log, period: true, counts: true, instead: ['2026-01-04'], from: { counts: '2026-01-04' }, off: { period: false, counts: false, gap: true }, whole: { next: '2026-03-01', counts: true } };
  const pauses = [{ from: '2026-01-01', to: '2026-02-01', reason: 'embarazo' as const }];

  it('van y vuelven', () => {
    const back = parseBackup(JSON.stringify(makeBackup([fixed as never], [], pauses)));
    expect(back.logs).toEqual([fixed]);
    expect(back.pauses).toEqual(pauses);
  });

  it('una copia sin ellas, como las de la versión publicada, sigue valiendo', () => {
    expect(parseBackup(JSON.stringify({ app: 'Panda Rojo', version: 1, logs: [log], symptoms: [] })).pauses).toEqual([]);
  });

  it('la versión publicada la importa: misma versión, registros completos y los campos de siempre', () => {
    const copy = JSON.parse(JSON.stringify(makeBackup([fixed as never], [sym], pauses)));
    expect(copy).toMatchObject({ app: 'Panda Rojo', version: 1, logs: [log], symptoms: [sym] });
  });

  it('una pausa con fechas futuras no entra, y dice qué hacer', () => {
    const copy = (p: Pause) => JSON.stringify(makeBackup([], [], [p]));
    for (const p of [{ from: '2099-01-01' }, { from: '2026-01-01', to: '2099-01-01' }]) {
      expect(() => parseBackup(copy(p), '2026-03-01')).toThrow(/Mira si la fecha de este dispositivo es la de hoy/);
    }
    // Hecha hoy en otro huso, puede ser de «mañana».
    expect(parseBackup(copy({ from: '2026-03-02' }), '2026-03-01').pauses).toHaveLength(1);
    expect(() => parseBackup(copy({ from: '2026-02-31', to: '2026-03-05' }), '2026-03-10')).toThrow(DAMAGED);
  });

  it('rechaza una corrección o una pausa que no se entiende', () => {
    const copy = { app: 'Panda Rojo', version: 1, logs: [log], symptoms: [] };
    for (const bad of [{ logs: [{ ...log, period: 'no' }] }, { logs: [{ ...log, counts: 1 }] }, { logs: [{ ...log, gap: 1 }] }, { logs: [{ ...log, instead: ['ayer'] }] }, { logs: [{ ...log, instead: 'x' }] }, { logs: [{ ...log, from: { period: 'x' } }] }, { logs: [{ ...log, off: { period: 1 } }] }, { logs: [{ ...log, off: 3 }] }, { logs: [{ ...log, whole: 3 }] }, { logs: [{ ...log, whole: { counts: true } }] }, { pauses: {} }, { pauses: [{ from: 'ayer' }] }, { pauses: [{ from: '2026-01-01', reason: 'x' }] }, { pauses: [{ from: '2026-01-01' }, { from: '2026-02-01' }] }]) {
      expect(() => parseBackup(JSON.stringify({ ...copy, ...bad }))).toThrow(DAMAGED);
    }
  });
});

describe('regla sin detallar en la copia', () => {
  const some = { date: '2026-01-06', flow: 'some' as const, symptoms: [], updatedAt: 2 };

  it('la versión publicada la lee como sangrado de regla: «leve» y una marca que no conoce', () => {
    const { version, logs } = JSON.parse(JSON.stringify(makeBackup([some], [])));
    expect(version).toBe(1);
    expect(logs).toEqual([{ ...some, flow: 'light', flowSome: true }]);
  });

  it('va y vuelve sin confundirse con «Leve»', () => {
    const light = { ...some, date: '2026-01-07', flow: 'light' as const };
    const { logs } = parseBackup(JSON.stringify(makeBackup([some, light], [])));
    expect(logs).toEqual([some, light]);
    expect('flowSome' in logs[0]).toBe(false);
  });

  it('si después se detalló, manda lo detallado', () => {
    expect(readLog({ ...some, flow: 'heavy', flowSome: true })).toEqual({ ...some, flow: 'heavy' });
  });
});

describe('regla de duración desconocida en la copia', () => {
  it('va y vuelve, y si viene dañada no se importa', () => {
    const log: DayLog = { date: '2026-05-01', flow: 'some', atLeast: true, symptoms: [], updatedAt: 1 };
    const copy = JSON.stringify(makeBackup([log], []));
    expect(parseBackup(copy).logs).toEqual([log]);
    expect(() => parseBackup(copy.replace('"atLeast":true', '"atLeast":"sí"'))).toThrow('dañada');
  });
});
