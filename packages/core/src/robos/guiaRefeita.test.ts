import { describe, expect, it } from 'vitest';
import { especieDaGuia } from './whatsappAtendimento';

describe('a guia refeita no mês, com " (1)" no nome', () => {
  it('continua sendo o DAS', () => {
    expect(especieDaGuia('10-2026 (1).pdf')).toBe('DAS');
  });
});
