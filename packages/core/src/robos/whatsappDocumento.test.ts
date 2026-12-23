import { describe, expect, it } from 'vitest';
import { errosDaFrase } from './whatsappJeitoDaSona';
import { AFUNILA_PARA_TODOS, documentosDitos, FRASES_DO_DETALHE, resumoDoDetalhe } from './whatsappDocumento';
import type { TipoDaEnquete } from './whatsappEnquete';
import { FRASES_DO_AGRADECIMENTO, type GuardadoSemCadastro, passoSemCadastro, PERGUNTA_VALE_MS, PERGUNTAS_DA_PESSOA, pedidoDeQuemNaoTemCadastro, type PassoSemCadastro, FRASES_DO_ENGANO, PERGUNTAS_DE_VOLTA } from './whatsappSemCadastro';

const EQUIPE = [
  { uid: 'vit', nome: 'Vitor', departamento: 'contabil', roles: ['staff'] }, { uid: 'cla', nome: 'Clara', departamento: 'contabil', roles: ['staff'] },
  { uid: 'ana', nome: 'Ana', departamento: 'fiscal', roles: ['staff'] }, { uid: 'sav', nome: 'Sávio', departamento: 'dp', roles: ['staff'] },
];
const AGORA = Date.UTC(2026, 11, 23, 13);
const ASSUNTO = 'Balancete, balanço e DRE';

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
  const EXTRATOS = 'Extratos e comprovantes bancários', AUDITORIA = 'Auditoria está me cobrando', LICITACAO = 'Preciso para uma licitação', ERRADO = 'Selecionei errado 😢';

  it('o caminho inteiro: para quê, o período, a confirmação por escrito e a pessoa', () => {
    const c = conversa();
    const e1 = c.assunto()!;
    expect(e1).toMatchObject({ responder: 'Certinho! Vamos falar de balancete, balanço e DRE.', enquete: { tipo: 'finalidade', pergunta: 'E para qual finalidade seria?' }, guardar: { semCadastro: 'detalhando', setor: 'contabil' } });
    // é a primeira enquete depois do menu: só ela tem o "Selecionei errado"
    expect(e1.enquete!.opcoes.map(o => o.rotulo)).toEqual(['Fornecedor me pediu', AUDITORIA, LICITACAO, ERRADO]);
    expect(c.toca('finalidade', 'Fornecedor me pediu')).toMatchObject({ responder: 'Entendi, vou te ajudar com o que o fornecedor pediu. 😊', depois: 'De qual período você quer o balancete, o balanço e a DRE?' });
    const conf = c.diz('01 a 11/2026')!;
    expect([conf.responder, conf.depois, conf.enquete]).toEqual(['Anotei aqui, obrigada.', 'Então você quer o balancete, o balanço e a DRE de 01/2026 a 11/2026 para o fornecedor, é isso?', undefined]);
    expect(c.diz('isso mesmo, obrigado')).toMatchObject({ responder: 'Ótimo, então você quer o balancete, o balanço e a DRE de 01/2026 a 11/2026 para o fornecedor. 😊', escolher: 'contabil', guardar: { semCadastro: 'escolhendo', disse: '01 a 11/2026' } });
    const fim = passoSemCadastro(c.g(), 'Clara', AGORA + 99000, EQUIPE, { votoDaPessoa: 'Clara', afunila: true });
    expect(fim).toMatchObject({ alvo: { uids: ['cla'] }, guardar: { semCadastro: 'passou' } });
    expect(resumoDoDetalhe(fim!.guardar.detalhe)).toBe('Um fornecedor pediu o balancete, o balanço e a DRE de 01/2026 a 11/2026');
  });
  it('"Selecionei errado": acolhe e devolve a pergunta de antes, com outras palavras (23/12/2026)', () => {
    const c = conversa(); c.assunto();
    const volta = c.toca('finalidade', ERRADO)!;
    expect(FRASES_DO_ENGANO).toContain(volta.responder);
    expect(PERGUNTAS_DE_VOLTA).toContain(volta.enquete!.pergunta);
    expect([volta.enquete!.tipo, volta.enquete!.opcoes.map(o => o.rotulo).includes(ERRADO), volta.guardar.semCadastro, volta.guardar.detalhe]).toEqual(['assunto', false, 'perguntou', undefined]);
    expect(c.toca('finalidade', ERRADO)).toBeNull();   // já voltou
    // o mesmo assunto de novo vale, e segue do começo
    expect(c.assunto()?.enquete?.tipo).toBe('finalidade');
    c.toca('finalidade', AUDITORIA);
    const p = c.diz('selecionei errado')!;
    expect([p.enquete?.tipo, p.guardar.detalhe]).toEqual(['finalidade', { etapa: 'finalidade', docs: ['Balancete', 'Balanço', 'DRE'], doMenu: true }]);
    // quem escreveu o que quer não passou pelo menu: sem o "Selecionei errado"
    expect(conversa().diz('preciso do balancete')?.enquete?.opcoes.map(o => o.rotulo)).toEqual(['Fornecedor me pediu', AUDITORIA, LICITACAO]);
  });
  it('"Selecionei errado" na pessoa: volta aos assuntos; depois de passar, só aguardar; com alguém já respondendo, nada', () => {
    const g = { avisoEm: AGORA, semCadastro: 'escolhendo' as const, setor: 'contabil' as const, assunto: 'Abrir, alterar ou fechar empresa' };
    expect(passoSemCadastro(g, ERRADO, AGORA + 1, EQUIPE, { votoDaPessoa: ERRADO })).toMatchObject({ enquete: { tipo: 'assunto' }, alvo: null, guardar: { semCadastro: 'perguntou', assunto: '' } });
    const passou = { ...g, semCadastro: 'passou' as const, quem: 'Clara' };
    expect(passoSemCadastro(passou, ERRADO, AGORA + 1, EQUIPE, { votoDaPessoa: ERRADO })).toMatchObject({ alvo: null, guardar: { semCadastro: 'passou', quem: 'Clara', avisos: 1 } });
    expect(passoSemCadastro({ ...passou, pessoa: { uid: 'cla', em: AGORA + 5 } }, ERRADO, AGORA + 9, EQUIPE, { votoDaPessoa: ERRADO })).toBeNull();
    for (const t of ['cliquei errado', 'ops, marquei errado', 'escolhi a opção errada', 'errei', 'quero voltar']) expect([t, passoSemCadastro(g, t, AGORA + 1, EQUIPE)?.enquete?.tipo]).toEqual([t, 'assunto']);
    for (const t of ['emiti a nota errada', 'errei na nota fiscal']) expect([t, passoSemCadastro(g, t, AGORA + 1, EQUIPE)?.enquete]).toEqual([t, undefined]);
  });
  it('as frases da volta: gentis, sem "assunto", e o período sem parecer prazo', () => {
    for (const f of [...FRASES_DO_ENGANO, ...PERGUNTAS_DE_VOLTA]) { expect(f).not.toMatch(/[:!"“”'()]|setor|assunto/i); expect([f, errosDaFrase(f)]).toEqual([f, '']); }
    for (const f of FRASES_DO_DETALHE.periodo) { expect(f).toContain('{o}'); expect(f).not.toMatch(/para qual/i); }
  });
  it('os extratos vão direto para a pessoa (terão outro caminho), e trocar para o balancete ainda vale', () => {
    const c = conversa(), p = c.assunto(EXTRATOS)!;
    expect(p).toMatchObject({ responder: 'Certinho! Vamos falar de extratos e comprovantes bancários.', escolher: 'contabil', guardar: { semCadastro: 'escolhendo' } });
    expect([p.depois, p.enquete, pedidoDeQuemNaoTemCadastro(p.guardar)]).toEqual([undefined, undefined, 'Quer falar de extratos e comprovantes bancários']);
    expect(c.toca('finalidade', AUDITORIA)).toBeNull();
    expect(c.diz('na verdade é o balancete')?.enquete?.tipo).toBe('finalidade');
    const d = conversa(); d.assunto(EXTRATOS);
    expect(d.diz('de janeiro a março')).toMatchObject({ alvo: { uids: [], setor: 'contabil' }, guardar: { semCadastro: 'passou', disse: 'de janeiro a março' } });
    // a enquete de antes, com o documento, ainda responde a quem já estava nela
    const velha = { avisoEm: AGORA, semCadastro: 'detalhando' as const, setor: 'contabil' as const, detalhe: { etapa: 'documento' as const } };
    expect(['Balanço e balancete', 'Extratos'].map(t => { const q = passoSemCadastro(velha, t, AGORA + 1, EQUIPE, { votoDoDetalhe: 'documento', afunila: true }); return q?.enquete?.tipo || q?.escolher; })).toEqual(['finalidade', 'contabil']);
  });
  it('quem atende lê uma frase com as respostas do cliente (23/12/2026, "deixa mais direto")', () => {
    const docs = ['Balancete', 'DRE'] as const, periodo = 'de 01/2025 a 12/2025', le = (finalidade: string, p?: string) => resumoDoDetalhe({ etapa: 'feito', docs: [...docs], finalidade, periodo: p });
    expect([le('a auditoria', periodo), le('a licitação', periodo), le('o banco', periodo), le('', periodo), le('o fornecedor'), resumoDoDetalhe({ etapa: 'feito', docs: ['Extratos'] })]).toEqual([
      'A auditoria está cobrando o balancete e a DRE de 01/2025 a 12/2025', 'Precisa do balancete e da DRE de 01/2025 a 12/2025 para uma licitação', 'Precisa do balancete e da DRE de 01/2025 a 12/2025 para o banco',
      'Precisa do balancete e da DRE de 01/2025 a 12/2025', 'Um fornecedor pediu o balancete e a DRE, falta combinar o período', 'Precisa dos extratos']);
    expect([documentosDitos('me manda a DRE'), documentosDitos('demonstração do resultado')]).toEqual([['DRE'], ['DRE']]);
    expect(conversa().diz('preciso da dre de 2025 pra licitação')?.depois).toBe('Então você quer a DRE de 01/2025 a 12/2025 para a licitação, é isso?');
  });
  it('escreveu em vez de tocar: vale, e o que já disse não se pergunta', () => {
    const c = conversa();
    expect(c.diz('preciso do balancete para licitação')).toMatchObject({ responder: 'Claro! 😊', depois: 'De qual período você quer o balancete?', guardar: { semCadastro: 'detalhando', disse: 'preciso do balancete para licitação' } });
    expect(c.diz('jan a nov')?.depois).toBe('Então você quer o balancete de 01/2026 a 11/2026 para a licitação, é isso?');
    expect(c.diz('sim')?.escolher).toBe('contabil');
    const d = conversa(); d.assunto();
    expect(d.diz('balancete')?.enquete?.tipo).toBe('finalidade');
    expect(d.diz('é para o banco')).toMatchObject({ responder: 'Entendi, vou te ajudar com isso. 😊' });
    expect(d.diz('2025')?.depois).toBe('Então você quer o balancete de 01/2025 a 12/2025 para o banco, é isso?');
    // o extrato solto pode ser um que nós pedimos: segue como antes
    expect(conversa().diz('é sobre os extratos')?.escolher).toBe('contabil');
  });

  it('o último semestre vira MM/AAAA na confirmação ("treina isso nele")', () => {
    const c = conversa(); c.assunto(); c.toca('finalidade', 'Fornecedor me pediu');
    expect(c.diz('Último semestre')).toMatchObject({ responder: 'Anotei aqui, obrigada.', depois: 'Então você quer o balancete, o balanço e a DRE de 07/2026 a 12/2026 para o fornecedor, é isso?' });
    expect(c.diz('não, o semestre passado')?.depois).toContain('de 01/2026 a 06/2026');
    expect(c.diz('isso')?.escolher).toBe('contabil');
  });

  const ateConfirmar = () => { const c = conversa(); c.assunto(); c.toca('finalidade', AUDITORIA); c.diz('2025'); return c; };
  it.each(['sim', 'Sim!', 'siim', 'isso', 'Isso aí', 'é', 'É isso mesmo', 'tá certinho', 'está certo', 'correto', 'ok', 'uhum', 'aham', 'pode ser', 'certo, obrigada', 'perfeito', 'beleza', 'com certeza', '👍', 'sim, 2025', 'isso, da auditoria', 'obrigado', 'Sim, é isso mesmo'])('confirma escrevendo: %s', t => {
    expect(ateConfirmar().diz(t)).toMatchObject({ escolher: 'contabil', guardar: { detalhe: { etapa: 'feito', periodo: 'de 01/2025 a 12/2025' }, disse: '2025' } });
  });
  it.each(['não', 'nao', 'Não, quero corrigir', 'tá errado', 'errado', 'não é isso', 'não está certo'])('nega escrevendo: %s', t => {
    expect(ateConfirmar().diz(t)).toMatchObject({ responder: 'Sem problema, me conta o que eu preciso corrigir?', guardar: { semCadastro: 'detalhando', detalhe: { etapa: 'corrige' } } });
  });
  it('corrige na mesma frase ou depois, e confirma de novo', () => {
    const c = ateConfirmar();
    expect(c.diz('não, é 2024')?.depois).toContain('de 01/2024 a 12/2024 para a auditoria');
    expect(c.diz('sim, mas só o balanço')?.depois).toContain('balanço de 01/2024 a 12/2024 para a auditoria');
    expect(c.diz('não, é para o banco')?.depois).toContain('para o banco');
    c.diz('não');
    expect(c.diz('é pra licitação')?.depois).toContain('do balanço de 01/2024 a 12/2024 para a licitação'.slice(3));
    expect(c.toca('finalidade', AUDITORIA)?.depois).toContain('para a auditoria');
    c.diz('sim');
    // já escolhendo a pessoa, ainda dá para corrigir
    expect(c.diz('melhor de março a maio de 2024')?.depois).toContain('de 03/2024 a 05/2024');
    c.diz('não');
    const errado = c.diz('deixa que eu explico');
    expect([errado?.escolher, resumoDoDetalhe(errado?.guardar.detalhe)]).toEqual(['contabil', 'A auditoria está cobrando o balanço, falta combinar o período']);
  });
  it('não entendeu o período: pergunta mais uma vez e depois passa com o que ele escreveu', () => {
    const c = conversa(); c.assunto(); c.toca('finalidade', AUDITORIA);
    expect(c.diz('daquele tempo da obra')).toMatchObject({ responder: 'Desculpa, não peguei o período direitinho.', guardar: { semCadastro: 'detalhando' } });
    expect(c.diz('da obra do galpão')).toMatchObject({ escolher: 'contabil', guardar: { semCadastro: 'escolhendo', disse: 'daquele tempo da obra\nda obra do galpão' } });
    const d = conversa(); d.assunto(); d.toca('finalidade', AUDITORIA);
    expect(d.diz('não sei')?.escolher).toBe('contabil');
  });
  it('no meio, a pessoa pelo nome, a ameaça e o outro assunto saem das perguntas', () => {
    const c = conversa(); c.assunto();
    const g = c.g();
    expect(passoSemCadastro(g, 'quero falar com a Clara', AGORA + 9000, EQUIPE, { afunila: true })).toMatchObject({ alvo: { uids: ['cla'] }, guardar: { detalhe: { docs: ['Balancete', 'Balanço', 'DRE'] } } });
    expect(passoSemCadastro(g, 'vou no Procon', AGORA + 9000, EQUIPE, { afunila: true })).toMatchObject({ urgente: 'reclamou', guardar: { semCadastro: 'passou' } });
    c.toca('finalidade', AUDITORIA);
    expect(c.diz('na verdade é sobre férias')?.escolher).toBe('dp');
    const d = conversa(); d.assunto();
    expect(d.assunto('Funcionários')).toMatchObject({ responder: 'Sem problema, então vamos falar de funcionários.', escolher: 'dp' });
    expect(d.g().detalhe).toBeUndefined();
    expect(d.toca('finalidade', AUDITORIA)).toBeNull();
  });
  it('o "ok" e o emoji não respondem às enquetes; o "oi" de depois recomeça; o toque vale depois de um dia', () => {
    const c = conversa(); c.assunto();
    for (const t of ['ok', '😊', 'oi']) expect([t, c.diz(t)]).toEqual([t, null]);
    expect(c.toca('finalidade', AUDITORIA, PERGUNTA_VALE_MS + 1)?.depois).toContain('período');
    const d = conversa(); d.assunto();
    expect(d.diz('bom dia', 10 * 60000)?.guardar.semCadastro).toBe('perguntou');
  });
  it('as frases: vírgula e ponto, sem dois-pontos, aspas, exclamação nem setor, e cada sorteio dá uma', () => {
    for (const f of [...Object.values(FRASES_DO_DETALHE).flat(), ...FRASES_DO_AGRADECIMENTO, ...PERGUNTAS_DA_PESSOA]) expect(f).not.toMatch(/[:!"“”'()]|setor|cadastro|obrigado\b|j[aá] avisei/i);
    for (const s of [0, 0.2, 0.4, 0.6, 0.8, 0.999]) {
      const c = conversa(s);
      const tudo = [c.assunto(), c.toca('finalidade', LICITACAO), c.diz('2025'), c.diz('sim')].flatMap(p => [p!.responder, p!.depois || '', p!.enquete?.pergunta || '']);
      expect(tudo.join(' ')).not.toMatch(/[{}]|undefined/);
    }
    expect(documentosDitos('carta de balanço')).toEqual([]);
  });
});
