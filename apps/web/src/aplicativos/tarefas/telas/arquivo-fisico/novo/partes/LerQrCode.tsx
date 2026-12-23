// A câmera que lê os QR do arquivo em sequência (23/12/2026: uma pilha de envelopes sem reabrir o nads a cada um): o código
// abre a caixa ou o envelope por cima, sem recarregar; ao fechar, volta a ler. `pausada`: há uma janela por cima.
// Na conferência da fileira (`continuo`) nada abre: cada caixa lida só é anotada, e a câmera segue para a próxima.
import { BotaoFechar, useJanela } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useLeitorDeCodigo } from '../../../../../../comum/leitorDeCodigo';
import type { ArquivoNovo } from '../useArquivoNovo';
import { LEITURA_FALHOU } from '../useConferencia';
import '../conferencia.css';

const FORMATOS = ['qr_code'];
/** o código lido continua na frente da câmera: só vale de novo depois deste tempo fora do quadro */
const ESPERA_DO_MESMO = 3000;

export function LerQrCode({ vm, pausada, aoLer = vm.abrirPeloQr, aoFechar = vm.fecharLeitor, continuo = false }: {
  vm: ArquivoNovo;
  pausada: boolean;
  /** o que fazer com o código, no lugar de abrir; false quando não serve */
  aoLer?: (texto: string) => boolean;
  aoFechar?: () => void;
  /** uma caixa atrás da outra: o que a última leitura disse fica na tela, e o mesmo código em seguida não conta */
  continuo?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const janela = useRef<HTMLDivElement>(null);
  /** os códigos já lidos e quando cada um esteve no quadro; fora do `continuo`, só o último */
  const vistos = useRef(new Map<string, number>());
  const [status, setStatus] = useState('');
  useJanela(janela, aoFechar);
  // o tempo com a janela por cima não conta
  useEffect(() => { if (!pausada) for (const c of vistos.current.keys()) vistos.current.set(c, Date.now()); }, [pausada]);

  const camera = useLeitorDeCodigo(video, {
    ligado: true, ativo: !pausada, formatos: FORMATOS,
    achou(codigos) {
      const agora = Date.now();
      const novos = codigos.filter(c => {
        const visto = vistos.current.get(c);
        if (visto === undefined || agora - visto >= ESPERA_DO_MESMO) return true;
        vistos.current.set(c, agora);
        return false;
      });
      if (!novos.length) { if (!continuo) setStatus('Esse já foi lido. Aponte para o próximo.'); return; }
      // com várias etiquetas no quadro, uma por vez: a seguinte entra na próxima olhada da câmera
      const lido = continuo ? (aoLer(novos[0]) ? novos[0] : undefined) : novos.find(c => aoLer(c));
      if (continuo) vistos.current.set(novos[0], agora);
      setStatus(lido ? '' : 'Esse QR code não é do arquivo físico.');
      if (!lido) return;
      if (!continuo) vistos.current = new Map([[lido, agora]]);
      try { navigator.vibrate?.(80); } catch { /* sem vibrar */ }
    },
  });

  const conferencia = continuo ? vm.conferencia : null;
  const leituraFalhou = !!vm.erro && !!conferencia?.ultimaSemCaixa;
  const tentarDeNovo = <button type="button" className="btn btn-primary" disabled={vm.lendo} onClick={vm.reler}>Tentar de novo</button>;
  const dica = !camera.aberta ? 'Abrindo a câmera…' : continuo ? 'Aponte para o QR code da caixa.' : 'Aponte para o QR code do envelope, da caixa ou da fileira.';
  return (
    <div className="modal-overlay">
      <div ref={janela} className="modal registro-novo" role="dialog" aria-modal="true" aria-label="Ler QR code">
        <header className="registro-topo afn-leitor-topo"><strong>Ler QR code</strong><BotaoFechar onClick={aoFechar} /></header>
        <div className="registro-corpo afn-leitor">
          <video ref={video} className="ent-leitor" playsInline muted />
          {camera.erro ? <p className="afn-perigo" role="alert">Não consegui abrir a câmera. Confira a permissão dela no navegador.</p>
            : conferencia ? (
              <>
                <p className={conferencia.ultima ? 'afn-leitor-dito' : 'hint'} role="status">{leituraFalhou ? LEITURA_FALHOU : conferencia.ultima || dica}</p>
                {leituraFalhou && tentarDeNovo}
                <p className="hint">{conferencia.resultado.frases[0]}</p>
              </>
            ) : vm.caixaNaoAchada ? (
              <>
                <p role="alert">{vm.erro ? LEITURA_FALHOU : 'A caixa desta etiqueta não está na lista. Ela pode ter sido excluída.'}</p>
                {vm.erro && tentarDeNovo}
                <button type="button" className="btn btn-outline" onClick={vm.hoje.fechar}>Ler outro</button>
              </>
            ) : <p className="hint" role="status">{status || dica}</p>}
          {(continuo || camera.lanterna !== null || camera.podeTrocar) && (
            <div className="afn-acoes">
              {camera.lanterna !== null && <button type="button" className="btn btn-outline" aria-pressed={camera.lanterna} onClick={camera.alternarLanterna}>{camera.lanterna ? 'Apagar a lanterna' : 'Lanterna'}</button>}
              {camera.podeTrocar && <button type="button" className="btn btn-outline" onClick={camera.trocar}>Trocar câmera</button>}
              {continuo && <button type="button" className="btn btn-outline" onClick={aoFechar}>Voltar para a lista</button>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
