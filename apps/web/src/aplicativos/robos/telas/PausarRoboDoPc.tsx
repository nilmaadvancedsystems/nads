// O Pausar e o Play do robô do PC fora do PC (10/12/2026, o Vitor: "olha eu mexendo e o robô interrompendo, cadê a fila do pause que
// eu pedi"): na Central dos robôs e na barra do nads, só para o dono do PC (o robô mexe no mouse dele). O botão grava um comando
// em robosComandos (máquina do PC, ação 'pausar' ou 'retomar'; a regra deixa só essas duas, e só a quem administra os robôs) e o
// robô faz o mesmo que o Pausar da barra do PC: o roteiro para no mesmo campo e nenhum pedido começa até o play. O estado vem de
// robo/alterdata.maquinas.<pc>.pausado, que o robô publica.
import { useEffect, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, Timestamp } from 'firebase/firestore';
import { bancoDoEntregas, contaDoEntregas } from '../../tarefas/dados/entregas.firestore';
import { roboDePcDoUsuario } from '../../tarefas/dados/notasDoFiscal.firestore';

interface Estado { pausado: boolean; motivo: string; em: string }
const txt = (v: unknown) => (typeof v === 'string' ? v : '');

export function PausarRoboDoPc({ flutuante = false }: { flutuante?: boolean }) {
  const conta = contaDoEntregas();
  const pc = conta ? roboDePcDoUsuario() : null;
  const [estado, setEstado] = useState<Estado | null>(null);
  const [enviando, setEnviando] = useState<'' | 'pausar' | 'retomar'>('');
  const [falha, setFalha] = useState('');
  useEffect(() => {
    if (!pc) return;
    return onSnapshot(doc(bancoDoEntregas(), 'robo', 'alterdata'), s => {
      const m = ((s.data() || {}).maquinas || {})[pc.maquina] || {};
      setEstado({ pausado: m.pausado === true, motivo: txt(m.pausadoMotivo), em: txt(m.em) });
    }, () => setEstado(null));
  }, [pc?.maquina]);
  // o comando já foi: some o "enviando" quando o estado muda
  useEffect(() => {
    if (enviando && estado && estado.pausado === (enviando === 'pausar')) setEnviando('');
  }, [estado?.pausado]);
  if (!conta || !pc) return null;

  async function mandar(acao: 'pausar' | 'retomar') {
    if (!conta || !pc) return;
    setEnviando(acao);
    setFalha('');
    try {
      await addDoc(collection(bancoDoEntregas(), 'robosComandos'), {
        maquina: pc.maquina, robo: 'alterdata', acao, tarefa: '', por: conta.uid, porNome: (conta.email.split('@')[0] || 'nads').slice(0, 80),
        em: new Date().toISOString(), status: 'pendente', expiraEm: Timestamp.fromMillis(Date.now() + 5 * 60 * 1000),
      });
      setTimeout(() => setEnviando(''), 20000);
    } catch (e) {
      setEnviando('');
      setFalha((e as Error).message.includes('permission') ? 'O banco ainda não aceita: falta publicar a regra.' : (e as Error).message);
    }
  }

  const pausado = !!estado?.pausado;
  const estilo: React.CSSProperties = flutuante
    ? { position: 'fixed', left: 12, bottom: 12, zIndex: 900, display: 'flex', gap: 8, alignItems: 'center', background: 'var(--superficie, #fff)', border: '1px solid var(--borda, #ddd)', borderRadius: 999, padding: '4px 10px', boxShadow: '0 2px 8px rgba(0,0,0,.12)', fontSize: 13 }
    : { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '8px 0' };
  return (
    <div style={estilo} role="group" aria-label="Robô do PC">
      <span title={estado?.motivo || ''}>{pausado ? '⏸ ' + (estado?.motivo || 'Robô pausado') : 'Robô do PC'}</span>
      {pausado
        ? <button type="button" className="cr-botao" disabled={!!enviando} onClick={() => { void mandar('retomar'); }}>{enviando === 'retomar' ? 'Mandando…' : '▶ Play'}</button>
        : <button type="button" className="cr-botao" disabled={!!enviando} onClick={() => { void mandar('pausar'); }}>{enviando === 'pausar' ? 'Pausando…' : '⏸ Pausar o robô'}</button>}
      {falha && <span className="cr-erro-linha" role="alert">{falha}</span>}
    </div>
  );
}
