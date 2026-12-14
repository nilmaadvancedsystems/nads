// A REINF de exemplo no ⚡ Dados de teste da central de Notificações (Vitor, 14/12/2026: "DADOS TESTE DEIXE SOMENTE TUDO
// RELACIONADO A AQUELA TELA"): o lembrete do sistema (faltam 2 dias e o último dia), a cobrança do DP e a transmitida, com o mesmo
// texto das de verdade (reinfNasNotificacoes.ts). Só nesta aba; nada vai para o banco.
import { tarefas as t } from '@nads/core';
import { useSyncExternalStore } from 'react';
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

const EMPRESAS = ['40 – MADEIREIRA MIRANDA LTDA', '49 – EXEMPLO COMERCIO LTDA', '237 – EXEMPLO SERVICOS LTDA'];
const curto = (n: string) => n.replace(/^(\d+ – \S+).*$/, '$1');

/** os itens de exemplo ligados, no formato das notificações da REINF */
export function useReinfDeTeste(): ReinfNaNotificacao[] {
  const l = useReinfDeTesteLigados();
  const hoje = new Date();
  const c = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
  const comp = c.getFullYear() + '-' + String(c.getMonth() + 1).padStart(2, '0');
  const mes = t.rotuloCompetencia(comp);
  const prazo = '15/' + String(hoje.getMonth() + 1).padStart(2, '0');
  const agora = (min: number) => new Date(hoje.getTime() - min * 6e4).toISOString();
  const reinf = caminhoDaPagina('fiscal', 'reinf') + '?competencia=' + comp;
  const savio = { uid: 'exemplo-savio', nome: 'Sávio' };
  const itens: ReinfNaNotificacao[] = [];
  const lembrete = (ultimo: boolean): ReinfNaNotificacao => ({
    id: 'teste|reinf|lembrete|' + (ultimo ? 'ultimo' : '2'), tipo: 'lembrete', atrasada: ultimo,
    linha1: 'REINF não transmitida · ' + EMPRESAS.length + ' empresas',
    linha2: (ultimo ? 'Hoje é o último dia' : 'Faltam 2 dias para o prazo (' + prazo + ')') + ' · ' + EMPRESAS.map(curto).join(', '),
    curto: (ultimo ? 'Último dia' : 'Faltam 2 dias') + ': REINF de ' + mes + ' não transmitida em ' + EMPRESAS.length + ' empresas',
    texto: (ultimo ? 'Hoje é o último dia' : 'Faltam 2 dias') + ' para o prazo da REINF de ' + mes + ' (' + prazo + '). Não transmitida: ' + EMPRESAS.join('; ') + '. (EXEMPLO)',
    em: new Date(new Date().toISOString().slice(0, 10) + 'T08:00:00').toISOString(), pessoa: null, empresas: EMPRESAS, caminho: reinf,
  });
  if (l.includes('lembrete')) itens.push(lembrete(false));
  if (l.includes('ultimo-dia')) itens.push(lembrete(true));
  if (l.includes('cobrada')) itens.push({
    id: 'teste|reinf|cobrada', tipo: 'cobrada', atrasada: false,
    curto: 'Sávio cobrou a REINF de ' + EMPRESAS[0], linha1: 'Sávio cobrou a REINF da ' + EMPRESAS[0], linha2: 'Transmita até ' + prazo,
    texto: 'Sávio (DP) cobrou a REINF de ' + EMPRESAS[0] + ', competência ' + mes + '. Prazo: ' + prazo + '. (EXEMPLO)',
    em: agora(20), pessoa: savio, empresas: [EMPRESAS[0]], caminho: reinf,
  });
  if (l.includes('transmitida')) itens.push({
    id: 'teste|reinf|transmitida', tipo: 'transmitida', atrasada: false,
    curto: 'Clara transmitiu a REINF de ' + EMPRESAS[1], linha1: 'Clara transmitiu a REINF da ' + EMPRESAS[1], linha2: 'Você cobrou ontem · ' + mes,
    texto: 'Clara transmitiu a REINF de ' + EMPRESAS[1] + ', competência ' + mes + ', que você cobrou. (EXEMPLO)',
    em: agora(5), pessoa: { uid: 'exemplo-clara', nome: 'Clara' }, empresas: [EMPRESAS[1]], caminho: caminhoDaPagina('dp', 'obrigacoes') + '?competencia=' + comp,
  });
  return itens;
}
