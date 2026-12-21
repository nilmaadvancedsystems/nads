import { describe, expect, it } from 'vitest';
import { arquivoDoEmoji, emojisDoTexto, enderecoDoEmoji, soEmojis } from './emojiFluent';

// 21/12/2026: os nomes conferidos no listing do jsDelivr de @lobehub/fluent-emoji-3d@1.1.0 (3377 arquivos batem)
describe('os emojis Fluent 3D na tela do WhatsApp (21/12/2026)', () => {
  it('o nome do arquivo de cada emoji', () => {
    expect(arquivoDoEmoji('🙏')).toBe('1f64f');
    expect(arquivoDoEmoji('🙏🏻')).toBe('1f64f-1f3fb');
    expect(arquivoDoEmoji('👍🏽')).toBe('1f44d-1f3fd');
    expect(arquivoDoEmoji('👨‍👩‍👧')).toBe('1f468-200d-1f469-200d-1f467');
    expect(arquivoDoEmoji('🇧🇷')).toBe('1f1e7-1f1f7');
    expect(arquivoDoEmoji('❤️')).toBe('2764-fe0f');
    expect(arquivoDoEmoji('❤')).toBe('2764-fe0f');
    expect(arquivoDoEmoji('1️⃣')).toBe('31-fe0f-20e3');
    expect(arquivoDoEmoji('1⃣')).toBe('31-fe0f-20e3');
    expect(arquivoDoEmoji('🏳️‍🌈')).toBe('1f3f3-fe0f-200d-1f308');
    expect(arquivoDoEmoji('👩🏽‍💻')).toBe('1f469-1f3fd-200d-1f4bb');
    expect(arquivoDoEmoji('🏴󠁧󠁢󠁳󠁣󠁴󠁿')).toBe('1f3f4-e0067_e0062_e0073_e0063_e0074');
    expect(enderecoDoEmoji('1f64f')).toBe('https://cdn.jsdelivr.net/npm/@lobehub/fluent-emoji-3d@1.1.0/assets/1f64f.webp');
  });
  it('o que não vira emoji: ©, ™, dígitos, letras com acento, a forma de texto (fe0e)', () => {
    for (const t of ['©', '™', '®', '‼', '1', '#', 'é', 'ç', 'a', '❤︎']) expect(arquivoDoEmoji(t)).toBeNull();
    expect(arquivoDoEmoji('©️')).toBe('a9-fe0f');
    expect(emojisDoTexto('Ação nº 123 © 2026™, R$ 1.500,00')).toEqual(['Ação nº 123 © 2026™, R$ 1.500,00']);
  });
  it('o texto em pedaços', () => {
    expect(emojisDoTexto('Olá, João 🙏🏻 obrigado!👍🏽')).toEqual([
      'Olá, João ', { emoji: '🙏🏻', arquivo: '1f64f-1f3fb' }, ' obrigado!', { emoji: '👍🏽', arquivo: '1f44d-1f3fd' },
    ]);
    expect(emojisDoTexto('🇧🇷❤️')).toEqual([{ emoji: '🇧🇷', arquivo: '1f1e7-1f1f7' }, { emoji: '❤️', arquivo: '2764-fe0f' }]);
    expect(emojisDoTexto('Opção 1️⃣ ou 2')).toEqual(['Opção ', { emoji: '1️⃣', arquivo: '31-fe0f-20e3' }, ' ou 2']);
    expect(emojisDoTexto('')).toEqual([]);
  });
  it('só emoji: 1 a 3 saem maiores', () => {
    expect(soEmojis('🙏')).toBe(1);
    expect(soEmojis(' 👨‍👩‍👧 🇧🇷 ')).toBe(2);
    expect(soEmojis('🙏 ok')).toBe(0);
    expect(soEmojis('texto')).toBe(0);
  });
});
