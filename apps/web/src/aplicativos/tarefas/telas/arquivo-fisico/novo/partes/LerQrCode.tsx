// A câmera que lê os QR do arquivo em sequência (23/12/2026: uma pilha de envelopes sem reabrir o nads a cada um): o código
// abre a caixa ou o envelope por cima, sem recarregar; ao fechar, volta a ler. `pausada`: há uma janela por cima.
import { BotaoFechar, useJanela } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useLeitorDeCodigo } from '../../../../../../comum/leitorDeCodigo';
import type { ArquivoNovo } from '../useArquivoNovo';
import '../conferencia.css';

const FORMATOS = ['qr_code'];
/** o código lido continua na frente da câmera quando a janela fecha: só vale de novo depois deste tempo fora do quadro */
const ESPERA_DO_MESMO = 3000;

export function LerQrCode({ vm, pausada }: { vm: ArquivoNovo; pausada: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const janela = useRef<HTMLDivElement>(null);
  const ultimo = useRef({ texto: '', visto: 0 });
  const [status, setStatus] = useState('');
  useJanela(janela, vm.fecharLeitor);
  // o tempo com a janela por cima não conta
  useEffect(() => { if (!pausada) ultimo.current.visto = Date.now(); }, [pausada]);

  const camera = useLeitorDeCodigo(video, {
    ligado: true, ativo: !pausada, formatos: FORMATOS,
    achou(codigos) {
      const agora = Date.now();
      const u = ultimo.current;
      const repetido = codigos.includes(u.texto) && agora - u.visto < ESPERA_DO_MESMO;
      if (repetido) u.visto = agora;
      const novos = repetido ? codigos.filter(c => c !== u.texto) : codigos;
      if (!novos.length) { setStatus('Esse já foi lido. Aponte para o próximo.'); return; }
      const lido = novos.find(c => vm.abrirPeloQr(c));
      if (!lido) { setStatus('Esse QR code não é do arquivo físico.'); return; }
      ultimo.current = { texto: lido, visto: agora };
      setStatus('');
      try { navigator.vibrate?.(80); } catch { /* sem vibrar */ }
    },
  });

  return (
    <div className="modal-overlay">
      <div ref={janela} className="modal registro-novo" role="dialog" aria-modal="true" aria-label="Ler QR code">
        <header className="registro-topo afn-leitor-topo"><strong>Ler QR code</strong><BotaoFechar onClick={vm.fecharLeitor} /></header>
        <div className="registro-corpo afn-leitor">
          <video ref={video} className="ent-leitor" playsInline muted />
          {camera.erro ? <p className="afn-perigo" role="alert">Não consegui abrir a câmera. Confira a permissão dela no navegador.</p>
            : vm.caixaNaoAchada ? (
              <>
                <p role="alert">A caixa desta etiqueta não está na lista. Ela pode ter sido excluída.</p>
                <button type="button" className="btn btn-outline" onClick={vm.hoje.fechar}>Ler outro</button>
              </>
            ) : <p className="hint" role="status">{status || (camera.aberta ? 'Aponte para o QR code do envelope, da caixa ou da fileira.' : 'Abrindo a câmera…')}</p>}
          {(camera.lanterna !== null || camera.podeTrocar) && (
            <div className="afn-acoes">
              {camera.lanterna !== null && <button type="button" className="btn btn-outline" aria-pressed={camera.lanterna} onClick={camera.alternarLanterna}>{camera.lanterna ? 'Apagar a lanterna' : 'Lanterna'}</button>}
              {camera.podeTrocar && <button type="button" className="btn btn-outline" onClick={camera.trocar}>Trocar câmera</button>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
