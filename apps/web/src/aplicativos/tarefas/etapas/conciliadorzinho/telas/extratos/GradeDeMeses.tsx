// A grade dos meses das telas da Vendas no cartão (os extratos das maquininhas e as planilhas de vendas), como a dos bancos na
// Importação: uma linha, um mês por coluna. Em cada mês: o ⬆ (ou arrastar o arquivo até a célula); lido, o check (ou o logo do
// Drive, quando a cópia foi para o Drive); com o mouse em cima, o × tira o arquivo do mês.
import { Icone, LogoDrive, SoltarArquivos } from '@nads/ui';
import { useId } from 'react';
import { useColunaAjustavel } from '../../../../../../comum/GradeDosMeses';

export type SituacaoDoMes = 'vazio' | 'lendo' | 'feito' | 'drive' | 'subindo';
export interface CelulaDoMes { mes: string; rotulo: string; situacao: SituacaoDoMes; dica: string }

function Celula({ situacao, titulo, dica, aceitar, formatos, onArquivos, onExcluir }: {
  situacao: SituacaoDoMes; titulo: string; dica: string; aceitar: string; formatos: string; onArquivos: (fs: File[]) => void; onExcluir: () => void;
}) {
  const id = useId();
  if (situacao === 'lendo') return <span className="icon-btn icon-btn-sm imp-btn" title={'Lendo ' + titulo}><span className="btn-spinner" /></span>;
  if (situacao === 'subindo') return <span className="icon-btn icon-btn-sm imp-btn imp-drive" title={'Enviando para o Drive: ' + dica}><span className="btn-spinner" /></span>;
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
      <label htmlFor={id} className="icon-btn icon-btn-sm imp-btn" title={'Importar o ' + titulo.toLowerCase() + ' (' + formatos + ')'} aria-label={'Importar o ' + titulo.toLowerCase()}>
        <Icone nome="upload" />
      </label>
      <input id={id} type="file" multiple accept={aceitar} className="sr-only"
        onChange={ev => { const fs = Array.from(ev.target.files || []); ev.target.value = ''; onArquivos(fs); }} />
    </>
  );
}

export function GradeDeMeses({ grade, linha, titulo, celulas, aceitar, formatos, onArquivos, onExcluir }: {
  /** o id da largura ajustável da primeira coluna */
  grade: string;
  /** o nome da linha ("Extrato", "Planilha") */
  linha: string;
  /** o nome do arquivo de um mês, para as dicas ("Extrato da Cielo de jan/26") */
  titulo: (rotuloDoMes: string) => string;
  celulas: CelulaDoMes[];
  aceitar: string;
  formatos: string;
  onArquivos: (mes: string, fs: File[]) => void;
  onExcluir: (mes: string) => void;
}) {
  const col = useColunaAjustavel(grade, '96px', celulas.length);
  return (
    <div className="imp-periodo-linha">
      <table className="imp-meses" style={col.tabela}>
        <colgroup><col style={{ width: col.largura }} /></colgroup>
        <thead>
          <tr>
            <th scope="col"><span className="sr-only">Mês</span>{col.alca}</th>
            {celulas.map(m => <th key={m.mes} scope="col"><span className="imp-meses-mes">{m.rotulo}</span></th>)}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{linha}</th>
            {celulas.map(m => (
              <td key={m.mes}>
                <SoltarArquivos multiplo aceitar={aceitar} className="imp-mes-soltar" onArquivos={fs => onArquivos(m.mes, fs)}>
                  <Celula situacao={m.situacao} titulo={titulo(m.rotulo)} dica={m.dica} aceitar={aceitar} formatos={formatos}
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

