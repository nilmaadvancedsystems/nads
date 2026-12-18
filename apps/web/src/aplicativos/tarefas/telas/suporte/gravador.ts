// O que a conversa do WhatsApp usa do navegador (08/12/2026): salvar um link como arquivo e gravar o áudio do microfone. O
// áudio sai em m4a (AAC), que o WhatsApp toca em qualquer celular; navegador que não grava assim fica sem o botão.
import { useEffect, useRef, useState } from 'react';

export function salvarLink(url: string, nome: string): void {
  const a = document.createElement('a');
  a.href = url; a.download = nome; a.rel = 'noopener';
  a.click();
}

/** o toque curto da mensagem nova; o navegador só deixa depois do primeiro clique na página */
export function tocarAviso(): void {
  const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
  o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(1175, t + 0.11);
  g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  o.connect(g).connect(c.destination);
  o.onended = () => { void c.close(); };
  o.start(t); o.stop(t + 0.36);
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
