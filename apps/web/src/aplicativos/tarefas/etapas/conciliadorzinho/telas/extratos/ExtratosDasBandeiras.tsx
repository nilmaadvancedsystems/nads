// Os Extratos das maquininhas: um bloco por bandeira (a logo e o nome) com a grade dos meses embaixo, como os bancos na
// Importação. Em cada mês: o ⬆ (ou arrastar o arquivo até a célula); lido, o check (ou o logo do Drive, quando a cópia foi
// para o Drive); com o mouse em cima, o × tira o extrato do mês.
import type { conciliadorzinho as cz } from '@nads/core';
import { Alerta, Icone, LOGOS_BANDEIRAS, LogoDrive, SoltarArquivos } from '@nads/ui';
import { useId } from 'react';
import { AcoesDoTopo } from '../../../../../../comum/topo';
import { useColunaAjustavel } from '../../../../../../comum/GradeDosMeses';
import { useExtratosDasBandeiras, type SituacaoDoMes } from './useExtratosDasBandeiras';

function Celula({ situacao, titulo, dica, aceitar, onArquivos, onExcluir }: {
  situacao: SituacaoDoMes; titulo: string; dica: string; aceitar: string; onArquivos: (fs: File[]) => void; onExcluir: () => void;
}) {
  const id = useId();
  if (situacao === 'lendo') return <span className="icon-btn icon-btn-sm imp-btn" title={'Lendo ' + titulo}><span className="btn-spinner" /></span>;
  if (situacao === 'subindo') return <span className="icon-btn icon-btn-sm imp-btn imp-drive" title={'Mandando para o Drive: ' + dica}><span className="btn-spinner" /></span>;
  if (situacao === 'feito' || situacao === 'drive') {
    return (
      <button type="button" className={'icon-btn icon-btn-sm imp-btn imp-feito' + (situacao === 'drive' ? ' imp-feito-drive' : '')} onClick={onExcluir}
        title={(situacao === 'drive' ? 'No Drive: ' : 'Importado: ') + dica + '. Clique para tirar.'} aria-label={'Tirar o ' + titulo.toLowerCase()}>
        {situacao === 'drive' ? <span className="imp-feito-ok"><LogoDrive cor /></span> : <Icone nome="check" className="imp-feito-ok" />}
        <Icone nome="x" className="imp-feito-x" />
      </button>
    );
  }
  return (
    <>
      <label htmlFor={id} className="icon-btn icon-btn-sm imp-btn" title={'Importar o ' + titulo.toLowerCase() + ' (PDF ou Excel)'} aria-label={'Importar o ' + titulo.toLowerCase()}>
        <Icone nome="upload" />
      </label>
      <input id={id} type="file" multiple accept={aceitar} className="sr-only"
        onChange={ev => { const fs = Array.from(ev.target.files || []); ev.target.value = ''; onArquivos(fs); }} />
    </>
  );
}

function GradeDaBandeira({ linha, meses, aceitar, onArquivos, onExcluir }: {
  linha: ReturnType<typeof useExtratosDasBandeiras>['linhas'][number];
  meses: { mes: string; rotulo: string }[];
  aceitar: string;
  onArquivos: (mes: string, fs: File[]) => void;
  onExcluir: (mes: string) => void;
}) {
  const grade = useColunaAjustavel('bandeiras', '96px', meses.length);
  return (
    <div className="imp-periodo-linha">
      <table className="imp-meses" style={grade.tabela}>
        <colgroup><col style={{ width: grade.largura }} /></colgroup>
        <thead>
          <tr>
            <th scope="col"><span className="sr-only">Mês</span>{grade.alca}</th>
            {meses.map(m => <th key={m.mes} scope="col"><span className="imp-meses-mes">{m.rotulo}</span></th>)}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Extrato</th>
            {linha.meses.map(m => (
              <td key={m.mes}>
                <SoltarArquivos multiplo aceitar={aceitar} className="imp-mes-soltar" onArquivos={fs => onArquivos(m.mes, fs)}>
                  <Celula situacao={m.situacao} titulo={'Extrato da ' + linha.rotulo + ' de ' + m.rotulo} dica={m.dica} aceitar={aceitar}
                    onArquivos={fs => onArquivos(m.mes, fs)} onExcluir={() => onExcluir(m.mes)} />
                </SoltarArquivos>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function ExtratosDasBandeiras() {
  const vm = useExtratosDasBandeiras();
  return (
    <section>
      <AcoesDoTopo>
        <button className="btn btn-primary" type="button" disabled={!vm.podeContinuar} onClick={vm.continuar}>Continuar para notas fiscais</button>
      </AcoesDoTopo>

      {vm.falhas.length > 0 && (
        <Alerta titulo={vm.falhas.length === 1 ? 'Não foi possível ler um dos arquivos' : 'Não foi possível ler ' + vm.falhas.length + ' dos arquivos'} onFechar={vm.fecharFalhas}>
          {vm.falhas.map((f, i) => <p key={i} className="alert-text"><b>{f.nome}</b>: {f.motivo}</p>)}
        </Alerta>
      )}

      {vm.linhas.map(l => (
        <div key={l.id} className="imp-bloco">
          <div className="imp-linha">
            <span className="imp-ico imp-logo bandeira-logo-linha" aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGOS_BANDEIRAS[l.id as cz.IdBandeira] }} />
            <div className="imp-txt">
              <span><b>{l.rotulo}</b></span>
              <span className="hint">{vm.dicaDoArquivo(l.rotulo)}{l.lancamentos > 0 ? ' · ' + l.lancamentos.toLocaleString('pt-BR') + ' lançamentos' : ''}</span>
            </div>
          </div>
          <GradeDaBandeira linha={l} meses={vm.meses} aceitar={vm.aceitar} onArquivos={(mes, fs) => vm.subir(l.id, mes, fs)} onExcluir={mes => vm.excluir(l.id, mes)} />
        </div>
      ))}
    </section>
  );
}
