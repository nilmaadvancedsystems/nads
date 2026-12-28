import { describe, expect, it } from 'vitest';
import { errosDaFrase } from './whatsappJeitoDaSona';
import { comecarOImposto, entraNoImposto, FRASES_DO_IMPOSTO, impostoDito, organizarOPedido, posicaoDita, resumoDoImposto } from './whatsappImposto';
import { vozDaSona } from './whatsappJeitoDaSona';
import { mexeNaEspera, passoSemCadastro, pedidoDeQuemNaoTemCadastro, type GuardadoSemCadastro, type PassoSemCadastro } from './whatsappSemCadastro';
import type { TipoDaEnquete } from './whatsappEnquete';

const AGORA = Date.parse('2026-12-23T17:00:00Z');   // 14h, quarta
const EQUIPE = [
  { uid: 'dona', nome: 'Rita', departamento: 'fiscal', nivel: 'dono', sexo: 'feminino' },
  { uid: 'dp', nome: 'Caio', departamento: 'dp', nivel: 'diretor', sexo: 'masculino' },
  { uid: 'dp2', nome: 'Bia', departamento: 'dp', nivel: 'junior', sexo: 'feminino' },
  { uid: 'fi', nome: 'Davi', departamento: 'fiscal', nivel: 'senior', sexo: 'masculino' },
  { uid: 'co', nome: 'Ivo', departamento: 'contabil', nivel: 'diretor', sexo: 'masculino' },
];
type Resposta = [TipoDaEnquete | null, string];
/** a conversa desde a enquete dos assuntos; `sorteio` varia as frases */
function conversa(respostas: Resposta[], { sorteio = 0, equipe = EQUIPE, agora = AGORA }: { sorteio?: number; equipe?: typeof EQUIPE; agora?: number } = {}) {
  let g: GuardadoSemCadastro = { avisoEm: agora, semCadastro: 'perguntou', assunto: '' };
  const passos: (PassoSemCadastro | null)[] = [];
  respostas.forEach(([enquete, texto], k) => {
    const p = passoSemCadastro(g, texto, agora + (k + 1) * 60000, equipe, { voto: enquete === 'assunto' ? texto : '', votoDoDetalhe: enquete && enquete !== 'assunto' ? enquete : undefined, afunila: true, sorteio });
    passos.push(p);
    if (p) g = { ...g, ...p.guardar };
  });
  return { g, passos, fim: passos[passos.length - 1]!, resumo: pedidoDeQuemNaoTemCadastro({ assunto: g.assunto || '', detalhe: g.detalhe }) };
}
const MENU: Resposta = ['assunto', 'Guias e impostos'];
const ESQUECI: Resposta = ['ajuda', 'Esqueci de pagar'];
const GUIA: Resposta = ['ajuda', 'Quero minha guia do mês'];
const DUVIDA: Resposta = ['ajuda', 'Quero tirar uma dúvida'];
const opcoes = (p: PassoSemCadastro | null) => p?.enquete?.opcoes.map(o => o.rotulo);
const TODOS = ['DAS', 'ICMS', 'FGTS', 'INSS', 'Imposto de Renda', 'Guias do MEI', 'Outros impostos'];

describe('guias e impostos: o fluxo que o Vitor montou (23/12/2026)', () => {
  it('as perguntas, na ordem; o "Selecionei errado" só na primeira', () => {
    const { passos } = conversa([MENU, DUVIDA, ['imposto', 'DAS']]);
    expect(passos[0]!.enquete).toMatchObject({ tipo: 'ajuda', pergunta: 'Como podemos te ajudar?' });
    expect(opcoes(passos[0]!)).toEqual(['Esqueci de pagar', 'Quero minha guia do mês', 'Quero tirar uma dúvida', 'Selecionei errado 😢']);
    expect(passos[1]!.enquete!.pergunta).toBe('Qual dos impostos abaixo?');
    expect(opcoes(passos[1]!)).toEqual(TODOS);
    expect(opcoes(passos[2]!)).toEqual(['Meu imposto veio com o valor incorreto', 'Qual percentual que eu pago atualmente?']);
    expect(opcoes(conversa([MENU, DUVIDA, ['imposto', 'ICMS']]).fim)).toEqual(['Quero fazer uma simulação', 'Outra dúvida']);
    expect(opcoes(conversa([MENU, ESQUECI]).fim)).toEqual(TODOS);
    expect(opcoes(conversa([MENU, GUIA]).fim)).toEqual(TODOS);
  });
  it.each([
    [[ESQUECI, ['imposto', 'DAS']], [], 'fiscal', 'Esqueceu de pagar o DAS'],
    [[ESQUECI, ['imposto', 'ICMS']], [], 'fiscal', 'Esqueceu de pagar o ICMS'],
    [[ESQUECI, ['imposto', 'FGTS']], ['dp'], 'dp', 'Esqueceu de pagar o FGTS'],
    [[ESQUECI, ['imposto', 'Guias do MEI']], [], 'fiscal', 'Esqueceu de pagar as guias do MEI'],
    [[ESQUECI, ['imposto', 'Outros impostos'], [null, 'IPTU']], [], 'fiscal', 'Esqueceu de pagar outro imposto, IPTU'],
    [[GUIA, ['imposto', 'DAS']], [], 'fiscal', 'Quer a guia do mês do DAS'],
    [[GUIA, ['imposto', 'INSS']], ['dp'], 'dp', 'Quer a guia do mês do INSS'],
    [[GUIA, ['imposto', 'Guias do MEI']], [], 'fiscal', 'Quer a guia do mês do MEI'],
    [[GUIA, ['imposto', 'Outros impostos'], [null, 'ISS']], [], 'fiscal', 'Quer a guia do mês de outro imposto, ISS'],
    [[DUVIDA, ['imposto', 'DAS'], ['duvida', 'Meu imposto veio fora do comum']], [], 'fiscal', 'O DAS veio com o valor incorreto'],
    [[DUVIDA, ['imposto', 'DAS'], ['duvida', 'Meu imposto veio com o valor incorreto']], [], 'fiscal', 'O DAS veio com o valor incorreto'],
    [[DUVIDA, ['imposto', 'DAS'], ['duvida', 'Qual percentual que eu pago atualmente?']], [], 'fiscal', 'Quer saber o percentual que paga atualmente no DAS'],
    [[DUVIDA, ['imposto', 'ICMS'], ['duvida', 'Quero fazer uma simulação']], [], 'fiscal', 'Quer fazer uma simulação do ICMS'],
    [[DUVIDA, ['imposto', 'ICMS'], ['duvida', 'Simular valor que irei pagar']], [], 'fiscal', 'Quer fazer uma simulação do ICMS'],
    // a dúvida sem opção (as personas, 23/12/2026): ela pergunta qual é, e a resposta vai arrumada no resumo
    [[DUVIDA, ['imposto', 'ICMS'], ['duvida', 'Outra dúvida'], [null, 'como funciona o difal para quem é do simples?']], [], 'fiscal', 'Tem uma dúvida sobre o ICMS, como funciona o difal para quem é do simples'],
    [[DUVIDA, ['imposto', 'FGTS'], [null, 'posso parcelar o fgts atrasado?']], ['dp'], 'dp', 'Tem uma dúvida sobre o FGTS, se pode parcelar o fgts atrasado'],
    [[DUVIDA, ['imposto', 'INSS'], [null, 'quero saber até que dia eu pago']], ['dp'], 'dp', 'Tem uma dúvida sobre o INSS, até que dia paga'],
    [[DUVIDA, ['imposto', 'Imposto de Renda'], [null, 'Bom dia, como declaro o aluguel que recebo?']], ['dona'], 'fiscal', 'Tem uma dúvida sobre o Imposto de Renda, como declara o aluguel que recebe'],
    [[DUVIDA, ['imposto', 'Imposto de Renda'], [null, 'prefiro falar com alguém']], ['dona'], 'fiscal', 'Tem uma dúvida sobre o Imposto de Renda'],
    [[DUVIDA, ['imposto', 'Guias do MEI'], [null, 'QUANTO QUE TA O MEI ESSE MES']], [], 'fiscal', 'Tem uma dúvida sobre as guias do MEI, quanto que ta o mei esse mes'],
    [[DUVIDA, ['imposto', 'Outros impostos'], [null, 'ISS'], [null, 'qual a alíquota para dentista?']], [], 'fiscal', 'Tem uma dúvida sobre outro imposto, ISS, qual a alíquota para dentista'],
    [[DUVIDA, ['imposto', 'Outros impostos'], [null, 'inss do pedreiro da obra']], [], 'fiscal', 'Tem uma dúvida sobre outro imposto, inss do pedreiro da obra'],
  ] as [Resposta[], string[], string, string][])('%j vai para %j (%s): %s', (respostas, uids, setor, resumo) => {
    for (let k = 0; k < 10; k++) {
      const c = conversa([MENU, ...respostas], { sorteio: k / 10 });
      expect(c.fim).toMatchObject({ alvo: { uids, setor }, indicou: true, guardar: { semCadastro: 'passou', assunto: 'Guias e impostos', setor } });
      expect(c.fim.enquete ?? c.fim.escolher ?? c.fim.depois).toBeUndefined();
      expect(c.resumo).toBe(resumo);
      expect(c.fim.responder).toMatch(uids[0] === 'dona' ? /a \*Rita\*/ : uids[0] === 'dp' ? /o \*Caio\*/ : /para o atendimento/);
      expect(c.fim.responder).not.toMatch(/ele\(a\)|\{|undefined/);
      for (const p of c.passos) expect(p!.responder).not.toBe('');
    }
  });
  it('sem o sexo no cadastro, só o nome; sem ninguém, o atendimento; fechado, avisa a volta', () => {
    const sem = EQUIPE.map(p => ({ ...p, sexo: '' }));
    for (let k = 0; k < 10; k++) {
      expect(conversa([MENU, ESQUECI, ['imposto', 'Imposto de Renda']], { sorteio: k / 10, equipe: sem }).fim.responder).toMatch(/ \*Rita\*/);
      expect(conversa([MENU, ESQUECI, ['imposto', 'FGTS']], { equipe: EQUIPE.filter(p => p.departamento !== 'dp'), sorteio: k / 10 }).fim).toMatchObject({ alvo: { uids: [], setor: 'dp', nome: '' } });
    }
    expect(conversa([MENU, ESQUECI, ['imposto', 'DAS']], { agora: Date.parse('2026-12-23T23:00:00Z') }).fim.depois).toMatch(/abrir/);
  });
  it('"Selecionei errado" volta ao menu; escrito mais adiante, volta à primeira pergunta', () => {
    expect(conversa([MENU, ['ajuda', 'Selecionei errado 😢']]).fim).toMatchObject({ enquete: { tipo: 'assunto' }, guardar: { semCadastro: 'perguntou' } });
    expect(conversa([MENU, [null, 'errei']]).fim.enquete!.tipo).toBe('assunto');
    const c = conversa([MENU, ESQUECI, [null, 'selecionei errado']]);
    expect(c.fim.enquete!.tipo).toBe('ajuda');
    expect(c.g.detalhe!.imposto).toEqual({});
  });
  it('troca no meio: uma vez segue, na terceira volta para a segunda; encaminhado, nada muda', () => {
    const c = conversa([MENU, ESQUECI, DUVIDA, ESQUECI]);
    expect(c.passos[2]!.enquete!.tipo).toBe('imposto');
    expect(c.fim.responder).toMatch(/vamos voltar a falar/);
    expect(c.g.detalhe!.imposto).toEqual({ motivo: 'duvida' });
    expect(conversa([MENU, ESQUECI, ESQUECI]).fim).toBeNull();
    const { g } = conversa([MENU, ESQUECI, ['imposto', 'DAS']]);
    const depois = { ...g, pessoa: { uid: 'dona', em: g.avisoEm! }, chamei: { protocolo: '2026-000001', nome: 'Rita' } };
    expect(mexeNaEspera(depois, { enquete: 'imposto', voto: 'ICMS', texto: 'ICMS' }, AGORA + 9e5, EQUIPE)).toBe('fala');
    expect(mexeNaEspera(depois, { enquete: 'imposto', voto: 'DAS', texto: 'DAS' }, AGORA + 9e5, EQUIPE)).toBeNull();
    expect(passoSemCadastro(depois, 'ICMS', AGORA + 9e5, EQUIPE, { votoDoDetalhe: 'imposto', afunila: true })!.responder).toMatch(/2026-000001/);
  });
  it('a enquete velha, de outro assunto, não faz nada', () => {
    expect(conversa([MENU, ['finalidade', 'Auditoria está me cobrando']]).fim).toBeNull();
    expect(conversa([MENU, DUVIDA, ['imposto', 'ICMS'], ['duvida', 'Meu imposto veio fora do comum']]).fim).toBeNull();
    expect(conversa([['assunto', 'Balancete, balanço e DRE'], ['imposto', 'DAS']]).fim).toBeNull();
  });
  it('todas as guias (28/12/2026): o pedido é de todas, e vai para o Fiscal inteiro', () => {
    for (const t of ['todas as guias pit', 'quero todas as minhas guias', 'todos os impostos do mês', 'todas guias']) {
      expect(conversa([MENU, GUIA, [null, t]])).toMatchObject({ resumo: 'Quer todas as guias do mês', fim: { alvo: { uids: [], setor: 'fiscal' }, guardar: { semCadastro: 'passou' } } });
      expect(conversa([MENU, [null, t]]).resumo).toBe('Quer todas as guias do mês');
    }
    expect(conversa([MENU, ESQUECI, [null, 'todas as guias']]).resumo).toBe('Esqueceu de pagar todas as guias');
  });
  it('escrever vale como tocar', () => {
    expect(conversa([MENU, [null, 'esqueci de pagar o DAS']]).resumo).toBe('Esqueceu de pagar o DAS');
    expect(conversa([MENU, [null, 'queria saber qual a alíquota do simples']]).resumo).toBe('Quer saber o percentual que paga atualmente no DAS');
    expect(conversa([MENU, [null, 'me manda a guia do icms']]).resumo).toBe('Quer a guia do mês do ICMS');
    expect(conversa([MENU, [null, 'quero a guia do mês']]).g.detalhe!.imposto).toEqual({ motivo: 'guia' });
    expect(conversa([MENU, DUVIDA, [null, 'meu das veio errado']]).resumo).toBe('O DAS veio com o valor incorreto');
    expect(conversa([MENU, DUVIDA, [null, 'inss'], [null, 'o funcionário paga ou sou eu?']]).fim.alvo).toMatchObject({ uids: ['dp'], setor: 'dp' });
    expect(conversa([MENU, DUVIDA, ['imposto', 'DAS'], [null, 'posso pagar em duas vezes?']])).toMatchObject({ resumo: 'Tem uma dúvida sobre o DAS, se pode pagar em duas vezes', fim: { alvo: { uids: [], setor: 'fiscal' }, guardar: { disse: 'posso pagar em duas vezes?' } } });
    expect(conversa([MENU, ESQUECI, [null, 'a taxa do alvará']]).fim.alvo!.setor).toBeTruthy();
    expect(conversa([MENU, DUVIDA, [null, 'ok']]).fim).toBeNull();
    // sem tocar no menu
    expect(conversa([[null, 'esqueci de pagar o icms']])).toMatchObject({ resumo: 'Esqueceu de pagar o ICMS', fim: { alvo: { uids: [], setor: 'fiscal' } } });
    expect(conversa([[null, 'esqueci de pagar meu imposto']]).fim.enquete!.tipo).toBe('imposto');
    // mudou de assunto
    expect(conversa([MENU, DUVIDA, [null, 'na verdade quero o balancete']]).fim.enquete!.tipo).toBe('finalidade');
  });
  it('a dúvida sem opção: uma pergunta escrita, e a resposta entra no resumo', () => {
    for (let k = 0; k < 10; k++) {
      const c = conversa([MENU, DUVIDA, ['imposto', 'Imposto de Renda']], { sorteio: k / 10 });
      expect(c.fim).toMatchObject({ alvo: null, guardar: { semCadastro: 'detalhando', detalhe: { etapa: 'outro' } } });
      expect(c.fim.enquete).toBeUndefined();
      expect(FRASES_DO_IMPOSTO.conta).toContain(c.fim.depois);
      expect(FRASES_DO_IMPOSTO.conta).toContain(conversa([MENU, DUVIDA, ['imposto', 'ICMS'], ['duvida', 'Outra dúvida']], { sorteio: k / 10 }).fim.depois);
    }
    // o Beto (47-2): a dúvida do DAS que não está nas duas opções
    expect(conversa([MENU, DUVIDA, ['imposto', 'DAS'], [null, 'nenhuma dessas, so quero saber ate que dia eu pago']]).resumo).toBe('Tem uma dúvida sobre o DAS, ate que dia paga');
    // o Edson (24-3): antes o resumo cortava o texto em 80 letras, no meio da palavra
    const longo = conversa([MENU, DUVIDA, ['imposto', 'Outros impostos'], [null, 'Na verdade é uma simulação: vou abrir uma filial e quero saber quanto pago de imposto faturando 80 mil por mês']]);
    expect(longo.resumo).toBe('Tem uma dúvida sobre outro imposto, é uma simulação, vai abrir uma filial e quer saber quanto paga de imposto faturando 80 mil por mês');
    expect(longo.fim.alvo).toBeTruthy();
    expect(conversa([MENU, DUVIDA, [null, 'ok']]).fim).toBeNull();
    // a opção tocada continua sendo o pedido; trocar de opção depois de "Outra dúvida" segue
    expect(conversa([MENU, DUVIDA, ['imposto', 'ICMS'], ['duvida', 'Outra dúvida'], ['duvida', 'Quero fazer uma simulação']]).resumo).toBe('Quer fazer uma simulação do ICMS');
    expect(organizarOPedido('Oi, boa tarde! Eu queria saber se eu posso parcelar o meu DAS, por favor')).toBe('se pode parcelar o DAS');
    expect(organizarOPedido('tenho uma dúvida sobre o das')).toBe('o das');
    expect(organizarOPedido('errei')).toBe('');
    expect(organizarOPedido('o boleto já foi pago, por que veio de novo?')).toBe('o boleto já foi pago, por que veio de novo');
    expect(organizarOPedido('IPTU')).toBe('IPTU');
    expect(organizarOPedido('a'.repeat(60) + ' ' + 'b'.repeat(60)).length).toBeLessThanOrEqual(111);
  });
  it('texto na enquete "Qual dos impostos abaixo?": a correção volta um passo, e o imposto com erro de digitação é reconhecido', () => {
    // a Vera (25-4): antes abria atendimento com "Esqueceu de pagar outro imposto, errei, queria a guia"
    for (let k = 0; k < 10; k++) {
      const c = conversa([MENU, ESQUECI, [null, 'errei, queria a guia']], { sorteio: k / 10 });
      expect(c.fim.alvo).toBeNull();
      expect(c.fim.enquete!.tipo).toBe('imposto');
      expect(FRASES_DO_IMPOSTO.impostoDeNovo).toContain(c.fim.enquete!.pergunta);
      expect(FRASES_DO_IMPOSTO.guia).toContain(c.fim.responder);
      expect(c.g.detalhe!.imposto).toEqual({ motivo: 'guia' });
    }
    expect(conversa([MENU, ESQUECI, [null, 'errei, queria a guia'], ['imposto', 'DAS']]).resumo).toBe('Quer a guia do mês do DAS');
    expect(conversa([MENU, GUIA, [null, 'na verdade a guia veio com valor errado'], ['imposto', 'DAS']]).resumo).toBe('O DAS veio com o valor incorreto');
    expect(conversa([MENU, GUIA, [null, 'na verdade a guia veio com valor errado'], ['imposto', 'FGTS']]).resumo).toBe('Tem uma dúvida sobre o FGTS, a guia veio com valor errado');
    // corrigiu sem dizer o que queria: a primeira pergunta de novo
    for (const t of ['não é isso', 'ops, apertei errado', 'na verdade não era esse']) {
      const c = conversa([MENU, ESQUECI, [null, t]]);
      expect(c.fim.enquete!.tipo, t).toBe('ajuda');
      expect(FRASES_DO_IMPOSTO.ajudaDeNovo, t).toContain(c.fim.enquete!.pergunta);
      expect(c.g.detalhe!.imposto, t).toEqual({});
    }
    expect(conversa([MENU, ESQUECI, [null, 'errei, queria a guia do icms']]).resumo).toBe('Quer a guia do mês do ICMS');
    // o imposto escrito, com erro e tudo
    const lidos: [string, string][] = [['inposto de renda', 'Esqueceu de pagar o Imposto de Renda'], ['icms', 'Esqueceu de pagar o ICMS'], ['irpf', 'Esqueceu de pagar o Imposto de Renda'], ['simples', 'Esqueceu de pagar o DAS'],
      ['gps', 'Esqueceu de pagar o INSS'], ['iss', 'Esqueceu de pagar outro imposto, ISS'], ['dasn', 'Esqueceu de pagar outro imposto, DASN'], ['darf', 'Esqueceu de pagar outro imposto, DARF'], ['a taxa do alvará', 'Esqueceu de pagar outro imposto, a taxa do alvará'],
      ['1', 'Esqueceu de pagar o DAS'], ['opção 2', 'Esqueceu de pagar o ICMS'], ['a terceira', 'Esqueceu de pagar o FGTS'], ['não sei qual é', 'Esqueceu de pagar um imposto, não sabe qual é o imposto']];
    for (const [t, resumo] of lidos) expect(conversa([MENU, ESQUECI, [null, t]]).resumo, t).toBe(resumo);
    expect(conversa([MENU, ESQUECI, [null, 'gps']]).fim.alvo).toMatchObject({ uids: ['dp'] });
    expect(conversa([MENU, ESQUECI, [null, 'nenhum desses']]).fim.depois).toBe(FRASES_DO_IMPOSTO.qualOutro[0]);
    // o que não é correção nem nome de imposto: pergunta de novo uma vez, e na segunda vai com o que ele escreveu, sem virar "outro imposto"
    const c = conversa([MENU, ESQUECI, [null, 'é aquele que eu pago todo mês pela maquininha, sabe?']]);
    expect(FRASES_DO_IMPOSTO.naoEntendi).toContain(c.fim.responder);
    expect(c.fim.enquete!.tipo).toBe('imposto');
    const d = conversa([MENU, ESQUECI, [null, 'é aquele que eu pago todo mês pela maquininha, sabe?'], [null, 'o da maquininha que eu pago todo mês']]);
    expect(d.fim.alvo).toBeTruthy();
    expect(d.resumo).toBe('Esqueceu de pagar um imposto, o da maquininha que paga todo mês');
    // a resposta ao "tudo bem?" e o "sim" não escolhem nada: a enquete continua no ar, sem atendimento aberto
    for (const t of ['tudo bem sim graças a deus', 'sim', 'bem e você', 'isso']) {
      for (const c of [conversa([MENU, [null, t]]), conversa([MENU, ESQUECI, [null, t]])]) {
        expect(c.fim?.alvo ?? null, t).toBeNull();
        expect(c.g.semCadastro, t).toBe('detalhando');
      }
    }
    // depois de "Outros impostos", o da lista vale; nas outras enquetes, o número também
    expect(conversa([MENU, GUIA, ['imposto', 'Outros impostos'], [null, 'icms']]).resumo).toBe('Quer a guia do mês do ICMS');
    expect(conversa([MENU, [null, '2'], ['imposto', 'DAS']]).resumo).toBe('Quer a guia do mês do DAS');
    expect(conversa([MENU, DUVIDA, ['imposto', 'DAS'], [null, 'a segunda']]).resumo).toBe('Quer saber o percentual que paga atualmente no DAS');
    expect([posicaoDita('1', 3), posicaoDita('número 4', 7), posicaoDita('a última', 7), posicaoDita('9', 7), posicaoDita('das', 7), posicaoDita('2 guias', 7)]).toEqual([0, 3, 6, null, null, null]);
  });
  it('por escrito, sem tocar em nada: entra com o motivo e o imposto já preenchidos', () => {
    const direto = (t: string) => { const p = comecarOImposto('', t, vozDaSona()); return [resumoDoImposto(p.detalhe.imposto!), p.encaminhar ?? p.enquete?.tipo]; };
    expect(direto('preciso da guia do ICMS')).toEqual(['Quer a guia do mês do ICMS', 'fiscal']);
    expect(direto('preciso da guia do ICMS de dezembro')).toEqual(['Quer a guia do ICMS, de dezembro', 'fiscal']);
    expect(direto('oii boa tarde, queria saber quantos % eu pago de imposto no simples')).toEqual(['Quer saber o percentual que paga atualmente no DAS', 'fiscal']);
    expect(direto('quantos % eu pago no simples')).toEqual(['Quer saber o percentual que paga atualmente no DAS', 'fiscal']);
    expect(direto('meu das veio errado')).toEqual(['O DAS veio com o valor incorreto', 'fiscal']);
    expect(direto('e pq q o das subiu esse mes')).toEqual(['O DAS veio com o valor incorreto', 'fiscal']);
    expect(direto('qual a alíquota do meu simples')).toEqual(['Quer saber o percentual que paga atualmente no DAS', 'fiscal']);
    expect(direto('qual a aliquota do simples?')).toEqual(['Quer saber o percentual que paga atualmente no DAS', 'fiscal']);
    expect(direto('quero simular meu imposto')).toEqual(['Tem uma dúvida sobre um imposto, quer simular o imposto', 'imposto']);
    expect(conversa([[null, 'quero simular meu imposto'], ['imposto', 'ICMS']]).resumo).toBe('Quer fazer uma simulação do ICMS');
    expect(conversa([[null, 'quero simular meu imposto'], ['imposto', 'DAS']]).resumo).toBe('Tem uma dúvida sobre o DAS, quer simular o imposto');
    expect(direto('o valor do meu imposto veio bem mais alto')).toEqual(['Tem uma dúvida sobre um imposto, o valor do imposto veio bem mais alto', 'imposto']);
    expect(direto('quero a guia do das')).toEqual(['Quer a guia do mês do DAS', 'fiscal']);
    expect(direto('segunda via do das')).toEqual(['Quer a guia do mês do DAS', 'fiscal']);
    expect(direto('a guia do fgts não veio')).toEqual(['Quer a guia do mês do FGTS', 'dp']);
    expect(direto('dúvida sobre o DIFAL do ICMS')).toEqual(['Tem uma dúvida sobre o ICMS, o DIFAL do ICMS', 'fiscal']);
    expect(direto('esqueci de pagar')).toEqual(['Esqueceu de pagar um imposto', 'imposto']);
    expect(direto('quero a guia do iss')).toEqual(['Quer a guia do mês de outro imposto, ISS', 'fiscal']);
    // o imposto da dúvida escolhido depois: o que ele já escreveu vale
    expect(conversa([[null, 'o valor do meu imposto veio bem mais alto'], ['imposto', 'DAS']]).resumo).toBe('O DAS veio com o valor incorreto');
    for (const t of ['preciso da guia do ICMS', 'quantos % eu pago no simples', 'meu das veio errado', 'qual a alíquota do meu simples', 'quero simular meu imposto', 'segunda via do das', 'quero a guia do das', 'o valor do meu imposto veio bem mais alto', 'dúvida sobre o DIFAL do ICMS', 'e pq q o das subiu esse mes', 'esqueci de pagar', 'esqueci de pagar o inposto', 'gps atrasada', 'meu darf venceu'])
      expect(entraNoImposto(t), t).toBe(true);
    // nota fiscal, folha e funcionário, a empresa, a reforma e a conversa solta ficam de fora
    for (const t of ['preciso emitir uma nota fiscal', 'imposto da nota fiscal', 'guia do fgts da doméstica', 'quero a folha dos funcionários', 'inss do funcionário veio errado', 'quero abrir um mei', 'quero fechar minha empresa do simples', 'uma dúvida simples', 'a lista das empresas', 'bom dia', 'o que muda no imposto com a reforma tributária', 'esqueci de pagar o honorário de vocês', ''])
      expect(entraNoImposto(t), t).toBe(false);
  });
  it('lê o imposto; "das" é também "de + as"', () => {
    expect(['o DAS', 'das', 'simples nacional', 'das do mei', 'FGTS', 'a lista das empresas', 'icms e inss', 'esqueci de pagar o das'].map(impostoDito)).toEqual(['DAS', 'DAS', 'DAS', 'Guias do MEI', 'FGTS', '', 'ICMS e INSS', 'DAS']);
    expect(['inposto de renda', 'imposto de renda', 'irpf', 'gps', 'difal', 'iss', 'dasn', 'pis e cofins', 'segunda via do das', 'no simples', 'simples', 'sou mei e esqueci de pagar'].map(impostoDito))
      .toEqual(['Imposto de Renda', 'Imposto de Renda', 'Imposto de Renda', 'INSS', 'ICMS', 'Outros impostos', 'Outros impostos', 'Outros impostos', 'DAS', 'DAS', 'DAS', 'Guias do MEI']);
    // o adjetivo "simples" e o MEI de quem vai abrir a empresa não são a guia
    expect(['uma dúvida simples', 'é simples assim?', 'quero abrir um mei', 'dar baixa no mei', 'quero abrir uma empresa do simples'].map(impostoDito)).toEqual(['', '', '', '', '']);
  });
  it('as frases seguem o jeito da Sona', () => {
    for (const f of Object.values(FRASES_DO_IMPOSTO).flat()) expect(errosDaFrase(f.replace(/\{\w+\}/g, 'Rita')), f).toBe('');
  });
});
