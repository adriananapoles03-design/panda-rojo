import { describe, expect, it } from 'vitest';
import type { DayLog } from './cycle';
import { draftToLog, hasOther, joinNotes, mergeDraft, parseBases, parseDrafts, pendingDrafts, rebaseOn, sameDraft, stringifyDrafts, toDraft, withDraft, undoDraft, type Draft } from './drafts';

const log = (date: string, extra: Partial<DayLog> = {}): DayLog => ({ date, flow: 'none', symptoms: [], updatedAt: 0, ...extra });

describe('hasOther', () => {
  const only = (extra: Partial<DayLog>) => hasOther(log('2026-12-22', { flow: undefined, ...extra }));

  it('marca los síntomas, haya o no sangrado', () => {
    const symptoms = [{ id: 's-1', severity: 1 as const }];
    expect(only({ symptoms })).toBe(true);
    expect(only({ symptoms, flow: 'none' })).toBe(true);
    expect(only({ symptoms, flow: 'heavy' })).toBe(true);
  });

  it('marca lo anotado sin decir nada del sangrado, también un 0', () => {
    for (const extra of [{ pain: 0 }, { energy: 1 }, { mood: 3 }, { sleepHours: 0 }, { notes: 'Con té' }, { medication: ['ibuprofeno'] }]) expect(only(extra)).toBe(true);
  });

  it('con el sangrado anotado ya se ve ese día', () => {
    expect(only({ flow: 'none', pain: 5, mood: 2, sleepHours: 7, medication: ['ibuprofeno'] })).toBe(false);
  });

  it('una nota se marca siempre: si no, no habría forma de encontrarla', () => {
    for (const flow of ['none', 'spotting', 'some', 'light', 'heavy'] as const) expect(only({ flow, notes: 'Con té' })).toBe(true);
    expect(only({ flow: 'none', notes: '  ' })).toBe(false);
  });

  it('un registro sin ningún dato no tiene nada que marcar', () => {
    for (const extra of [{}, { notes: '  ' }, { notes: '', medication: [] }, { medication: [' '] }]) expect(only(extra)).toBe(false);
    expect(hasOther(undefined)).toBe(false);
  });
});

describe('borradores', () => {
  it('sobreviven a guardarlos y leerlos', () => {
    const draft = { ...toDraft(undefined), pain: 0, sleepHours: 99, symptoms: [{ id: 's-1', severity: 2 as const }], notes: 'Con té' };
    const read = parseDrafts(stringifyDrafts(new Map([['2026-12-22', draft]])));
    expect(read.get('2026-12-22')).toEqual(draft);
    expect(sameDraft(read.get('2026-12-22')!, draft)).toBe(true);
  });

  it('recuerdan de qué día partían, y la versión publicada los lee igual', () => {
    const from = toDraft(log('2026-12-22', { flow: 'some', notes: 'antes' }));
    const text = withDraft(null, '2026-12-22', { ...from, pain: 3 }, [from])!;
    expect(parseDrafts(text).get('2026-12-22')).toEqual({ ...from, pain: 3 });
    expect(parseBases(text).get('2026-12-22')).toEqual([from]);
    // Al tocar otro día, este no olvida el suyo; al seguir escribiendo, tampoco.
    const more = withDraft(withDraft(text, '2026-12-21', from), '2026-12-22', { ...from, pain: 4 })!;
    expect(parseBases(more)).toEqual(new Map([['2026-12-22', [from]]]));
    for (const from of [null, 7, [], [null], {}]) expect(parseBases(JSON.stringify({ '2026-12-22': { pain: 1, from } })).size).toBe(0);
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

  it('al escribir uno respeta los que guardó otra copia de la app', () => {
    const a = { ...toDraft(undefined), notes: 'a' };
    const b = { ...toDraft(undefined), notes: 'b' };
    const other = stringifyDrafts(new Map([['2026-12-21', a], ['2026-12-22', a]]));
    expect(parseDrafts(withDraft(other, '2026-12-22', b))).toEqual(new Map([['2026-12-21', a], ['2026-12-22', b]]));
    expect(parseDrafts(withDraft(other, '2026-12-22'))).toEqual(new Map([['2026-12-21', a]]));
    expect(withDraft('{mal', '2026-12-22')).toBeNull(); // no queda ninguno
  });

  it('un día nuevo empieza sin sangrado anotado, y «Ninguno» es una elección', () => {
    expect(toDraft(undefined).flow).toBeUndefined();
    expect(toDraft(log('2026-12-22')).flow).toBe('none');
    const none = { ...toDraft(undefined), flow: 'none' as const };
    expect(sameDraft(toDraft(undefined), none)).toBe(false);
    expect(parseDrafts(stringifyDrafts(new Map([['2026-12-22', none]]))).get('2026-12-22')!.flow).toBe('none');
    expect(parseDrafts('{"2026-12-22":{"pain":3}}').get('2026-12-22')!.flow).toBeUndefined();
  });

  it('de un borrador sale el registro, sin huecos ni nombres repetidos', () => {
    const draft = { ...toDraft(undefined), pain: 0, medication: ' Ibuprofeno, ,ibuprofeno', notes: '  ' };
    expect(draftToLog('2026-12-22', draft)).toEqual({ date: '2026-12-22', pain: 0, symptoms: [], medication: ['Ibuprofeno'] });
  });

  it('sin nada anotado no hay registro; «Ninguno» o un dolor de 0 sí son algo', () => {
    const empty = toDraft(undefined);
    expect(draftToLog('2026-12-22', empty)).toBeNull();
    expect(draftToLog('2026-12-22', { ...empty, notes: ' ', medication: ' , ' })).toBeNull();
    expect(draftToLog('2026-12-22', { ...empty, flow: 'none' })).not.toBeNull();
    expect(draftToLog('2026-12-22', { ...empty, pain: 0 })).not.toBeNull();
    expect(draftToLog('2026-12-22', { ...empty, sleepHours: 0 })).not.toBeNull();
  });

  describe('deshacer cuando ya se ha escrito algo más', () => {
    const empty = toDraft(undefined);
    const rich = toDraft(log('2026-12-22', { flow: 'medium', pain: 7, symptoms: [{ id: 's-1', severity: 2 }], medication: ['x'], notes: 'importante' }));

    it('sin nada nuevo vuelve lo de antes, igual', () => {
      expect(sameDraft(mergeDraft(rich, empty, empty), rich)).toBe(true);
    });

    it('tras borrar, lo recuperado gana solo los campos anotados después', () => {
      const merged = mergeDraft(rich, { ...empty, energy: 3, pain: 0 }, empty);
      expect(merged).toEqual({ ...rich, energy: 3, pain: 0 });
      expect(Object.keys(merged)).toEqual(Object.keys(rich)); // sameDraft depende del orden
    });

    it('síntomas, medicación y nota se suman: nada de lo escrito se pierde', () => {
      const after = { ...empty, symptoms: [{ id: 's-2', severity: 1 as const }, { id: 's-1', severity: 3 as const }], medication: 'X, y', notes: 'después' };
      expect(mergeDraft(rich, after, empty)).toEqual({
        ...rich,
        symptoms: [{ id: 's-1', severity: 3 }, { id: 's-2', severity: 1 }],
        medication: 'x, y',
        notes: 'importante\ndespués',
      });
    });

    it('la misma nota escrita otra vez no se duplica', () => {
      expect(mergeDraft(rich, { ...empty, notes: 'importante ' }, empty).notes).toBe('importante');
    });

    it('tras descartar, compara con lo guardado: también cuenta lo que se quitó', () => {
      const discarded = { ...rich, energy: 4, notes: 'importante y más' };
      const after = { ...rich, pain: undefined, symptoms: [], medication: '' };
      expect(mergeDraft(discarded, after, rich)).toEqual({ ...discarded, pain: undefined, symptoms: [], medication: '' });
    });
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

describe('borrador de una regla sin detallar', () => {
  const some = { ...toDraft(undefined), flow: 'some' as const, notes: 'x' };

  it('va y vuelve, y la versión publicada lee «Leve» en vez de perder el sangrado', () => {
    const text = stringifyDrafts(new Map([['2026-12-22', some]]));
    expect(parseDrafts(text).get('2026-12-22')).toEqual(some);
    expect(JSON.parse(text)['2026-12-22']).toMatchObject({ flow: 'light', notes: 'x' });
  });
});

/** Lo que queda sin guardar cuando el registro pasa de `from` a `to`. */
const rebase = (draft: Draft, from?: DayLog, to?: DayLog) => {
  const next = rebaseOn(draft, [toDraft(from)], toDraft(to));
  return sameDraft(next, toDraft(to)) ? undefined : next;
};

describe('el registro cambió por debajo', () => {
  const log = (extra: Partial<DayLog>): DayLog => ({ date: '2026-05-01', symptoms: [], updatedAt: 1, ...extra });

  it('el borrador parte de lo nuevo y conserva solo lo que ella cambió', () => {
    const mine = { ...toDraft(undefined), pain: 6 };
    expect(rebase(mine, undefined, log({ flow: 'some' }))).toEqual({ ...mine, flow: 'some' });
    expect(rebase({ ...mine, flow: 'heavy' }, undefined, log({ flow: 'some' }))?.flow).toBe('heavy');
    expect(rebase({ ...toDraft(log({ flow: 'some' })), pain: 6 }, log({ flow: 'some' }), undefined)).toEqual(mine);
  });

  it('si ya no cambia nada, no queda borrador; si el registro es el mismo, ni se toca', () => {
    expect(rebase({ ...toDraft(undefined), pain: 6 }, undefined, log({ pain: 6 }))).toBeUndefined();
    const mine = { ...toDraft(undefined), notes: 'a' };
    expect(rebase(mine, log({ notes: 'b' }), log({ notes: 'b', updatedAt: 2 }))).toBe(mine);
  });

  it('de la nota, cada línea que ella cambió sustituye a la de antes, sin repetirla ni quitar lo nuevo', () => {
    const notes = (from: string, to: string, draft: string) => rebase({ ...toDraft(undefined), notes: draft }, log({ notes: from }), log({ notes: to }))?.notes;
    expect(notes('mía', 'copia\nmía', 'mía y borrador')).toBe('copia\nmía y borrador');
    expect(notes('dolor fuerte', 'dolor fuerte\ncopia', 'dolor leve')).toBe('copia\ndolor leve');
    expect(notes('a', 'a\ncopia', 'a\nb')).toBe('a\ncopia\nb');
    expect(notes('normal', 'normal\nmal', 'normal\nbien')).toBe('normal\nmal\nbien');
  });
});

describe('con algo mandado guardar', () => {
  const day = (extra: Partial<Draft>): Draft => ({ ...toDraft(undefined), ...extra });

  it('lo que vuelve a como estaba también es un cambio suyo, llegara o no lo de antes', () => {
    const was = day({ pain: 8, notes: 'nota', symptoms: [{ id: 's-1', severity: 3 }], medication: 'A' });
    const sent = day({ pain: 3, notes: 'nota\nequivocada', medication: 'A, B' });
    for (const saved of [was, sent]) expect(rebaseOn(was, [was, sent], saved)).toEqual(was);
  });

  it('lo que no ha tocado sale de lo guardado', () => {
    const [was, sent] = [day({ pain: 8, mood: 1 }), day({ pain: 3, mood: 1 })];
    expect(rebaseOn({ ...was }, [was, sent], day({ pain: 3, mood: 5, notes: 'otra' }))).toEqual(day({ pain: 8, mood: 5, notes: 'otra' }));
  });
});

describe('notas de dos sitios', () => {
  const note = (notes: string) => ({ ...toDraft(undefined), notes });
  it('no repite lo que una ya contiene, y si no, las suma', () => {
    expect(mergeDraft(note('me duele'), note('me duele mucho'), note('')).notes).toBe('me duele mucho');
    expect(mergeDraft(note('me duele mucho, hoy'), note('me duele'), note('')).notes).toBe('me duele mucho, hoy');
    const once = mergeDraft(note('fuera'), note('aquí'), note(''));
    expect(once.notes).toBe('fuera\naquí');
    expect(mergeDraft(note('fuera'), once, note('')).notes).toBe('fuera\naquí');
  });

  it('unidas en otro orden, o con un trozo en común, no crecen ni repiten', () => {
    const join = (a: string, b: string) => mergeDraft(note(a), note(b), note('')).notes;
    expect(join('uno\ndos', 'dos\nuno')).toBe('uno\ndos');
    expect(join('uno\ndos', 'dos\n\ntres')).toBe('uno\ndos\n\ntres');
    expect(joinNotes('uno', ' ')).toBe('uno');
  });

  it('una nota corta no se da por dicha si solo es un trozo de otra', () => {
    for (const [long, short] of [['Día normal', 'mal'], ['No muy bien', 'bien'], ['Dolor 10', 'Dolor 1'], ['fiebre 38,5', 'fiebre 38'], ['hoy me duele mucho', 'me duele'], ['ñandú', 'ñ']]) {
      expect(joinNotes(long, short)).toBe(`${long}\n${short}`);
      expect(joinNotes(short, long)).toBe(`${short}\n${long}`);
    }
    // Una línea que sigue donde acababa otra ocupa su sitio.
    expect(joinNotes('me duele\ncena', 'me duele mucho\nte')).toBe('me duele mucho\ncena\nte');
  });
});

describe('un borrador al importar y deshacer', () => {
  const log = (rest: object) => ({ date: '2026-05-01', symptoms: [], updatedAt: 1, ...rest });
  const mine = { ...toDraft(log({ pain: 2 })), pain: 5 };

  it('deshacer lo devuelve, también si la copia traía justo lo que ella iba a guardar', () => {
    for (const brought of [log({ pain: 7, notes: 'copia' }), log({ pain: 5 })]) {
      const left = rebase(mine, log({ pain: 2 }), brought);
      expect(undoDraft(mine, left, left, brought, brought, log({ pain: 2 }))).toEqual(mine);
    }
  });

  it('lo que escribió después de importar también se queda', () => {
    const brought = log({ pain: 5 });
    const now = { ...toDraft(brought), notes: 'más' };
    expect(undoDraft(mine, undefined, now, brought, brought, log({ pain: 2 }))).toEqual({ ...mine, notes: 'más' });
  });

  it('si después lo guardó o lo descartó, no vuelve', () => {
    const brought = log({ pain: 7 });
    const saved = log({ pain: 5 });
    expect(undoDraft(mine, mine, undefined, brought, saved, saved)).toBeUndefined();
    expect(undoDraft(mine, mine, undefined, brought, brought, log({ pain: 2 }))).toBeUndefined();
  });
});
