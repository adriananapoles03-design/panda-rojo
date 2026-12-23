// El pandito rojo. Dibujado en SVG para que pese poco y escale sin pérdida.
export type Mood = 'calm' | 'happy' | 'tired';
export type Accessory = 'none' | 'flor' | 'bufanda' | 'gorro';

export const ACCESSORIES: Accessory[] = ['flor', 'bufanda', 'gorro'];

interface Props {
  mood?: Mood;
  size?: number;
  accessory?: Accessory;
  label?: string;
}

export function Pandito({ mood = 'calm', size = 180, accessory = 'none', label }: Props) {
  return (
    <svg
      class={`pandito pandito--${mood}`}
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label={label ?? `Pandito ${moodText(mood)}`}
    >
      <ellipse class="pandito__shadow" cx="100" cy="186" rx="52" ry="9" />
      <ellipse class="pandito__body" cx="100" cy="172" rx="52" ry="24" />
      <circle class="pandito__ear" cx="52" cy="56" r="22" />
      <circle class="pandito__ear" cx="148" cy="56" r="22" />
      <circle class="pandito__ear-in" cx="52" cy="58" r="10" />
      <circle class="pandito__ear-in" cx="148" cy="58" r="10" />
      <ellipse class="pandito__head" cx="100" cy="106" rx="70" ry="62" />
      <ellipse class="pandito__mask" cx="100" cy="124" rx="46" ry="34" />
      <circle class="pandito__blush" cx="68" cy="126" r="8" />
      <circle class="pandito__blush" cx="132" cy="126" r="8" />
      <ellipse class="pandito__nose" cx="100" cy="116" rx="8" ry="6" />

      {mood === 'calm' && (
        <g class="pandito__face">
          <path class="pandito__line" d="M66 102 Q76 110 86 102" />
          <path class="pandito__line" d="M114 102 Q124 110 134 102" />
          <path class="pandito__line" d="M92 130 Q100 136 108 130" />
        </g>
      )}
      {mood === 'happy' && (
        <g class="pandito__face">
          <circle class="pandito__eye" cx="76" cy="100" r="8" />
          <circle class="pandito__eye" cx="124" cy="100" r="8" />
          <circle class="pandito__shine" cx="79" cy="97" r="2.5" />
          <circle class="pandito__shine" cx="127" cy="97" r="2.5" />
          <path class="pandito__mouth" d="M86 128 Q100 148 114 128 Z" />
          <path class="pandito__spark" d="M170 40 L173 48 L181 51 L173 54 L170 62 L167 54 L159 51 L167 48 Z" />
        </g>
      )}
      {mood === 'tired' && (
        <g class="pandito__face">
          <path class="pandito__line" d="M66 104 Q76 96 86 104" />
          <path class="pandito__line" d="M114 104 Q124 96 134 104" />
          <path class="pandito__line" d="M92 134 H108" />
          <text class="pandito__zzz" x="150" y="48">z</text>
          <text class="pandito__zzz pandito__zzz--2" x="162" y="34">z</text>
        </g>
      )}

      {accessory === 'flor' && (
        <g class="pandito__acc">
          <circle class="pandito__petal" cx="40" cy="40" r="8" />
          <circle class="pandito__petal" cx="32" cy="48" r="8" />
          <circle class="pandito__petal" cx="48" cy="48" r="8" />
          <circle class="pandito__petal" cx="40" cy="56" r="8" />
          <circle class="pandito__center" cx="40" cy="48" r="4" />
        </g>
      )}
      {accessory === 'bufanda' && (
        <g class="pandito__acc">
          <path class="pandito__scarf" d="M48 158 Q100 176 152 158 L154 170 Q100 188 46 170 Z" />
          <path class="pandito__scarf" d="M130 168 L138 190 L124 190 L120 170 Z" />
        </g>
      )}
      {accessory === 'gorro' && (
        <g class="pandito__acc">
          <path class="pandito__hat" d="M40 72 Q100 6 160 72 Z" />
          <circle class="pandito__pom" cx="100" cy="12" r="9" />
        </g>
      )}
    </svg>
  );
}

export function moodText(mood: Mood): string {
  return mood === 'happy' ? 'contento' : mood === 'tired' ? 'cansado' : 'tranquilo';
}
