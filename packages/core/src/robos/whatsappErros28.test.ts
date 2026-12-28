// Os erros achados nas conversas simuladas de 28/12/2026 ("procura erros na sona").
import { describe, expect, it } from 'vitest';
import { errosDaFrase } from './whatsappJeitoDaSona';
import { FRASES_DE_QUEM_DESISTIU, passoSemCadastro, pedidoDeQuemNaoTemCadastro, type GuardadoSemCadastro, type PassoSemCadastro } from './whatsappSemCadastro';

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
});
