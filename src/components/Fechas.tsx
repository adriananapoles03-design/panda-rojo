// Un rango de fechas: corto para la vista y con palabras para los lectores de pantalla.
import { shortRange, spokenRange } from '../lib/dates';

export function Fechas({ from, to }: { from: string; to: string }) {
  const [start, end] = shortRange(from, to);
  return (
    <>
      <span aria-hidden="true"><span class="nowrap">{start} –</span> <span class="nowrap">{end}</span></span>
      <span class="sr">{spokenRange(from, to)}</span>
    </>
  );
}
