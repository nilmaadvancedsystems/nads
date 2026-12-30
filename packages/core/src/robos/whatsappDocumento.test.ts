import { describe, expect, it } from 'vitest';
import { errosDaFrase } from './whatsappJeitoDaSona';
import { AFUNILA_PARA_TODOS, correcaoDoPedido, documentosDitos, FRASES_DO_DETALHE, resumoDoDetalhe } from './whatsappDocumento';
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
  const EXTRATOS = 'Extratos e comprovantes', AUDITORIA = 'Auditoria está me cobrando', LICITACAO = 'Preciso para uma licitação', ERRADO = 'Selecionei errado 😢';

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
    const g = { avisoEm: AGORA, semCadastro: 'escolhendo' as const, setor: 'contabil' as const, assunto: 'Falar sobre minha empresa' };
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
    expect(p).toMatchObject({ responder: 'Certinho! Vamos falar de extratos e comprovantes.', escolher: 'contabil', guardar: { semCadastro: 'escolhendo' } });
    expect([p.depois, p.enquete, pedidoDeQuemNaoTemCadastro(p.guardar)]).toEqual([undefined, undefined, 'Quer falar de extratos e comprovantes']);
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
  it.each(['sim', 'Sim!', 'siim', 'isso', 'Isso aí', 'é', 'É isso mesmo', 'tá certinho', 'está certo', 'correto', 'uhum', 'aham', 'pode ser', 'certo, obrigada', 'perfeito', 'beleza', 'com certeza', '👍', 'sim, 2025', 'isso, da auditoria', 'Sim, é isso mesmo', 'exato', 'ss iso msm', 'issu', 'iso', 'ok, isso mesmo', 'obrigado, é isso'])('confirma escrevendo: %s', t => {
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
    // recomeça: com a enquete de novo ('perguntou') ou, desde a saudação que espera a resposta, só com o cumprimento ('cumprimentou')
    expect(d.diz('bom dia', 10 * 60000)?.guardar.semCadastro).toMatch(/^(perguntou|cumprimentou)$/);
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

  // ---------- as 50 personas de teste (23/12/2026) ----------
  const FORNECEDOR = 'Fornecedor me pediu';
  const ateOPeriodo = (finalidade = FORNECEDOR) => { const c = conversa(); c.assunto(); c.toca('finalidade', finalidade); return c; };
  const uma = (frases: readonly string[], trocas: Record<string, string> = {}) => frases.map(f => f.replace(/\{(\w+)\}/g, (_, k: string) => trocas[k] ?? ''));

  it('06 Thiago: o período com erro de digitação é lido inteiro, e a correção que vem com o "não" vale', () => {
    const c = ateOPeriodo();
    expect(c.diz('de janero a junio')?.depois).toContain('de 01/2026 a 06/2026 para o fornecedor');
    expect(c.diz('nao, e de julio a desenbro de 2026')?.depois).toContain('de 07/2026 a 12/2026');
    expect(c.diz('semestre pasado')?.depois).toContain('de 01/2026 a 06/2026');
    expect(c.diz('ss iso msm')).toMatchObject({ escolher: 'contabil', guardar: { detalhe: { etapa: 'feito', periodo: 'de 01/2026 a 06/2026' } } });
    expect(ateOPeriodo().diz('primero semestre de 2026')?.depois).toContain('de 01/2026 a 06/2026');
    // tudo na primeira mensagem, com o fornecedor escrito errado
    expect(conversa().diz('bom dia qero o balançete do semestre pasado pro fornesedor')?.depois).toBe('Então você quer o balancete de 01/2026 a 06/2026 para o fornecedor, é isso?');
    // só uma ponta lida: pergunta de novo, não confirma um mês só
    expect(ateOPeriodo().diz('de janeiro a xunho')).toMatchObject({ responder: 'Desculpa, não peguei o período direitinho.', guardar: { semCadastro: 'detalhando', detalhe: { etapa: 'periodo', tentou: true } } });
  });
  it('36 Alberto: "até ontem", "1º tri de 26", o exercício anterior; "desde que abriu" ela pergunta de novo', () => {
    const c = ateOPeriodo(AUDITORIA);
    expect(c.diz('de janeiro até ontem')?.depois).toContain('de 01/2026 a 12/2026 para a auditoria');
    expect(c.diz('1º tri de 26')?.depois).toContain('de 01/2026 a 03/2026');
    c.diz('sim');
    // já na escolha da pessoa, a troca do período volta para a confirmação em vez de chamar a equipe
    expect(c.diz('espera, na verdade é o exercício anterior')).toMatchObject({ depois: expect.stringContaining('de 01/2025 a 12/2025'), guardar: { semCadastro: 'detalhando', detalhe: { etapa: 'confirma' } } });
    c.diz('isso');
    expect(c.diz('espera, errei o período')).toMatchObject({ responder: 'Sem problema, me conta o que eu preciso corrigir?', guardar: { semCadastro: 'detalhando', detalhe: { etapa: 'corrige' } } });
    const d = conversa();
    expect(d.diz('Bom dia, a auditoria está cobrando o balancete desde que a empresa abriu')).toMatchObject({ depois: 'De qual período você quer o balancete?', guardar: { detalhe: { etapa: 'periodo', finalidade: 'a auditoria' } } });
    expect(d.diz('desde que abriu')).toMatchObject({ responder: 'Desculpa, não peguei o período direitinho.', guardar: { detalhe: { etapa: 'periodo' } } });
    // na segunda sem ler, a pessoa da equipe confirma o período (e ela diz isso, em vez de "anotei assim mesmo")
    const fim = d.diz('desde a abertura')!;
    expect(FRASES_DO_DETALHE.semPeriodo).toContain(fim.responder);
    expect([fim.escolher, resumoDoDetalhe(fim.guardar.detalhe)]).toEqual(['contabil', 'A auditoria está cobrando o balancete, falta combinar o período']);
  });
  it('36 Alberto: a correção depois da confirmação muda só o fim do que estava anotado', () => {
    const c = ateOPeriodo(AUDITORIA); c.diz('últimos 18 meses');
    expect(c.diz('não, melhor 2024 e 2025')?.depois).toContain('de 01/2024 a 12/2025');
    c.diz('sim');
    // antes de escolher a pessoa
    expect(c.diz('Na verdade preciso até 11/2026, pode corrigir?')?.depois).toContain('de 01/2024 a 11/2026 para a auditoria');
    // com o protocolo já aberto: o detalhe corrigido e a resposta, para quem chama trocar o resumo
    const d = { etapa: 'feito' as const, docs: ['Balancete' as const, 'Balanço' as const, 'DRE' as const], finalidade: 'a auditoria', periodo: 'de 01/2024 a 12/2025' };
    const p = correcaoDoPedido(d, 'Na verdade preciso até 11/2026, pode corrigir?', AGORA)!;
    expect([p.responder, resumoDoDetalhe(p.detalhe)]).toEqual(['Anotei a correção, agora é o balancete, o balanço e a DRE de 01/2024 a 11/2026 para a auditoria', 'A auditoria está cobrando o balancete, o balanço e a DRE de 01/2024 a 11/2026']);
    expect(correcaoDoPedido(d, 'não, só o balancete', AGORA)?.detalhe).toMatchObject({ etapa: 'feito', docs: ['Balancete'], periodo: 'de 01/2024 a 12/2025' });
    for (const t of ['Felipe, bom dia, consegue me mandar ainda hoje?', 'ok obrigado', 'é 2024 e 2025 mesmo', 'que demora hein']) expect([t, correcaoDoPedido(d, t, AGORA)]).toEqual([t, null]);
    expect(correcaoDoPedido({ etapa: 'feito', docs: ['Extratos'] }, 'de janeiro a março', AGORA)).toBeNull();
  });
  it.each(['obrigado', 'ok', 'valeu', 'Tudo bem, obrigado.', 'tá bom', 'ok obrigada'])('20 Sr. Hélio: "%s" sozinho não confirma o período; ela pede o sim uma vez e, na segunda, segue', t => {
    const c = ateConfirmar(), trocas = { o: 'o balancete, o balanço e a DRE de 01/2025 a 12/2025 para a auditoria' };
    const p = c.diz(t)!;
    expect(uma(FRASES_DO_DETALHE.confirmaDeNovo, trocas)).toContain(p.responder);
    expect([p.escolher, p.enquete, p.guardar.semCadastro, p.guardar.detalhe?.etapa]).toEqual([undefined, undefined, 'detalhando', 'confirma']);
    const q = c.diz(t)!;
    expect(uma(FRASES_DO_DETALHE.segue, trocas)).toContain(q.responder);
    expect([q.escolher, q.guardar.detalhe?.etapa]).toEqual(['contabil', 'feito']);
    // depois do pedido, o sim de verdade confirma
    const d = ateConfirmar(); d.diz(t);
    expect(d.diz('isso mesmo')).toMatchObject({ responder: expect.stringContaining('de 01/2025 a 12/2025'), escolher: 'contabil' });
    // e o período trocado pede a confirmação outra vez, com o pedido do sim contando de novo
    const e = ateConfirmar(); e.diz(t);
    expect(e.diz('é 2024')?.depois).toContain('de 01/2024 a 12/2024');
    expect(e.diz(t)).toMatchObject({ guardar: { semCadastro: 'detalhando', detalhe: { etapa: 'confirma', pediuSim: true } } });
  });
  it('19 Paloma: a dúvida na confirmação devolve a pergunta do período, e o que estava anotado não segue como certo', () => {
    const c = ateConfirmar();
    const p = c.diz('hm não sei, talvez os dois anos')!;
    expect(FRASES_DO_DETALHE.semPressa).toContain(p.responder);
    expect([p.depois, p.guardar.detalhe?.etapa, p.guardar.detalhe?.periodo, p.escolher]).toEqual(['De qual período você quer o balancete, o balanço e a DRE?', 'periodo', undefined, undefined]);
    expect(c.diz('os dois últimos anos')?.depois).toContain('de 01/2024 a 12/2025');
    const d = ateConfirmar(); d.diz('não sei, talvez');
    const fim = d.diz('ah sei lá')!;
    expect(FRASES_DO_DETALHE.semPeriodo).toContain(fim.responder);
    expect([fim.escolher, resumoDoDetalhe(fim.guardar.detalhe)]).toEqual(['contabil', 'A auditoria está cobrando o balancete, o balanço e a DRE, falta combinar o período']);
  });
  it('06 Thiago e 39 Íris: a finalidade escrita entra limpa na frase ("para tudo" e "para é pro banco" nunca mais)', () => {
    // "tudo", "nada", "sei lá": pergunta de novo com outras palavras, uma vez ("cancelar" agora encerra: whatsappEncerrar)
    for (const t of ['tudo', 'sei lá', 'isso', 'tudo ótimo graças a Deus', 'pra tudo']) {
      const c = conversa(); c.assunto();
      const p = c.diz(t)!;
      expect([t, FRASES_DO_DETALHE.finalidadeOutraVez.includes(p.responder as never), p.enquete, p.depois, p.guardar.detalhe?.etapa]).toEqual([t, true, undefined, undefined, 'finalidade']);
      // na segunda, segue sem a finalidade na frase; o que ele escreveu vai para a equipe
      const q = c.diz(t)!;
      expect([q.depois, q.guardar.detalhe?.finalidade]).toEqual(['De qual período você quer o balancete, o balanço e a DRE?', '']);
      const conf = c.diz('07 a 12')!.depois!;
      expect(conf).toContain('de 07/2026 a 12/2026');
      expect(conf).not.toMatch(/ para /);
      expect(resumoDoDetalhe(c.g().detalhe)).toBe('Precisa do balancete, do balanço e da DRE de 07/2026 a 12/2026');
    }
    // depois da pergunta de novo, a enquete ainda vale e o que ele escreve também
    const c = conversa(); c.assunto(); c.diz('tudo');
    expect(c.diz('é pro banco, financiamento')?.depois).toBe('De qual período você quer o balancete, o balanço e a DRE?');
    expect(c.diz('esse ano')?.depois).toBe('Então você quer o balancete, o balanço e a DRE de 01/2026 a 12/2026 para o banco, é isso?');
    const d = conversa(); d.assunto(); d.diz('nada');
    expect(d.toca('finalidade', LICITACAO)?.depois).toContain('período');
    // o banco já na primeira mensagem não pergunta a finalidade
    const e = conversa();
    expect(e.diz('bom dia preciso de um balancete pro banco, que horas vcs abrem?')).toMatchObject({ depois: 'De qual período você quer o balancete?', guardar: { detalhe: { finalidade: 'o banco' } } });
    expect(e.diz('esse ano')?.depois).toBe('Então você quer o balancete de 01/2026 a 12/2026 para o banco, é isso?');
    // com "para", as palavras dele cabem na frase; sem "para", ficam só para a equipe
    const lida = (t: string) => { const x = conversa(); x.assunto(); x.diz(t); return [x.g().detalhe?.finalidade, x.g().disse]; };
    expect([lida('pra entregar na prefeitura'), lida('é para a minha sócia'), lida('pro contador novo'), lida('minha sócia pediu'), lida('me desbloqueia pfv é urgente'), lida('pro fornesedor pediu'), lida('licitasao'), lida('o banco pediu')]).toEqual([
      ['entregar na prefeitura', 'pra entregar na prefeitura'], ['a minha sócia', 'é para a minha sócia'], ['o contador novo', 'pro contador novo'], ['', 'minha sócia pediu'], ['', 'me desbloqueia pfv é urgente'],
      ['o fornecedor', 'pro fornesedor pediu'], ['a licitação', 'licitasao'], ['o banco', 'o banco pediu']]);
  });
  it('10 Marcos: cada documento com o seu período, e a correção de um não derruba o outro', () => {
    const c = conversa();
    const p = c.diz('Balancete de 01/2026 a 11/2026 e balanço e DRE de 2024 e 2025, como está no e-mail. É para o fornecedor')!;
    expect(p.depois).toBe('Então você quer o balancete de 01/2026 a 11/2026 e o balanço e a DRE de 01/2024 a 12/2025 para o fornecedor, é isso?');
    expect(p.guardar.detalhe).toMatchObject({ etapa: 'confirma', docs: ['Balancete', 'Balanço', 'DRE'], porDoc: [{ docs: ['Balancete'], periodo: 'de 01/2026 a 11/2026' }, { docs: ['Balanço', 'DRE'], periodo: 'de 01/2024 a 12/2025' }] });
    // o que ele repete não some com o balancete
    expect(c.diz('Não é só isso, falta o balanço e a DRE de 2024 e 2025, a relação de faturamento e as certidões.')?.depois).toContain('o balancete de 01/2026 a 11/2026 e o balanço e a DRE de 01/2024 a 12/2025');
    expect(c.diz('não, o balancete é até dezembro')?.depois).toContain('o balancete de 01/2026 a 12/2026 e o balanço e a DRE de 01/2024 a 12/2025');
    const fim = c.diz('sim')!;
    expect([fim.escolher, resumoDoDetalhe(fim.guardar.detalhe)]).toEqual(['contabil', 'Um fornecedor pediu o balancete de 01/2026 a 12/2026 e o balanço e a DRE de 01/2024 a 12/2025']);
    // um período só para todos de novo
    expect(c.diz('melhor tudo de 2025')?.guardar.detalhe).toMatchObject({ periodo: 'de 01/2025 a 12/2025', docs: ['Balancete', 'Balanço', 'DRE'] });
    expect(c.g().detalhe?.porDoc).toBeUndefined();
    // o e-mail colado: o período de cada um, e o prazo do fim não atrapalha
    const mail = conversa().diz('Recebi isto do fornecedor hoje cedo:\n\nPrezados, reiteramos a solicitação do balancete de verificação de janeiro a novembro de 2026 e do balanço patrimonial com DRE de 2025, assinados pelo contador. Os documentos devem chegar até 28/12/2026.')!;
    expect(mail.depois).toBe('Então você quer o balancete de 01/2026 a 11/2026 e o balanço e a DRE de 01/2025 a 12/2025 para o fornecedor, é isso?');
    // o período antes de cada um, o mesmo documento duas vezes, e o que se acrescenta depois
    const lido = (t: string) => ateOPeriodo().diz(t)?.depois;
    expect(lido('de 2025 o balancete e de 2026 o balanço')).toContain('o balancete de 01/2025 a 12/2025 e o balanço de 01/2026 a 12/2026');
    expect(lido('balancete de 2025 e balancete de janeiro a novembro de 2026')).toContain('o balancete de 01/2025 a 12/2025 e o balancete de 01/2026 a 11/2026');
    const d = ateOPeriodo(); d.diz('balancete de janeiro a novembro');
    expect(d.diz('falta o balanço de 2025')?.depois).toContain('o balancete de 01/2026 a 11/2026 e o balanço de 01/2025 a 12/2025');
    // um período só continua sendo o de todos
    expect(lido('balancete e balanço de 2025')).toContain('o balancete e o balanço de 01/2025 a 12/2025');
    expect(lido('balancete de janeiro a novembro de 2026 e o balanço')).toContain('o balancete e o balanço de 01/2026 a 11/2026');
    expect(lido('balancete de 2025 e balanço de 2025')).toContain('o balancete e o balanço de 01/2025 a 12/2025');
  });
  it('dois períodos que não dá para separar: ela pergunta um de cada vez', () => {
    const c = ateOPeriodo();
    const p = c.diz('balancete e balanço, um de 2026 e o outro de 2025')!;
    expect(FRASES_DO_DETALHE.umDeCadaVez).toContain(p.responder);
    expect([p.depois, p.guardar.detalhe?.etapa, p.guardar.detalhe?.periodo]).toEqual(['De qual período você quer o balancete?', 'periodo', undefined]);
    const q = c.diz('2026')!;
    expect([q.depois?.includes('o balanço'), q.depois?.includes('período'), q.guardar.detalhe?.etapa]).toEqual([true, true, 'periodo']);
    expect(c.diz('de janeiro a junho de 2025')?.depois).toContain('o balancete de 01/2026 a 12/2026 e o balanço de 01/2025 a 06/2025 para o fornecedor');
    expect(c.diz('isso')?.escolher).toBe('contabil');
    // na primeira mensagem, depois da saudação; a resposta pode dizer de qual é
    const d = conversa();
    const r = d.diz('preciso do balancete e do balanço, um de 2026 e o outro de 2025, pra licitação')!;
    expect([FRASES_DO_DETALHE.umDeCadaVez.includes(r.mais?.[0] as never), r.depois]).toEqual([true, 'De qual período você quer o balancete?']);
    expect(d.diz('o balanço é 2025')?.depois).toContain('o balancete');
    expect(d.diz('jan a nov de 2026')?.depois).toContain('o balancete de 01/2026 a 11/2026 e o balanço de 01/2025 a 12/2025 para a licitação');
    // três períodos soltos também; sem conseguir ler, fica para quem atende
    const e = ateOPeriodo();
    expect(e.diz('de 2025 o balancete e a DRE de 2026 e balanço de 2024')?.depois).toBe('De qual período você quer o balancete e a DRE?');
    e.diz('daquele jeito');
    const fim = e.diz('como eu falei')!;
    expect([fim.escolher, resumoDoDetalhe(fim.guardar.detalhe)]).toEqual(['contabil', 'Um fornecedor pediu o balancete, o balanço e a DRE, falta combinar o período']);
  });
  it('as frases novas seguem o jeito da Sona: sem ponto no fim, sem dois-pontos, aspas, exclamação, setor nem ele(a)', () => {
    const novas = (['finalidadeOutraVez', 'confirmaDeNovo', 'segue', 'semPressa', 'umDeCadaVez', 'corrigi', 'semPeriodo'] as const).flatMap(k => uma(FRASES_DO_DETALHE[k], { o: 'o balancete de 01/2026 a 11/2026', do: 'do balancete de 01/2026 a 11/2026' }));
    for (const f of novas) {
      expect([f, errosDaFrase(f)]).toEqual([f, '']);
      expect(f).not.toMatch(/\.\s*(?:😊)?$|ele\(a\)|\bpara qual per[ií]odo\b/);
    }
    // a pergunta de sim ou não é escrita, nunca enquete
    expect(ateConfirmar().diz('ok')?.enquete).toBeUndefined();
  });
});
