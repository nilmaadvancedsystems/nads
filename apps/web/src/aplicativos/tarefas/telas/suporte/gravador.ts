// O que a conversa do WhatsApp usa do navegador (08/12/2026): salvar um link como arquivo e gravar o áudio do microfone. O
// áudio sai em m4a (AAC), que o WhatsApp toca em qualquer celular; navegador que não grava assim fica sem o botão.
import { useEffect, useRef, useState } from 'react';

export function salvarLink(url: string, nome: string): void {
  const a = document.createElement('a');
  a.href = url; a.download = nome; a.rel = 'noopener';
  a.click();
}

/**
 * O toque da mensagem nova; o navegador só deixa depois do primeiro clique na página. 21/12/2026 ("quero o som da notificação
 * como no WhatsApp"): dois "plins" curtos e redondos, subindo, como o do WhatsApp (feito aqui, não o arquivo de som deles).
 */
export function tocarAviso(tipo: 'zap' | 'coruja' = 'zap'): void {
  if (tipo === 'coruja') { tocarCoruja(); return; }
  const c = new AudioContext(), t = c.currentTime;
  const filtro = c.createBiquadFilter();
  filtro.type = 'lowpass'; filtro.frequency.value = 3200;
  filtro.connect(c.destination);
  const plin = (freq: number, em: number, volume: number) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 0.94, t + em);
    o.frequency.exponentialRampToValueAtTime(freq, t + em + 0.025);
    g.gain.setValueAtTime(0.0001, t + em);
    g.gain.exponentialRampToValueAtTime(volume, t + em + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + em + 0.16);
    o.connect(g).connect(filtro);
    o.start(t + em); o.stop(t + em + 0.18);
    return o;
  };
  plin(1046.5, 0, 0.16);
  plin(1568, 0.085, 0.13).onended = () => { void c.close(); };
}

/**
 * 21/12/2026 ("coloca o barulho de uma coruja como opção"): o "hu-huuu" da coruja, grave e redondo; o primeiro curto e o
 * segundo comprido, caindo um pouco no fim, com um tremido leve (feito aqui, sem arquivo de som)
 */
function tocarCoruja(): void {
  const c = new AudioContext(), t = c.currentTime;
  const filtro = c.createBiquadFilter();
  filtro.type = 'lowpass'; filtro.frequency.value = 1100;
  filtro.connect(c.destination);
  const hu = (em: number, dura: number, de: number, ate: number, volume: number) => {
    const o = c.createOscillator(), g = c.createGain(), tremido = c.createOscillator(), forca = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(de, t + em);
    o.frequency.linearRampToValueAtTime(de * 1.04, t + em + dura * 0.3);
    o.frequency.exponentialRampToValueAtTime(ate, t + em + dura);
    tremido.frequency.value = 7; forca.gain.value = 5;
    tremido.connect(forca).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t + em);
    g.gain.exponentialRampToValueAtTime(volume, t + em + 0.06);
    g.gain.setValueAtTime(volume, t + em + dura * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + em + dura);
    o.connect(g).connect(filtro);
    o.start(t + em); tremido.start(t + em);
    o.stop(t + em + dura + 0.02); tremido.stop(t + em + dura + 0.02);
    return o;
  };
  hu(0, 0.22, 420, 400, 0.22);
  hu(0.32, 0.6, 430, 360, 0.24).onended = () => { void c.close(); };
}

/** a conversa exportada, num arquivo de texto */
export function salvarTexto(texto: string, nome: string): void {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
  salvarLink(url, nome);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const TIPO = 'audio/mp4;codecs=mp4a.40.2';
const podeGravar = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices && MediaRecorder.isTypeSupported(TIPO);

export function useGravador(pronto: (f: File) => void, aoErrar: (motivo: string) => void) {
  const gravador = useRef<MediaRecorder | null>(null);
  const vale = useRef(false);
  // 18/12/2026: vivo = a conversa ainda está aberta; iniciando = o pedido de permissão do microfone está em andamento
  const vivo = useRef(true), iniciando = useRef(false);
  const [segundos, setSegundos] = useState<number | null>(null);
  const gravando = segundos !== null;
  useEffect(() => {
    if (!gravando) return;
    const t = setInterval(() => setSegundos(s => (s === null ? null : s + 1)), 1000);
    return () => clearInterval(t);
  }, [gravando]);
  // saiu da conversa no meio: solta o microfone sem mandar
  useEffect(() => {
    vivo.current = true;
    return () => { vivo.current = false; vale.current = false; if (gravador.current?.state === 'recording') gravador.current.stop(); };
  }, []);

  async function comecar() {
    // clique duplo durante o pedido de permissão: o segundo não cria outro gravador
    if (iniciando.current || gravador.current?.state === 'recording') return;
    iniciando.current = true;
    let som: MediaStream | null = null;
    try {
      som = await navigator.mediaDevices.getUserMedia({ audio: true });
      // a conversa fechou enquanto o navegador perguntava: solta o microfone sem gravar
      if (!vivo.current) { for (const t of som.getTracks()) t.stop(); return; }
      const fluxo = som;
      const g = new MediaRecorder(fluxo, { mimeType: TIPO });
      const partes: Blob[] = [];
      g.ondataavailable = e => { if (e.data.size) partes.push(e.data); };
      g.onstop = () => {
        for (const t of fluxo.getTracks()) t.stop();
        setSegundos(null);
        if (vale.current && partes.length) pronto(new File(partes, 'audio.m4a', { type: 'audio/mp4' }));
      };
      gravador.current = g;
      vale.current = true;
      g.start();
      setSegundos(0);
    } catch {
      for (const t of som?.getTracks() || []) t.stop();
      aoErrar('O navegador não liberou o microfone.');
    } finally { iniciando.current = false; }
  }
  const parar = (mandar: boolean) => { vale.current = mandar; if (gravador.current?.state === 'recording') gravador.current.stop(); };
  return {
    pode: podeGravar(), gravando, tempo: gravando ? Math.floor(segundos / 60) + ':' + String(segundos % 60).padStart(2, '0') : '',
    comecar: () => { void comecar(); }, mandar: () => parar(true), cancelar: () => parar(false),
  };
}
