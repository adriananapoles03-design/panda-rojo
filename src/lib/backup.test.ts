import { describe, expect, it } from 'vitest';
import { makeBackup, parseBackup } from './backup';

const log = { date: '2026-01-05', flow: 'medium', symptoms: [{ id: 's-1', severity: 2 }], updatedAt: 1 };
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
    expect(() => parseBackup(text)).toThrow('Síntoma 2');
  });

  it('rechaza JSON roto', () => {
    expect(() => parseBackup('{nope')).toThrow('No pude leer');
  });

  it('rechaza archivos de otra app', () => {
    expect(() => parseBackup(JSON.stringify({ app: 'Otra', version: 1, logs: [], symptoms: [] }))).toThrow('no es una copia');
  });

  it('rechaza un registro con flujo inventado y no importa nada', () => {
    const bad = { ...log, flow: 'mucho' };
    expect(() => parseBackup(JSON.stringify({ app: 'Panda Rojo', version: 1, logs: [bad], symptoms: [sym] }))).toThrow('Registro 1');
  });

  it('rechaza dolor fuera de rango', () => {
    const bad = { ...log, pain: 11 };
    expect(() => parseBackup(JSON.stringify({ app: 'Panda Rojo', version: 1, logs: [bad], symptoms: [] }))).toThrow('Registro 1');
  });

  it('rechaza fechas que no son YYYY-MM-DD', () => {
    const bad = { ...log, date: '05/01/2026' };
    expect(() => parseBackup(JSON.stringify({ app: 'Panda Rojo', version: 1, logs: [bad], symptoms: [] }))).toThrow('Registro 1');
  });
});
