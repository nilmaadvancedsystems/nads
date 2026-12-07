// Importar no SCI pelo robô do PC do dono (07/12/2026, o Vitor: "pode fazer o botao de importar"): pedidosAlterdata
// {status:'pendentePc', tipo:'sciImportar', codigo, empresa, lote (M000012), ano, origem, planilha (o .xlsx do minimum em base64),
// linhas, criadoEm, criadoPor, criadoPorUid}. O id é sci-{empresa}-{ano}-{lote}: o mesmo lote nunca é pedido duas vezes (a regra do
// banco exige). comecou: o robô chegou a mandar o SCI importar; com erro depois disso, confere antes de mandar de novo.
import { getAuth } from 'firebase/auth';
import { doc, onSnapshot, runTransaction as runTransactionBruto } from 'firebase/firestore';
import { travarPedido } from '../../../comum/disjuntorDeGravacao';
import { abrirBancoDoEntregas } from './conexaoEntregas.firestore';
import { appDoEntregas } from './driveDasFerramentas.firestore';
import { roboDePcDoUsuario, type PedidoDoFiscal } from './notasDoFiscal.firestore';

const runTransaction = travarPedido(runTransactionBruto) as typeof runTransactionBruto;
const banco = () => abrirBancoDoEntregas(appDoEntregas());
const texto = (v: unknown) => (v == null ? '' : String(v));

/** o pedido do SCI de um passo (excluir, importar ou conferir) */
export interface PedidoNoSci extends PedidoDoFiscal {
  resultado: string;
  /** o SCI pode ter gravado alguma coisa (ou não se sabe) */
  comecou: boolean;
}

export async function pedirImportacaoNoSci(o: { codigo: number; empresa: string; lote: string; ano: string; origem: string; planilha: Uint8Array; linhas: number }): Promise<string> {
  const u = getAuth(appDoEntregas()).currentUser;
  if (!u) throw new Error('Entre com a conta do escritório para pedir ao robô.');
  if (!roboDePcDoUsuario()) throw new Error('O SCI só é mexido pelo robô do PC de quem tem o robô.');
  if (!/^M\d{6}$/.test(o.lote) || !/^\d{4}$/.test(o.ano)) throw new Error('A planilha está sem o lote do minimum.');
  let bin = '';
  for (let i = 0; i < o.planilha.length; i += 8192) bin += String.fromCharCode(...o.planilha.subarray(i, i + 8192));
  const planilha = btoa(bin);
  if (planilha.length > 900000) throw new Error('A planilha é grande demais para mandar ao robô: divida em duas.');
  const id = 'sci-' + o.codigo + '-' + o.ano + '-' + o.lote;
  const ref = doc(banco(), 'pedidosAlterdata', id);
  await runTransaction(banco(), async t => {
    // já pedido (a tela fechou no meio do clique): segue o mesmo
    if ((await t.get(ref)).exists()) return;
    t.set(ref, {
      status: 'pendentePc', tipo: 'sciImportar', codigo: o.codigo, empresa: o.empresa.slice(0, 200), lote: o.lote, ano: o.ano, origem: o.origem.slice(0, 40), planilha, linhas: o.linhas,
      criadoEm: new Date().toISOString(), criadoPor: (u.displayName || (u.email || '').split('@')[0] || 'nads').slice(0, 120), criadoPorUid: u.uid,
    });
  });
  return id;
}

export function ouvirPedidoNoSci(id: string, chegou: (p: PedidoNoSci) => void, falhou: (e: Error) => void): () => void {
  let parar = () => {};
  let parado = false;
  getAuth(appDoEntregas()).authStateReady().then(() => {
    if (parado) return;
    parar = onSnapshot(doc(banco(), 'pedidosAlterdata', id), s => {
      const d = s.data();
      if (!d) { if (!s.metadata.fromCache) falhou(new Error('o pedido ao robô não existe mais')); return; }
      if (s.metadata.hasPendingWrites) return;
      const and = (d.andamento || {}) as Record<string, unknown>;
      const a = ((d.arquivos || {}) as Record<string, Record<string, unknown> | undefined>).fiscal;
      chegou({
        id, relatorio: 'entradas', competencia: texto(d.competencia), ate: '', status: texto(d.status), erro: texto(d.erro), pct: Math.max(0, Math.min(100, Number(and.pct) || 0)),
        etapa: texto(and.etapa), clique: '', criadoEm: texto(d.criadoEm), recebido: !!d.recebidoEm, diag: [],
        arquivo: a && a.status === 'pronto' && Number(a.partes) > 0 ? { nome: texto(a.nome), partes: Number(a.partes) } : null,
        // o cancelado que o robô já tinha pegado (pegoEm) vai até o fim: pode ter gravado
        resultado: texto(d.resultado), comecou: typeof d.comecou === 'boolean' ? d.comecou : !!d.pegoEm,
      });
    }, falhou);
  }, falhou);
  return () => { parado = true; parar(); };
}

/** Cancela só o que ainda espera na fila (numa transação); o que o robô já pegou segue até o fim. true = cancelou. */
export async function cancelarSeEsperando(id: string): Promise<boolean> {
  const u = getAuth(appDoEntregas()).currentUser;
  const ref = doc(banco(), 'pedidosAlterdata', id);
  return runTransaction(banco(), async t => {
    const s = (await t.get(ref)).data();
    if (!s || s.status !== 'pendentePc') return false;
    t.update(ref, { status: 'cancelado', canceladoEm: new Date().toISOString(), canceladoPor: (u?.displayName || 'nads').slice(0, 120) });
    return true;
  });
}
