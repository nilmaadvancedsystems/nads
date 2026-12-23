// Mudar o lugar de uma ou de várias caixas.
import { arquivoFisico as af } from '@nads/core';
import { BotaoFechar, useJanela } from '@nads/ui';
import { useEffect, useRef } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { useMoverCaixas } from '../useMoverCaixas';
import { EscolherLugar } from './EscolherLugar';
import { Empresa } from './pecas';
import { Andamento, FalhasDoLote } from './pecasDoLote';
import '../lote.css';

export function MoverCaixas({ vm, caixas }: { vm: ArquivoNovo; caixas: readonly af.Caixa[] }) {
  const m = useMoverCaixas(vm, caixas);
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, m.fechar);
  // o cursor nasce na Prateleira, que é o que falta dizer (sem isto, iria para o ×)
  useEffect(() => { janela.current?.querySelector<HTMLButtonElement>('.afn-lote-campos button')?.focus({ preventScroll: true }); }, []);
  const n = m.mudam.length;
  const uma = caixas.length === 1 ? caixas[0] : null;
  return (
    <div className="modal-overlay afn-por-cima" onMouseDown={e => { if (e.target === e.currentTarget) m.fechar(); }}>
      <div ref={janela} className="modal afn-janelinha" role="dialog" aria-modal="true" aria-labelledby="afn-mover-titulo">
        <BotaoFechar canto onClick={m.fechar} />
        <h3 id="afn-mover-titulo">{uma ? 'Mudar de lugar' : 'Mover ' + af.rotuloDeCaixas(caixas.length)}</h3>
        <form onSubmit={e => { e.preventDefault(); void m.mover(); }}>
          <div className="afn-janelinha-corpo">
            {uma && <div><Empresa codigo={uma.codigo} nome={uma.nome} /><div className="hint">{af.subtituloDaCaixa(uma)}</div></div>}
            <p className="hint">{m.hoje}</p>
            <FalhasDoLote falhas={m.falhas} fechar={() => m.mudarPara({})} />
            <div className="afn-lote-campos"><EscolherLugar mapa={vm.mapa} prateleira={m.prateleira} fileira={m.fileira} mudar={m.mudarPara} comContagem /></div>
            <p className="hint afn-lote-no-lugar" role="status">{m.lugar ? af.oQueHaNoLugar(vm.mapa, m.lugar) : ''}</p>
            {m.lugar && m.jaEstao > 0 && <p className="hint" role="status">{n === 0 ? (uma ? 'Ela já está aí.' : 'Elas já estão aí.') : m.jaEstao === 1 ? '1 já está aí.' : m.jaEstao + ' já estão aí.'}</p>}
            <label className="af-check">
              <input type="checkbox" checked={m.comEtiquetas} disabled={m.ocupado} onChange={e => m.setComEtiquetas(e.target.checked)} />
              {(n === 1 ? 'Imprimir a etiqueta nova' : 'Imprimir as etiquetas novas') + (n ? ' (' + af.rotuloDeFolhas(af.folhasDeEtiquetas(n)) + ')' : '')}
            </label>
            {!m.comEtiquetas && <p className="hint" role="status">A etiqueta da caixa vai continuar com o lugar antigo.</p>}
          </div>
          <Andamento vm={vm} />
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={m.fechar}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={!m.podeMover}>{n ? 'Mover ' + af.rotuloDeCaixas(n) : 'Mover'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
