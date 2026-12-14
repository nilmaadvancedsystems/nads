// A REINF de exemplo no ⚡ Dados de teste da central de Notificações (Vitor, 14/12/2026: "DADOS TESTE DEIXE SOMENTE TUDO
// RELACIONADO A AQUELA TELA"): o lembrete do sistema (faltam 2 dias e o último dia), a cobrança do DP e a transmitida, com o mesmo
// texto das de verdade (reinfNasNotificacoes.ts; o prazo e a contagem pelas funções do core; Vitor, 14/12/2026: "coloca o da
// reinf savio cobrando ai nesses dados teste da notificacao"), com a foto do Sávio e do Gustavo.S de verdade. Só nesta aba; nada vai para o banco.
import { tarefas as t } from '@nads/core';
import { useSyncExternalStore } from 'react';
import { useAcesso } from '../dados/repo';
import { caminhoDaPagina } from './navegacao';
import type { ReinfNaNotificacao } from './reinfNasNotificacoes';

export type ReinfDeTeste = 'lembrete' | 'ultimo-dia' | 'cobrada' | 'transmitida';

let ligados: readonly ReinfDeTeste[] = [];
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach(f => f());
export function alternarReinfDeTeste(x: ReinfDeTeste): void { ligados = ligados.includes(x) ? ligados.filter(y => y !== x) : [...ligados, x]; avisar(); }
export function apagarReinfDeTeste(): void { ligados = []; avisar(); }
export function useReinfDeTesteLigados(): readonly ReinfDeTeste[] {
  return useSyncExternalStore(f => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => ligados);
}

const EMPRESAS = [{ codigo: 40, nome: 'MADEIREIRA MIRANDA' }, { codigo: 49, nome: 'POSTO EXEMPLO' }, { codigo: 237, nome: 'EXEMPLO SERVICOS' }];
// como a de verdade (reinfNasNotificacoes.ts): "40 – MADEIREIRA MIRANDA" e, na lista, o código e a primeira palavra
const nome = (e: { codigo: number; nome: string }) => e.codigo + ' – ' + e.nome;
const curto = (n: string) => n.replace(/^(\d+ – \S+).*$/, '$1');
const sem = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** os itens de exemplo ligados, no formato e com o texto das notificações da REINF de verdade (as funções do core) */
export function useReinfDeTeste(): ReinfNaNotificacao[] {
  const l = useReinfDeTesteLigados();
  const equipe = useAcesso().equipe().lista.filter(u => u.ativo);
  // quem cobra e quem transmite: as contas de verdade, para sair a foto (o Sávio do DP e o Gustavo.S); sem elas, as de exemplo
  const achar = (re: RegExp, uid: string, nome: string) => { const u = equipe.find(x => re.test(sem(x.nome))); return u ? { uid: u.uid, nome: u.nome } : { uid, nome }; };
  const savio = achar(/^savio\b/, 'exemplo-2', 'Sávio');
  const gustavo = achar(/^gustavo\.s\b/, 'exemplo-gustavo', 'Gustavo.S');
  const hoje = new Date();
  const c = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
  const comp = c.getFullYear() + '-' + String(c.getMonth() + 1).padStart(2, '0');
  const mes = t.rotuloCompetencia(comp);
  const prazo = t.prazoDaReinfNaTela(comp);
  const diaEMes = prazo.slice(0, 5);
  const agora = (min: number) => new Date(hoje.getTime() - min * 6e4).toISOString();
  const reinf = caminhoDaPagina('fiscal', 'reinf') + '?competencia=' + comp;
  const itens: ReinfNaNotificacao[] = [];
  const lembrete = (ultimo: boolean): ReinfNaNotificacao | null => {
    // o dia do teste: 2 dias antes do prazo ou o próprio dia; a contagem sai do core, como no lembrete de verdade
    const [a, m, d] = t.prazoDaReinf(comp).split('-').map(Number);
    const dia = new Date(a, m - 1, d - (ultimo ? 0 : t.DIAS_DO_LEMBRETE_DA_REINF), 8);
    const x = t.lembreteDaReinf(comp, EMPRESAS, [], dia);
    if (!x) return null;
    const faltam = x.faltam.map(nome), lista = faltam.map(curto);
    return {
      id: 'teste|reinf|lembrete|' + (ultimo ? 'ultimo' : '2'), tipo: 'lembrete', atrasada: x.dias === 0,
      linha1: 'REINF não transmitida · ' + (faltam.length === 1 ? faltam[0] : faltam.length + ' empresas'),
      linha2: (x.dias > 0 ? x.contagem + ' para o prazo (' + diaEMes + ')' : 'Hoje é o último dia') + ' · ' + lista.join(', '),
      curto: x.contagem + ': REINF de ' + mes + ' não transmitida em ' + faltam.length + ' empresas',
      texto: x.contagem + ' para o prazo da REINF de ' + mes + ' (' + prazo + '). Não transmitida: ' + faltam.join('; ') + '. (EXEMPLO)',
      em: new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 8).toISOString(), pessoa: null, empresas: faltam, caminho: reinf,
    };
  };
  for (const [k, ultimo] of [['lembrete', false], ['ultimo-dia', true]] as const) {
    const x = l.includes(k) ? lembrete(ultimo) : null;
    if (x) itens.push(x);
  }
  const e0 = nome(EMPRESAS[0]);
  if (l.includes('cobrada')) itens.push({
    id: 'teste|reinf|cobrada', tipo: 'cobrada', atrasada: false,
    curto: savio.nome + ' cobrou a REINF de ' + EMPRESAS[0].nome, linha1: savio.nome + ' cobrou a REINF da ' + e0, linha2: 'Transmita até ' + diaEMes,
    texto: savio.nome + ' (DP) cobrou a REINF de ' + e0 + ', competência ' + mes + '. Prazo: ' + prazo + '. Transmita e marque em Fiscal › REINF. (EXEMPLO)',
    em: agora(20), pessoa: savio, empresas: [e0], caminho: reinf,
  });
  const quando = new Date(hoje.getTime() - 864e5).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  if (l.includes('transmitida')) itens.push({
    id: 'teste|reinf|transmitida', tipo: 'transmitida', atrasada: false,
    curto: gustavo.nome + ' transmitiu a REINF de ' + EMPRESAS[0].nome, linha1: gustavo.nome + ' transmitiu a REINF da ' + e0, linha2: 'Você cobrou em ' + quando + ' · ' + mes,
    texto: gustavo.nome + ' transmitiu a REINF de ' + e0 + ', competência ' + mes + ', que você cobrou em ' + quando + '. (EXEMPLO)',
    em: agora(5), pessoa: gustavo, empresas: [e0], caminho: caminhoDaPagina('dp', 'obrigacoes') + '?competencia=' + comp,
  });
  return itens;
}
