import { describe, expect, it } from 'vitest';
import { aplicarResposta, filtrarRespostas, guardarResposta, lerRespostas, MAX_RESPOSTAS, porBarra, nomeDoContato, preencherMarcadores, termoAtivo, type RespostaRapida } from './respostasRapidas';

const LISTA: RespostaRapida[] = [
  { atalho: 'bomdia', texto: 'Bom dia, {nome}! Como posso ajudar?' },
  { atalho: 'das', texto: 'Segue o DAS de {empresa}.' },
  { atalho: 'prazo', texto: 'O vencimento é dia 20.' },
];

describe('termoAtivo', () => {
  it('acha a barra no começo do campo', () => {
    expect(termoAtivo('/bom', 4)).toEqual({ inicio: 0, fim: 4, termo: 'bom' });
    expect(termoAtivo('/', 1)).toEqual({ inicio: 0, fim: 1, termo: '' });
  });
  it('acha depois de espaço e de quebra de linha', () => {
    expect(termoAtivo('Oi /das', 7)).toEqual({ inicio: 3, fim: 7, termo: 'das' });
    expect(termoAtivo('Oi\n/da', 6)).toEqual({ inicio: 3, fim: 6, termo: 'da' });
  });
  it('não vale no meio de uma palavra nem com espaço depois da barra', () => {
    expect(termoAtivo('1/2', 3)).toBeNull();
    expect(termoAtivo('https://x.com', 13)).toBeNull();
    expect(termoAtivo('/bom dia', 8)).toBeNull();
    expect(termoAtivo('sem barra', 9)).toBeNull();
  });
  it('com o cursor no meio, o termo vai só até o cursor e a troca leva a palavra inteira', () => {
    expect(termoAtivo('/bomdia', 4)).toEqual({ inicio: 0, fim: 7, termo: 'bom' });
    expect(termoAtivo('/bom', 0)).toBeNull();
  });
});

describe('filtrarRespostas', () => {
  it('acha pelo atalho ou pelo texto, sem acento nem maiúscula', () => {
    expect(filtrarRespostas(LISTA, 'BOM').map(r => r.atalho)).toEqual(['bomdia']);
    expect(filtrarRespostas(LISTA, 'venci').map(r => r.atalho)).toEqual(['prazo']);
    expect(filtrarRespostas(LISTA, 'ajudar').map(r => r.atalho)).toEqual(['bomdia']);
    expect(filtrarRespostas([{ atalho: 'ola', texto: 'Olá' }], 'olá')).toHaveLength(1);
  });
  it('sem termo traz todas; o atalho que começa com o termo vem antes', () => {
    expect(filtrarRespostas(LISTA, '')).toHaveLength(3);
    const l = [{ atalho: 'x', texto: 'tem das aqui' }, { atalho: 'das', texto: 'outro' }];
    expect(filtrarRespostas(l, 'das').map(r => r.atalho)).toEqual(['das', 'x']);
  });
});

describe('preencherMarcadores', () => {
  it('põe o primeiro nome e a empresa', () => {
    expect(preencherMarcadores('Oi {nome}, tudo bem? ({empresa})', { nome: 'Maria da Silva', empresa: 'Padaria Boa' })).toBe('Oi Maria, tudo bem? (Padaria Boa)');
  });
  it('sem o dado o marcador some sem deixar espaço duplo', () => {
    expect(preencherMarcadores('Oi {nome}, tudo bem?', { nome: '', empresa: '' })).toBe('Oi, tudo bem?');
    // 21/12/2026: sem nome de pessoa, o {nome} leva a empresa
    expect(preencherMarcadores('Bom dia {nome} tudo bem?', { nome: '', empresa: 'Padaria Boa' })).toBe('Bom dia Padaria Boa tudo bem?');
    expect(preencherMarcadores('Bom dia {nome} tudo bem?', { nome: 'Maria da Silva', empresa: 'Padaria Boa' })).toBe('Bom dia Maria tudo bem?');
    expect(preencherMarcadores('Oi {nome} tudo bem?', { nome: '  ', empresa: '' })).toBe('Oi tudo bem?');
    expect(preencherMarcadores('Oi, {nome}! Segue o DAS.', { nome: '', empresa: '' })).toBe('Oi! Segue o DAS.');
    expect(preencherMarcadores('Oi, {nome}! Segue o DAS.', { nome: 'Andriele Ferreira', empresa: '' })).toBe('Oi, Andriele! Segue o DAS.');
    expect(preencherMarcadores('{nome}, bom dia', { nome: '', empresa: '' })).toBe('bom dia');
    expect(preencherMarcadores('Segue o DAS de {empresa}.', { nome: 'A', empresa: '' })).toBe('Segue o DAS de.');
  });
  it('aceita maiúscula no marcador', () => {
    expect(preencherMarcadores('Oi {Nome}', { nome: 'Ana', empresa: '' })).toBe('Oi Ana');
  });
});

describe('aplicarResposta', () => {
  it('troca o /termo pelo texto e põe o cursor no fim do que entrou', () => {
    const t = 'Oi! /bom';
    const r = aplicarResposta(t, termoAtivo(t, t.length)!, LISTA[0], { nome: 'João Pedro', empresa: '' });
    expect(r.texto).toBe('Oi! Bom dia, João! Como posso ajudar?');
    expect(r.cursor).toBe(r.texto.length);
  });
  it('guarda o que vem depois do cursor', () => {
    const t = '/prazo e mais';
    const r = aplicarResposta(t, termoAtivo(t, 6)!, LISTA[2], { nome: '', empresa: '' });
    expect(r.texto).toBe('O vencimento é dia 20. e mais');
    expect(r.cursor).toBe('O vencimento é dia 20.'.length);
  });
  it('não passa do tamanho do campo', () => {
    const r = aplicarResposta('/x', { inicio: 0, fim: 2, termo: 'x' }, { atalho: 'x', texto: 'a'.repeat(50) }, { nome: '', empresa: '' }, 20);
    expect(r.texto).toHaveLength(20);
  });
});

describe('guardarResposta', () => {
  it('limpa o atalho (sem barra e sem espaços) e guarda', () => {
    const r = guardarResposta([], { atalho: ' /Bom Dia ', texto: ' Oi ' }, -1);
    expect(r).toEqual({ lista: [{ atalho: 'BomDia', texto: 'Oi' }] });
  });
  it('recusa vazio, atalho repetido e lista cheia', () => {
    expect(guardarResposta([], { atalho: '', texto: 'x' }, -1)).toHaveProperty('erro');
    expect(guardarResposta([], { atalho: 'a', texto: '  ' }, -1)).toHaveProperty('erro');
    expect(guardarResposta(LISTA, { atalho: '/BOMDIA', texto: 'x' }, -1)).toHaveProperty('erro');
    const cheia = Array.from({ length: MAX_RESPOSTAS }, (_, i) => ({ atalho: 'a' + i, texto: 't' }));
    expect(guardarResposta(cheia, { atalho: 'novo', texto: 't' }, -1)).toHaveProperty('erro');
  });
  it('editar troca no lugar e deixa manter o próprio atalho', () => {
    const r = guardarResposta(LISTA, { atalho: 'das', texto: 'Novo texto' }, 1);
    expect('lista' in r && r.lista[1].texto).toBe('Novo texto');
    expect('lista' in r && r.lista).toHaveLength(3);
  });
  it('corta o texto em 1000 letras', () => {
    const r = guardarResposta([], { atalho: 'a', texto: 'x'.repeat(1500) }, -1);
    expect('lista' in r && r.lista[0].texto).toHaveLength(1000);
  });
});

describe('lerRespostas e porBarra', () => {
  it('lê só o que tem atalho e texto', () => {
    expect(lerRespostas([{ atalho: 'a b', texto: 'x' }, { atalho: '', texto: 'y' }, null, 3, { atalho: 'c' }])).toEqual([{ atalho: 'ab', texto: 'x' }]);
    expect(lerRespostas('nada')).toEqual([]);
  });
  it('a barra do menu do clipe entra com espaço se colar numa palavra', () => {
    expect(porBarra('', 0)).toEqual({ texto: '/', cursor: 1 });
    expect(porBarra('Oi ', 3)).toEqual({ texto: 'Oi /', cursor: 4 });
    expect(porBarra('Oi', 2)).toEqual({ texto: 'Oi /', cursor: 4 });
  });
});

describe('preencherMarcadores sem mexer no resto', () => {
  it('texto sem marcador fica igual', () => {
    const t = 'Item   um\n  : dois  \n, três';
    expect(preencherMarcadores(t, { nome: '', empresa: '' })).toBe(t);
  });
  it('só limpa ao redor do marcador que sumiu', () => {
    expect(preencherMarcadores('Lista:\n  a   b\n{nome}, oi', { nome: '', empresa: '' })).toBe('Lista:\n  a   b\noi');
  });
});

describe('nomeDoContato', () => {
  it('descarta número, sem letra e nome igual à empresa', () => {
    expect(nomeDoContato('+55', 'Padaria', '(11) 99999-0000')).toBe('');
    expect(nomeDoContato('(11) 99999-0000', 'Padaria', '(11) 99999-0000')).toBe('');
    expect(nomeDoContato('padaria', 'Padaria', '')).toBe('');
    expect(nomeDoContato('Maria da Silva', 'Padaria', '')).toBe('Maria da Silva');
  });
});
