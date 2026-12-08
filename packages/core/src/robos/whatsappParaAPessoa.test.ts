import { describe, expect, it } from 'vitest';
import { esperaDepoisDe, falandoComAPessoa, FICA_COM_A_PESSOA_MS, pessoasDaConversa, quemResponde, respondeTodos, setorQueResponde, tipoDoArquivoDaConversa } from './whatsappParaAPessoa';

const EQUIPE = [
  { uid: 'd', nome: 'Diretora', nivel: 'diretor', roles: ['admin'] },
  { uid: 'c', nome: 'Ana.S', departamento: 'contabil' },
  { uid: 'f', nome: 'Zé', departamento: 'fiscal' },
  { uid: 'p', nome: 'Beto', departamento: 'dp' },
  { uid: 'x', nome: 'Saiu', departamento: 'dp', ativo: false },
];

describe('WhatsApp: quem responde o cliente pelo nads (08/12/2026)', () => {
  it('o setor vem da última coisa que o robô mandou', () => {
    expect(['lote-dp', 'envio-dp', 'lote-fiscal', 'boleto', undefined].map(setorQueResponde)).toEqual(['dp', 'dp', 'fiscal', 'contabil', 'contabil']);
  });
  it('o responsável da empresa, pelo nome, se é do setor', () => {
    expect(quemResponde(EQUIPE, 'contabil', 'ANA.S')).toEqual(['c']);
    expect(quemResponde(EQUIPE, 'fiscal', 'ze')).toEqual(['f']);
    expect(quemResponde(EQUIPE, 'fiscal', 'Ana.S')).toEqual(['d']);
  });
  it('sem responsável: o DP inteiro (só os ativos), ou um Diretor', () => {
    expect(quemResponde(EQUIPE, 'dp', '')).toEqual(['p']);
    expect(quemResponde(EQUIPE, 'contabil', '')).toEqual(['d']);
    expect(quemResponde([], 'contabil', '')).toEqual([]);
  });
  it('a conversa fica com a pessoa por 4 horas, até o cliente pedir o menu', () => {
    const g = { pessoa: { uid: 'c', em: 1000 } };
    expect(falandoComAPessoa(g, 'pode ser amanhã', 2000)).toBe('c');
    expect(falandoComAPessoa(g, 'Menu', 2000)).toBe('');
    expect(falandoComAPessoa(g, 'oi', 1000 + FICA_COM_A_PESSOA_MS)).toBe('');
    expect(falandoComAPessoa(null, 'oi', 2000)).toBe('');
  });
  it('Gustavo.S vê e responde os clientes de todos', () => {
    expect(['Gustavo.S', 'gustavo.s', 'Ana.S', '', null].map(respondeTodos)).toEqual([true, true, false, false, false]);
  });
  it('guarda quem já esteve na conversa, sem repetir', () => {
    expect([pessoasDaConversa(['a'], ['a', 'b']), pessoasDaConversa(undefined)]).toEqual([['a', 'b'], []]);
  });
  it('os arquivos que a conversa manda, pela extensão', () => {
    expect(['Guia.PDF', 'foto.jpg', 'x.exe', 'semextensao'].map(tipoDoArquivoDaConversa)).toEqual(['application/pdf', 'image/jpeg', '', '']);
  });
  it('a resposta da equipe tira a espera; a do robô e a do cliente não', () => {
    expect([esperaDepoisDe('equipe', ['c']), esperaDepoisDe('robo', ['c']), esperaDepoisDe('cliente', ['c']), esperaDepoisDe('cliente', undefined)]).toEqual([[], ['c'], ['c'], []]);
  });
});
