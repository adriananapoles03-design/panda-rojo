import { describe, expect, it } from 'vitest';
import { addByName, DEFAULT_SYMPTOMS, isDefaultList, keyIn, knowsTaps, nameIn, mergeSymptoms, restoreList, symptomsFor, type Symptom } from './symptoms';

const own: Symptom = { id: 'c-1', name: 'Migraña', order: 8 };
const list = [...DEFAULT_SYMPTOMS, own];
const hide = (id: string, from = list) => from.map((s) => (s.id === id ? { ...s, hidden: true } : s));
const names = (xs: Symptom[]) => xs.map((s) => s.name);

describe('symptomsFor', () => {
  it('un síntoma oculto solo se ve en los días que lo tienen', () => {
    expect(names(symptomsFor(hide('c-1'), []))).not.toContain('Migraña');
    expect(names(symptomsFor(hide('c-1'), ['c-1']))).toContain('Migraña');
  });

  it('los de fábrica borrados por versiones anteriores recuperan su nombre donde se usaron', () => {
    const old = list.filter((s) => s.id !== 's-1');
    expect(names(symptomsFor(old, []))).not.toContain('Cólicos');
    expect(names(symptomsFor(old, ['s-1']))).toContain('Cólicos');
  });

  it('los propios ya borrados se muestran como «Síntoma quitado»', () => {
    const shown = symptomsFor(DEFAULT_SYMPTOMS, ['c-9', 's-1']);
    expect(shown).toHaveLength(9);
    expect(shown[8]).toMatchObject({ id: 'c-9', name: 'Síntoma quitado' });
  });
});

describe('el mismo síntoma creado en dos móviles', () => {
  const twins = [...list, { ...own, id: 'c-2', name: ' migrana', order: 9 }];

  it('se ofrece una sola vez, y en su día se ve el que ese día tiene', () => {
    expect(names(symptomsFor(twins, []))).toEqual(names(list));
    expect(symptomsFor(twins, ['c-2']).filter((s) => s.id.startsWith('c-')).map((s) => s.id)).toEqual(['c-2']);
  });

  it('se reconoce por el nombre; sin nombre, por el id', () => {
    const key = keyIn(twins);
    expect(key('c-1')).toBe(key('c-2'));
    expect(key('c-8')).not.toBe(key('c-9'));
    expect(keyIn([])('s-1')).toBe(key('s-1')); // los de fábrica no se pierden
    expect(nameIn(hide('c-1', twins), 'c-1')).toBe(' migrana'); // antes el que se ve
    expect([nameIn(list, 'c-9'), nameIn([], 's-1')]).toEqual(['Síntoma quitado', 'Cólicos']);
  });
});

describe('nombres repetidos en un mismo día', () => {
  const twin = { ...own, id: 'c-2', name: 'migrana' };

  it('no ofrece uno visible si el día ya tiene otro con el mismo nombre', () => {
    const shown = symptomsFor([...DEFAULT_SYMPTOMS, { ...own, hidden: true }, twin], ['c-1']);
    expect(shown.filter((s) => s.name.startsWith('Migr') || s.name === 'migrana').map((s) => s.id)).toEqual(['c-1']);
    // También con uno de fábrica que una versión anterior borró.
    const lost = [...DEFAULT_SYMPTOMS.slice(1), { ...own, name: 'Cólicos' }];
    expect(names(symptomsFor(lost, ['s-1'])).filter((n) => n === 'Cólicos')).toHaveLength(1);
  });

  it('si el día tiene los dos, se ven los dos; y en otro día se ofrece el visible', () => {
    const both = [{ ...own, hidden: true }, twin];
    expect(symptomsFor(both, ['c-1', 'c-2']).map((s) => s.id)).toEqual(['c-1', 'c-2']);
    expect(symptomsFor(both, []).map((s) => s.id)).toEqual(['c-2']);
  });
});

describe('addByName', () => {
  it('añade uno nuevo al final, sin espacios sobrantes', () => {
    expect(addByName(list, '  Mareo   fuerte ', 'c-2')).toEqual({
      result: 'new',
      symptom: { id: 'c-2', name: 'Mareo fuerte', order: 9 },
    });
    expect(addByName([], 'Mareo', 'c-2').symptom.order).toBe(0);
  });

  it('uno visible no se duplica, aunque cambien mayúsculas, acentos o espacios', () => {
    for (const name of ['MIGRAÑA', 'migrana', ' migraña ', 'migraña'.normalize('NFD')]) {
      expect(addByName(list, name, 'c-2')).toEqual({ result: 'same', symptom: own });
    }
    expect(addByName(list, 'dolor  de CABEZA', 'c-2').symptom.id).toBe('s-2');
    expect(addByName(list, 'colicos', 'c-2').symptom.id).toBe('s-1');
  });

  it('uno oculto vuelve con su mismo id', () => {
    expect(addByName(hide('c-1'), 'migraña', 'c-2')).toEqual({ result: 'back', symptom: { ...own, hidden: false } });
  });

  it('uno de fábrica borrado por una versión anterior vuelve con su id de siempre', () => {
    const old = list.filter((s) => s.id !== 's-1');
    expect(addByName(old, 'cólicos', 'c-2')).toEqual({ result: 'back', symptom: { ...DEFAULT_SYMPTOMS[0], hidden: false } });
  });

  it('si había dos iguales y uno está oculto, manda el visible', () => {
    const twins = [{ ...own, hidden: true }, { ...own, id: 'c-3' }];
    expect(addByName(twins, 'Migraña', 'c-4')).toMatchObject({ result: 'same', symptom: { id: 'c-3' } });
  });
});

describe('restoreList', () => {
  it('vuelven los de fábrica y los propios se ocultan sin perderse', () => {
    const out = restoreList([{ ...DEFAULT_SYMPTOMS[0], hidden: true }, own]);
    expect(out.filter((s) => !s.hidden)).toEqual(DEFAULT_SYMPTOMS);
    expect(out.find((s) => s.id === 'c-1')).toEqual({ ...own, hidden: true });
  });
});

describe('mergeSymptoms', () => {
  it('con la lista de fábrica sin tocar, como en un móvil nuevo, vale la de la copia', () => {
    const copy = [own, ...DEFAULT_SYMPTOMS.slice(1), { ...DEFAULT_SYMPTOMS[0], hidden: true }];
    expect(mergeSymptoms(DEFAULT_SYMPTOMS, copy)).toEqual(copy);
    expect(mergeSymptoms(DEFAULT_SYMPTOMS, [own])).toEqual([own, ...DEFAULT_SYMPTOMS.map((s) => ({ ...s, hidden: true }))]);
  });

  it('si aquí ya se cambió, se queda como está: solo entra lo que falta, sin repetir nombres', () => {
    const mine = [{ ...DEFAULT_SYMPTOMS[0], hidden: true }, ...DEFAULT_SYMPTOMS.slice(1), own];
    const copy = [...DEFAULT_SYMPTOMS, { ...own, id: 'c-7', name: 'Mareo' }, { ...own, id: 'c-8', name: own.name.toUpperCase() }];
    expect(mergeSymptoms(mine, copy)).toEqual([...mine, copy[8], { ...copy[9], hidden: true }]);
    expect(mergeSymptoms(mine, DEFAULT_SYMPTOMS)).toEqual(mine);
  });

  it('una copia sin síntomas deja la lista como estaba', () => {
    expect(mergeSymptoms(list, [])).toEqual(list);
  });
});

describe('lo que ya no hace falta ofrecer ni explicar', () => {
  it('restaurar solo tiene sentido si la lista a la vista cambió', () => {
    expect(isDefaultList(DEFAULT_SYMPTOMS)).toBe(true);
    expect(isDefaultList(restoreList(list))).toBe(true); // el propio queda oculto
    expect(isDefaultList(list)).toBe(false);
    expect(isDefaultList(DEFAULT_SYMPTOMS.map((s, i) => (i ? s : { ...s, hidden: true })))).toBe(false);
  });

  it('quien ya marcó algo moderado o intenso en 3 días conoce los toques', () => {
    const day = (severity: 1 | 2 | 3) => ({ symptoms: [{ id: 's-1', severity }] });
    expect(knowsTaps([])).toBe(false);
    expect(knowsTaps([day(1), day(1), day(1), day(2), day(3)])).toBe(false);
    expect(knowsTaps([day(2), day(3), day(2)])).toBe(true);
  });
});
