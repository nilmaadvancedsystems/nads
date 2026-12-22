// Os programas do Alterdata no PC (10/12/2026: o DP do Vitor não abria pela barra de tarefas depois que a resolução do PC mudou para
// 1366x768): o botão manda ao robô do PC de quem clica o "abrir um programa" (tipo abrirPrograma; a regra deixa só o admin). O robô
// lista as janelas do programa (título, posição, estado), traz para dentro da tela a que estiver fora ou minimizada e põe na frente;
// fechado, abre pelo WPHD. Não fecha nem finaliza nada e nunca digita senha. A resposta (as janelas como estavam) aparece aqui.
import { useEffect, useState } from 'react';
import { addDoc, collection, onSnapshot, query, where } from 'firebase/firestore';
import { bancoDoEntregas, contaDoEntregas } from '../../tarefas/dados/entregas.firestore';

type Programa = 'dp' | 'contabil' | 'fiscal';
const NOMES: Record<Programa, string> = { dp: 'DP', contabil: 'Contábil', fiscal: 'Fiscal' };
interface Pedido { id: string; programa: string; status: string; erro: string; resultado: string; janelas: string[]; passos: string[]; criadoEm: string }
const txt = (v: unknown) => (typeof v === 'string' ? v : '');
// o robô não expira o pedido; depois disto a tela desiste de esperar (pode haver outro na fila do PC, por isso 10 min)
const PRAZO_MS = 10 * 60 * 1000;

export function ProgramasDoPc() {
  const conta = contaDoEntregas();
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [falha, setFalha] = useState('');
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    if (!conta) return;
    return onSnapshot(query(collection(bancoDoEntregas(), 'pedidosAlterdata'), where('criadoPorUid', '==', conta.uid), where('tipo', '==', 'abrirPrograma')),
      s => setPedidos(s.docs.map(x => {
        const d = x.data();
        return { id: x.id, programa: txt(d.programa), status: txt(d.status), erro: txt(d.erro), resultado: txt(d.resultado), criadoEm: txt(d.criadoEm),
          janelas: Array.isArray(d.janelas) ? d.janelas.map(txt) : [], passos: Array.isArray(d.passos) ? d.passos.map((p: { nome?: unknown }) => txt(p && p.nome)) : [] };
      }).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, 1)), e => setFalha(e.message));
  }, [conta?.uid]);
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  if (!conta) return null;
  const ultimo = pedidos[0] || null;
  const aberto = !!ultimo && ['pendentePc', 'trabalhando'].includes(ultimo.status);
  const semResposta = aberto && agora - Date.parse(ultimo!.criadoEm) > PRAZO_MS;
  const andando = aberto && !semResposta;

  async function pedir(programa: Programa) {
    if (!conta) return;
    setEnviando(true);
    setFalha('');
    try {
      await addDoc(collection(bancoDoEntregas(), 'pedidosAlterdata'), {
        status: 'pendentePc', tipo: 'abrirPrograma', programa, criadoEm: new Date().toISOString(), criadoPor: (conta.email.split('@')[0] || 'nads').slice(0, 120), criadoPorUid: conta.uid,
      });
    } catch (e) { setFalha((e as Error).message.includes('permission') ? 'Só o admin pede isso ao robô do PC dele.' : (e as Error).message); }
    finally { setEnviando(false); }
  }

  return (
    <section className="cr-secao">
      <h2>Programas do Alterdata no PC</h2>
      <p className="cr-fraco">Traz o programa para a tela: a janela fora da tela ou minimizada volta para dentro; fechado, abre pelo WPHD. Não fecha nada.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0' }}>
        {(Object.keys(NOMES) as Programa[]).map(p => (
          <button key={p} type="button" className="cr-botao" disabled={enviando || andando} onClick={() => { void pedir(p); }}>Trazer o {NOMES[p]}</button>
        ))}
      </div>
      {falha && <p className="cr-erro-linha" role="alert">{falha}</p>}
      {ultimo && (
        <div>
          <p><b>{NOMES[ultimo.programa as Programa] || ultimo.programa}</b>: {andando ? 'com o robô…' : semResposta ? 'o robô do PC não respondeu. Veja se o PC está ligado e peça de novo.' : ultimo.status === 'erro' ? ultimo.erro : ultimo.resultado || ultimo.status}</p>
          {ultimo.passos.length > 0 && <ul className="cr-fraco">{ultimo.passos.map((x, i) => <li key={i}>{x}</li>)}</ul>}
          {ultimo.janelas.length > 0 && (<><p className="cr-fraco">As janelas do programa, como estavam:</p><ul className="cr-fraco">{ultimo.janelas.map((x, i) => <li key={i}>{x}</li>)}</ul></>)}
        </div>
      )}
    </section>
  );
}
