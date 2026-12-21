import { describe, expect, it } from 'vitest';
import { formatoDoZap, linksDoTexto, semPrefixoDeArquivo, type PedacoDoZap } from './formatoDoZap';

/** os pedaços num texto curto de conferir: <i>, <b>, <s>, <code> e [link] */
function marcado(p: PedacoDoZap[]): string {
  return p.map(x => {
    if (typeof x === 'string') return x;
    if (x.tipo === 'link') return '[' + x.url + ']';
    if (x.tipo === 'mono') return '<code>' + x.texto + '</code>';
    const t = { negrito: 'b', italico: 'i', riscado: 's' }[x.tipo];
    return '<' + t + '>' + marcado(x.filhos) + '</' + t + '>';
  }).join('');
}
const f = (t: string) => marcado(formatoDoZap(t));

describe('a formatação do WhatsApp na tela (19/12/2026: o itálico saía cru)', () => {
  it('os casos do print do dono', () => {
    expect(f('Fiscal _(notas, impostos, certidões)_')).toBe('Fiscal <i>(notas, impostos, certidões)</i>');
    expect(f('Por exemplo: _"me manda o DAS de outubro"_.')).toBe('Por exemplo: <i>"me manda o DAS de outubro"</i>.');
    expect(f('_A qualquer momento, digite *menu* para voltar aqui._')).toBe('<i>A qualquer momento, digite <b>menu</b> para voltar aqui.</i>');
  });
  it('negrito, itálico, riscado e monoespaçado', () => {
    expect(f('*Nilma Contabilidade*\nOlá')).toBe('<b>Nilma Contabilidade</b>\nOlá');
    expect(f('o ~boleto~ a guia')).toBe('o <s>boleto</s> a guia');
    expect(f('use ```npm run *teste*``` aqui')).toBe('use <code>npm run *teste*</code> aqui');
    expect(f('*_ambos_*')).toBe('<b><i>ambos</i></b>');
  });
  it('colado a pontuação, aspas, parênteses e emoji', () => {
    expect(f('(*urgente*)')).toBe('(<b>urgente</b>)');
    expect(f('👉*menu*👈')).toBe('👉<b>menu</b>👈');
    expect(f('"_isso_",')).toBe('"<i>isso</i>",');
  });
  it('não mexe em e-mail, snake_case, contas, número e marcador solto', () => {
    expect(f('mande para joao_silva_neto@empresa.com.br')).toBe('mande para joao_silva_neto@empresa.com.br');
    expect(f('o campo nome_da_empresa e o valor_total')).toBe('o campo nome_da_empresa e o valor_total');
    expect(f('2*3*4 = 24 e 5 * 3 * 2')).toBe('2*3*4 = 24 e 5 * 3 * 2');
    expect(f('R$ 1.000,00 ~ 2.000,00')).toBe('R$ 1.000,00 ~ 2.000,00');
    expect(f('_ espaço _ e *')).toBe('_ espaço _ e *');
    expect(f('*não fecha\nna outra linha*')).toBe('*não fecha\nna outra linha*');
  });
  it('o link fica inteiro, mesmo com marcador dentro ou colado', () => {
    expect(f('veja https://exemplo.com/a_b_c?x=*1*&y=2')).toBe('veja [https://exemplo.com/a_b_c?x=*1*&y=2]');
    expect(f('*https://exemplo.com/guia*')).toBe('<b>[https://exemplo.com/guia]</b>');
    expect(f('(https://exemplo.com/x).')).toBe('([https://exemplo.com/x]).');
    expect(f('_veja https://exemplo.com/a_b_')).toBe('<i>veja [https://exemplo.com/a_b]</i>');
  });
});
describe('os links de "Mídia, links e docs" (19/12/2026)', () => {
  it('saem sem a pontuação, os marcadores e o parêntese de fora', () => {
    expect(linksDoTexto('O boleto está em https://site.com/boleto/123. e *https://site.com/x* (https://site.com/y)')).toEqual(['https://site.com/boleto/123', 'https://site.com/x', 'https://site.com/y']);
    expect(linksDoTexto('sem link')).toEqual([]);
  });
});

describe('semPrefixoDeArquivo (19/12/2026)', () => {
  it('tira o prefixo inteiro, também com parênteses no nome do arquivo', () => {
    expect(semPrefixoDeArquivo('mandou um PDF (Boleto (1).pdf)')).toBe('');
    expect(semPrefixoDeArquivo('mandou um PDF (extrato (2).pdf): segue (ver)')).toBe('segue (ver)');
    expect(semPrefixoDeArquivo('mandou um PDF (a.pdf): ok (sim): x')).toBe('ok (sim): x');
    expect(semPrefixoDeArquivo('mandou um PDF (b (3).pdf)\nlinha')).toBe('\nlinha');
    expect(semPrefixoDeArquivo('mandou uma foto: legenda')).toBe('legenda');
    expect(semPrefixoDeArquivo('mandou uma foto')).toBe('');
    expect(semPrefixoDeArquivo('📎 nota.pdf\nsegue')).toBe('segue');
    expect(semPrefixoDeArquivo('🎤 Áudio')).toBe('');
    expect(semPrefixoDeArquivo('Bom dia')).toBe('Bom dia');
  });
});
