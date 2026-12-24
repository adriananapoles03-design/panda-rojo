import { describe, expect, it } from 'vitest';
import type { DayLog } from './cycle';
import { hasMedication, recentMedications, splitMedication, toggleMedication } from './medication';

const day = (date: string, ...medication: string[]): DayLog => ({ date, symptoms: [], medication, updatedAt: 0 });

describe('medicación', () => {
  it('separa por comas y no repite nombres por mayúsculas, acentos o espacios', () => {
    expect(splitMedication(' Ácido  mefenámico, acido mefenamico,, Ibuprofeno ,IBUPROFENO')).toEqual(['Ácido mefenámico', 'Ibuprofeno']);
    expect(splitMedication(' , ')).toEqual([]);
  });

  it('un toque añade y otro quita, sin tocar lo escrito', () => {
    expect(toggleMedication('', 'Ibuprofeno')).toBe('Ibuprofeno');
    expect(toggleMedication('manzanilla, ', 'Ibuprofeno')).toBe('manzanilla, Ibuprofeno');
    expect(hasMedication('manzanilla, ibuprofeno', 'Ibuprofeno')).toBe(true);
    expect(toggleMedication('manzanilla, ibuprofeno', 'Ibuprofeno')).toBe('manzanilla');
  });

  it('ofrece las 4 más usadas de los últimos 90 días, con el nombre como se escribió la última vez', () => {
    const logs = [
      day('2026-06-01', 'vieja'),
      day('2026-06-02', 'vieja'),
      day('2026-11-20', 'ibuprofeno', 'a'),
      day('2026-12-01', 'Ibuprofeno', 'b'),
      day('2026-12-02', 'c', 'Paracetamol'),
      day('2026-12-03', 'paracetamol'),
      day('2026-12-30', 'futura'),
    ];
    // Empatan a, b y c con un día: gana la más reciente.
    expect(recentMedications(logs, '2026-12-24')).toEqual(['paracetamol', 'Ibuprofeno', 'c', 'b']);
    expect(recentMedications([], '2026-12-24')).toEqual([]);
  });
});
