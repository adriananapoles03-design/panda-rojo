import { describe, expect, it } from 'vitest';
import { panditoMood } from './mood';

const LEVELS = [undefined, 1, 2, 3, 4, 5];
const PAINS = [undefined, 0, 6, 7, 10];
const all = LEVELS.flatMap((mood) => PAINS.flatMap((pain) => LEVELS.map((energy) => ({ mood, pain, energy }))));

describe('ánimo del pandito', () => {
  it('con mal ánimo o dolor de 7 o más, consuela, diga lo que diga lo demás', () => {
    const hard = all.filter(({ mood, pain }) => (mood ?? 3) <= 2 || (pain ?? 0) >= 7);
    expect(hard.length).toBeGreaterThan(100);
    for (const day of hard) expect(panditoMood(day), JSON.stringify(day)).toBe('comfort');
  });

  it('sin dolor alto, el ánimo anotado manda sobre la energía', () => {
    for (const pain of [undefined, 0, 6]) {
      for (const energy of LEVELS) {
        expect(panditoMood({ mood: 3, pain, energy })).toBe('calm');
        expect(panditoMood({ mood: 4, pain, energy })).toBe('happy');
        expect(panditoMood({ mood: 5, pain, energy })).toBe('happy');
      }
    }
  });

  it('sin ánimo ni dolor alto, decide la energía', () => {
    for (const pain of [undefined, 0, 6]) {
      expect(LEVELS.map((energy) => panditoMood({ pain, energy }))).toEqual(['calm', 'tired', 'tired', 'calm', 'happy', 'happy']);
    }
  });
});
