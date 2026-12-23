import { describe, expect, it } from 'vitest';
import { errosDaFrase } from './whatsappJeitoDaSona';
import { FRASES_DO_IMPOSTO, impostoDito } from './whatsappImposto';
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
    [[ESQUECI, ['imposto', 'DAS']], ['dona'], 'fiscal', 'Esqueceu de pagar o DAS'],
    [[ESQUECI, ['imposto', 'ICMS']], ['dona'], 'fiscal', 'Esqueceu de pagar o ICMS'],
    [[ESQUECI, ['imposto', 'FGTS']], ['dp'], 'dp', 'Esqueceu de pagar o FGTS'],
    [[ESQUECI, ['imposto', 'Guias do MEI']], ['dona'], 'fiscal', 'Esqueceu de pagar as guias do MEI'],
    [[ESQUECI, ['imposto', 'Outros impostos'], [null, 'IPTU']], ['dona'], 'fiscal', 'Esqueceu de pagar outro imposto, IPTU'],
    [[GUIA, ['imposto', 'DAS']], ['dona'], 'fiscal', 'Quer a guia do mês do DAS'],
    [[GUIA, ['imposto', 'INSS']], ['dp'], 'dp', 'Quer a guia do mês do INSS'],
    [[GUIA, ['imposto', 'Guias do MEI']], ['dona'], 'fiscal', 'Quer a guia do mês do MEI'],
    [[GUIA, ['imposto', 'Outros impostos'], [null, 'ISS']], ['dona'], 'fiscal', 'Quer a guia do mês de outro imposto, ISS'],
    [[DUVIDA, ['imposto', 'DAS'], ['duvida', 'Meu imposto veio fora do comum']], ['dona'], 'fiscal', 'O DAS veio com o valor incorreto'],
    [[DUVIDA, ['imposto', 'DAS'], ['duvida', 'Meu imposto veio com o valor incorreto']], ['dona'], 'fiscal', 'O DAS veio com o valor incorreto'],
    [[DUVIDA, ['imposto', 'DAS'], ['duvida', 'Qual percentual que eu pago atualmente?']], ['dona'], 'fiscal', 'Quer saber o percentual que paga atualmente no DAS'],
    [[DUVIDA, ['imposto', 'ICMS'], ['duvida', 'Quero fazer uma simulação']], ['dona'], 'fiscal', 'Quer fazer uma simulação do ICMS'],
    [[DUVIDA, ['imposto', 'ICMS'], ['duvida', 'Simular valor que irei pagar']], ['dona'], 'fiscal', 'Quer fazer uma simulação do ICMS'],
    [[DUVIDA, ['imposto', 'ICMS'], ['duvida', 'Outra dúvida']], ['dona'], 'fiscal', 'Tem uma dúvida sobre o ICMS'],
    [[DUVIDA, ['imposto', 'FGTS']], ['dp'], 'dp', 'Tem uma dúvida sobre o FGTS'],
    [[DUVIDA, ['imposto', 'INSS']], ['dp'], 'dp', 'Tem uma dúvida sobre o INSS'],
    [[DUVIDA, ['imposto', 'Imposto de Renda']], ['dona'], 'fiscal', 'Tem uma dúvida sobre o Imposto de Renda'],
    [[DUVIDA, ['imposto', 'Guias do MEI']], [], 'fiscal', 'Tem uma dúvida sobre as guias do MEI'],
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
      expect(conversa([MENU, ESQUECI, ['imposto', 'DAS']], { sorteio: k / 10, equipe: sem }).fim.responder).toMatch(/para \*Rita\*, que/);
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
  it('escrever vale como tocar', () => {
    expect(conversa([MENU, [null, 'esqueci de pagar o DAS']]).resumo).toBe('Esqueceu de pagar o DAS');
    expect(conversa([MENU, [null, 'queria saber qual a alíquota do simples']]).resumo).toBe('Quer saber o percentual que paga atualmente no DAS');
    expect(conversa([MENU, [null, 'me manda a guia do icms']]).resumo).toBe('Quer a guia do mês do ICMS');
    expect(conversa([MENU, [null, 'quero a guia do mês']]).g.detalhe!.imposto).toEqual({ motivo: 'guia' });
    expect(conversa([MENU, DUVIDA, [null, 'meu das veio errado']]).resumo).toBe('O DAS veio com o valor incorreto');
    expect(conversa([MENU, DUVIDA, [null, 'inss']]).fim.alvo).toMatchObject({ uids: ['dp'], setor: 'dp' });
    expect(conversa([MENU, DUVIDA, ['imposto', 'DAS'], [null, 'posso pagar em duas vezes?']])).toMatchObject({ resumo: 'Tem uma dúvida sobre o DAS', fim: { alvo: { uids: ['dona'] }, guardar: { disse: 'posso pagar em duas vezes?' } } });
    expect(conversa([MENU, ESQUECI, [null, 'a taxa do alvará']]).fim.alvo!.setor).toBeTruthy();
    expect(conversa([MENU, DUVIDA, [null, 'ok']]).fim).toBeNull();
    // sem tocar no menu
    expect(conversa([[null, 'esqueci de pagar o icms']])).toMatchObject({ resumo: 'Esqueceu de pagar o ICMS', fim: { alvo: { uids: ['dona'] } } });
    expect(conversa([[null, 'esqueci de pagar meu imposto']]).fim.enquete!.tipo).toBe('imposto');
    // mudou de assunto
    expect(conversa([MENU, DUVIDA, [null, 'na verdade quero o balancete']]).fim.enquete!.tipo).toBe('finalidade');
  });
  it('lê o imposto; "das" é também "de + as"', () => {
    expect(['o DAS', 'das', 'simples nacional', 'das do mei', 'FGTS', 'a lista das empresas', 'icms e inss', 'esqueci de pagar o das'].map(impostoDito)).toEqual(['DAS', 'DAS', 'DAS', 'Guias do MEI', 'FGTS', '', '', 'DAS']);
  });
  it('as frases seguem o jeito da Sona', () => {
    for (const f of Object.values(FRASES_DO_IMPOSTO).flat()) expect(errosDaFrase(f.replace(/\{\w+\}/g, 'Rita')), f).toBe('');
  });
});
