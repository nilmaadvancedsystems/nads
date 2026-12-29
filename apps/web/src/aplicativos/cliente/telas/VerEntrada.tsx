// Só para olhar o movimento da entrada, quantas vezes quiser, sem entrar na área (29/12/2026; o dono: "eu queria ver a
// animacao de certo sem ter q ficar relogando direto"). Só na versão de exemplo: o site de verdade não leva.
import { useEffect, useRef, useState } from 'react';
import { CampoDaSenha, MolduraDaEntrada } from '../partes/MolduraDaEntrada';
import { mostrarQueEntrou, mostrarQueErrou, type FaseDaSenha } from '../partes/movimento';

const AVISO = 'E-mail ou senha não conferem.';

export function VerEntrada() {
  const [senha, setSenha] = useState('padaria26');
  const [vendo, setVendo] = useState(false);
  const [fase, setFase] = useState<FaseDaSenha>('parada');
  const [erro, setErro] = useState('');
  const [lento, setLento] = useState(false);
  const [repetir, setRepetir] = useState<'' | 'certo' | 'errado'>('');
  const andando = useRef(false);
  // devagar: um quarto da velocidade, no relógio da animação e no da espera
  useEffect(() => {
    if (!lento) return;
    const st = window.setTimeout;
    window.setTimeout = ((f: () => void, ms?: number) => st(f, (ms ?? 0) * 4)) as typeof window.setTimeout;
    let quadro = 0;
    const frear = () => { document.getAnimations().forEach(a => { if (a.playbackRate === 1) a.playbackRate = .25; }); quadro = requestAnimationFrame(frear); };
    frear();
    return () => { window.setTimeout = st; cancelAnimationFrame(quadro); };
  }, [lento]);

  async function tocar(como: 'certo' | 'errado') {
    if (andando.current) return;
    andando.current = true;
    setErro(''); setFase('conferindo');
    const desde = Date.now();
    await new Promise(r => setTimeout(r, 1100));
    if (como === 'certo') await mostrarQueEntrou(desde, setFase);
    else await mostrarQueErrou(desde, f => { setFase(f); setErro(AVISO); });
    if (como === 'certo') await new Promise(r => setTimeout(r, 700));
    setFase('parada');
    await new Promise(r => setTimeout(r, 900));
    andando.current = false;
  }
  const vez = useRef(tocar);
  useEffect(() => { vez.current = tocar; });
  useEffect(() => {
    if (!repetir) return;
    const t = setInterval(() => void vez.current(repetir), 200);
    return () => clearInterval(t);
  }, [repetir]);

  return (
    <MolduraDaEntrada titulo="Ver" destaque="a animação" apoio="Página só de teste: nada entra em lugar nenhum.">
      <div style={{ display: 'grid', gap: 16 }}>
        <CampoDaSenha rotulo="Senha" valor={senha} mudar={v => { setSenha(v); setErro(''); }} vendo={vendo} mudarVendo={setVendo} fase={fase} erro={erro} />
        <button type="button" className={'porta-bt' + (fase === 'entrou' ? ' pronto' : '')} disabled={fase !== 'parada'} onClick={() => void tocar('certo')}>{fase === 'entrou' ? 'Pronto' : fase === 'conferindo' ? 'Entrando…' : 'Senha certa'}</button>
        <button type="button" className="porta-bt calmo" disabled={fase !== 'parada'} onClick={() => void tocar('errado')}>Senha errada</button>
        <label className="porta-continuar"><input type="checkbox" checked={repetir === 'certo'} onChange={e => setRepetir(e.target.checked ? 'certo' : '')} /><span>Repetir a certa sem parar</span></label>
        <label className="porta-continuar"><input type="checkbox" checked={repetir === 'errado'} onChange={e => setRepetir(e.target.checked ? 'errado' : '')} /><span>Repetir a errada sem parar</span></label>
        <label className="porta-continuar"><input type="checkbox" checked={lento} onChange={e => setLento(e.target.checked)} /><span>Devagar</span></label>
      </div>
    </MolduraDaEntrada>
  );
}
