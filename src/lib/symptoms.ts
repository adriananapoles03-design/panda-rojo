// Lista de síntomas. Quitar uno solo lo oculta: los días que lo tienen conservan su nombre.
import { same } from './cycle';

export interface Symptom {
  id: string;
  name: string;
  order: number;
  hidden?: boolean; // ya no se ofrece
}

export const DEFAULT_SYMPTOMS: Symptom[] = [
  'Cólicos',
  'Dolor de cabeza',
  'Hinchazón',
  'Acné',
  'Sensibilidad en los pechos',
  'Antojos',
  'Cansancio',
  'Insomnio',
].map((name, i) => ({ id: `s-${i + 1}`, name, order: i }));

/** La lista más lo que le falta de `extra`, que entra oculto. */
const withHidden = (list: Symptom[], extra: Symptom[]): Symptom[] => [
  ...list,
  ...extra.filter((e) => !list.some((s) => s.id === e.id)).map((e) => ({ ...e, hidden: true })),
];

export const tidy = (name: string) => name.trim().replace(/\s+/g, ' ');

/** Dos nombres son el mismo aunque cambien mayúsculas, acentos o espacios. */
export const nameKey = (name: string) => tidy(name).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Síntomas de un día: los de la lista y los que ese día ya tiene, aunque se quitaran. */
export function symptomsFor(list: Symptom[], used: string[]): Symptom[] {
  // Las versiones anteriores los borraban: los de fábrica recuperan su nombre; el de los propios se perdió.
  const lost = used.map((id) => ({ id, name: 'Síntoma quitado', order: 0 }));
  const all = withHidden(withHidden(list, DEFAULT_SYMPTOMS), lost);
  // De cada nombre se ofrece uno, y ninguno si el día ya lo tiene.
  const taken = all.filter((s) => used.includes(s.id)).map((s) => nameKey(s.name));
  return all.filter((s) => used.includes(s.id) || (!s.hidden && !taken.includes(nameKey(s.name)) && taken.push(nameKey(s.name))));
}

/** Con qué se reconoce un síntoma: su nombre, que en otro móvil pudo llevar otro id. Si se perdió, su id. */
export function keyIn(list: Symptom[]): (id: string) => string {
  const names = new Map([...DEFAULT_SYMPTOMS, ...list].map((s) => [s.id, nameKey(s.name)]));
  return (id) => names.get(id) ?? id;
}

/** Cómo se llama; si hay varios iguales, como el que está a la vista. */
export function nameIn(list: Symptom[], id: string): string {
  const key = keyIn(list);
  const same = [...list, ...DEFAULT_SYMPTOMS].filter((s) => key(s.id) === key(id));
  return (same.find((s) => !s.hidden) ?? same[0])?.name ?? 'Síntoma quitado';
}

/** Síntoma que hay que guardar al añadir un nombre: nuevo, recuperado o el que ya estaba a la vista. */
export function addByName(list: Symptom[], name: string, id: string): { result: 'new' | 'back' | 'same'; symptom: Symptom } {
  const clean = tidy(name);
  const same = withHidden(list, DEFAULT_SYMPTOMS).filter((s) => nameKey(s.name) === nameKey(clean));
  const visible = same.find((s) => !s.hidden);
  if (visible) return { result: 'same', symptom: visible };
  if (same.length) return { result: 'back', symptom: { ...same[0], hidden: false } };
  return { result: 'new', symptom: { id, name: clean, order: Math.max(-1, ...list.map((s) => s.order)) + 1 } };
}

/** ¿Se ofrece justo la lista de fábrica? Entonces no hay nada que restaurar. */
export const isDefaultList = (list: Symptom[]) => {
  const ids = (all: Symptom[]) => all.map((s) => s.id).sort().join();
  return ids(symptomsFor(list, [])) === ids(DEFAULT_SYMPTOMS);
};

/** Ha marcado algo moderado o intenso en 3 días: ya sabe que los toques suben la intensidad. Decisión nuestra. */
export const knowsTaps = (logs: { symptoms: { severity: number }[] }[]) =>
  logs.filter((l) => l.symptoms.some((s) => s.severity > 1)).length >= 3;

/** La lista de fábrica; los propios quedan ocultos. */
export const restoreList = (list: Symptom[]) => withHidden(DEFAULT_SYMPTOMS, list);

/**
 * Al importar, con la lista de fábrica sin tocar vale la de la copia. Si ya se cambió, no se sabe cuál es más reciente:
 * se queda la de aquí y entra lo que falte, oculto si ya hay otro con ese nombre.
 */
export function mergeSymptoms(local: Symptom[], copy: Symptom[]): Symptom[] {
  if (!copy.length) return local;
  if (same([...local].sort((a, b) => a.order - b.order), DEFAULT_SYMPTOMS)) return withHidden(copy, local);
  const names = local.map((s) => nameKey(s.name));
  const missing = copy.filter((c) => !local.some((s) => s.id === c.id));
  return [...local, ...missing.map((c) => (names.includes(nameKey(c.name)) ? { ...c, hidden: true } : c))];
}
