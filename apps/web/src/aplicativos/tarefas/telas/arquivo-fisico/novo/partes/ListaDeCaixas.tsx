// A lista de caixas com a caixinha de marcar: a mesma na fileira, nas que estão fora das prateleiras e em Todas as caixas.
// Tabela no computador, cartões no celular; nunca os dois.
import { arquivoFisico as af } from '@nads/core';
import type { ReactNode } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { CoisasFora, Empresa, MostrarMais } from './pecas';

export function ListaDeCaixas({ vm, titulo, comLocal, acao, vazio }: {
  vm: ArquivoNovo;
  titulo: string;
  /** mostra onde cada uma está (na fileira, já se sabe) */
  comLocal?: boolean;
  /** o botão do topo, quando nada está marcado */
  acao?: ReactNode;
  vazio: ReactNode;
}) {
  const quantas = vm.marcadas.length;
  const folhas = af.rotuloDeFolhas(af.folhasDeEtiquetas(quantas));
  return (
    <section className="card dp-lista">
      <div className="dp-lista-topo">
        <h3 className="dp-titulo">{titulo}</h3>
        <span className="badge badge-neutral">{vm.linhas.length}</span>
        <span className="tarefas-barra-espaco" />
        {(quantas > 0 || vm.vista === 'lista') && quantas < vm.marcaveis && <button type="button" className="link-btn" onClick={vm.marcarTodas}>{'Marcar todas as ' + vm.marcaveis}</button>}
        {quantas > 0 ? (
          <div className="afn-marcadas" role="group" aria-label="Com as marcadas">
            <span role="status">{quantas === 1 ? '1 marcada' : quantas + ' marcadas'}</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => vm.abrirMover()}>Mover</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => vm.abrirEtiquetas()}>{vm.vista === 'lista' ? 'Etiquetas: ' + af.rotuloDeCaixas(quantas) + ', ' + folhas : 'Etiquetas: ' + folhas}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={vm.desmarcar}>Desmarcar</button>
          </div>
        ) : acao}
      </div>
      {!vm.linhas.length ? vazio : vm.estreita ? <Cartoes vm={vm} comLocal={comLocal} /> : <Tabela vm={vm} comLocal={comLocal} />}
      <MostrarMais vm={vm} />
    </section>
  );
}

const rotuloDeMarcar = (l: af.LinhaDaCaixa) => 'Marcar a caixa ' + l.numero + ' de ' + l.caixa.ano + ', ' + l.caixa.codigo + ' ' + l.caixa.nome;

function Marcar({ vm, l }: { vm: ArquivoNovo; l: af.LinhaDaCaixa }) {
  // o alvo é o rótulo inteiro, maior que a caixinha
  return (
    <label className="afn-marcar" onClick={e => e.stopPropagation()}>
      <input type="checkbox" checked={vm.podeMarcar(l) && vm.estaMarcada(l.id)} disabled={!vm.podeMarcar(l)} aria-label={rotuloDeMarcar(l)} onChange={() => vm.marcar(l.id)} />
    </label>
  );
}

function Tabela({ vm, comLocal }: { vm: ArquivoNovo; comLocal?: boolean }) {
  return (
    <div className="table-wrap">
      <table className="dp-tabela">
        <thead><tr><th className="afn-col-marcar"><span className="sr-only">Marcar</span></th><th>Empresa</th><th className="num">Ano</th><th>Tipo</th><th>Caixa</th><th>Envelopes</th>{comLocal && <th>Onde está</th>}</tr></thead>
        <tbody>
          {vm.linhasMostradas.map(l => (
            <tr key={l.id} className="dp-linha-abre" onClick={() => vm.abrirCaixa(l.id)}>
              <td className="afn-col-marcar"><Marcar vm={vm} l={l} /></td>
              <td className="dp-cliente">
                <button type="button" className="afn-abre" title="Abrir a caixa" onClick={e => { e.stopPropagation(); vm.abrirCaixa(l.id); }}><Empresa codigo={l.caixa.codigo} nome={l.caixa.nome} /></button>
                <CoisasFora vm={vm} fora={l.fora} />
                {l.aviso && <div className="hint">{l.aviso}</div>}
              </td>
              <td className="num">{l.caixa.ano}</td>
              <td>{l.caixa.tipo}</td>
              <td>{l.numero}</td>
              <td>{l.envelopes}</td>
              {comLocal && <td>{l.local}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cartoes({ vm, comLocal }: { vm: ArquivoNovo; comLocal?: boolean }) {
  return (
    <ul className="afn-cartoes">
      {vm.linhasMostradas.map(l => (
        <li key={l.id} className="afn-cartao">
          <Marcar vm={vm} l={l} />
          <div className="afn-cartao-corpo">
            <button type="button" className="afn-abre" onClick={() => vm.abrirCaixa(l.id)}>
              <span><Empresa codigo={l.caixa.codigo} nome={l.caixa.nome} /></span>
              <span className="hint">Caixa {l.numero} · {l.caixa.ano} · {l.caixa.tipo} · {l.envelopes === 'nenhum' ? 'nenhum envelope' : 'envelopes: ' + l.envelopes}</span>
              {comLocal && <span className="hint">{l.local}</span>}
              {l.aviso && <span className="hint">{l.aviso}</span>}
            </button>
            <CoisasFora vm={vm} fora={l.fora} />
          </div>
        </li>
      ))}
    </ul>
  );
}
