// Lê os extratos e a planilha de vendas num Web Worker (leitor.worker.ts), para a tela não parar. Um worker só, aberto com a
// etapa (aquecerLeitor) e fechado ao sair dela. Sem worker (o navegador não tem, ou o pedaço do site sumiu numa publicação),
// lê na própria página, como antes.
import { conciliadorzinho as cz } from '@nads/core';

type LidoExtrato = ReturnType<typeof cz.lerExtrato>;
type LidoVendas = ReturnType<typeof cz.lerVendas>;
type Lido = LidoExtrato | LidoVendas;
type Tipo = 'extrato' | 'vendas';
export interface Pedido { id: number; tipo: Tipo; arquivo: File }
export interface Resposta { id: number; lido: Lido }

let worker: Worker | null = null;
let proximo = 1;
const esperando = new Map<number, { pedido: Pedido; pronto: (r: Lido | Promise<Lido>) => void }>();

async function naPagina(p: Pedido): Promise<Lido> {
  try { const b = await p.arquivo.arrayBuffer(); return p.tipo === 'vendas' ? cz.lerVendas(b) : cz.lerExtrato(b); } catch { return null; }
}

function falhou() {
  fecharWorker();
  const todos = [...esperando.values()];
  esperando.clear();
  for (const e of todos) e.pronto(naPagina(e.pedido));
}

function fecharWorker() { worker?.terminate(); worker = null; }

/** Abre o worker antes de a pessoa escolher o arquivo: a primeira leitura não espera ele carregar. */
export function aquecerLeitor(): Worker | null {
  if (worker) return worker;
  let w: Worker;
  try { w = new Worker(new URL('./leitor.worker.ts', import.meta.url), { type: 'module' }); } catch { return null; }
  w.onmessage = (e: MessageEvent<Resposta>) => {
    const quem = esperando.get(e.data.id);
    esperando.delete(e.data.id);
    quem?.pronto(e.data.lido);
  };
  w.onerror = e => { e.preventDefault(); if (w === worker) falhou(); };
  w.onmessageerror = () => { if (w === worker) falhou(); };
  return worker = w;
}

/** Saiu da etapa: o que ainda estava sendo lido não interessa mais. */
export function fecharLeitor(): void {
  fecharWorker();
  const todos = [...esperando.values()];
  esperando.clear();
  for (const e of todos) e.pronto(null);
}

function ler(tipo: Tipo, arquivo: File): Promise<Lido> {
  const pedido: Pedido = { id: proximo++, tipo, arquivo };
  const w = aquecerLeitor();
  if (!w) return naPagina(pedido);
  return new Promise(pronto => {
    esperando.set(pedido.id, { pedido, pronto });
    w.postMessage(pedido);
  });
}

export const lerExtratoForaDaTela = (f: File) => ler('extrato', f) as Promise<LidoExtrato>;
export const lerVendasForaDaTela = (f: File) => ler('vendas', f) as Promise<LidoVendas>;
