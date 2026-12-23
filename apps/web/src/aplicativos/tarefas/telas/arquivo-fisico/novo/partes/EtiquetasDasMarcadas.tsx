// Muitas folhas de uma vez (acima de af.FOLHAS_SEM_PERGUNTAR; quem decide é vm.imprimirEtiquetas): pergunta antes de gerar.
import { arquivoFisico as af } from '@nads/core';
import { BotaoFechar, useJanela } from '@nads/ui';
import { useRef } from 'react';
import { imprimirEtiquetasDasCaixas } from '../../imprimirEtiquetas';
import type { ArquivoNovo } from '../useArquivoNovo';
import { naOrdemDoLugar, useImpressao } from '../useImpressao';
import '../lote.css';

export function EtiquetasDasMarcadas({ vm, caixas }: { vm: ArquivoNovo; caixas: readonly af.Caixa[] }) {
  const { gerando, imprimir } = useImpressao();
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, vm.fecharJanela);
  const folhas = af.rotuloDeFolhas(af.folhasDeEtiquetas(caixas.length));
  return (
    <div className="modal-overlay afn-por-cima" onMouseDown={e => { if (e.target === e.currentTarget) vm.fecharJanela(); }}>
      <div ref={janela} className="modal afn-janelinha" role="dialog" aria-modal="true" aria-labelledby="afn-etiquetas-titulo">
        <BotaoFechar canto onClick={vm.fecharJanela} />
        <h3 id="afn-etiquetas-titulo">Imprimir as etiquetas de {af.rotuloDeCaixas(caixas.length)}?</h3>
        <p>Saem duas etiquetas em cada folha A4{caixas.length % 2 ? '; a última sai com uma.' : '.'}</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={vm.fecharJanela}>Cancelar</button>
          <button type="button" className="btn btn-primary" autoFocus disabled={gerando || !caixas.length} onClick={() => void imprimir(() => imprimirEtiquetasDasCaixas(naOrdemDoLugar(caixas))).then(ok => { if (ok) vm.fecharJanela(); })}>{gerando ? 'Gerando…' : 'Imprimir ' + folhas}</button>
        </div>
      </div>
    </div>
  );
}
