// O áudio da conversa, como no WhatsApp (08/12/2026): tocar, a bolinha azul que anda, o tempo e a velocidade. O arquivo só é
// buscado quando a pessoa manda tocar. 21/12/2026 ("esse modelo de áudio tá feio"): sem o círculo colorido grande; o tocar
// redondo e verde, a barra fina que enche de verde e, embaixo, o tempo e um ícone pequeno (microfone ou fone).
import { useRef, useState, type CSSProperties } from 'react';
import { IconeDoZap } from './IconeDoZap';
import type { ArquivoNaTela, VmDosClientes } from './useClientesNoWhatsapp';

const tempo = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

export function AudioDoZap({ a, vm }: { a: ArquivoNaTela; vm: VmDosClientes }) {
  const som = useRef<HTMLAudioElement>(null), quer = useRef(false);
  const [tocando, setTocando] = useState(false), [agora, setAgora] = useState(0), [total, setTotal] = useState(a.segundos || 0), [veloz, setVeloz] = useState(1);
  // o link vale meia hora: venceu, busca outro e toca quando chegar
  const buscar = () => { quer.current = true; vm.ver(a); };
  const tocar = () => {
    const s = som.current;
    if (!a.url || !s) { buscar(); return; }
    if (s.paused) s.play().catch(buscar); else s.pause();
  };
  const trocar = () => { const v = veloz === 1 ? 1.5 : veloz === 1.5 ? 2 : 1; setVeloz(v); if (som.current) som.current.playbackRate = v; };
  return (
    <span className="zap-audio" style={{ '--progresso': (Math.min(agora, total || 1) / (total || 1)) * 100 + '%' } as CSSProperties}>
      <button type="button" className="zap-audio-tocar" disabled={a.buscando} title={tocando ? 'Pausar' : 'Tocar'} aria-label={tocando ? 'Pausar' : 'Tocar o áudio'} onClick={tocar}><IconeDoZap nome={a.buscando ? 'relogio' : tocando ? 'pausar' : 'tocar'} cheio={!a.buscando} /></button>
      <span className="zap-audio-meio">
        <input type="range" min={0} max={total || 1} step="any" value={Math.min(agora, total || 1)} aria-label="Posição do áudio" onChange={e => { const v = Number(e.target.value); setAgora(v); if (som.current && a.url) som.current.currentTime = v; }} />
        <small className="zap-audio-info">
          <IconeDoZap nome={a.voz ? 'microfone' : 'fone'} />{tempo(tocando || agora ? agora : total)}
          {(tocando || veloz !== 1) && <button type="button" className="zap-audio-veloz" title="Velocidade" aria-label={'Velocidade ' + veloz} onClick={trocar}>{String(veloz).replace('.', ',')}×</button>}
        </small>
      </span>
      <audio ref={som} src={a.url} preload="auto"
        onCanPlay={e => { if (quer.current) { quer.current = false; e.currentTarget.play().catch(() => { /* a pessoa clica de novo */ }); } }}
        onLoadedMetadata={e => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setTotal(d); }}
        onPlay={e => { e.currentTarget.playbackRate = veloz; for (const o of document.querySelectorAll<HTMLAudioElement>('.zap audio')) if (o !== e.currentTarget) o.pause(); setTocando(true); }}
        onPause={() => setTocando(false)} onEnded={() => { setTocando(false); setAgora(0); }} onTimeUpdate={e => setAgora(e.currentTarget.currentTime)} />
    </span>
  );
}
