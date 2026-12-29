import { describe, expect, it } from 'vitest';
import { emExperiencia } from './regras';

describe('período de experiência (29/12/2026)', () => {
  const hoje = new Date(2026, 11, 29);
  it('vale até o 90º dia, contando o da admissão', () => {
    expect(emExperiencia('2026-12-29', hoje)).toBe(true);
    expect(emExperiencia('2026-10-01', hoje)).toBe(true);
    expect(emExperiencia('2026-09-30', hoje)).toBe(false);
  });
  it('sem a data, ou com a admissão ainda por vir, não é experiência', () => {
    expect(emExperiencia(undefined, hoje)).toBe(false);
    expect(emExperiencia('2027-01-04', hoje)).toBe(false);
  });
});
