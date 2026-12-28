// Os erros achados nas conversas simuladas de 28/12/2026 ("procura erros na sona").
import { describe, expect, it } from 'vitest';
import { errosDaFrase } from './whatsappJeitoDaSona';
import { avisoDosQueFicaram, ehSoCumprimento, passoDoAtendimento, pedeUmaPessoa, respostaDoEscritor, vaiAIaQueCuida } from './whatsappAtendimento';
import { pediuOMenu } from './whatsappParaAPessoa';
import { mesDito } from './whatsappImposto';
import { oHorario, perguntaOHorario, FRASES_DA_VAGA, FRASES_DE_QUEM_DESISTIU, passoSemCadastro, pedidoDeQuemNaoTemCadastro, type GuardadoSemCadastro, type PassoSemCadastro } from './whatsappSemCadastro';

const AGORA = Date.parse('2026-12-28T13:30:00Z');
const EQUIPE = [
  { uid: 'dona', nome: 'Rita', departamento: 'fiscal', nivel: 'dono', sexo: 'feminino' }, { uid: 'fi', nome: 'Beto', departamento: 'fiscal', nivel: 'pleno', sexo: 'masculino' },
  { uid: 'dp', nome: 'Caio', departamento: 'dp', nivel: 'diretor', sexo: 'masculino' }, { uid: 'co', nome: 'Ivo', departamento: 'contabil', nivel: 'diretor', sexo: 'masculino' },
];
function conversa(...falas: string[]) {
  let g: GuardadoSemCadastro | null = null, p: PassoSemCadastro | null = null;
  falas.forEach((t, k) => { p = passoSemCadastro(g, t, AGORA + k * 60000, EQUIPE, { afunila: true, sorteio: 0.3 }); if (p) g = { ...(g || {}), ...p.guardar }; });
  const fim = p as PassoSemCadastro | null;
  return { fim, resumo: fim ? pedidoDeQuemNaoTemCadastro(fim.guardar) : '' };
}

describe('Sona: os erros de 28/12/2026', () => {
  it('dois impostos no mesmo pedido: nenhum se perde', () => {
    expect(conversa('quero a guia do icms e do das')).toMatchObject({ resumo: 'Quer as guias do mês de DAS e ICMS', fim: { alvo: { uids: [], setor: 'fiscal' } } });
    expect(conversa('quero a guia do fgts e do inss')).toMatchObject({ resumo: 'Quer as guias do mês de FGTS e INSS', fim: { alvo: { uids: ['dp'], setor: 'dp' } } });
    // de setores diferentes: o Fiscal, com os dois no pedido
    expect(conversa('oi', 'quero a guia do das e do inss')).toMatchObject({ resumo: 'Quer as guias do mês de DAS e INSS', fim: { alvo: { setor: 'fiscal' } } });
    expect(conversa('oi', 'quero minha guia', 'icms e das').resumo).toBe('Quer as guias do mês de DAS e ICMS');
    expect(conversa('minha guia', 'icms', 'e também o fgts', 'quero a guia do mês').resumo).toBe('Quer as guias do mês de ICMS e FGTS');
  });
  it('"todas" em resposta à pergunta é todas as guias', () => {
    for (const t of ['todas', 'todos', 'todas elas', 'tudo']) expect([t, conversa('oi', 'quero a guia do mes', t).resumo]).toEqual([t, 'Quer todas as guias do mês']);
    expect(conversa('oi', 'guia', 'todas').resumo).toBe('Quer todas as guias do mês');
  });
  it('"esquece, já achei" e "foi engano": ela se despede, sem chamar ninguém', () => {
    for (const falas of [['minha guia', 'icms', 'esquece, já achei'], ['foi engano'], ['número errado, desculpa'], ['oi', 'deixa pra lá'], ['preciso do balancete', 'não precisa mais'], ['não quero nada']])
      expect([falas, conversa(...falas).fim]).toMatchObject([falas, { alvo: null, encerrou: true, guardar: { semCadastro: 'encerrou' } }]);
    expect(FRASES_DE_QUEM_DESISTIU).toContain(conversa('foi engano').fim!.responder);
    for (const t of ['obrigado', 'desculpa']) expect(conversa('foi engano', t).fim).toBeNull();
    expect(conversa('foi engano', 'quero a guia do icms').resumo).toBe('Quer a guia do mês do ICMS');
    // esquecer de pagar continua sendo outra coisa
    expect(conversa('esqueci de pagar o icms').resumo).toBe('Esqueceu de pagar o ICMS');
    for (const f of FRASES_DE_QUEM_DESISTIU) expect([f, errosDaFrase(f)]).toEqual([f, '']);
  });
  it('sem dizer o motivo, o imposto e o que ele escreveu vão no pedido', () => {
    expect(conversa('parcelar o das', 'quero parcelar em 10 vezes').resumo).toBe('Quer falar sobre o DAS, quer parcelar em 10 vezes');
    expect(conversa('minha guia', 'icms', 'cadê vocês').resumo).toMatch(/^Quer falar sobre o ICMS/);
  });
  it('pagou errado não é guia que veio errada', () => {
    expect(conversa('paguei o das errado').resumo).toBe('Tem uma dúvida sobre o DAS, pagou o das errado');
    expect(conversa('meu das veio errado').resumo).toBe('O DAS veio com o valor incorreto');
  });
  it('"não" a "já é cliente?" responde à pergunta, e "?" não é "vou bem"', () => {
    const p = conversa('fechar mei', 'não').fim!;
    expect(p.responder).not.toMatch(/melhore/);
    expect(p.guardar.detalhe?.etapa).not.toBe('cliente');
    expect(conversa('vocês são de qual cidade', '?').fim!.responder).toMatch(/aqui/);
  });
  it('malha fina, dívida ativa e notificação são do Fiscal; faturamento, do Contábil', () => {
    for (const t of ['caiu na malha fina', 'dívida ativa', 'recebi uma notificação da receita']) expect([t, conversa(t).fim!.escolher]).toEqual([t, 'fiscal']);
    expect(conversa('preciso do faturamento dos últimos 12 meses').fim!.escolher).toBe('contabil');
  });

  // a conversa do celular de teste, de 22 a 28/12, que o dono mandou
  it('"marquei errado" volta um passo, e "volta pro menu inicial" volta ao menu', () => {
    const ATE = ['oi', 'guias e impostos', 'quero minha guia do mês'];
    for (const t of ['marquei errado sona', 'marquei a parte de imposto errado', 'cliquei errado']) expect([t, conversa(...ATE, t).fim!.enquete?.tipo]).toEqual([t, 'ajuda']);
    for (const t of ['eu marquei errado volta pro menu inicial', 'volta pro início', 'menu inicial', 'quero voltar ao menu']) expect([t, conversa(...ATE, t).fim!.enquete?.tipo]).toEqual([t, 'assunto']);
    expect(conversa(...ATE, 'volta pro menu inicial').fim!.responder).not.toMatch(/tudo bem/);
    expect(['quero voltar a guia', 'do começo do mês', 'volta pro simples'].filter(pediuOMenu)).toEqual([]);
    // errou, mas já disse o certo
    expect(conversa(...ATE, 'marquei errado, quero o icms').resumo).toBe('Quer a guia do mês do ICMS');
  });
  it('"quem é você?" e "o que você faz?": ela se apresenta', () => {
    for (const t of ['quem é você?', 'quem são vocês', 'o que você pode fazer?']) for (const falas of [[t], ['oi', t]]) expect([falas, conversa(...falas).fim!.responder + conversa(...falas).fim!.mais?.join()]).toEqual([falas, expect.stringMatching(/assistente virtual/)]);
    expect(conversa('oi', 'tudo bem, e você?').fim!.responder).not.toMatch(/assistente/);
  });
  it('"você ignorou" é reclamação, e "ah?" não é risada', () => {
    expect(conversa('oi', 'te mandei uma mensagem e você ignorou').fim!.urgente).toBe('reclamou');
    expect(conversa('oi', 'pode ignorar a mensagem').fim!.urgente).toBeUndefined();
    expect(conversa('oi', 'ah?').fim!.responder).toMatch(/aqui/);
  });
  it('quem vem pelo site: o nome do escritório não é o assunto', () => {
    expect(conversa('Olá! Vim pelo site da Nilma Contabilidade.').fim).toMatchObject({ alvo: null, guardar: { semCadastro: 'cumprimentou', disse: 'Olá! Vim pelo site do escritório.' } });
    const vaga = conversa('Olá. Quero trabalhar na Nilma Contabilidade e vou enviar o meu currículo por aqui.');
    expect(vaga).toMatchObject({ resumo: 'Quer falar de vaga de trabalho', fim: { alvo: { uids: [], setor: 'contabil' }, guardar: { semCadastro: 'passou' } } });
    expect(FRASES_DA_VAGA).toContain(vaga.fim!.mais![0]);
    for (const f of FRASES_DA_VAGA) expect([f, errosDaFrase(f)]).toEqual([f, '']);
  });
  it('"opa sonaaa" é só um cumprimento', () => {
    expect(['Opa sonaaa', 'Oi sona bom dia', 'sona'].map(ehSoCumprimento)).toEqual([true, true, true]);
    expect(conversa('Oi sona bom dia').fim!.guardar.disse).toBeUndefined();
  });
  it('pediu tudo: ela conta quantos arquivos ficaram para depois', () => {
    const docs = Array.from({ length: 7 }, (_, k) => ({ codigo: 'D' + (k + 1), id: 'x' + k, nome: 'g' + k, tipo: 'guia', competencia: '2026-11' })) as unknown as Parameters<typeof respostaDoEscritor>[1];
    const r = (n: number) => respostaDoEscritor(JSON.stringify({ resposta: 'Seguem', documentos: docs.slice(0, n).map(d => d.codigo) }), docs)!;
    expect([r(7).documentos.length, r(7).ficaram, r(5).ficaram]).toEqual([5, 2, undefined]);
    expect([avisoDosQueFicaram(2), avisoDosQueFicaram(undefined)]).toEqual(['Mando 5 arquivos por vez, e ficaram 2 para depois. Quer que eu mande o restante?', '']);
  });

  // a segunda procura do dia, pelos caminhos que faltavam
  it('o mês da guia chega a quem atende', () => {
    expect(conversa('oi', 'quero a guia do das de outubro').resumo).toBe('Quer a guia do DAS, de outubro');
    expect(conversa('oi', 'quero a segunda via do das de outubro e novembro').resumo).toBe('Quer a guia do DAS, de outubro e novembro');
    // só o mês, com a pergunta do imposto no ar: a pergunta continua
    const so = conversa('oi', 'guias e impostos', 'quero minha guia do mês', 'de outubro');
    expect(so.fim!.enquete?.tipo).toBe('imposto');
    expect(conversa('oi', 'guias e impostos', 'quero minha guia do mês', 'de outubro', 'icms').resumo).toBe('Quer a guia do ICMS, de outubro');
    expect(['10/2025', 'março de 2026', 'mês passado', 'a guia do mês'].map(mesDito)).toEqual(['10/2025', 'março de 2026', 'mês passado', '']);
  });
  it('a dúvida dita antes do imposto fica anotada', () => {
    const f = conversa('oi', 'guias e impostos', 'quero tirar uma dúvida', 'por que meu imposto subiu?').fim!;
    expect([f.enquete?.tipo, f.responder]).toEqual(['imposto', expect.not.stringMatching(/perdi|entendi/)]);
    expect(conversa('oi', 'guias e impostos', 'quero tirar uma dúvida', 'por que meu imposto subiu?', 'icms').resumo).toMatch(/dúvida sobre o ICMS, por que o? ?imposto subiu/);
  });
  it('"quando vence" e "já paguei" são dúvida, e ela não pergunta do que se trata', () => {
    expect(conversa('oi', 'quando vence o das?').resumo).toBe('Tem uma dúvida sobre o DAS, quando vence o das');
    expect(conversa('oi', 'ja paguei o das').resumo).toBe('Tem uma dúvida sobre o DAS, ja pagou o das');
    expect(conversa('oi', 'paguei a guia ontem e continua aparecendo em aberto').fim!.enquete?.tipo).toBe('imposto');
  });
  it('o preço, o honorário e a reforma vão para a Dona também depois do "tudo bem?"', () => {
    for (const t of ['quanto custa a contabilidade?', 'boleto do honorario', 'o boleto de voces venceu', 'quero falar da reforma tributaria']) expect([t, conversa('oi', t).fim!.alvo?.uids?.length]).toEqual([t, 1]);
  });
  it('o horário do escritório, ela sabe', () => {
    const TER = Date.UTC(2026, 11, 29, 18, 0), NOITE = Date.UTC(2026, 11, 29, 23, 0);
    expect(oHorario('qual o horário de vocês?', TER)).toEqual(['Atendemos de segunda a quinta, das 7h30 às 18h, e na sexta, das 7h30 às 17h30', expect.stringMatching(/^Nos próximos dias, .*01\/01 é feriado/)]);
    expect(oHorario('estão abertos hoje?', TER)).toEqual(['Estamos abertos agora, hoje até as 18h 😊']);
    expect(oHorario('estão abertos agora?', NOITE)[0]).toBe('Agora estamos fechados, e a equipe volta amanhã, a partir das 7h30');
    for (const t of ['qual o horário de vocês?', 'estão abertos hoje?']) for (const a of [TER, NOITE]) for (const f of oHorario(t, a)) expect([f, errosDaFrase(f)]).toEqual([f, '']);
    expect(['que horas fecha?', 'vocês abrem sábado?', 'estao abertos hoje?'].filter(perguntaOHorario)).toHaveLength(3);
    expect(['minha guia está aberta', 'horário de almoço do funcionário', 'quero abrir uma empresa hoje'].filter(perguntaOHorario)).toEqual([]);
    expect(conversa('oi', 'que horas vocês fecham?').fim).toMatchObject({ alvo: null, enquete: { tipo: 'assunto' } });
  });
  it('a senha, a ligação e a demissão chegam a uma pessoa', () => {
    expect(conversa('oi', 'esqueci minha senha')).toMatchObject({ resumo: 'Quer falar de acesso à Área do Cliente', fim: { guardar: { semCadastro: 'passou' } } });
    expect(conversa('oi', 'pode me ligar?')).toMatchObject({ resumo: 'Quer falar de uma ligação do escritório', fim: { guardar: { semCadastro: 'passou' } } });
    expect(conversa('oi', 'fui demitido e nao recebi').fim!.escolher).toBe('dp');
  });
  it('quem tem empresa: "volta pro menu" mostra o menu, e "quero falar com alguém" chama uma pessoa', () => {
    const P = { codigo: '1', nome: 'Padaria' } as unknown as Parameters<typeof passoDoAtendimento>[2][number];
    expect(vaiAIaQueCuida('volta pro menu')).toBe(false);
    expect(passoDoAtendimento(null, 'volta pro menu', [P], Date.UTC(2026, 11, 29, 18)).responder).toBe(passoDoAtendimento(null, 'menu', [P], Date.UTC(2026, 11, 29, 18)).responder);
    expect(['quero falar com alguém', 'preciso falar com uma pessoa', 'quero falar com alguém sobre a folha', 'vou falar com meu sócio'].map(pedeUmaPessoa)).toEqual([true, true, false, false]);
  });
});
