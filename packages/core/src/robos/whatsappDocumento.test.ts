import { describe, expect, it } from 'vitest';
import { AFUNILA_PARA_TODOS, documentosDitos, FRASES_DO_DETALHE, NAO, resumoDoDetalhe, SIM } from './whatsappDocumento';
import type { TipoDaEnquete } from './whatsappEnquete';
import { type GuardadoSemCadastro, passoSemCadastro, PERGUNTA_VALE_MS, PERGUNTAS_DA_PESSOA, type PassoSemCadastro } from './whatsappSemCadastro';

const EQUIPE = [
  { uid: 'vit', nome: 'Vitor', departamento: 'contabil', roles: ['staff'] }, { uid: 'cla', nome: 'Clara', departamento: 'contabil', roles: ['staff'] },
  { uid: 'ana', nome: 'Ana', departamento: 'fiscal', roles: ['staff'] }, { uid: 'sav', nome: 'Sávio', departamento: 'dp', roles: ['staff'] },
];
const AGORA = Date.UTC(2026, 11, 23, 13);
const ASSUNTO = 'Balancete, balanço e extratos';

/** uma conversa: cada resposta parte do que ficou guardado na anterior */
function conversa(sorteio = 0) {
  let g: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'perguntou' }, em = AGORA;
  const anda = (texto: string, o: { voto?: string; votoDoDetalhe?: TipoDaEnquete }, depois = 1000): PassoSemCadastro | null => {
    em += depois;
    const p = passoSemCadastro(g, texto, em, EQUIPE, { ...o, afunila: true, sorteio });
    if (p) g = { ...g, ...p.guardar };
    return p;
  };
  return {
    diz: (t: string, depois?: number) => anda(t, {}, depois), assunto: (t = ASSUNTO) => anda(t, { voto: t }),
    toca: (tipo: TipoDaEnquete, t: string, depois?: number) => anda(t, { votoDoDetalhe: tipo }, depois), g: () => g,
  };
}

describe('o balancete afunilado (23/12/2026, "você vai afunilar ainda mais")', () => {
  it('liberado para todos em 23/12/2026; desligado, segue direto para a pessoa', () => {
    expect(AFUNILA_PARA_TODOS).toBe(true);
    expect(passoSemCadastro({ avisoEm: AGORA, semCadastro: 'perguntou' }, ASSUNTO, AGORA + 1, EQUIPE, { voto: ASSUNTO })?.escolher).toBe('contabil');
  });
  it('o caminho inteiro: qual, para quê, o período, a confirmação e a pessoa', () => {
    const c = conversa();
    expect(c.assunto()).toMatchObject({ responder: 'Certinho! Vamos falar de balancete, balanço e extratos.', enquete: { tipo: 'documento', pergunta: 'Qual deles você precisa?', opcoes: [{ rotulo: 'Balancete' }, { rotulo: 'Balanço' }, { rotulo: 'Extratos' }] }, guardar: { semCadastro: 'detalhando', setor: 'contabil' } });
    expect(c.toca('documento', 'Balanço')).toMatchObject({ responder: 'Perfeito, balanço então! 😊', enquete: { tipo: 'finalidade', opcoes: [{ rotulo: 'Fornecedor' }, { rotulo: 'Auditoria' }, { rotulo: 'Licitação' }] } });
    expect(c.toca('finalidade', 'Fornecedor')).toMatchObject({ responder: 'Entendi, para fornecedor. 😊', depois: 'E de qual período você precisa? Pode escrever do seu jeitinho, como "janeiro a dezembro de 2026".' });
    expect(c.diz('01 a 11/2026')).toMatchObject({ responder: 'Obrigada! 😊', enquete: { tipo: 'confirma', pergunta: 'Deixa eu ver se entendi: você precisa do balanço de janeiro a novembro de 2026, para fornecedor. É isso?', opcoes: [{ rotulo: SIM }, { rotulo: NAO }] } });
    expect(c.toca('confirma', SIM)).toMatchObject({ responder: 'Ótimo! Então você quer o balanço de janeiro a novembro de 2026, para fornecedor. 😊', escolher: 'contabil', guardar: { semCadastro: 'escolhendo', disse: '01 a 11/2026' } });
    const fim = passoSemCadastro(c.g(), 'Clara', AGORA + 99000, EQUIPE, { votoDaPessoa: 'Clara', afunila: true });
    expect(fim).toMatchObject({ alvo: { uids: ['cla'] }, guardar: { semCadastro: 'passou' } });
    expect(resumoDoDetalhe(fim!.guardar.detalhe)).toBe('Balanço de janeiro a novembro de 2026, para fornecedor');
  });
  it('os extratos vão direto para a pessoa (terão outro caminho), e trocar para o balancete ainda vale', () => {
    const c = conversa(); c.assunto();
    const p = c.toca('documento', 'Extratos')!;
    expect(p).toMatchObject({ responder: 'Perfeito, extratos então! 😊', escolher: 'contabil', guardar: { semCadastro: 'escolhendo' } });
    expect([p.depois, p.enquete, resumoDoDetalhe(p.guardar.detalhe)]).toEqual([undefined, undefined, 'Extratos']);
    for (const t of [SIM, NAO]) expect(c.toca('confirma', t)).toBeNull();
    expect(c.toca('finalidade', 'Auditoria')).toBeNull();
    expect(c.toca('documento', 'Balancete')?.enquete?.tipo).toBe('finalidade');
    const d = conversa(); d.assunto(); d.toca('documento', 'Extratos');
    expect(d.diz('de janeiro a março')).toMatchObject({ alvo: { uids: [], setor: 'contabil' }, guardar: { semCadastro: 'passou', disse: 'de janeiro a março' } });
  });
  it('escreveu em vez de tocar: vale, e o que já disse não se pergunta', () => {
    const c = conversa();
    expect(c.diz('preciso do balancete para licitação')).toMatchObject({ responder: 'Claro! 😊', guardar: { semCadastro: 'detalhando', disse: 'preciso do balancete para licitação' } });
    expect(c.diz('jan a nov')?.enquete?.tipo).toBe('confirma');
    expect(c.diz('isso mesmo')?.escolher).toBe('contabil');
    const d = conversa(); d.assunto();
    expect(d.diz('balancete')?.enquete?.tipo).toBe('finalidade');
    expect(d.diz('é para o banco')).toMatchObject({ responder: 'Entendi, para o banco. 😊' });
    expect(d.diz('2025')?.enquete?.pergunta).toContain('do balancete de 2025, para o banco');
    // o extrato solto pode ser um que nós pedimos: segue como antes
    expect(conversa().diz('é sobre os extratos')?.escolher).toBe('contabil');
  });
  it('não entendeu o período: pergunta mais uma vez e depois passa com o que ele escreveu', () => {
    const c = conversa(); c.assunto(); c.toca('documento', 'Balancete'); c.toca('finalidade', 'Auditoria');
    expect(c.diz('daquele tempo da obra')).toMatchObject({ responder: 'Desculpa, não peguei o período direitinho. 🙈', guardar: { semCadastro: 'detalhando' } });
    expect(c.diz('da obra do galpão')).toMatchObject({ escolher: 'contabil', guardar: { semCadastro: 'escolhendo', disse: 'daquele tempo da obra\nda obra do galpão' } });
    const d = conversa(); d.assunto(); d.toca('documento', 'Balanço'); d.toca('finalidade', 'Auditoria');
    expect(d.diz('não sei')?.escolher).toBe('contabil');
  });
  it('corrige: pelo "não", escrevendo o certo direto, ou trocando o toque de antes', () => {
    const c = conversa(); c.assunto(); c.toca('documento', 'Balancete'); c.toca('finalidade', 'Auditoria'); c.diz('2025');
    expect(c.toca('confirma', NAO)?.responder).toBe('Sem problema! Me conta o que eu preciso corrigir?');
    expect(c.diz('é o balanço')?.enquete?.pergunta).toContain('do balanço de 2025, para auditoria');
    expect(c.diz('não, é 2024')?.enquete?.pergunta).toContain('do balanço de 2024');
    expect(c.toca('finalidade', 'Licitação')?.enquete?.pergunta).toContain('do balanço de 2024, para licitação');
    expect(c.toca('documento', 'Balancete')?.enquete?.pergunta).toContain('do balancete de 2024, para licitação');
    c.toca('confirma', SIM);
    expect(c.toca('confirma', SIM)).toBeNull();
    // já escolhendo a pessoa, ainda dá para corrigir
    expect(c.diz('melhor de março a maio de 2024')?.enquete?.pergunta).toContain('de março a maio de 2024');
    c.toca('confirma', NAO);
    const errado = c.diz('deixa que eu explico');
    expect([errado?.escolher, resumoDoDetalhe(errado?.guardar.detalhe)]).toEqual(['contabil', 'Balancete, para licitação']);
  });
  it('no meio, a pessoa pelo nome, a ameaça e o outro assunto saem das perguntas', () => {
    const c = conversa(); c.assunto(); c.toca('documento', 'Balancete');
    const g = c.g();
    expect(passoSemCadastro(g, 'quero falar com a Clara', AGORA + 9000, EQUIPE, { afunila: true })).toMatchObject({ alvo: { uids: ['cla'] }, guardar: { detalhe: { docs: ['Balancete'] } } });
    expect(passoSemCadastro(g, 'vou no Procon', AGORA + 9000, EQUIPE, { afunila: true })).toMatchObject({ responder: 'Sinto muito pelo transtorno.', guardar: { semCadastro: 'passou' } });
    c.toca('finalidade', 'Auditoria');
    expect(c.diz('na verdade é sobre férias')?.escolher).toBe('dp');
    const d = conversa(); d.assunto();
    expect(d.assunto('Funcionários, folha e férias')).toMatchObject({ responder: 'Sem problema! Então vamos falar de funcionários, folha e férias.', escolher: 'dp' });
    expect(d.g().detalhe).toBeUndefined();
    expect(d.toca('documento', 'Balancete')).toBeNull();
  });
  it('o "ok" e o emoji não respondem às perguntas; o joinha confirma; o "oi" de depois recomeça; o toque vale depois de um dia', () => {
    const c = conversa(); c.assunto();
    for (const t of ['ok', '😊', 'oi']) expect([t, c.diz(t)]).toEqual([t, null]);
    expect(c.toca('documento', 'Balancete', PERGUNTA_VALE_MS + 1)?.enquete?.tipo).toBe('finalidade');
    c.toca('finalidade', 'Licitação');
    c.diz('2025');
    expect(c.diz('👍')?.escolher).toBe('contabil');
    const d = conversa(); d.assunto();
    expect(d.diz('bom dia', 10 * 60000)?.guardar.semCadastro).toBe('perguntou');
  });
  it('as frases: sem setor, sem dois-pontos sobrando, sem chave esquecida, e cada sorteio dá uma', () => {
    for (const f of [...Object.values(FRASES_DO_DETALHE).flat(), ...PERGUNTAS_DA_PESSOA]) expect(f).not.toMatch(/setor|cadastro|obrigado\b|j[aá] avisei/i);
    for (const s of [0, 0.2, 0.4, 0.6, 0.8, 0.999]) {
      const c = conversa(s);
      const tudo = [c.assunto(), c.toca('documento', 'Balancete'), c.toca('finalidade', 'Licitação'), c.diz('2025'), c.toca('confirma', SIM)].flatMap(p => [p!.responder, p!.depois || '', p!.enquete?.pergunta || '']);
      expect(tudo.join(' ')).not.toMatch(/[{}]|undefined/);
    }
    expect(documentosDitos('carta de balanço')).toEqual([]);
  });
});
