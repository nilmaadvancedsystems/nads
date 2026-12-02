// O botão Vitor dos "Razões das contas" da Importação (Vitor, 01/12/2026: "coloca para o robô puxar cada um e vir importando com
// o botão vitor"): pede ao robô do PC dele o razão de cada conta que falta, uma de cada vez (o robô mexe no mouse do PC), e cada
// planilha que volta entra na linha da conta na hora. A conta sem movimento no Alterdata ou com erro fica de fora, com o motivo, e
// a fila segue. Só para o dono do robô (robosDePc); a fila vive enquanto a tela está aberta.
import { useEffect, useRef, useState } from 'react';
import { useEsperaDoPc } from '../../../../dados/useEsperaDoPc';
import { useFilaDoPc } from '../../../../dados/filaDoPc.firestore';
import { cancelarPedidoDoFiscal, ouvirRazoesDaConta, pedirRazaoDaConta, planilhaDoFiscal, roboDePcDoUsuario, type PedidoDoRazaoDaConta } from '../../../../dados/notasDoFiscal.firestore';

const ANDANDO = ['pendente', 'pendentePc', 'trabalhando'];

export interface FimDaFila { importadas: string[]; falhas: { conta: string; erro: string }[]; cancelada: boolean }

export function useRazoesPeloRobo(o: { codigo: number | null; empresa: string; meses: readonly string[]; importar: (conta: string, f: File) => Promise<unknown>; terminou: (r: FimDaFila) => void }) {
  const doPc = roboDePcDoUsuario();
  const ordenados = [...o.meses].sort();
  const competencia = ordenados[0] || '', ate = ordenados[ordenados.length - 1] || '';
  const disponivel = !!doPc && !!o.codigo && !!competencia;
  const [pedidos, setPedidos] = useState<PedidoDoRazaoDaConta[]>([]);
  // a fila: o total, as contas que faltam pedir, a conta e o pedido de agora, o que já entrou e o que falhou
  const [fila, setFila] = useState<{ total: number; resto: string[]; conta: string; id: string; importadas: string[]; falhas: { conta: string; erro: string }[] } | null>(null);
  const [falha, setFalha] = useState('');
  const tratados = useRef(new Set<string>());
  const importar = useRef(o.importar); importar.current = o.importar;
  const terminou = useRef(o.terminou); terminou.current = o.terminou;

  useEffect(() => {
    if (!disponivel || !o.codigo || !fila) return;
    return ouvirRazoesDaConta(o.codigo, setPedidos, e => setFalha(e.message));
  }, [disponivel, o.codigo, !!fila]); // eslint-disable-line react-hooks/exhaustive-deps

  async function pedirA(conta: string): Promise<string> {
    return pedirRazaoDaConta({ codigo: o.codigo!, empresa: o.empresa, conta, competencia, ate });
  }

  /** a próxima conta da fila (ou o fim) */
  async function seguir(f: NonNullable<typeof fila>) {
    const [proxima, ...resto] = f.resto;
    if (!proxima) { setFila(null); terminou.current({ importadas: f.importadas, falhas: f.falhas, cancelada: false }); return; }
    setFila({ ...f, resto, conta: proxima, id: '' });
    try { const id = await pedirA(proxima); setFila(x => (x && x.conta === proxima ? { ...x, id } : x)); }
    catch (e) { void seguir({ ...f, resto, conta: proxima, id: '', falhas: [...f.falhas, { conta: proxima, erro: e instanceof Error ? e.message : String(e) }] }); }
  }

  const atual = fila?.id ? pedidos.find(p => p.id === fila.id) || null : null;
  useEffect(() => {
    if (!fila || !atual || ANDANDO.includes(atual.status) || tratados.current.has(atual.id)) return;
    tratados.current.add(atual.id);
    const f = fila;
    if (atual.status === 'cancelado') { setFila(null); terminou.current({ importadas: f.importadas, falhas: f.falhas, cancelada: true }); return; }
    if (atual.status === 'pronto' && atual.arquivo) {
      planilhaDoFiscal(atual).then(arq => importar.current(f.conta, arq)).then(
        () => seguir({ ...f, importadas: [...f.importadas, f.conta] }),
        e => seguir({ ...f, falhas: [...f.falhas, { conta: f.conta, erro: 'não consegui ler o razão: ' + (e instanceof Error ? e.message : String(e)) }] }));
      return;
    }
    // sem movimento na conta ("Movimento 09/2026 não importado") ou o erro do robô, do jeito que veio
    const erro = atual.erro ? atual.erro.replace(/\s*\(tela \d+x\d+;[\s\S]*$/, '') : 'o robô não trouxe a planilha';
    void seguir({ ...f, falhas: [...f.falhas, { conta: f.conta, erro }] });
  }, [atual]); // eslint-disable-line react-hooks/exhaustive-deps

  const espera = useEsperaDoPc(atual);
  // na fila do robô (01/12/2026): outros pedidos na frente deste
  const naFila = useFilaDoPc(atual);
  const feitas = fila ? fila.total - fila.resto.length - 1 : 0;
  return {
    disponivel, rotulo: doPc?.rotulo || '', andando: !!fila,
    /** "3 de 8 · conta 21401" */
    andamento: fila ? (feitas + 1) + ' de ' + fila.total + ' · conta ' + fila.conta : '',
    pct: fila ? Math.round(((feitas + (atual?.pct || 0) / 100) / fila.total) * 100) : 0,
    conectando: !!fila && (!atual || ((atual.status === 'pendente' || atual.status === 'pendentePc') && !atual.recebido)),
    fila: naFila,
    erro: falha || espera,
    /** pede as contas, uma de cada vez */
    pedir(contas: readonly string[]) {
      if (!disponivel || fila || !contas.length) return;
      setFalha('');
      void seguir({ total: contas.length, resto: [...contas], conta: '', id: '', importadas: [], falhas: [] });
    },
    /** para a fila: o pedido de agora é cancelado (o robô volta o Alterdata ao ponto de antes) */
    cancelar() {
      if (!fila) return;
      if (atual && ANDANDO.includes(atual.status)) void cancelarPedidoDoFiscal(atual.id).catch((e: unknown) => setFalha(e instanceof Error ? e.message : String(e)));
      else { const f = fila; setFila(null); terminou.current({ importadas: f.importadas, falhas: f.falhas, cancelada: true }); }
    },
  };
}
