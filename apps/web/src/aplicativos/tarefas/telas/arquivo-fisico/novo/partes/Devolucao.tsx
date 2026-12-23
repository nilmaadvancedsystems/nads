// As caixas que já podem voltar para o cliente, por empresa. Só o admin registra a entrega: uma empresa por vez, com as
// caixas dela marcadas e o nome de quem recebeu uma vez só.
import { arquivoFisico as af } from '@nads/core';
import { Vazio } from '@nads/ui';
import { Fragment } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { useDevolucao } from '../useFilas';
import { CoisasFora, Empresa } from './pecas';
import { Andamento, FalhasDoLote, MaisLinhas, Marcar } from './pecasDoLote';
import '../filas.css';

type Volta = ReturnType<typeof useDevolucao>;

export function Devolucao({ vm, devolucao }: { vm: ArquivoNovo; devolucao: af.Devolucao }) {
  const d = useDevolucao(vm, devolucao);
  return (
    <>
      <p className="hint afn-dica">{devolucao.dica}{!vm.admin && ' Só o admin registra a entrega.'}</p>
      <FalhasDoLote falhas={d.falhas} fechar={d.limparFalhas} />
      <section className="card dp-lista">
        <div className="dp-lista-topo"><h3 className="dp-titulo">Já podem voltar</h3><span className="badge badge-neutral">{devolucao.total}</span></div>
        <Andamento vm={vm} />
        {!devolucao.total ? <Vazio compacto icone="check" texto={'Nenhuma caixa completou os ' + af.ANOS_NO_ESCRITORIO + ' anos no escritório.'} />
          : vm.estreita ? <Cartoes vm={vm} d={d} /> : <Tabela vm={vm} d={d} />}
        <MaisLinhas faltam={d.faltam} mostrar={d.mostrarMais} />
      </section>
    </>
  );
}

function CabecaDoGrupo({ vm, d, g }: { vm: ArquivoNovo; d: Volta; g: af.GrupoDaDevolucao }) {
  const nenhuma = g.caixas.every(c => c.impedimento);
  return (
    <div className="afn-devolver-topo">
      <span><Empresa codigo={g.codigo} nome={g.nome} /> <span className="fraco">· {af.rotuloDeCaixas(g.caixas.length)}</span></span>
      {vm.admin && d.entregando !== g.codigo && <button type="button" className="btn btn-outline btn-sm" disabled={vm.ocupado || nenhuma} title={nenhuma ? 'Há coisa retirada: registre a devolução antes' : undefined}
        aria-label={'Entregar ao cliente: ' + g.codigo + ' ' + g.nome} onClick={() => d.comecar(g)}>Entregar ao cliente</button>}
    </div>
  );
}

function FormDaEntrega({ vm, d }: { vm: ArquivoNovo; d: Volta }) {
  return (
    <form className="afn-retirada" onSubmit={e => { e.preventDefault(); void d.entregar(); }} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); d.cancelar(); } }}>
      <input type="text" value={d.para} onChange={e => d.mudarPara(e.target.value)} placeholder="Quem recebeu no cliente" aria-label="Quem recebeu no cliente" maxLength={80} autoFocus />
      <button type="submit" className="btn btn-primary btn-sm" disabled={!d.para.trim() || !d.quantasVao || vm.ocupado}>{'Entregar ' + af.rotuloDeCaixas(d.quantasVao)}</button>
      <button type="button" className="btn btn-outline btn-sm" onClick={d.cancelar}>Cancelar</button>
    </form>
  );
}

const MarcarACaixa = ({ vm, d, c }: { vm: ArquivoNovo; d: Volta; c: af.CaixaADevolver }) => (
  <Marcar nome={'Entregar a caixa ' + c.numero + ' de ' + c.caixa.ano} marcado={d.vai(c.id)} desligado={!!c.impedimento || vm.ocupado} dica={c.impedimento || undefined} mudar={() => d.marcar(c.id)} />
);

function Tabela({ vm, d }: { vm: ArquivoNovo; d: Volta }) {
  // a coluna de marcar só existe durante uma entrega
  const marcando = d.entregando != null;
  const colunas = marcando ? 5 : 4;
  return (
    <div className="table-wrap">
      <table className="dp-tabela">
        <thead><tr>{marcando && <th className="afn-col-marcar"><span className="sr-only">Marcar</span></th>}<th>Caixa</th><th>Tipo</th><th>Envelopes</th><th>Onde está</th></tr></thead>
        <tbody>
          {d.mostrados.map(g => (
            <Fragment key={g.codigo}>
              <tr className="dp-grupo"><td colSpan={colunas} className="wrap"><CabecaDoGrupo vm={vm} d={d} g={g} /></td></tr>
              {d.entregando === g.codigo && <tr><td colSpan={colunas}><FormDaEntrega vm={vm} d={d} /></td></tr>}
              {g.caixas.map(c => (
                <tr key={c.id} className="dp-linha-abre" onClick={() => vm.abrirCaixa(c.id)}>
                  {marcando && <td className="afn-col-marcar">{d.entregando === g.codigo && <MarcarACaixa vm={vm} d={d} c={c} />}</td>}
                  <td className="wrap"><button type="button" className="afn-abre" title="Abrir a caixa" onClick={e => { e.stopPropagation(); vm.abrirCaixa(c.id); }}>Caixa {c.numero} · {c.caixa.ano}</button><CoisasFora vm={vm} fora={c.fora} /></td>
                  <td>{c.caixa.tipo}</td>
                  <td>{c.envelopes}</td>
                  <td className="wrap">{c.local}</td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cartoes({ vm, d }: { vm: ArquivoNovo; d: Volta }) {
  return (
    <>
      {d.mostrados.map(g => (
        <Fragment key={g.codigo}>
          <div className="afn-grupo afn-grupo-devolver"><CabecaDoGrupo vm={vm} d={d} g={g} />{d.entregando === g.codigo && <FormDaEntrega vm={vm} d={d} />}</div>
          <ul className="afn-cartoes">
            {g.caixas.map(c => (
              <li key={c.id} className="afn-cartao">
                {d.entregando === g.codigo && <MarcarACaixa vm={vm} d={d} c={c} />}
                <div className="afn-cartao-corpo">
                  <button type="button" className="afn-abre" onClick={() => vm.abrirCaixa(c.id)}>
                    <span>Caixa {c.numero} · {c.caixa.ano} · {c.caixa.tipo}</span>
                    <span className="hint">{c.local}</span>
                  </button>
                  <CoisasFora vm={vm} fora={c.fora} />
                </div>
              </li>
            ))}
          </ul>
        </Fragment>
      ))}
    </>
  );
}
