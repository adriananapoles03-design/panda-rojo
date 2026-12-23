// Lista de síntomas. Quitar uno solo lo oculta: los días que lo tienen conservan su nombre.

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

/** Síntomas de un día: los de la lista y los que ese día ya tiene, aunque se quitaran. */
export function symptomsFor(list: Symptom[], used: string[]): Symptom[] {
  // Las versiones anteriores los borraban: los de fábrica recuperan su nombre; el de los propios se perdió.
  const lost = used.map((id) => ({ id, name: 'Síntoma quitado', order: 0 }));
  return withHidden(withHidden(list, DEFAULT_SYMPTOMS), lost).filter((s) => !s.hidden || used.includes(s.id));
}

const tidy = (name: string) => name.trim().replace(/\s+/g, ' ');

/** Síntoma que hay que guardar al añadir un nombre: nuevo, recuperado o el que ya estaba a la vista. */
export function addByName(list: Symptom[], name: string, id: string): { result: 'new' | 'back' | 'same'; symptom: Symptom } {
  const clean = tidy(name);
  const same = withHidden(list, DEFAULT_SYMPTOMS).filter(
    (s) => tidy(s.name).localeCompare(clean, 'es', { sensitivity: 'base' }) === 0,
  );
  const visible = same.find((s) => !s.hidden);
  if (visible) return { result: 'same', symptom: visible };
  if (same.length) return { result: 'back', symptom: { ...same[0], hidden: false } };
  return { result: 'new', symptom: { id, name: clean, order: Math.max(-1, ...list.map((s) => s.order)) + 1 } };
}

/** La lista de fábrica; los propios quedan ocultos. */
export const restoreList = (list: Symptom[]) => withHidden(DEFAULT_SYMPTOMS, list);

/** Al importar manda la lista de la copia, y lo que solo estaba en el dispositivo queda oculto. */
export const mergeSymptoms = (local: Symptom[], copy: Symptom[]) => (copy.length ? withHidden(copy, local) : local);
