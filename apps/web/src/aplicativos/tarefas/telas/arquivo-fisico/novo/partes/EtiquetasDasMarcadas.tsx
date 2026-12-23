// Confirma quantas caixas e folhas antes de gerar as etiquetas.
import { arquivoFisico as af } from '@nads/core';
import { BotaoFechar, useJanela } from '@nads/ui';
import { useRef } from 'react';
import { imprimirEtiquetasDasCaixas } from '../../imprimirEtiquetas';
import type { ArquivoNovo } from '../useArquivoNovo';
import { useImpressao } from '../useImpressao';
import '../filas.css';

/** Na ordem das prateleiras: quem cola anda uma vez só pelo arquivo. */
const naOrdemDoLugar = (caixas: readonly af.Caixa[]) => [...caixas].sort((a, b) => af.compararLugares(af.lerLugar(a.local), af.lerLugar(b.local)) || a.codigo - b.codigo || b.ano - a.ano || a.numero - b.numero);

export function EtiquetasDasMarcadas({ vm, caixas }: { vm: ArquivoNovo; caixas: readonly af.Caixa[] }) {
  const { gerando, imprimir } = useImpressao();
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, vm.fecharJanela);
  const folhas = af.rotuloDeFolhas(af.folhasDeEtiquetas(caixas.length));
  return (
    <div className="modal-overlay afn-por-cima" onMouseDown={e => { if (e.target === e.currentTarget) vm.fecharJanela(); }}>
      <div ref={janela} className="modal afn-janelinha" role="dialog" aria-modal="true" aria-labelledby="afn-etiquetas-titulo">
        <BotaoFechar canto onClick={vm.fecharJanela} />
        <h3 id="afn-etiquetas-titulo">{caixas.length === 1 ? 'Imprimir a etiqueta da caixa?' : 'Imprimir as etiquetas de ' + af.rotuloDeCaixas(caixas.length) + '?'}</h3>
        <p>{caixas.length === 1 ? 'Gasta 1 folha A4, com uma etiqueta só. Marcando duas caixas, saem na mesma folha.' : 'São ' + folhas + ' A4, com duas etiquetas em cada' + (caixas.length % 2 ? ' (a última, com uma).' : '.')}</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={vm.fecharJanela}>Cancelar</button>
          <button type="button" className="btn btn-primary" autoFocus disabled={gerando || !caixas.length} onClick={() => void imprimir(() => imprimirEtiquetasDasCaixas(naOrdemDoLugar(caixas))).then(ok => { if (ok) vm.fecharJanela(); })}>{gerando ? 'Gerando…' : 'Imprimir ' + folhas}</button>
        </div>
      </div>
    </div>
  );
}
