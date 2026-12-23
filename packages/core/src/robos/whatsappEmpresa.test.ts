import { describe, expect, it } from 'vitest';
import { errosDaFrase } from './whatsappJeitoDaSona';
import { acaoDaEmpresa, FRASES_DA_EMPRESA as F, querConversar, simOuNao } from './whatsappEmpresa';
import { ENQUETES_DO_DETALHE, passoSemCadastro, pedidoDeQuemNaoTemCadastro, type GuardadoSemCadastro, type PassoSemCadastro } from './whatsappSemCadastro';

const AGORA = Date.parse('2026-12-23T17:00:00Z');   // 14h, quarta
const EQUIPE = [
  { uid: 'dona', nome: 'Rita', departamento: 'fiscal', nivel: 'dono', sexo: 'feminino' },
  { uid: 'co', nome: 'Ivo', departamento: 'contabil', nivel: 'diretor', sexo: 'masculino' },
];
/** "@x" = tocou na opção x da última enquete; o resto ele escreveu */
function conversa(respostas: string[], sorteio = 0) {
  let g: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'perguntou', assunto: '' }, tipo = 'assunto';
  const passos: (PassoSemCadastro | null)[] = [];
  respostas.forEach((r, k) => {
    const toque = r.startsWith('@'), t = r.replace('@', '');
    const p = passoSemCadastro(g, t, AGORA + (k + 1) * 20000, EQUIPE, { voto: toque && tipo === 'assunto' ? t : '', votoDoDetalhe: toque ? ENQUETES_DO_DETALHE.find(x => x === tipo) : undefined, afunila: true, sorteio });
    passos.push(p);
    if (p) g = { ...g, ...p.guardar };
    if (p?.enquete) tipo = p.enquete.tipo;
  });
  return { g, passos, fim: passos[passos.length - 1]!, resumo: pedidoDeQuemNaoTemCadastro({ assunto: g.assunto || '', detalhe: g.detalhe }) };
}
const MENU = '@Falar sobre minha empresa', FECHAR = '@Fechar minha empresa', ALTERAR = '@Alterar minha empresa', ABRIR = '@Abrir uma empresa', CONTADOR = '@Trocar de contador';
const opcoes = (p: PassoSemCadastro | null) => p?.enquete?.opcoes.map(o => o.rotulo);

describe('falar sobre minha empresa: o fluxo que o Vitor montou (23/12/2026)', () => {
  it('as enquetes; o "Selecionei errado" só na primeira', () => {
    expect(opcoes(conversa([MENU]).fim)).toEqual(['Abrir uma empresa', 'Alterar minha empresa', 'Fechar minha empresa', 'Trocar de contador', 'Selecionei errado 😢']);
    expect(opcoes(conversa([MENU, ABRIR]).fim)).toEqual(['MEI', 'Simples Nacional', 'Lucro Presumido', 'Lucro Real', 'Ainda não sei']);
    expect(opcoes(conversa([MENU, CONTADOR]).fim)).toEqual(['Quero ser cliente de vocês', 'Quero encerrar meu contrato']);
  });
  it.each([
    [[ABRIR, '@MEI'], 'Quer abrir um MEI'],
    [[ABRIR, '@Lucro Real'], 'Quer abrir uma empresa do Lucro Real'],
    [[ABRIR, '@Ainda não sei'], 'Quer abrir uma empresa e ainda não sabe o porte'],
    [[ABRIR, 'simples'], 'Quer abrir uma empresa do Simples Nacional'],
    [[CONTADOR, '@Quero ser cliente de vocês'], 'Quer trocar de contador e ser nosso cliente'],
    [[CONTADOR, '@Quero encerrar meu contrato'], 'Quer encerrar o contrato com o escritório'],
    [[FECHAR, 'sim'], 'É cliente e quer fechar a empresa'],
    [[FECHAR, 'não', 'sim'], 'Quer marcar um horário para fechar a empresa, ainda não é cliente'],
    [[FECHAR, 'não', 'não', 'não'], 'Quer marcar um horário para fechar a empresa, ainda não é cliente'],
    [[FECHAR, 'não', 'não', 'quero sim'], 'Quer marcar um horário para fechar a empresa, ainda não é cliente'],
    [[FECHAR, 'não', 'não', 'não, obrigado', 'sim'], 'Quer marcar um horário para fechar a empresa, ainda não é cliente'],
    [[ALTERAR, 'sou sim'], 'É cliente e quer alterar a empresa'],
    [[ALTERAR, 'ainda não', 'tenho interesse'], 'Quer alterar a empresa e tem interesse em ser nosso cliente'],
  ] as [string[], string][])('%j chega à Dona: %s', (respostas, resumo) => {
    for (let k = 0; k < 10; k++) {
      const c = conversa([MENU, ...respostas], k / 10);
      expect(c.fim).toMatchObject({ alvo: { uids: ['dona'], nome: 'Rita' }, indicou: true, guardar: { semCadastro: 'passou', assunto: 'Falar sobre minha empresa' } });
      expect(c.fim.responder).toMatch(/a \*Rita\*/);
      expect(c.fim.responder).toMatch(/encaminhar/);
      expect(c.resumo).toBe(resumo);
      for (const p of c.passos) expect(p!.responder).toBeTruthy();
    }
  });
  it.each([[[FECHAR, 'não', 'não', 'sim']], [[FECHAR, 'não', 'não quero', 'sim, tenho certeza']], [[FECHAR, 'não', 'não', 'não quero']], [[FECHAR, 'não', 'não', 'não, obrigado', 'não']], [[ALTERAR, 'não', 'não']]])('%j: ela se despede, sem ninguém', respostas => {
    const c = conversa([MENU, ...respostas]);
    expect(c.fim).toMatchObject({ alvo: null, encerrou: true, guardar: { semCadastro: 'encerrou' } });
    expect(F.tchau).toContain(c.fim.responder);
    // depois da despedida
    for (const t of ['obrigada', 'tchau, até mais', '👍', 'não', 'boa noite']) expect(conversa([MENU, ...respostas, t]).fim, t).toBeNull();
    expect(conversa([MENU, ...respostas, 'mudei de ideia']).fim).toMatchObject({ alvo: { uids: ['dona'] } });
    expect(conversa([MENU, ...respostas, 'preciso de uma nota fiscal']).fim.escolher).toBe('fiscal');
  });
  it('as perguntas de sim ou não saem escritas, nunca em enquete', () => {
    const c = conversa([MENU, FECHAR, 'não', 'não']);
    expect(c.passos.slice(1).map(p => p!.enquete)).toEqual([undefined, undefined, undefined]);
    expect(F.cliente).toContain(c.passos[1]!.depois);
    expect(c.passos[2]!.depois).toBe('Gostaria de marcar um horário para entendermos melhor o seu caso?');
    expect([c.passos[3]!.responder, c.passos[3]!.depois]).toEqual([F.soComHorario[0], F.certeza[0]]);
    const a = conversa([MENU, ALTERAR, 'não']).fim;
    expect([a.responder, a.depois]).toEqual([F.soCliente[0], F.interesse[0]]);
  });
  it('não entendeu: pergunta de novo uma vez; na segunda, vai para a pessoa', () => {
    const c = conversa([MENU, FECHAR, 'depende']);
    expect(F.naoEntendi).toContain(c.fim.responder);
    expect(F.cliente).toContain(c.fim.depois);
    expect(conversa([MENU, FECHAR, 'depende', 'talvez']).fim).toMatchObject({ alvo: { uids: ['dona'] } });
    expect(conversa([MENU, FECHAR, 'não', 'não', 'não, obrigado']).fim.depois).toBe(F.querMarcar[0]);
  });
  it('escreveu direto, mudou de ideia, errou', () => {
    expect(conversa(['quero abrir um mei']).resumo).toBe('Quer abrir um MEI');
    expect(opcoes(conversa(['quero abrir uma empresa']).fim)).toContain('MEI');
    expect(passoSemCadastro({ avisoEm: AGORA, semCadastro: 'cumprimentou', assunto: '' }, 'quero fechar minha empresa', AGORA + 9, EQUIPE, { afunila: true })!.guardar.detalhe!.etapa).toBe('cliente');
    expect(conversa([MENU, 'quero trocar de contador']).fim.enquete!.tipo).toBe('contador');
    expect(conversa([MENU, FECHAR, 'na verdade quero alterar a empresa']).g.detalhe!.empresa!.acao).toBe('alterar');
    expect(conversa([MENU, '@Selecionei errado 😢']).fim.enquete!.tipo).toBe('assunto');
    expect(conversa([MENU, FECHAR, 'selecionei errado']).fim.enquete!.tipo).toBe('empresa');
    expect(conversa([MENU, FECHAR, 'preciso da guia do icms']).fim.escolher).toBe('fiscal');
    expect(conversa([MENU, FECHAR, 'isso é uma palhaçada']).fim.urgente).toBeTruthy();
  });
  it('entende o sim e o não do jeito que se fala', () => {
    for (const t of ['sim', 'Sim!', 'siim', 's', 'sou', 'sou sim', 'já sou', 'claro', 'pode ser', 'ok', '👍', 'quero', 'com certeza', 'gostaria sim', 'tenho interesse']) expect(simOuNao(t), t).toBe(true);
    for (const t of ['não', 'nao', 'n', 'naoo', 'ainda não', 'não sou', 'sou não', 'quero não', 'nunca fui', 'não tenho interesse', '👎', 'agora não']) expect(simOuNao(t), t).toBe(false);
    for (const t of ['talvez', 'não sei', 'depende', 'já fui']) expect(simOuNao(t), t).toBeNull();
  });
  it('no "tem certeza que não quer", quem manda é o que ele quer', () => {
    for (const t of ['não', 'não tenho certeza', 'quero sim', 'sim, quero marcar', 'não, quero conversar', 'mudei de ideia', 'pode marcar']) expect(querConversar(t), t).toBe(true);
    for (const t of ['sim', 'tenho certeza', 'sim, tenho certeza', 'não quero', 'não quero conversar', 'tenho certeza que não quero', 'pode encerrar', 'quero não', 'isso', 'deixa pra lá']) expect(querConversar(t), t).toBe(false);
    for (const t of ['não, obrigado', 'talvez', 'não sei']) expect(querConversar(t), t).toBeNull();
  });
  it('o que ele quer com a empresa', () => {
    expect(['dar baixa no CNPJ', 'encerrar a empresa', 'abrir uma firma', 'incluir um sócio na empresa', 'mudar de contador', 'não consegui abrir o boleto', 'encerrar', 'alterar o endereço da empresa'].map(t => acaoDaEmpresa(t)))
      .toEqual(['fechar', 'fechar', 'abrir', 'alterar', 'contador', undefined, undefined, 'alterar']);
  });
  it('as frases seguem o jeito da Sona', () => {
    for (const f of Object.values(F).flat()) expect(errosDaFrase(f.replace('{nome}', 'a Rita')), f).toBe('');
  });
});
