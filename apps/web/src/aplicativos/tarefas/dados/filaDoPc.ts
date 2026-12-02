// A fila do robô do PC (Vitor, 01/12/2026: "dá um feedback de fila, quando eu peço mais de um pedido de uma vez, se eu estiver
// esperando deixa a barra amarela, assim que liberar ele deixa verde, mas coloca a descrição de fila também"). O robô do PC faz um
// pedido de cada vez, na ordem em que chegam (o "passar na frente" da Central vai antes); o pedido que ele já recebeu e ainda não
// começou está na fila. Um ouvinte só, para todos os botões da tela, ligado enquanto algum pedido espera.
//
// Os dois sistemas numa fila só (02/12/2026, Vitor: "organizasse meus robôs em fila, mas não só de um sistema, mas dos dois"): os
// pedidos da Tarefa (Alterdata) e do minimum (SCI) vão para o mesmo robô do PC, um de cada vez. A conta vale para os dois: o
// "Na fila · N na frente" de um botão do minimum conta o pedido da Tarefa que está na frente, e vice-versa. A ordem é a do robô
// (robo/alterdata-fila.js): o "passar na frente" primeiro, depois o criadoEm. Os pedidos do dono com status 'pendente' (o
// mensal e o balancete da Conferência) também entram: o robô do PC pega os do dono nos dois status.
import { useSyncExternalStore } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { abrirBancoDoEntregas } from './conexaoEntregas.firestore';
import { appDoEntregas } from './driveDasFerramentas.firestore';
import { roboDePcDoUsuario, uidDoUsuario } from './notasDoFiscal.firestore';

interface Ativo { id: string; status: string; criadoEm: string; naFrente: boolean; onde: string; /** quem pediu (criadoPorUid) */ uid?: string }

let ativos: Ativo[] = [];
let versao = 0;
const ouvintes = new Set<() => void>();
let parar: (() => void) | null = null;

function assinar(f: () => void): () => void {
  ouvintes.add(f);
  if (!parar) {
    try {
      parar = onSnapshot(query(collection(abrirBancoDoEntregas(appDoEntregas()), 'pedidosAlterdata'), where('status', 'in', ['pendente', 'pendentePc', 'trabalhando'])), s => {
        ativos = s.docs.map(d => {
          const x = d.data();
          return { id: d.id, status: String(x.status || ''), criadoEm: String(x.criadoEm || ''), naFrente: !!x.naFrenteEm, onde: String(x.onde || x.recebidoPor || ''), uid: String(x.criadoPorUid || '') };
        });
        versao++;
        ouvintes.forEach(o => o());
      }, () => undefined);
    } catch { parar = null; }
  }
  return () => {
    ouvintes.delete(f);
    if (!ouvintes.size && parar) { parar(); parar = null; ativos = []; versao++; }
  };
}

/**
 * Quantos pedidos o robô do PC faz antes deste (0 = este é o próximo ou já está andando; o mesmo robô, na ordem de chegada), de
 * qualquer um dos dois sistemas. dono: a conta do dono do robô (os pedidos 'pendente' dele também vão para o PC).
 */
export function aFrenteNaFila(p: { id: string; criadoEm: string }, lista: readonly Ativo[], maquina: string, dono = ''): number {
  const eu = lista.find(x => x.id === p.id);
  if (!eu || eu.status === 'trabalhando') return 0;
  const antes = (x: Ativo) => (x.naFrente !== eu.naFrente ? x.naFrente : x.criadoEm < eu.criadoEm || (x.criadoEm === eu.criadoEm && x.id < eu.id));
  const esperaNoPc = (x: Ativo) => x.status === 'pendentePc' || (x.status === 'pendente' && !!dono && x.uid === dono);
  return lista.filter(x => x.id !== eu.id && (x.status === 'trabalhando' ? (!x.onde || x.onde === maquina) : esperaNoPc(x) && antes(x))).length;
}

/**
 * pedido: o do botão (o que ele acabou de pedir). Devolve quantos estão na frente: 0 sem fila. Só ouve enquanto o pedido está
 * esperando o robô do PC (recebido e ainda não começou).
 */
export function useFilaDoPc(pedido: { id: string; status: string; criadoEm: string; recebido: boolean } | null): number {
  const doPc = roboDePcDoUsuario();
  const esperando = !!doPc && !!pedido && pedido.status === 'pendentePc' && pedido.recebido;
  useSyncExternalStore(esperando ? assinar : semAssinar, () => versao, () => versao);
  return esperando && pedido && doPc ? aFrenteNaFila(pedido, ativos, doPc.maquina, uidDoUsuario()) : 0;
}

const semAssinar = () => () => undefined;
