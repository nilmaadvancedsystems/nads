// As dúvidas de exemplo do filtro Dúvidas (Vitor, 10/12/2026: "manda uma coisa de clara teste, acho que o banco nao grava ne"):
// só na memória desta aba, sem passar pelo banco; saem ao recarregar ou no "Apagar".
import { tarefas } from '@nads/core';
import { useSyncExternalStore } from 'react';

type Chamada = tarefas.mesa.ChamadaNaMesa;
let lista: { enviadas: Chamada[]; recebidas: Chamada[] } = { enviadas: [], recebidas: [] };
let printDeExemplo: string | null = null;

/** O print de exemplo (Vitor, 10/12/2026: "coloca dados teste alguem me enviando uma duvida por print"): uma tela de lançamentos
 *  desenhada na hora, com o quadro vermelho numerado e o comentário, como sai do Comentar o print. */
function desenharPrint(): string | null {
  try {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 640;
    const x = c.getContext('2d'); if (!x) return null;
    x.fillStyle = '#f3f4f6'; x.fillRect(0, 0, 1200, 640); x.fillStyle = '#fff'; x.fillRect(40, 40, 1120, 560);
    x.strokeStyle = '#9ca3af'; x.lineWidth = 2; x.strokeRect(40, 40, 1120, 560);
    x.fillStyle = '#111'; x.font = '600 26px Arial'; x.fillText('Balancete - 49 - INSS a recolher', 70, 95);
    x.font = '18px Arial';
    const col = [70, 300, 640, 880];
    ['Data', 'Histórico', 'Conta contábil', 'Valor'].forEach((t, i) => x.fillText(t, col[i], 150));
    [['20/11/2026', 'INSS folha 10/2026', '21403', 'R$ 3.412,07'], ['20/11/2026', 'Guia GPS paga', '21403', 'R$ 3.401,55'], ['30/11/2026', 'Saldo', '21403', 'R$ 10,52']].forEach((l, j) => {
      const y = 200 + j * 70; x.strokeStyle = '#d1d5db'; x.lineWidth = 1.5; x.strokeRect(60, y - 35, 1080, 56);
      l.forEach((t, i) => x.fillText(t, col[i], y));
    });
    // a marca 1 no saldo, com o comentário
    x.strokeStyle = '#e5252a'; x.lineWidth = 4; x.strokeRect(868, 318, 140, 36);
    x.fillStyle = '#e5252a'; x.beginPath(); x.arc(868, 318, 15, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff'; x.font = '700 18px Arial'; x.textAlign = 'center'; x.fillText('1', 868, 324); x.textAlign = 'left';
    x.fillStyle = 'rgba(255,255,255,.96)'; x.fillRect(760, 362, 360, 38); x.lineWidth = 2; x.strokeRect(760, 362, 360, 38);
    x.fillStyle = '#e5252a'; x.font = '600 18px Arial'; x.fillText('Sobrou isso, não bate com a guia', 772, 388);
    return c.toDataURL('image/jpeg', 0.85);
  } catch { return null; }
}
/** O print de uma dúvida de exemplo (null se não for de exemplo ou não tiver). */
export const imagemDeExemplo = (id: string) => (id === 'exemplo-1' ? printDeExemplo : null);
const ouvintes = new Set<() => void>();
const avisar = () => { for (const f of ouvintes) f(); };

/** Cria as dúvidas de exemplo para quem está logado: duas que a Clara mandou (uma aberta, uma encerrada) e uma que ele mandou. */
export function criarDuvidasDeExemplo(eu: { uid: string; nome: string }) {
  const clara = { uid: 'exemplo-clara', nome: 'Clara (exemplo)' };
  const antes = (min: number) => new Date(Date.now() - min * 60000).toISOString();
  const base = (id: string, min: number): Omit<Chamada, 'juniorUid' | 'juniorNome' | 'supervisorUid' | 'supervisorNome' | 'supervisorUids' | 'texto' | 'estado' | 'aberta'> =>
    ({ id: 'exemplo-' + id, temImagem: false, criadaEm: antes(min) });
  printDeExemplo = desenharPrint();
  lista = {
    recebidas: [
      { ...base('1', 3), temImagem: !!printDeExemplo, juniorUid: clara.uid, juniorNome: clara.nome, supervisorUid: '', supervisorNome: '', supervisorUids: [eu.uid], texto: 'O INSS da 49 não bate com a guia: no balancete está R$ 10,52 a mais. Lanço a diferença em multa e juros?\n\nNo print:\n1. Sobrou isso, não bate com a guia', estado: 'chamado', aberta: true },
      { ...base('2', 60 * 26), juniorUid: clara.uid, juniorNome: clara.nome, supervisorUid: eu.uid, supervisorNome: eu.nome, supervisorUids: [eu.uid], texto: 'Qual lote eu uso para importar a planilha do Bradesco?', estado: 'entendido', aberta: false, respondidaEm: antes(60 * 26 - 2) },
    ],
    enviadas: [
      { ...base('3', 60 * 50), juniorUid: eu.uid, juniorNome: eu.nome, supervisorUid: 'exemplo-felipe', supervisorNome: 'Felipe (exemplo)', supervisorUids: ['exemplo-felipe'], texto: '', estado: 'entendido', aberta: false, respondidaEm: antes(60 * 50 - 1) },
    ],
  };
  avisar();
}
export function apagarDuvidasDeExemplo() { lista = { enviadas: [], recebidas: [] }; printDeExemplo = null; avisar(); }
export const useDuvidasDeExemplo = () => useSyncExternalStore(f => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => lista, () => lista);
