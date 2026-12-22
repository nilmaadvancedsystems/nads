// A janela de digitar o aluguel e o parcelamento da DEFIS (08/12/2026: "cria o lugar pra digitar aluguel e parcelamento na
// tela"): os doze meses numa tabela, no desenho da janela dos Serviços comissionados. Só as peças do catálogo.
import { defis, formatos } from '@nads/core';
import { BotaoFechar, BotaoIcone, CampoReais, Icone, useJanela } from '@nads/ui';
import { useRef } from 'react';
import { useJanelaDoDigitado } from './useJanelaDoDigitado';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const NOMES: Record<defis.ColunaDigitada, string> = { aluguel: 'Aluguel', parcelamento: 'Parcelamento' };

export function JanelaDoDigitado({ codigo, ano, empresa, doAlterdata, fechar }: { codigo: number; ano: number; empresa: string; doAlterdata: Record<defis.ColunaDigitada, number[]>; fechar: () => void }) {
  const vm = useJanelaDoDigitado(codigo, ano, doAlterdata, fechar);
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  return (
    <div className="modal-overlay defis-digitar" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={janela} className="modal registro-novo cart-servicos-janela" role="dialog" aria-modal="true" aria-label="Aluguel e parcelamento">
        <header className="registro-topo">
          <span className="registro-caminho"><Icone nome="fileText" />DEFIS {ano}<Icone nome="chevronRight" /><b>{codigo} · {empresa}</b></span>
          <BotaoFechar onClick={fechar} />
        </header>
        <div className="registro-corpo">
          <p className="registro-dica"><Icone nome="lampada" />Digite o que foi pago em cada mês. O valor apagado é o do Alterdata e vale se você deixar o mês vazio.</p>
          {vm.erro && <p className="registro-dica registro-dica-erro"><Icone nome="alert" />{vm.erro}</p>}
          <div className="table-wrap">
            <table className="dp-tabela cart-servicos-tabela">
              <thead>
                <tr>
                  <th>Mês</th>
                  {defis.COLUNAS_DIGITADAS.map(c => (
                    <th key={c}><span className="defis-digitar-titulo">{NOMES[c]}<BotaoIcone icone="arrowDown" pequeno titulo={'Repetir o ' + NOMES[c].toLowerCase() + ' nos meses vazios abaixo'} disabled={!vm.campos[c].some(Boolean)} onClick={() => vm.repetir(c)} /></span></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MESES.map((mes, i) => (
                  <tr key={mes}>
                    <td className="defis-digitar-mes">{mes}</td>
                    {defis.COLUNAS_DIGITADAS.map(c => (
                      <td key={c}><CampoReais valor={vm.campos[c][i]} onMudar={v => vm.mudar(c, i, v)} rotulo={NOMES[c] + ' de ' + mes} placeholder={doAlterdata[c][i] ? formatos.brl(doAlterdata[c][i]) : undefined} /></td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className="defis-digitar-mes"><b>Total do ano</b></td>
                  {defis.COLUNAS_DIGITADAS.map(c => <td key={c} className="defis-digitar-total"><b>R$ {formatos.brl(vm.total(c))}</b></td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <footer className="registro-pe">
          {vm.por && <span className="hint">Último salvamento: {vm.por}</span>}
          <span className="tarefas-barra-espaco" />
          <button type="button" className="btn btn-outline" onClick={fechar}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={!vm.podeGravar} onClick={() => void vm.gravar()}><Icone nome="check" />Salvar</button>
        </footer>
      </div>
    </div>
  );
}
