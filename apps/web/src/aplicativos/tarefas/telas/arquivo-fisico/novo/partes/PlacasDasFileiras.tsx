// As placas das prateleiras e as etiquetas das fileiras, de todas ou de uma prateleira só (imprimirFileiras.ts).
import { arquivoFisico as af } from '@nads/core';
import { BotaoFechar, CampoEscolha, useJanela } from '@nads/ui';
import { useRef, useState } from 'react';
import { imprimirPlacasDasPrateleiras } from '../../imprimirEtiquetas';
import { imprimirEtiquetasDosLugares } from '../imprimirFileiras';
import type { ArquivoNovo } from '../useArquivoNovo';
import { useImpressao } from '../useImpressao';
import '../lote.css';

const POR_FOLHA = 8;
const soNumeros = (t: string) => t.replace(/\D/g, '').slice(0, 2);

export function PlacasDasFileiras({ vm }: { vm: ArquivoNovo }) {
  const { gerando, imprimir } = useImpressao();
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, vm.fecharJanela);
  // começa com o que o arquivo tem hoje (6 × 6, ou mais)
  const [tamanho, setTamanho] = useState({ prateleiras: String(vm.mapa.prateleiras.length), fileiras: String(vm.mapa.fileiras.length) });
  const [mudando, setMudando] = useState(false);
  const [qual, setQual] = useState('todas');
  const prateleiras = af.quantidadeDeLugares(tamanho.prateleiras, af.PRATELEIRAS_PADRAO, af.MAXIMO_DE_PRATELEIRAS);
  const fileiras = af.quantidadeDeLugares(tamanho.fileiras, af.FILEIRAS_PADRAO, af.MAXIMO_DE_FILEIRAS);
  const uma = Number(qual) <= prateleiras ? Number(qual) : null;
  const lugares = af.lugares(prateleiras, fileiras).filter(l => !uma || l.prateleira === uma);
  const dasPlacas = 'Imprimir ' + af.rotuloDeFolhas(prateleiras);
  const dasFileiras = 'Imprimir ' + af.rotuloDeFolhas(Math.ceil(lugares.length / POR_FOLHA));
  return (
    <div className="modal-overlay afn-por-cima" onMouseDown={e => { if (e.target === e.currentTarget) vm.fecharJanela(); }}>
      <div ref={janela} className="modal afn-janelinha" role="dialog" aria-modal="true" aria-labelledby="afn-placas-titulo">
        <BotaoFechar canto onClick={vm.fecharJanela} />
        <h3 id="afn-placas-titulo">Placas e etiquetas das fileiras</h3>
        <div className="afn-janelinha-corpo">
          <div className="afn-placas-linha">
            <div className="afn-placas-quais">
              <strong>Placas das prateleiras</strong>
              <div className="hint">Uma folha A4 por prateleira.</div>
            </div>
            <button type="button" className="btn btn-outline" autoFocus disabled={gerando} aria-label={dasPlacas + ': placas das prateleiras'} onClick={() => void imprimir(() => imprimirPlacasDasPrateleiras(prateleiras, fileiras), 'as placas')}>{dasPlacas}</button>
          </div>
          <div className="afn-placas-linha">
            <div className="afn-placas-quais">
              <strong>Etiquetas das fileiras</strong>
              <CampoEscolha rotulo="De qual prateleira" valor={uma ? qual : 'todas'} onMudar={setQual}
                opcoes={[{ valor: 'todas', rotulo: 'Todas as prateleiras' }, ...Array.from({ length: prateleiras }, (_, i) => ({ valor: String(i + 1), rotulo: 'Só a Prateleira ' + (i + 1) }))]} />
              <div className="hint">{lugares.length === 1 ? '1 etiqueta' : lugares.length + ' etiquetas'}, com o QR code que abre a fileira.</div>
            </div>
            <button type="button" className="btn btn-outline" disabled={gerando} aria-label={dasFileiras + ': etiquetas das fileiras'} onClick={() => void imprimir(() => imprimirEtiquetasDosLugares(lugares))}>{dasFileiras}</button>
          </div>
          {mudando ? (
            <div className="afn-lote-campos">
              <div className="field"><label htmlFor="afn-npra">Prateleiras</label>
                <input id="afn-npra" type="text" inputMode="numeric" autoFocus value={tamanho.prateleiras} onChange={e => setTamanho(t => ({ ...t, prateleiras: soNumeros(e.target.value) }))} /></div>
              <div className="field"><label htmlFor="afn-nfil">Fileiras em cada uma</label>
                <input id="afn-nfil" type="text" inputMode="numeric" value={tamanho.fileiras} onChange={e => setTamanho(t => ({ ...t, fileiras: soNumeros(e.target.value) }))} /></div>
            </div>
          ) : (
            <div className="afn-placas-tamanho">
              <span className="hint">{prateleiras === 1 ? '1 prateleira' : prateleiras + ' prateleiras'} de {fileiras === 1 ? '1 fileira' : fileiras + ' fileiras'}</span>
              <button type="button" className="link-btn" aria-label="Mudar o tamanho do arquivo" onClick={() => setMudando(true)}>Mudar</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
