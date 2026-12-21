// O áudio da conversa, como no WhatsApp (08/12/2026): tocar, a bolinha azul que anda, o tempo e a velocidade. O arquivo só é
// buscado quando a pessoa manda tocar. 21/12/2026 (o dono mandou os prints do WhatsApp): o tocar sem fundo, a bolinha azul na
// onda de barrinhas (as tocadas mudam de cor) e a foto de quem mandou com o microfone no canto: à direita no recebido, à
// esquerda no enviado. Do play até a pausa no meio, a velocidade fica no lugar da foto. O tempo fica na linha da hora da bolha.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { IconeDoZap } from './IconeDoZap';
import type { ArquivoNaTela, VmDosClientes } from './useClientesNoWhatsapp';

const tempo = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
// 21/12/2026 ("ficou meio feio em comparação com o do WhatsApp"): mais barras, finas e com espaço, e a onda feita mais suave
const BARRAS = 42;

/** as alturas das barrinhas (0,12 a 1): a onda que veio do WhatsApp, ou uma feita a partir do id (a mesma sempre) */
export function ondaDoAudio(id: string, onda?: readonly number[]): number[] {
  if (onda && onda.length) {
    const max = Math.max(1, ...onda);
    return Array.from({ length: BARRAS }, (_, i) => {
      const de = Math.floor((i * onda.length) / BARRAS), ate = Math.max(de + 1, Math.floor(((i + 1) * onda.length) / BARRAS));
      return Math.max(0.12, Math.max(...onda.slice(de, ate)) / max);
    });
  }
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const sorte = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h >>>= 0) % 1000) / 1000; };
  // uma fala: sobe e desce aos poucos, mais baixa nas pontas
  let antes = 0.35;
  return Array.from({ length: BARRAS }, (_, i) => {
    antes = antes * 0.55 + sorte() * 0.5;
    const ponta = Math.min(1, (Math.min(i, BARRAS - 1 - i) + 1) / 4);
    return Math.max(0.14, Math.min(1, antes * (0.55 + 0.45 * ponta)));
  });
}

export function AudioDoZap({ a, vm, minha, autor }: { a: ArquivoNaTela; vm: VmDosClientes; minha?: boolean; autor?: { foto: string; inicial: string } }) {
  const som = useRef<HTMLAudioElement>(null), quer = useRef(false);
  const [tocando, setTocando] = useState(false), [agora, setAgora] = useState(0), [total, setTotal] = useState(a.segundos || 0), [veloz, setVeloz] = useState(1);
  const barras = useMemo(() => ondaDoAudio(a.id, a.onda), [a.id, a.onda]);
  // 21/12/2026 ("tá meio travado"): tocando, a posição anda a cada quadro da tela; o timeupdate do navegador só chega umas 4
  // vezes por segundo, e a bolinha andava aos pulos
  useEffect(() => {
    if (!tocando) return;
    let quadro = 0;
    const andar = () => { const s = som.current; if (s) setAgora(s.currentTime); quadro = requestAnimationFrame(andar); };
    quadro = requestAnimationFrame(andar);
    return () => cancelAnimationFrame(quadro);
  }, [tocando]);
  // o link vale meia hora: venceu, busca outro e toca quando chegar
  const buscar = () => { quer.current = true; vm.ver(a); };
  const tocar = () => {
    const s = som.current;
    if (!a.url || !s) { buscar(); return; }
    if (s.paused) s.play().catch(buscar); else s.pause();
  };
  const trocar = () => { const v = veloz === 1 ? 1.5 : veloz === 1.5 ? 2 : 1; setVeloz(v); if (som.current) som.current.playbackRate = v; };
  const parte = Math.min(agora, total || 1) / (total || 1), tocadas = Math.round(parte * BARRAS);
  const lado = tocando || agora > 0
    ? <button type="button" className="zap-audio-lado zap-audio-veloz" title="Velocidade" aria-label={'Velocidade ' + veloz} onClick={trocar}>{String(veloz).replace('.', ',')}×</button>
    : a.voz
      ? <span className="zap-audio-lado zap-audio-foto" aria-hidden="true">{autor?.foto ? <img src={autor.foto} alt="" /> : <b>{autor?.inicial || '?'}</b>}<IconeDoZap nome="microfone" /></span>
      : <span className="zap-audio-lado zap-audio-fone" aria-hidden="true"><IconeDoZap nome="fone" /></span>;
  return (
    <span className={'zap-audio' + (minha ? ' minha' : '')} style={{ '--progresso': parte * 100 + '%' } as CSSProperties}>
      {lado}
      <button type="button" className="zap-audio-tocar" disabled={a.buscando} title={tocando ? 'Pausar' : 'Tocar'} aria-label={tocando ? 'Pausar' : 'Tocar o áudio'} onClick={tocar}><IconeDoZap nome={a.buscando ? 'relogio' : tocando ? 'pausar' : 'tocar'} cheio={!a.buscando} /></button>
      <span className="zap-audio-onda">
        <span className="zap-audio-barras" aria-hidden="true">{barras.map((b, i) => <i key={i} className={i < tocadas ? 'tocada' : undefined} style={{ height: Math.round(b * 100) + '%' }} />)}</span>
        <i className="zap-audio-bolinha" aria-hidden="true" />
        <input type="range" min={0} max={total || 1} step="any" value={Math.min(agora, total || 1)} aria-label="Posição do áudio" onChange={e => { const v = Number(e.target.value); setAgora(v); if (som.current && a.url) som.current.currentTime = v; }} />
      </span>
      <small className="zap-audio-tempo">{tempo(tocando || agora ? agora : total)}</small>
      <audio ref={som} src={a.url} preload="auto"
        onCanPlay={e => { if (quer.current) { quer.current = false; e.currentTarget.play().catch(() => { /* a pessoa clica de novo */ }); } }}
        onLoadedMetadata={e => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setTotal(d); }}
        onPlay={e => { e.currentTarget.playbackRate = veloz; for (const o of document.querySelectorAll<HTMLAudioElement>('.zap audio')) if (o !== e.currentTarget) o.pause(); setTocando(true); }}
        onPause={() => setTocando(false)} onEnded={() => { setTocando(false); setAgora(0); }} onTimeUpdate={e => setAgora(e.currentTarget.currentTime)} />
    </span>
  );
}
