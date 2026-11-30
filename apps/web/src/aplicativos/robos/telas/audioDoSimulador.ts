// O áudio do simulador (30/11/2026, o dono: "como testo a transcricao de audio?" → "coloca um botao"): o que o microfone
// grava (WebM, no Chrome) ou o arquivo que a pessoa escolhe (o .ogg/.opus do WhatsApp, .mp3, .m4a, .wav) vira WAV mono de
// 16 kHz, que o Gemini lê; até robos.AUDIO_DO_SIMULADOR_MAX_S. Só o navegador (AudioContext): a regra do WAV é do core.
import { robos as r } from '@nads/core';

/** O áudio (Blob ou File) em WAV mono 16 kHz: { bytes, segundos }. Erro se passar do tempo ou não der para ler. */
export async function paraWav(audio: Blob): Promise<{ bytes: Uint8Array; segundos: number }> {
  const Contexto = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Contexto();
  let lido: AudioBuffer;
  try {
    lido = await ctx.decodeAudioData(await audio.arrayBuffer());
  } catch {
    throw new Error('Não consegui ler este áudio (tente .ogg, .opus, .mp3, .m4a ou .wav).');
  } finally {
    void ctx.close();
  }
  if (lido.duration > r.AUDIO_DO_SIMULADOR_MAX_S) throw new Error('O áudio passa de ' + r.AUDIO_DO_SIMULADOR_MAX_S + ' segundos.');
  const taxa = r.TAXA_DO_AUDIO_DO_SIMULADOR;
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(lido.duration * taxa)), taxa);
  const fonte = offline.createBufferSource();
  fonte.buffer = lido;
  fonte.connect(offline.destination);
  fonte.start();
  const mono = await offline.startRendering();
  return { bytes: r.wavMono16(mono.getChannelData(0), taxa), segundos: Math.round(lido.duration) };
}

/** O gravador do microfone: começar() pede a permissão; parar() devolve o que gravou (para sozinho no tempo máximo). */
export function criarGravador(aoParar: (audio: Blob) => void, aoErrar: (m: string) => void) {
  let gravador: MediaRecorder | null = null;
  let relogio: ReturnType<typeof setTimeout> | null = null;
  return {
    async comecar() {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Este navegador não grava áudio.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => { throw new Error('O navegador não deixou usar o microfone.'); });
      const pedacos: Blob[] = [];
      gravador = new MediaRecorder(stream);
      gravador.ondataavailable = e => { if (e.data.size) pedacos.push(e.data); };
      gravador.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        if (relogio) clearTimeout(relogio);
        const blob = new Blob(pedacos, { type: gravador?.mimeType || 'audio/webm' });
        gravador = null;
        if (blob.size) aoParar(blob); else aoErrar('Não gravou nada.');
      };
      gravador.start();
      relogio = setTimeout(() => gravador?.stop(), r.AUDIO_DO_SIMULADOR_MAX_S * 1000);
    },
    parar() { if (gravador && gravador.state !== 'inactive') gravador.stop(); },
    cancelar() { if (gravador) { gravador.onstop = null; gravador.stream.getTracks().forEach(t => t.stop()); gravador.stop(); gravador = null; } if (relogio) clearTimeout(relogio); },
  };
}
