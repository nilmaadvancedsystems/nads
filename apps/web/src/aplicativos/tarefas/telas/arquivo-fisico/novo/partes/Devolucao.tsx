// As caixas que já podem ser entregues ao cliente, por empresa. Só o admin registra a entrega: marca as caixas (ou usa o
// Entregar da empresa, que marca as dela), escreve quem recebeu e o dia, imprime o recibo e confirma. Não tem volta.
import { arquivoFisico as af, formatos } from '@nads/core';
import { CampoDataComCalendario, Vazio } from '@nads/ui';
import { useEffect, useRef } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { useDevolucao } from '../useFilas';
import { fileiraInteira } from './AArquivar';
import { AcoesDasMarcadas } from './AcoesDasMarcadas';
import { BuscaDaPagina, MarcarOGrupo, TopoDaFila } from './BuscaDaPagina';
import { Empresa } from './pecas';
import { Andamento, FalhasDoLote, MaisLinhas, Marcar, MarcarTodas } from './pecasDoLote';
import '../filas.css';

type Entrega = ReturnType<typeof useDevolucao>;
interface DoGrupoDaEmpresa { vm: ArquivoNovo; d: Entrega; g: af.GrupoDaDevolucao }

export function Devolucao({ vm, devolucao }: { vm: ArquivoNovo; devolucao: af.Devolucao }) {
  const d = useDevolucao(vm, devolucao);
  const quantas = d.marcadas.length;
  const aberta = d.noAlto || d.naEmpresa != null;
  return (
    <>
      <FalhasDoLote falhas={d.falhas} fechar={d.limparFalhas} />
      <section className="card dp-lista">
        <TopoDaFila vm={vm} contagem={devolucao.rotulo} todas={vm.admin && vm.estreita && d.marcaveis.length > 1 && <MarcarAsCaixas d={d} />}
          busca={<BuscaDaPagina vm={vm} exemplo="Código ou empresa" nome="Filtrar por empresa" linhas={devolucao.total} />}>
          {vm.admin && (
            <AcoesDasMarcadas quantas={quantas} texto={quantas === 1 ? '1 marcada' : quantas + ' marcadas'} desmarcar={d.desmarcar}>
              {!aberta && <button type="button" data-entregar="" className="btn btn-primary btn-sm" disabled={vm.ocupado} onClick={() => d.comecar(null)}>{'Entregar ' + af.rotuloDeCaixas(quantas)}</button>}
            </AcoesDasMarcadas>
          )}
        </TopoDaFila>
        <Andamento vm={vm} />
        {vm.admin && d.noAlto && <div className="afn-entrega-no-alto"><FormDaEntrega vm={vm} d={d} /></div>}
        {!devolucao.total ? <Vazio compacto icone="check" texto={'Nenhuma caixa completou os ' + af.ANOS_NO_ESCRITORIO + ' anos no escritório.'} />
          : !devolucao.mostrados ? <Vazio compacto texto="Nenhuma caixa com esse filtro."><button type="button" className="btn btn-outline" onClick={() => vm.mudarTextoDaPagina('')}>Limpar o filtro</button></Vazio>
            : vm.estreita ? <Cartoes vm={vm} d={d} /> : <Tabela vm={vm} d={d} />}
        <MaisLinhas faltam={d.faltam} mostrar={d.mostrarMais} />
      </section>
      <p className="hint afn-fila-regra">{devolucao.dica}{!vm.admin && ' Só o admin registra a entrega.'}</p>
    </>
  );
}

const MarcarAsCaixas = ({ d }: { d: Entrega }) => (
  <MarcarTodas nome={d.marcaveis.length > 1 ? 'Marcar todas as ' + d.marcaveis.length + ' caixas que podem sair' : 'Marcar a caixa que pode sair'} quantas={d.marcadas.length} marcaveis={d.marcaveis.length}
    marcarTodas={() => d.marcar(d.marcaveis, true)} desmarcar={d.desmarcar} />
);

const MarcarACaixa = ({ d, g, c }: { d: Entrega; g: af.GrupoDaDevolucao; c: af.CaixaADevolver }) => (
  <Marcar nome={'Marcar a caixa ' + c.numero + ' de ' + c.caixa.ano + ', ' + c.caixa.tipo + ', ' + g.codigo + ' ' + g.nome} marcado={d.estaMarcado(c.id)} desligado={!!c.impedimento} dica={c.impedimento || undefined}
    mudar={sim => d.marcar([c.id], sim)} />
);

/** O Entregar e o marcar todas da empresa. */
function AcoesDaEmpresa({ vm, d, g }: DoGrupoDaEmpresa) {
  const podem = d.marcaveisDe(g);
  if (!vm.admin) return null;
  return (
    <span className="afn-fila-empresa-acoes" onClick={e => e.stopPropagation()}>
      <MarcarOGrupo ids={podem} artigo="as" nome={g.codigo + ' ' + g.nome} estaMarcado={d.estaMarcado} marcar={d.marcar} />
      {d.naEmpresa !== g.codigo && podem.length > 0 && (
        <button type="button" data-entregar={g.codigo} className="btn btn-outline btn-sm" disabled={vm.ocupado} aria-label={'Entregar ao cliente: ' + g.codigo + ' ' + g.nome} onClick={() => d.comecar(g)}>Entregar</button>
      )}
    </span>
  );
}

function FormDaEntrega({ vm, d }: { vm: ArquivoNovo; d: Entrega }) {
  const hoje = formatos.diaEmBrasilia(vm.agora);
  const quem = useRef<HTMLInputElement>(null);
  // sem autoFocus: o filtro tira e põe o formulário na página, e o que se digita nele cairia no nome de quem recebeu
  // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao aparecer
  useEffect(() => { if (d.pegarOCursor()) quem.current?.focus(); }, []);
  const cancelar = (form: Element | null) => {
    const secao = form?.closest('section');
    const qual = '[data-entregar="' + (d.naEmpresa ?? '') + '"]';
    d.cancelar();
    // o formulário sumiu: o foco volta para o botão que o abriu
    window.setTimeout(() => secao?.querySelector<HTMLElement>(qual)?.focus(), 0);
  };
  return (
    <form className="afn-entrega" aria-label="Entrega ao cliente" onSubmit={e => { e.preventDefault(); void d.entregar(); }}
      // o Esc que fecha o calendário (desenhado fora do formulário) não cancela a entrega
      onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented && e.currentTarget.contains(e.target as Node)) { e.preventDefault(); cancelar(e.currentTarget); } }}>
      <div className="field afn-entrega-quem">
        <label htmlFor="afn-entrega-para">Quem recebeu</label>
        <input ref={quem} id="afn-entrega-para" type="text" value={d.para} onChange={e => d.mudar({ para: e.target.value })} maxLength={80} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="afn-entrega-data">Data da entrega</label>
        <CampoDataComCalendario id="afn-entrega-data" rotulo="Data da entrega" valor={d.dataTexto} onMudar={dataTexto => d.mudar({ dataTexto })} bloqueado={dia => (dia > hoje ? 'Ainda não chegou' : null)} />
      </div>
      <div className="afn-entrega-acoes">
        <button type="button" className="btn btn-outline" disabled={!d.podeImprimir} onClick={d.imprimirORecibo}>{'Imprimir o recibo' + (d.folhas ? ' (' + af.rotuloDeFolhas(d.folhas) + ')' : '')}</button>
        <button type="submit" className="btn btn-primary" disabled={!d.podeEntregar}>{d.marcadas.length ? 'Entregar ' + af.rotuloDeCaixas(d.marcadas.length) : 'Entregar'}</button>
        <button type="button" className="btn btn-outline" onClick={e => cancelar(e.currentTarget)}>Cancelar</button>
      </div>
      {/* o que impede de entregar não pode sair no cinza das dicas */}
      <p className={(d.problemaDaData ? 'afn-perigo' : 'hint') + ' afn-entrega-dica'} role="status">
        {d.problemaDaData || (!d.marcadas.length ? 'Marque as caixas que vão.' : !d.dataTexto ? 'Sem data, vale a de hoje.' : d.empresas > 1 ? 'São caixas de ' + d.empresas + ' empresas: sai um recibo para cada uma.' : '')}
      </p>
    </form>
  );
}

const daEtiqueta = (c: af.CaixaADevolver) => [c.numero, c.caixa.ano, c.caixa.tipo].filter(Boolean).join(' · ');

function Tabela({ vm, d }: { vm: ArquivoNovo; d: Entrega }) {
  return (
    <div className="table-wrap">
      <table className="dp-tabela afn-fila">
        <thead><tr>{vm.admin && <th className="afn-col-marcar"><MarcarAsCaixas d={d} /></th>}<th>Empresa</th><th>Caixa</th><th>Onde está</th></tr></thead>
        {d.mostrados.map(g => (
          <tbody key={g.codigo}>
            {g.caixas.map((c, i) => (
              <tr key={c.id} className="dp-linha-abre" onClick={() => vm.abrirCaixa(c.id)}>
                {vm.admin && <td className="afn-col-marcar"><MarcarACaixa d={d} g={g} c={c} /></td>}
                <td className="wrap">
                  {i ? <span className="sr-only">{g.codigo} {g.nome}</span>
                    : <div className="afn-fila-empresa"><span className="afn-fila-nome"><Empresa codigo={g.codigo} nome={g.nome} /></span><AcoesDaEmpresa vm={vm} d={d} g={g} /></div>}
                </td>
                <td className="wrap">
                  <button type="button" className="afn-abre" title="Abrir a caixa" onClick={e => { e.stopPropagation(); vm.abrirCaixa(c.id); }}><span className="sr-only">Caixa </span>{daEtiqueta(c)}</button>
                  {c.impedimento && <div className="hint">{c.impedimento}</div>}
                </td>
                <td className="wrap">{fileiraInteira(c.ondeEsta)}</td>
              </tr>
            ))}
            {vm.admin && d.naEmpresa === g.codigo && <tr className="afn-fila-form"><td colSpan={4}><FormDaEntrega vm={vm} d={d} /></td></tr>}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function Cartoes({ vm, d }: { vm: ArquivoNovo; d: Entrega }) {
  return d.mostrados.map(g => (
    <div key={g.codigo} className="afn-fila-grupo">
      <div className="afn-fila-grupo-topo"><h4 className="afn-fila-nome"><Empresa codigo={g.codigo} nome={g.nome} /></h4><AcoesDaEmpresa vm={vm} d={d} g={g} /></div>
      <ul className="afn-cartoes">
        {g.caixas.map(c => (
          <li key={c.id} className="afn-cartao">
            {vm.admin && <MarcarACaixa d={d} g={g} c={c} />}
            <div className="afn-cartao-corpo">
              <button type="button" className="afn-abre" onClick={() => vm.abrirCaixa(c.id)}>
                <span>Caixa {daEtiqueta(c)}</span>
                <span className="hint">{fileiraInteira(c.ondeEsta)}</span>
                {c.impedimento && <span className="hint">{c.impedimento}</span>}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {vm.admin && d.naEmpresa === g.codigo && <FormDaEntrega vm={vm} d={d} />}
    </div>
  ));
}
