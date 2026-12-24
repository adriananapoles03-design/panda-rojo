// Lo que se dice cuando no hay predicción. Si falta confirmar un ciclo, con el camino a Ciclos.
import { unsureCycles, waitText, type Overview } from '../lib/cycle';

export const Espera = ({ view, onCycles }: { view: Overview; onCycles: () => void }) => (
  <>
    {waitText(view)}
    {!view.rest && unsureCycles(view).length > 0 && <>{' '}<button class="link link--in" onClick={onCycles}>Ir a Ciclos</button></>}
  </>
);
