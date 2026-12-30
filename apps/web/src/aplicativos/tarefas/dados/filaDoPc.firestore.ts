// O ouvinte da fila do robô do PC (os pedidosAlterdata esperando ou andando), um só para todos os botões da tela, ligado enquanto
// algum pedido espera. A conta da fila e o hook ficam em filaDoPc.ts (02/12/2026: o Firebase só em *.firestore.ts, a trava de conexões).
import { collection, doc, getDocs, onSnapshot, query, updateDoc as updateDocBruto, where } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { guardar } from '../../../comum/modoDesenvolvedor';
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

const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;

/**
 * Passar este pedido na frente cancelando os outros do robô do PC (Vitor, 04/12/2026: "dá a opção de cancelar todos os robôs e
 * priorizar ele, se eu quiser"): os que esperam no PC (pendentePc, e os 'pendente' do dono) e o que ele está fazendo nesta
 * máquina viram 'cancelado' (o robô para o que está fazendo e volta o Alterdata ao ponto de antes). Devolve quantos cancelou.
 * Menos a importação de lançamentos que já está andando: ela não para no meio, e cancelada entraria no Alterdata sem ninguém
 * saber (e iria em dobro). Este pedido vem logo depois dela.
 */
export async function cancelarOsOutrosDaFila(id: string, maquina: string, dono: string): Promise<number> {
  const db = abrirBancoDoEntregas(appDoEntregas());
  const s = await getDocs(query(collection(db, 'pedidosAlterdata'), where('status', 'in', ['pendente', 'pendentePc', 'trabalhando'])));
  const quem = (getAuth(appDoEntregas()).currentUser?.displayName || 'nads').slice(0, 120);
  const outros = s.docs.filter(d => {
    if (d.id === id) return false;
    const x = d.data();
    const onde = String(x.onde || x.recebidoPor || '');
    if (x.status === 'trabalhando') return x.tipo !== 'importar' && (!onde || onde === maquina);
    return x.status === 'pendentePc' || (x.status === 'pendente' && !!dono && x.criadoPorUid === dono);
  });
  for (const d of outros) await updateDoc(doc(db, 'pedidosAlterdata', d.id), { status: 'cancelado', canceladoEm: new Date().toISOString(), canceladoPor: quem + ' (passou outro na frente)' });
  return outros.length;
}

/** O Cancelar de um pedido do robô do PC (10/12/2026, a 49: a exclusão do 762,00 ficou presa em "pausado" e o cartão não tinha como
 * parar): o pedido vira 'cancelado', e o robô para o que está fazendo e volta o Alterdata ao ponto de antes (o mesmo dos outros
 * cartões do robô). Só o que ainda espera ou anda. */
export async function cancelarPedidoDoPc(id: string): Promise<void> {
  const db = abrirBancoDoEntregas(appDoEntregas());
  const quem = (getAuth(appDoEntregas()).currentUser?.displayName || getAuth(appDoEntregas()).currentUser?.email?.split('@')[0] || 'nads').slice(0, 120);
  await updateDoc(doc(db, 'pedidosAlterdata', id), { status: 'cancelado', canceladoEm: new Date().toISOString(), canceladoPor: quem });
}
