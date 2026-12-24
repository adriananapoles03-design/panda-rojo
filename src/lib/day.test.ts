import { describe, expect, it } from 'vitest';
import { arrowDay, checkDay, monthGrid, moveMonth, showDay } from './day';

describe('cambio de día', () => {
  const hoy = showDay('2026-12-22', '2026-12-22');
  const idle = { returning: false, editing: false };

  it('al volver a la app, el hoy anterior pasa al nuevo', () => {
    expect(checkDay(hoy, '2026-12-23', { returning: true, editing: true })).toEqual(showDay('2026-12-23', '2026-12-23'));
  });

  it('a medianoche con la app abierta pasa al nuevo día', () => {
    expect(checkDay(hoy, '2026-12-23', idle).date).toBe('2026-12-23');
  });

  it('a medianoche no mueve la pantalla si se está editando, ni al terminar', () => {
    const v = checkDay(hoy, '2026-12-23', { returning: false, editing: true });
    expect(v).toMatchObject({ today: '2026-12-23', date: '2026-12-22' });
    expect(checkDay(v, '2026-12-23', idle)).toBe(v);
    // Pero al volver a la app sí: seguía siendo el hoy anterior.
    expect(checkDay(v, '2026-12-23', { returning: true, editing: false }).date).toBe('2026-12-23');
  });

  it('un día elegido a mano no se mueve', () => {
    const v = checkDay(showDay('2026-12-10', '2026-12-22'), '2026-12-23', { returning: true, editing: false });
    expect(v).toMatchObject({ today: '2026-12-23', date: '2026-12-10' });
  });
});

describe('mes del calendario', () => {
  it('avanza y retrocede, también entre años', () => {
    expect(moveMonth(null, -1, '2026-12-31')).toEqual({ y: 2026, m: 10 });
    expect(moveMonth(null, 1, '2026-12-31')).toEqual({ y: 2027, m: 0 });
  });

  it('al volver al mes actual deja de estar elegido a mano', () => {
    expect(moveMonth({ y: 2026, m: 10 }, 1, '2026-12-31')).toBeNull();
    expect(moveMonth({ y: 2027, m: 0 }, -1, '2026-12-31')).toBeNull();
  });
});

describe('celdas del mes', () => {
  it('empieza en lunes y completa las semanas', () => {
    const cells = monthGrid(2026, 11); // el 1 de diciembre de 2026 es martes
    expect(cells.slice(0, 3)).toEqual([null, '2026-12-01', '2026-12-02']);
    expect(cells).toHaveLength(35);
    expect(cells.filter(Boolean)).toHaveLength(31);
  });
});

describe('flechas en el calendario', () => {
  it('un día o una semana, también a otro mes', () => {
    expect(arrowDay('2026-12-24', 'ArrowLeft')).toBe('2026-12-23');
    expect(arrowDay('2026-12-31', 'ArrowRight')).toBe('2027-01-01');
    expect(arrowDay('2026-12-03', 'ArrowUp')).toBe('2026-11-26');
    expect(arrowDay('2026-12-24', 'ArrowDown')).toBe('2026-12-31');
    expect(arrowDay('2026-12-24', 'Enter')).toBeUndefined();
  });

  it('no pasa del último día que se puede elegir', () => {
    expect(arrowDay('2026-12-22', 'ArrowDown', '2026-12-24')).toBe('2026-12-24');
    expect(arrowDay('2026-12-24', 'ArrowRight', '2026-12-24')).toBe('2026-12-24');
  });
});
