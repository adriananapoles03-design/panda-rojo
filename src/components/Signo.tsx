// Flechas y signos de los botones: el mismo trazo que los iconos de la barra. El nombre lo pone el botón.
const PATHS = {
  prev: 'M14.5 6l-6 6 6 6',
  next: 'M9.5 6l6 6-6 6',
  close: 'M7 7l10 10M17 7L7 17',
  less: 'M6 12h12',
  more: 'M6 12h12M12 6v12',
};

export const Signo = ({ d }: { d: keyof typeof PATHS }) => (
  <svg class="signo" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[d]} /></svg>
);
