// Os erros achados nas conversas simuladas de 28/12/2026 ("procura erros na sona").
import { describe, expect, it } from 'vitest';
import { errosDaFrase } from './whatsappJeitoDaSona';
import { avisoDosQueFicaram, ehSoCumprimento, respostaDoEscritor } from './whatsappAtendimento';
import { pediuOMenu } from './whatsappParaAPessoa';
import { FRASES_DA_VAGA, FRASES_DE_QUEM_DESISTIU, passoSemCadastro, pedidoDeQuemNaoTemCadastro, type GuardadoSemCadastro, type PassoSemCadastro } from './whatsappSemCadastro';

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
    expect(conversa('qual o horário de atendimento', '?').fim!.responder).toMatch(/aqui/);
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
});
