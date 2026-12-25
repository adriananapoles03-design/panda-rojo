// El pandito rojo. Dibujado en SVG para que pese poco y escale sin pérdida.
import { GOLD, PINK, tint } from '../lib/collection';

export type Mood = 'calm' | 'happy' | 'tired' | 'comfort';
const MOODS: Mood[] = ['calm', 'happy', 'tired', 'comfort'];
export type Accessory = 'none' | 'flor' | 'bufanda' | 'gorro';

export { ACCESSORIES } from '../lib/collection';

// Colores fijos: el personaje es el mismo en claro y en oscuro.
const FUR = '#d9562f';
const RUST = '#b8452a';
const CREAM = '#fff3e4';
const PAW = '#5c2a1d';
const INK = '#3b1f17';
const BLUSH = '#ff8a7a';
const TAIL = 'M122 169C160 174 184 156 176 118';

/** El color de un detalle, o su suplente si se perdería sobre el mismo. */
const other = (on: string, color: string, spare: string) => (on === color ? spare : color);

/** Orejas, cabeza, marcas y nariz: lo común al pandito entero y a las caritas. */
const Head = () => (
  <>
    <path
      d="M34 72C18 44 22 22 40 21C58 20 74 32 82 44ZM166 72C182 44 178 22 160 21C142 20 126 32 118 44Z"
      fill={RUST}
    />
    <path
      d="M41 62C30 44 33 32 43 32C54 32 64 38 70 46ZM159 62C170 44 167 32 157 32C146 32 136 38 130 46Z"
      fill={CREAM}
    />
    <path d="M100 32C144 32 174 56 174 92C174 123 140 137 100 137S26 123 26 92C26 56 56 32 100 32Z" fill={FUR} />
    <path
      d="M62 92C58 108 66 128 84 135L92 106ZM138 92C142 108 134 128 116 135L108 106Z"
      fill={RUST}
    />
    <g fill={CREAM}>
      <path d="M26 96C34 84 56 88 62 104C66 116 64 125 60 129C40 123 27 112 26 96ZM174 96C166 84 144 88 138 104C134 116 136 125 140 129C160 123 173 112 174 96Z" />
      <ellipse cx="67" cy="67" rx="11" ry="7" transform="rotate(-18 67 67)" />
      <ellipse cx="133" cy="67" rx="11" ry="7" transform="rotate(18 133 67)" />
      <ellipse cx="100" cy="116" rx="25" ry="18" />
    </g>
    <g fill={BLUSH} opacity=".6">
      <ellipse cx="48" cy="110" rx="8" ry="6" />
      <ellipse cx="152" cy="110" rx="8" ry="6" />
    </g>
    <path d="M92 105Q100 101 108 105Q107 113 100 114Q93 113 92 105Z" fill={INK} />
  </>
);

const Eyes = () => (
  <g fill={INK} stroke="none">
    <circle cx="72" cy="94" r="10.5" />
    <circle cx="128" cy="94" r="10.5" />
    <g fill="#fff">
      <circle cx="75.5" cy="90" r="3.8" />
      <circle cx="131.5" cy="90" r="3.8" />
      <circle cx="68.5" cy="98.5" r="1.8" />
      <circle cx="124.5" cy="98.5" r="1.8" />
    </g>
  </g>
);

interface Props {
  mood?: Mood;
  size?: number;
  accessory?: Accessory | Accessory[];
  /** La vuelta de la colección: cambia el color de los accesorios. */
  turn?: number;
  label?: string;
  /** Lleva dentro todas las expresiones, para pasar de una a otra con un fundido. */
  live?: boolean;
}

export function Pandito({ mood = 'calm', size = 180, accessory = 'none', turn, label, live }: Props) {
  const wears = [accessory].flat();
  const moods = live ? MOODS : [mood];
  const face = (m: Mood) => `pandito__face ${m === mood ? 'is-on' : ''}`;
  return (
    <svg
      class={`pandito pandito--${mood}`}
      width={size}
      height={size}
      viewBox="0 0 200 200"
      {...(label === '' ? { 'aria-hidden': 'true' } : { role: 'img', 'aria-label': label ?? `Pandito ${moodText(mood)}` })}
    >
      <ellipse cx="104" cy="187" rx="64" ry="6" fill={INK} opacity=".12" />
      <g class="pandito__tail" fill="none" stroke-width="32">
        <path d={TAIL} stroke={FUR} stroke-linecap="round" />
        <path d={TAIL} stroke="#ffd9b8" stroke-dasharray="8 12" stroke-dashoffset="-25" />
        <path d="M176.2 119L176 118" stroke={PAW} stroke-linecap="round" />
      </g>
      <path d="M70 122C56 142 54 184 76 186H124C146 184 144 142 130 122Z" fill={FUR} />
      <path d="M78 126C68 146 72 178 100 178S132 146 122 126Z" fill="#7a3a28" />
      <g fill={PAW}>
        <ellipse cx="75" cy="179" rx="18" ry="11" />
        <ellipse cx="125" cy="179" rx="18" ry="11" />
        <path d="M68 130C56 144 62 164 76 163S88 146 84 132ZM132 130C144 144 138 164 124 163S112 146 116 132Z" />
      </g>
      <g fill={BLUSH} opacity=".7">
        <ellipse cx="75" cy="180" rx="7" ry="4.5" />
        <ellipse cx="125" cy="180" rx="7" ry="4.5" />
      </g>
      {wears.includes('bufanda') && (
        <g fill={tint('bufanda', turn)}>
          <path d="M112 146L130 142L136 170Q127 175 118 173Z" />
          <path d="M60 126Q100 146 140 126L143 143Q100 166 57 143Z" />
          <path d="M117 164L134.5 161M118 169L135.5 166" stroke={CREAM} stroke-width="2" />
        </g>
      )}
      {moods.includes('comfort') && (
        <g class={face('comfort')}>
          <path d="M100 172C78 160 82 143 92 143Q98 143 100 149Q102 143 108 143C118 143 122 160 100 172Z" fill="#ff9fb0" />
          <path d="M67 134C56 146 64 160 84 159M133 134C144 146 136 160 116 159" fill="none" stroke={PAW} stroke-width="15" stroke-linecap="round" />
        </g>
      )}
      <Head />

      <g fill="none" stroke={INK} stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        {moods.map((m) => (
          <g key={m} class={face(m)}>
            {m === 'calm' && (
              <>
                <g class="pandito__eyes">
                  <Eyes />
                </g>
                <path d="M91 119Q95.5 124 100 119Q104.5 124 109 119" />
              </>
            )}
            {m === 'happy' && (
              <>
                <path d="M62 97Q72 85 82 97M118 97Q128 85 138 97" stroke-width="4" />
                <path d="M91 119Q100 136 109 119Z" fill="#8f2a18" />
                <path class="pandito__spark" d="M187 5L190 13L198 16L190 19L187 27L184 19L176 16L184 13Z" fill={GOLD} stroke="none" />
              </>
            )}
            {m === 'tired' && (
              <>
                <path d="M62 94Q72 103 82 94M118 94Q128 103 138 94" stroke-width="4" />
                <path d="M95 121Q100 124 105 121" />
                <text class="pandito__zzz" x="179" y="26">z</text>
                <text class="pandito__zzz pandito__zzz--2" x="190" y="13">z</text>
              </>
            )}
            {m === 'comfort' && (
              <>
                <path d="M61 93Q72 104 83 93M117 93Q128 104 139 93" stroke-width="4" />
                <path d="M89 118Q100 128 111 118" />
              </>
            )}
          </g>
        ))}
      </g>

      {wears.includes('flor') && (
        <g fill={tint('flor', turn)}>
          <circle cx="50" cy="35" r="7.5" />
          <circle cx="59.5" cy="42" r="7.5" />
          <circle cx="56" cy="53" r="7.5" />
          <circle cx="44" cy="53" r="7.5" />
          <circle cx="40.5" cy="42" r="7.5" />
          <circle cx="50" cy="45" r="5.5" fill={other(tint('flor', turn), GOLD, PINK)} />
        </g>
      )}
      {wears.includes('gorro') && (
        <g fill={tint('gorro', turn)}>
          <path d="M60 46C62 6 138 6 140 46Q100 30 60 46Z" />
          {/* La vuelta, del mismo color aclarado. */}
          {[tint('gorro', turn), '#ffffff38'].map((c) => <path key={c} d="M60 46Q100 31 140 46" fill="none" stroke={c} stroke-width="12" stroke-linecap="round" />)}
          <circle cx="100" cy="12" r="10" fill={other(tint('gorro', turn), PINK, GOLD)} />
        </g>
      )}
    </svg>
  );
}

export function moodText(mood: Mood): string {
  return { happy: 'contento', tired: 'cansado', calm: 'tranquilo', comfort: 'a tu lado, abrazando un corazón' }[mood];
}

/** El ánimo con palabras, de 1 a 5. */
export const FEELINGS = ['mal', 'flojo', 'normal', 'bien', 'muy bien'];

const MOUTHS = ['M93 127Q100 118 107 127', 'M89 125Q100 120 111 125', 'M90 119Q95 126 100 119Q105 126 110 119', 'M85 118Q100 135 115 118', 'M84 118Q100 144 116 118Z'];

/** Solo la cara, para tamaños de unos 36px: los mismos rasgos con el trazo más grueso. */
export function Carita({ level }: { level: number }) {
  return (
    <svg class="carita" viewBox="16 16 168 126" aria-hidden="true">
      <Head />
      <g fill="none" stroke={INK} stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
        {(level === 3 || level === 4) && <Eyes />}
        {level === 1 && <path d="M58 98Q74 104 84 89M142 98Q126 104 116 89" />}
        {level === 2 && (
          <g stroke="none">
            <path d="M59 98L83 87A12.5 12.5 0 1 1 59 98ZM141 98L117 87A12.5 12.5 0 1 0 141 98Z" fill={INK} />
            <path d="M76 95h.1M127 95h.1" stroke="#fff" />
          </g>
        )}
        {level === 5 && <path d="M58 98Q72 80 86 98M114 98Q128 80 142 98" />}
        <path d={MOUTHS[level - 1]} fill={level === 5 ? '#8f2a18' : 'none'} />
      </g>
    </svg>
  );
}
