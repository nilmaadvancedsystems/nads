// A câmera que lê código de barras sem parar (07/12/2026, o "Bipar notas" do LCDPR): abre a câmera de trás, procura o
// código a cada 1/3 de segundo e entrega o texto; parada (ativo = false), continua aberta para a próxima ler na hora. É o
// BarcodeDetector do Chrome no Android, como o "Ler guia" das Entregas (que tem o dele, preso à rota).
import { useEffect, useRef, useState, type RefObject } from 'react';

interface Detector { detect(fonte: unknown): Promise<{ rawValue: string }[]> }
type ConstrutorDoDetector = new (o: { formats: string[] }) => Detector;
const CHAVE_CAMERA = 'nilma_camera_notas';

/** Este navegador lê código de barras pela câmera? */
export const leCodigoPelaCamera = () => typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;

/** achou: recebe os códigos do quadro. */
export function useLeitorDeCodigo(video: RefObject<HTMLVideoElement | null>, { ligado, ativo, formatos, achou }: { ligado: boolean; ativo: boolean; formatos: readonly string[]; achou: (codigos: string[]) => void }) {
  const [erro, setErro] = useState('');
  const [aberta, setAberta] = useState(false);
  const [lanterna, setLanterna] = useState<boolean | null>(null);
  const [cameras, setCameras] = useState<string[]>([]);
  const [escolhida, setEscolhida] = useState(() => { try { return localStorage.getItem(CHAVE_CAMERA) || ''; } catch { return ''; } });
  const trilha = useRef<MediaStreamTrack | null>(null);
  const agora = useRef({ ativo, achou });
  useEffect(() => { agora.current = { ativo, achou }; });
  const lista = formatos.join();

  useEffect(() => {
    const Construtor = (window as unknown as { BarcodeDetector?: ConstrutorDoDetector }).BarcodeDetector;
    if (!ligado || !Construtor) return;
    let fechado = false, ocupado = false, relogio = 0;
    let fluxo: MediaStream | null = null;
    const el = video.current;
    const pedir = (id: string) => navigator.mediaDevices.getUserMedia({ video: {
      width: { ideal: 1920 }, height: { ideal: 1080 }, ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } }),
      advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
    } });
    (escolhida ? pedir(escolhida).catch(() => pedir('')) : pedir('')).then(async f => {
      if (fechado) { f.getTracks().forEach(t => t.stop()); return; }
      fluxo = f;
      if (el) { el.srcObject = f; void el.play().catch(() => undefined); }
      trilha.current = f.getVideoTracks()[0] || null;
      const pode = (trilha.current?.getCapabilities?.() || {}) as { torch?: boolean };
      setLanterna(pode.torch ? false : null);
      setErro('');
      setAberta(true);
      const leitor = new Construtor({ formats: lista.split(',') });
      relogio = window.setInterval(() => {
        if (!el || el.readyState < 2 || ocupado || !agora.current.ativo) return;
        ocupado = true;
        leitor.detect(el).then(a => { if (a.length && !fechado && agora.current.ativo) agora.current.achou(a.map(x => x.rawValue)); }, () => undefined).finally(() => { ocupado = false; });
      }, 330);
      // com várias câmeras atrás, a grande-angular não foca de perto: dá para trocar
      const todas = (await navigator.mediaDevices.enumerateDevices?.().catch(() => [])) || [];
      if (!fechado) setCameras(todas.filter(d => d.kind === 'videoinput' && d.deviceId).map(d => d.deviceId));
    }).catch(() => { if (!fechado) setErro('Não consegui abrir a câmera. Confira a permissão do navegador ou digite o número.'); });
    return () => { fechado = true; clearInterval(relogio); fluxo?.getTracks().forEach(t => t.stop()); trilha.current = null; };
  }, [video, ligado, escolhida, lista]);

  return {
    erro, aberta, lanterna,
    alternarLanterna() {
      const acesa = !lanterna;
      trilha.current?.applyConstraints({ advanced: [{ torch: acesa } as MediaTrackConstraintSet] }).then(() => setLanterna(acesa), () => setLanterna(false));
    },
    podeTrocar: cameras.length > 1,
    trocar() {
      const emUso = trilha.current?.getSettings?.().deviceId || escolhida;
      const proxima = cameras[(cameras.indexOf(emUso) + 1) % cameras.length];
      try { localStorage.setItem(CHAVE_CAMERA, proxima); } catch { /* vale só agora */ }
      setEscolhida(proxima);
    },
  };
}
