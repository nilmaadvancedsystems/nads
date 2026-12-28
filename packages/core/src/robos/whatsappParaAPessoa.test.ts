import { describe, expect, it } from 'vitest';
import { abreASona, quemAbreONadszap, quemMandaNaSona, quemVeONadszap, usaOWhatsapp, comNomeDaPessoa, esperaDepoisDe, falandoComAPessoa, FICA_COM_A_PESSOA_MS, paraAIa, pessoasDaConversa, quemResponde, respondeTodos, setorQueResponde, tipoDoArquivoDaConversa } from './whatsappParaAPessoa';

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
  it('a mensagem da pessoa sai com o primeiro nome dela', () => {
    expect([comNomeDaPessoa(' opa ', 'Gustavo.S'), comNomeDaPessoa('oi', 'Ana Souza'), comNomeDaPessoa('oi', '')]).toEqual(['*Gustavo*\n_Nilma Contabilidade_\n\nopa', '*Ana*\n_Nilma Contabilidade_\n\noi', '*Equipe*\n_Nilma Contabilidade_\n\noi']);
  });
  it('a IA recebe as últimas mensagens seguidas do cliente, mesmo com a equipe falando depois', () => {
    const m = (de: string, texto: string) => ({ de, texto });
    expect(paraAIa([m('equipe', 'tudo bem?'), m('cliente', 'Tudo'), m('cliente', '(áudio, transcrito) quais documentos?'), m('equipe', 'não sei')]))
      .toEqual({ pergunta: 'Tudo\nquais documentos?', antes: [{ de: 'robo', texto: 'tudo bem?' }] });
    expect(paraAIa([m('robo', 'oi')]).pergunta).toBe('');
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

  it('o WhatsApp fora do modo desenvolvedor: só o Gustavo.S (10/12/2026)', () => {
    for (const n of ['Gustavo.S', 'gustavo.s']) expect(usaOWhatsapp(n)).toBe(true);
    for (const n of ['Gustavo', 'Gustavo.P', 'Nilma', 'Felipe', '', null, undefined]) expect(usaOWhatsapp(n)).toBe(false);
    // quem é Diretor ou Dono, pelo nível (18/12/2026)
    expect([usaOWhatsapp('Felipe', 'diretor'), usaOWhatsapp('Nilma', 'dono'), usaOWhatsapp('Felipe', 'senior'), usaOWhatsapp(null, null)]).toEqual([true, true, false, false]);
  });
});

describe('quemVeONadszap (22/12/2026: só os Diretores e o Gustavo.S; 28/12/2026: e o Fiscal)', () => {
  const E = [
    { uid: 'fe', nome: 'Felipe', departamento: 'contabil', nivel: 'pleno' }, { uid: 'vi', nome: 'Vitor', departamento: 'contabil', nivel: 'diretor' },
    { uid: 'he', nome: 'Heverton', departamento: 'fiscal', nivel: 'senior' }, { uid: 'ni', nome: 'Nilma', departamento: 'fiscal', nivel: 'dono' },
    { uid: 'sa', nome: 'Savio', departamento: 'dp', nivel: 'diretor' }, { uid: 'gu', nome: 'Gustavo.S', nivel: 'diretor' },
    { uid: 'of', nome: 'Zeca', departamento: 'outro' },
  ];
  it('quem não vê é trocado por quem vê no mesmo setor', () => {
    expect(quemVeONadszap(E, ['fe'])).toEqual(['vi']);
    expect(quemVeONadszap(E, ['he'])).toEqual(['he']);
    expect(quemVeONadszap(E, ['fe'], 'fiscal')).toEqual(['he', 'ni']);
    expect(quemVeONadszap(E, ['fe'], 'dp')).toEqual(['sa']);
  });
  it('quem vê fica; da lista grande saem os outros; sem setor, todos os que veem', () => {
    expect(quemVeONadszap(E, ['sa'])).toEqual(['sa']);
    expect(quemVeONadszap(E, ['fe', 'vi', 'he', 'gu'])).toEqual(['vi', 'gu']);
    expect(quemVeONadszap(E, ['of'])).toEqual(['vi', 'ni', 'sa', 'gu']);
  });
  it('o Fiscal inteiro recebe o que é do Fiscal; o que é de outro setor, ou sem assunto, não', () => {
    expect(quemVeONadszap(E, ['he', 'ni'], 'fiscal')).toEqual(['he', 'ni']);
    expect(quemVeONadszap(E, ['he', 'ni'])).toEqual(['he', 'ni']);
    expect(quemVeONadszap(E, ['fe', 'vi', 'he'], 'contabil')).toEqual(['vi']);
    expect(quemVeONadszap(E, E.map(p => p.uid))).toEqual(['vi', 'ni', 'sa', 'gu']);
    expect(quemAbreONadszap(E)).toEqual(['vi', 'he', 'ni', 'sa', 'gu']);
    expect(quemMandaNaSona(E)).toEqual(['vi', 'ni', 'sa', 'gu']);
    expect([abreASona(E[0]), abreASona(E[2]), abreASona(null)]).toEqual([false, true, false]);
  });
  it('lista vazia, o celular e a equipe sem ninguém que veja ficam como estão', () => {
    expect(quemVeONadszap(E, [])).toEqual([]);
    expect(quemVeONadszap(E, ['celular'])).toEqual(['celular']);
    expect(quemVeONadszap(E.filter(p => p.uid === 'fe'), ['fe'])).toEqual(['fe']);
  });
});
