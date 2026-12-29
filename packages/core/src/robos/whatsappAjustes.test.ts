import { describe, expect, it } from 'vitest';
import { caminhoDaEscolha, deSempre, equipeDoAssunto, escolhidos, lerAjustes, SEM_AJUSTES, type AjustesDaSona } from './whatsappAjustes';
import { enqueteDaEspera, passoDaEspera } from './whatsappEsperaDoAceite';
import { enqueteDaPessoa, passoSemCadastro, type GuardadoSemCadastro, type PassoSemCadastro } from './whatsappSemCadastro';
import type { TipoDaEnquete } from './whatsappEnquete';

const AGORA = Date.parse('2026-12-23T17:00:00Z');   // 14h, quarta
const EQUIPE = [
  { uid: 'dona', nome: 'Rita', departamento: 'fiscal', nivel: 'dono', sexo: 'feminino' },
  { uid: 'dp', nome: 'Caio', departamento: 'dp', nivel: 'diretor', sexo: 'masculino' },
  { uid: 'fi', nome: 'Davi', departamento: 'fiscal', nivel: 'senior', sexo: 'masculino' },
  { uid: 'co', nome: 'Ivo', departamento: 'contabil', nivel: 'diretor', sexo: 'masculino' },
  { uid: 'co2', nome: 'Lia', departamento: 'contabil', nivel: 'junior', sexo: 'feminino' },
  { uid: 'fora', nome: 'Noa', departamento: 'fiscal', nivel: 'senior', ativo: false },
];
const com = (quem: AjustesDaSona['quem']): AjustesDaSona => ({ ...SEM_AJUSTES, quem });
type Resposta = [TipoDaEnquete | null, string];
function conversa(respostas: Resposta[], ajustes?: AjustesDaSona): PassoSemCadastro {
  let g: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'perguntou', assunto: '' };
  let p: PassoSemCadastro | null = null;
  respostas.forEach(([enquete, texto], k) => {
    p = passoSemCadastro(g, texto, AGORA + (k + 1) * 60000, EQUIPE, { voto: enquete === 'assunto' ? texto : '', votoDoDetalhe: enquete && enquete !== 'assunto' ? enquete : undefined, afunila: true, ajustes });
    if (p) g = { ...g, ...p.guardar };
  });
  return p!;
}
const guia = (imposto: string): Resposta[] => [['assunto', 'Guias e impostos'], ['ajuda', 'Quero minha guia do mês'], ['imposto', imposto]];

describe('os ajustes da Sona (29/12/2026)', () => {
  it('o que veio do banco, com o de sempre no que faltar', () => {
    expect(lerAjustes(null)).toEqual(SEM_AJUSTES);
    expect(lerAjustes({ quem: { das: ['fi', 'fi', '', 7], empresa: ['fi', 'co'], nada: ['x'] }, chamarDeNovoMin: 10, perguntarMin: 4 }))
      .toEqual({ quem: { das: ['fi'], empresa: ['fi'] }, chamarDeNovoMin: 10, perguntarMin: 11 });
  });

  it('o de sempre de cada caminho', () => {
    expect(deSempre(EQUIPE, 'das')).toEqual(['dona', 'fi']);
    expect(deSempre(EQUIPE, 'fgts')).toEqual(['dp']);
    expect(deSempre(EQUIPE, 'ir')).toEqual(['dona']);
    expect(deSempre(EQUIPE, 'balancete')).toEqual(['co']);
  });

  it('só vale quem está na equipe e abre a Sona', () => {
    expect(escolhidos(EQUIPE, com({ das: ['co2', 'fora', 'sumiu'] }), 'das')).toBeNull();
    expect(escolhidos(EQUIPE, com({ das: ['co2', 'fi'] }), 'das')!.map(p => p.uid)).toEqual(['fi']);
  });

  it('sem escolha, a guia vai como antes; com uma pessoa, ela diz o nome', () => {
    const antes = conversa(guia('DAS'));
    expect(antes.alvo).toEqual({ uids: [], setor: 'fiscal', nome: '' });
    const depois = conversa(guia('DAS'), com({ das: ['fi'] }));
    expect(depois.alvo).toEqual({ uids: ['fi'], setor: 'fiscal', nome: 'Davi' });
    expect(depois.responder + (depois.mais || []).join(' ')).toContain('*Davi*');
  });

  it('o FGTS pode ir para duas pessoas, sem nome, e o ICMS continua como era', () => {
    expect(conversa(guia('FGTS'), com({ fgts: ['dp', 'fi'] })).alvo).toEqual({ uids: ['dp', 'fi'], setor: 'fiscal', nome: '' });
    expect(conversa(guia('ICMS'), com({ fgts: ['fi'] })).alvo).toEqual({ uids: [], setor: 'fiscal', nome: '' });
  });

  it('no balancete, a enquete e o nome tocado são os escolhidos, mesmo de outro setor', () => {
    const vista = equipeDoAssunto(EQUIPE, com({ balancete: ['fi', 'dp'] }), 'Balancete, balanço e DRE', undefined, 'contabil');
    const nomes = enqueteDaPessoa(vista.filter(p => p.ativo !== false), 'contabil', 0, false, vista)!.opcoes.map(o => o.rotulo);
    expect(nomes).toContain('Davi');
    expect(nomes).toContain('Caio');
    expect(nomes).not.toContain('Ivo');
    const g: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'escolhendo', setor: 'contabil', assunto: 'Balancete, balanço e DRE' };
    const p = passoSemCadastro(g, 'Davi', AGORA + 60000, EQUIPE, { votoDaPessoa: 'Davi', afunila: true, ajustes: com({ balancete: ['fi', 'dp'] }) })!;
    expect(p.alvo).toEqual({ uids: ['fi'], setor: 'contabil', nome: 'Davi' });
  });

  it('o caminho pelo assunto', () => {
    expect(caminhoDaEscolha('Extratos e comprovantes')).toBe('extratos');
    expect(caminhoDaEscolha('', ['Balancete'])).toBe('balancete');
    expect(caminhoDaEscolha('Guias e impostos')).toBeNull();
  });

  it('os tempos da espera seguem a tela', () => {
    const e = { numero: '1', protocolo: 'p', nome: 'Davi', desde: AGORA };
    const t = { chamarDeNovoMin: 4, perguntarMin: 9 };
    expect(passoDaEspera(e, AGORA + 3 * 60000, t)).toBeNull();
    expect(passoDaEspera(e, AGORA + 4 * 60000, t)).toBe('chamar');
    expect(passoDaEspera(e, AGORA + 9 * 60000, t)).toBe('perguntar');
    expect(passoDaEspera(e, AGORA + 2 * 60000)).toBe('chamar');
    expect(enqueteDaEspera(e, false, undefined, null, 9).pergunta).not.toMatch(/\b5 minutos/);
  });
});
