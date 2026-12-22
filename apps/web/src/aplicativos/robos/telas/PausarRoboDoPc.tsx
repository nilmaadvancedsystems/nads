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
/** o robô do PC bate o ponto a cada 5 min sem mudança (robo/batimento.js): passados 12 min, o sinal é velho */
export const SEM_SINAL_MS = 12 * 60 * 1000;
const RESPOSTA_MS = 20000;

/** 'Sem sinal desde …' quando o último ponto é velho; '' se está em dia (ou o robô nunca disse a hora). */
export function semSinalDesde(em: string, agora: number): string {
  const t = Date.parse(em);
  if (!Number.isFinite(t) || agora - t <= SEM_SINAL_MS) return '';
  const d = new Date(t), dois = (n: number) => String(n).padStart(2, '0');
  const dia = d.toDateString() === new Date(agora).toDateString() ? '' : dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + ' ';
  return 'Sem sinal desde ' + dia + dois(d.getHours()) + ':' + dois(d.getMinutes());
}

export function PausarRoboDoPc() {
  const conta = contaDoEntregas();
  const pc = conta ? roboDePcDoUsuario() : null;
  const [estado, setEstado] = useState<Estado | null>(null);
  const [enviando, setEnviando] = useState<'' | 'pausar' | 'retomar'>('');
  const [falha, setFalha] = useState('');
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => { const i = setInterval(() => setAgora(Date.now()), 60_000); return () => clearInterval(i); }, []);
  useEffect(() => {
    if (!pc) return;
    return onSnapshot(doc(bancoDoEntregas(), 'robo', 'alterdata'), s => {
      const m = ((s.data() || {}).maquinas || {})[pc.maquina] || {};
      setAgora(Date.now());
      setEstado({ pausado: m.pausado === true, motivo: txt(m.pausadoMotivo), em: txt(m.em) });
    }, () => setEstado(null));
  }, [pc?.maquina]);
  // o comando já foi: some o "enviando" quando o estado muda
  useEffect(() => {
    if (enviando && estado && estado.pausado === (enviando === 'pausar')) setEnviando('');
    setFalha(''); // o robô respondeu, mesmo que tarde
  }, [estado?.pausado]);
  // sem mudança de estado no prazo, o botão volta e diz por quê
  useEffect(() => {
    if (!enviando) return;
    const t = setTimeout(() => { setEnviando(''); setFalha('O robô não respondeu: confira se o PC está ligado.'); }, RESPOSTA_MS);
    return () => clearTimeout(t);
  }, [enviando]);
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
    } catch (e) {
      setEnviando('');
      setFalha((e as Error).message.includes('permission') ? 'O banco ainda não aceita: falta publicar a regra.' : (e as Error).message);
    }
  }

  const pausado = !!estado?.pausado;
  const acao = pausado ? 'retomar' : 'pausar';
  const quieto = semSinalDesde(estado?.em || '', agora);
  const rotulo = enviando === 'retomar' ? 'Enviando…' : enviando === 'pausar' ? 'Pausando…' : pausado ? 'Play' : 'Pausar';
  // o visual (10/12/2026, o Vitor: "tá zuado demais esse botão", melhorar no claro e no escuro): uma pílula de vidro com o ponto
  // do estado (verde rodando, âmbar pausado), o nome e o botão redondo; as cores vêm dos tokens do tema (nads.css, .robo-pc)
  return (
    <div className={'robo-pc' + (pausado || quieto ? ' robo-pc-pausado' : '')} role="group" aria-label="Robô do PC">
      <span className="robo-pc-ponto" aria-hidden="true" />
      <span className="robo-pc-texto" title={estado?.motivo || ''}>
        <span className="robo-pc-nome">Robô do PC</span>
        <span className="robo-pc-estado">{quieto || (pausado ? (estado?.motivo || 'Pausado') : 'Rodando')}</span>
      </span>
      <button type="button" className="robo-pc-botao" disabled={!!enviando} onClick={() => { void mandar(acao); }}
        aria-label={pausado ? 'Retomar o robô' : 'Pausar o robô'}>
        <svg className="robo-pc-icone" viewBox="0 0 12 12" aria-hidden="true">
          {pausado ? <path d="M3 1.8v8.4c0 .5.5.8.9.5l6.3-4.2a.6.6 0 0 0 0-1L3.9 1.3c-.4-.3-.9 0-.9.5z" />
            : <><rect x="2.2" y="1.6" width="2.6" height="8.8" rx=".8" /><rect x="7.2" y="1.6" width="2.6" height="8.8" rx=".8" /></>}
        </svg>{rotulo}
      </button>
      {falha && <span className="robo-pc-falha" role="alert">{falha}</span>}
    </div>
  );
}
