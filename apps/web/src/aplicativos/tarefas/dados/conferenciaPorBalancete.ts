// Auto-conferência de saldos pelo balancete do Alterdata já gravado (Vitor, 03/12/2026: transformar a conferência MANUAL
// das etapas do Contábil em auto-conferência). A etapa diz uma regra — "não pode ter cliente credor", "não pode ter
// fornecedor devedor", "nenhuma despesa credora nem receita devedora", "adiantamento sem saldo no lado errado" — e o
// sistema roda essa regra sobre o balancete da empresa+competência (a coleção balancetesAlterdata, lida pelo robô noturno)
// e mostra no executor: ✅ limpo ou ⚠️ com a lista das contas fora do lugar. É AUXÍLIO: quem marca "feita" é o operador; a
// conferência não marca nada sozinha. SÓ no modo desenvolvedor (atrás do modoDesenvolvedor(), como a tela nova do Alterdata).
//
// Como agrupa as contas: NÃO por códigos fixos (o plano varia entre empresas), e sim pela MESMA classificação que o resto
// do Contábil já usa (o módulo clientes do @nads/core: a seção de Clientes/Fornecedores pelo nome e pela estrutura do plano,
// as redutoras "(-)" fora do resultado, o adiantamento pelo nome). Para isso, o balancete (ContaDoBalancete, com débito
// negativo / crédito positivo) vira um "balancete dinâmico" de um mês no sinal daquele módulo (devedor +, credor −), e as
// funções de classificação já validadas conta a conta é que decidem o grupo e o lado certo.
//
// Respeita o inverteSinal do balancete: o lado "certo" de cada conta sai do sinal contábil de verdade (saldoAtual: devedor
// negativo, credor positivo); o inverteSinal é só apresentação (as redutoras), e essas o resultado já tira pelo nome.
import { clientes as cl, formatos } from '@nads/core';
import type { ContaDoBalancete, DadosDoBalancete } from './alterdataBalancete';

/** Uma conta que ficou do lado errado: o código reduzido, o nome, o saldo (em módulo) e de que lado ele está. */
export interface ContaForaDoLugar {
  reduzida: number;
  descricao: string;
  /** o saldo em módulo (o sinal vai no `lado`) */
  saldo: number;
  /** o lado em que o saldo ficou (o errado para esta etapa) */
  lado: 'devedor' | 'credor';
  /** quando a conferência cobre vários meses: a competência em que a conta ficou fora do lugar */
  competencia?: string;
}

export interface ResultadoConferencia { ok: boolean; foraDoLugar: ContaForaDoLugar[] }

/**
 * As etapas da rotina do Contábil que a auto-conferência cobre (o id da etapa em contabil.ts). O adiantamento são duas
 * etapas (a de fornecedores, no Ativo; a de clientes, no Passivo); as despesas e receitas numa só.
 */
export const ETAPAS_CONFERIDAS = ['clientes', 'fornecedores', 'adiantamento-fornecedores', 'adiantamento-clientes', 'despesas'] as const;
export type EtapaConferida = (typeof ETAPAS_CONFERIDAS)[number];
export const ehEtapaConferida = (id: string): id is EtapaConferida => (ETAPAS_CONFERIDAS as readonly string[]).includes(id);

/** O texto de cada etapa na faixa da auto-conferência (a regra, o ✅ e o ⚠️, e o rótulo da coluna da lista). */
export const REGRA_DA_ETAPA: Record<EtapaConferida, { regra: string; limpo: string; coluna: string }> = {
  clientes: { regra: 'Nenhum cliente com saldo credor.', limpo: 'Nenhum cliente com saldo credor no balancete.', coluna: 'Clientes credores' },
  fornecedores: { regra: 'Nenhum fornecedor com saldo devedor.', limpo: 'Nenhum fornecedor com saldo devedor no balancete.', coluna: 'Fornecedores devedores' },
  'adiantamento-fornecedores': { regra: 'Nenhum adiantamento a fornecedor com saldo credor.', limpo: 'Nenhum adiantamento a fornecedor com saldo credor.', coluna: 'Adiantamentos credores' },
  'adiantamento-clientes': { regra: 'Nenhum adiantamento de cliente com saldo devedor.', limpo: 'Nenhum adiantamento de cliente com saldo devedor.', coluna: 'Adiantamentos devedores' },
  despesas: { regra: 'Nenhuma despesa credora e nenhuma receita devedora.', limpo: 'Nenhuma despesa credora nem receita devedora no balancete.', coluna: 'Contas invertidas' },
};

const zero = (v: number) => Math.abs(v) < 0.005;

/**
 * O balancete do robô (um mês) vira o balancete dinâmico do módulo clientes: devedor +, credor − (o robô traz o saldoAtual
 * com devedor negativo, então troca o sinal). O código de cada linha é o índice (único), e um mapa leva de volta à conta
 * para mostrar o código reduzido e o saldo de verdade. O inverteSinal não entra aqui: é só apresentação; o resultado tira
 * as redutoras pelo nome, como já faz com o balancete dinâmico importado em XLS.
 */
function paraDinamico(dados: DadosDoBalancete): { d: cl.BalanceteDinamico; mes: string; contaDe: Map<string, ContaDoBalancete> } {
  const mes = dados.competencia;
  const contaDe = new Map<string, ContaDoBalancete>();
  const linhas: cl.LinhaDinamico[] = dados.contas.map((c, i) => {
    const codigo = String(i);
    contaDe.set(codigo, c);
    return { codigo, classificacao: c.classificador, descricao: c.descricao, saldoAnterior: -c.saldoAnterior || 0, saldos: { [mes]: -c.saldoAtual || 0 } };
  });
  return { d: { meses: [mes], linhas }, mes, contaDe };
}

/** A conta do balancete → uma linha da lista "fora do lugar": o lado sai do sinal contábil de verdade (saldoAtual). */
function foraDoLugar(contaDe: Map<string, ContaDoBalancete>, codigo: string): ContaForaDoLugar | null {
  const c = contaDe.get(codigo);
  if (!c) return null;
  return { reduzida: c.reduzida, descricao: c.descricao.replace(/\s+/g, ' '), saldo: Math.abs(c.saldoAtual), lado: c.saldoAtual > 0 ? 'credor' : 'devedor' };
}

/** As contas de adiantamento do lado errado: a de fornecedores (Ativo) não pode ser credora; a de clientes (Passivo), devedora. */
function adiantamentosErrados(d: cl.BalanceteDinamico, mes: string, de: 'fornecedores' | 'clientes', contaDe: Map<string, ContaDoBalancete>): ContaForaDoLugar[] {
  const out: ContaForaDoLugar[] = [];
  for (const l of d.linhas) {
    if (cl.temContaDebaixo(d, l) || !cl.ADIANTAMENTO[de].test(formatos.normalizarTexto(l.descricao))) continue;
    const saldo = l.saldos[mes] ?? 0; // devedor +, credor −
    // adiantamento a fornecedores: credor (saldo < 0) está errado; adiantamento de clientes: devedor (saldo > 0)
    if (de === 'fornecedores' ? saldo < 0 && !zero(saldo) : saldo > 0 && !zero(saldo)) {
      const f = foraDoLugar(contaDe, l.codigo);
      if (f) out.push(f);
    }
  }
  return out;
}

/** Roda a regra da etapa sobre o balancete de um mês e devolve as contas fora do lugar (ok = nenhuma). */
export function conferirMes(dados: DadosDoBalancete, etapa: EtapaConferida): ResultadoConferencia {
  const { d, mes, contaDe } = paraDinamico(dados);
  let fora: ContaForaDoLugar[] = [];
  if (etapa === 'clientes' || etapa === 'fornecedores') {
    const lado = etapa === 'clientes' ? 'clientes' : 'fornecedores';
    fora = cl.credores(cl.clientesDoDinamico(d, mes, lado)).map(c => foraDoLugar(contaDe, c.codigo)).filter((x): x is ContaForaDoLugar => !!x);
  } else if (etapa === 'adiantamento-fornecedores') {
    fora = adiantamentosErrados(d, mes, 'fornecedores', contaDe);
  } else if (etapa === 'adiantamento-clientes') {
    fora = adiantamentosErrados(d, mes, 'clientes', contaDe);
  } else if (etapa === 'despesas') {
    fora = cl.resultadoErradoNoDinamico(d, [mes]).map(c => foraDoLugar(contaDe, c.codigo)).filter((x): x is ContaForaDoLugar => !!x);
  }
  return { ok: fora.length === 0, foraDoLugar: fora };
}
