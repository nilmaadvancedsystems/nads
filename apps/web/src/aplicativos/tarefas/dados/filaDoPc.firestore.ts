// O ouvinte da fila do robô do PC (os pedidosAlterdata esperando ou andando), um só para todos os botões da tela, ligado enquanto
// algum pedido espera. A conta da fila e o hook ficam em filaDoPc.ts (02/12/2026: o Firebase só em *.firestore.ts, a trava de conexões).
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { abrirBancoDoEntregas } from './conexaoEntregas.firestore';
import { appDoEntregas } from './driveDasFerramentas.firestore';

export interface Ativo { id: string; status: string; criadoEm: string; naFrente: boolean; onde: string; /** quem pediu (criadoPorUid) */ uid?: string }

let ativos: Ativo[] = [];
let versao = 0;
const ouvintes = new Set<() => void>();
let parar: (() => void) | null = null;

export function assinarFilaDoPc(f: () => void): () => void {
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

/** Os pedidos da fila agora e a versão (muda a cada leitura do banco), para o useSyncExternalStore. */
export const ativosDaFila = (): readonly Ativo[] => ativos;
export const versaoDaFila = (): number => versao;
