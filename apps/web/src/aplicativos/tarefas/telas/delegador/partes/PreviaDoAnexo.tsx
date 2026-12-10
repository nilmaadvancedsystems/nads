// O anexo da tarefa aberto só para ver (Vitor, 10/12/2026: "coloca quando clica em cima um preview, sem alteracao, apenas
// visualizacoes"): a planilha no mesmo visualizador do Drive e o PDF no leitor do navegador, com o Baixar.
import type { entregas } from '@nads/core';
import { BotaoFechar, Icone, useJanela } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { VisualizadorDePlanilha } from '../../drive/VisualizadorDePlanilha';

export type PreviaAberta = { nome: string; planilha: entregas.PlanilhaNoNavegador } | { nome: string; pdf: Uint8Array };
type Props = { previa: PreviaAberta; baixar: () => void; fechar: () => void };

function PreviaDoPdf({ nome, pdf, baixar, fechar }: { nome: string; pdf: Uint8Array; baixar: () => void; fechar: () => void }) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar, true);
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([pdf as BlobPart], { type: 'application/pdf' }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [pdf]);
  return (
    <div className="modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) fechar(); }}>
      <div ref={janela} className="modal planilha-janela" role="dialog" aria-modal="true" aria-labelledby="previaTitulo">
        <div className="planilha-topo">
          <h3 id="previaTitulo" title={nome}>{nome}</h3>
          <button type="button" className="btn btn-outline" onClick={baixar}><Icone nome="download" width={16} height={16} />Baixar</button>
          <BotaoFechar onClick={fechar} />
        </div>
        {url && <iframe className="previa-pdf" title={nome} src={url} />}
      </div>
    </div>
  );
}

export function PreviaDoAnexo({ previa, baixar, fechar }: Props) {
  // no body: a janela da tarefa é de vidro e prenderia a tela cheia dentro dela
  return createPortal('planilha' in previa
    ? <VisualizadorDePlanilha nome={previa.nome} planilha={previa.planilha} baixar={baixar} fechar={fechar} />
    : <PreviaDoPdf nome={previa.nome} pdf={previa.pdf} baixar={baixar} fechar={fechar} />, document.body);
}
