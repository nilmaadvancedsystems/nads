// A lista de caixas: a mesma na fileira, nas sem prateleira e em Todas as caixas. O que é comum a todas vai uma vez só no
// alto; a linha escreve apenas o que foge disso (uma fileira em ordem é o código e o nome, e mais nada).
// Tabela no computador, cartões no celular; nunca os dois.
import { arquivoFisico as af } from '@nads/core';
import { useEffect, useMemo, useRef, type FocusEvent, type ReactNode } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { AcoesDasMarcadas } from './AcoesDasMarcadas';
import { CoisasFora, Empresa } from './pecas';
import { MaisLinhas, Marcar, MarcarTodas } from './pecasDoLote';
import '../listas.css';

/** O que cada linha ainda precisa dizer, porque o alto não disse. */
interface OQueMostrar { ano: boolean; caixa: boolean; tipo: boolean; envelopes: boolean; local: boolean; aviso: boolean; mesesComuns: string }

export function ListaDeCaixas({ vm, titulo, comLocal = false, vazio }: {
  vm: ArquivoNovo;
  /** o nome da lista para o leitor de tela (na tela, quem diz é o título da página) */
  titulo: string;
  /** mostra onde cada uma está (na fileira, já se sabe) */
  comLocal?: boolean;
  vazio: ReactNode;
}) {
  const { linhas } = vm;
  const foco = useFocoQueNaoSePerde();
  const { frase, mesesComuns, mostrar } = useMemo(() => af.resumoDaLista(linhas), [linhas]);
  // o aviso que vale para todas também sobe para o alto
  const todasPodemSair = linhas.length > 0 && linhas.every(l => l.podeVoltar);
  const oQue: OQueMostrar = {
    ...mostrar, mesesComuns, local: comLocal, aviso: !todasPodemSair,
    // com uma caixa só, a frase do alto já diz os meses dela
    envelopes: mostrar.envelopes && linhas.length > 1,
  };
  return (
    <section {...foco} tabIndex={-1} className="card dp-lista afn-lista" aria-label={titulo}>
      {(linhas.length > 0 || vm.selecionando) && (
        <div className="dp-lista-topo">
          {vm.selecionando && vm.marcaveis > 0 && (
            <MarcarTodas nome={vm.marcaveis === 1 ? 'Marcar a caixa' : 'Marcar todas as ' + vm.marcaveis + ' caixas'}
              quantas={vm.marcadas.length} marcaveis={vm.marcaveis} marcarTodas={vm.marcarTodas} desmarcar={vm.desmarcar} />
          )}
          {frase && <h3 className="dp-titulo" aria-live="polite">{frase}</h3>}
          {todasPodemSair && <span className="hint">{linhas.length === 1 ? linhas[0].aviso : 'já podem ser entregues ao cliente'}</span>}
          {vm.selecionando && <Selecao vm={vm} />}
        </div>
      )}
      {!linhas.length ? vazio : vm.estreita ? <Cartoes vm={vm} oQue={oQue} /> : <Tabela vm={vm} oQue={oQue} />}
      <MaisLinhas faltam={vm.faltam} mostrar={vm.mostrarMais} />
    </section>
  );
}

/** O botão que some depois de usado (Devolver, Cancelar) não larga o foco no nada: ele passa para o nome da mesma linha ou, sem
    linha, para a lista. Só age quando ninguém mais pegou o foco (uma janela, o campo da barra). */
function useFocoQueNaoSePerde() {
  const ref = useRef<HTMLElement>(null);
  const ultimo = useRef<{ el: HTMLElement; linha: Element | null } | null>(null);
  useEffect(() => {
    const u = ultimo.current;
    if (!u || u.el.isConnected) return;
    ultimo.current = null;
    if (document.activeElement !== document.body) return;
    const nome = u.linha?.isConnected ? u.linha.querySelector<HTMLElement>('.afn-abre') : null;
    (nome || ref.current)?.focus({ preventScroll: true });
  });
  return {
    ref,
    onFocus(e: FocusEvent<HTMLElement>) { ultimo.current = { el: e.target, linha: e.target.closest('tr, .afn-cartao') }; },
    // saiu por vontade própria; o botão desligado enquanto grava ainda é o dono do foco
    onBlur(e: FocusEvent<HTMLElement>) { if (!e.target.matches(':disabled')) ultimo.current = null; },
  };
}

/** O que se faz com as marcadas; sem nenhuma, o que falta fazer e a saída. */
function Selecao({ vm }: { vm: ArquivoNovo }) {
  const quantas = vm.marcadas.length;
  if (!quantas) {
    return (
      <div className="afn-marcadas">
        <span>{vm.marcaveis ? 'Marque as caixas.' : 'Nenhuma caixa para marcar.'}</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={vm.terminarSelecao}>Cancelar</button>
      </div>
    );
  }
  return (
    <AcoesDasMarcadas quantas={quantas} texto={quantas === 1 ? '1 marcada' : quantas + ' marcadas'} desmarcar={vm.terminarSelecao} rotuloDeDesmarcar="Cancelar">
      <button type="button" className="btn btn-outline btn-sm" onClick={() => vm.abrirMover()}>Mover</button>
      <button type="button" className="btn btn-outline btn-sm" disabled={vm.imprimindo} onClick={() => vm.imprimirEtiquetas()}>{af.rotuloDeImprimirEtiquetas(quantas)}</button>
    </AcoesDasMarcadas>
  );
}

/** "caixa 001 de 2026, PJ-F, 14 EMPRESA": com o tipo, porque o número se repete em cada departamento */
const qualCaixa = (l: af.LinhaDaCaixa) => 'caixa ' + l.numero + ' de ' + l.caixa.ano + ', ' + l.caixa.tipo + ', ' + l.caixa.codigo + ' ' + l.caixa.nome;

const MarcarCaixa = ({ vm, l }: { vm: ArquivoNovo; l: af.LinhaDaCaixa }) => (
  <Marcar nome={'Marcar a ' + qualCaixa(l)} marcado={vm.estaMarcada(l.id)} desligado={!vm.podeMarcar(l)}
    dica={vm.podeMarcar(l) ? undefined : 'Esta caixa já saiu do escritório.'} mudar={() => vm.marcar(l.id)} />
);

/** só os meses diferentes dos que o alto já disse */
const mesesDaLinha = (l: af.LinhaDaCaixa, oQue: OQueMostrar) => (oQue.envelopes && l.meses !== oQue.mesesComuns ? l.meses : '');

/** A caixa em que a pessoa clicou na estante ou na busca fica à vista. */
function useAVista<T extends HTMLElement>(apontada: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => { if (apontada) ref.current?.scrollIntoView?.({ block: 'nearest' }); }, [apontada]);
  return ref;
}

function Tabela({ vm, oQue }: { vm: ArquivoNovo; oQue: OQueMostrar }) {
  // só com o nome na linha, o cabeçalho não diria nada
  const comCabecalho = oQue.tipo || oQue.ano || oQue.caixa || oQue.envelopes || oQue.local;
  return (
    <div className="table-wrap">
      <table className="dp-tabela">
        {comCabecalho && (
          <thead>
            <tr>
              {vm.selecionando && <th className="afn-col-marcar"><span className="sr-only">Marcar</span></th>}
              <th>Empresa</th>
              {oQue.tipo && <th>Tipo</th>}
              {oQue.ano && <th className="num">Ano</th>}
              {oQue.caixa && <th>Caixa</th>}
              {oQue.envelopes && <th>Envelopes</th>}
              {oQue.local && <th>Onde está</th>}
              <th><span className="sr-only">Retirar</span></th>
            </tr>
          </thead>
        )}
        <tbody>{vm.linhasMostradas.map(l => <Linha key={l.id} vm={vm} l={l} oQue={oQue} />)}</tbody>
      </table>
    </div>
  );
}

function Linha({ vm, l, oQue }: { vm: ArquivoNovo; l: af.LinhaDaCaixa; oQue: OQueMostrar }) {
  const apontada = vm.caixaApontada === l.id;
  const ref = useAVista<HTMLTableRowElement>(apontada);
  // a que saiu do escritório e a que já levaram inteira não têm o que retirar
  const podeRetirar = vm.podeMarcar(l) && l.situacao !== 'retirada';
  return (
    <tr ref={ref} className={'dp-linha-abre' + (apontada ? ' afn-apontada' : '')} aria-current={apontada || undefined} onClick={() => vm.abrirCaixa(l.id)}>
      {vm.selecionando && <td className="afn-col-marcar"><MarcarCaixa vm={vm} l={l} /></td>}
      <td className="dp-cliente">
        <div className="afn-lista-nome">
          <button type="button" className="afn-abre" title="Abrir a caixa" onClick={e => { e.stopPropagation(); vm.abrirCaixa(l.id); }}><Empresa codigo={l.caixa.codigo} nome={l.caixa.nome} /></button>
          <CoisasFora vm={vm} fora={l.fora} />
          {oQue.aviso && l.podeVoltar && <span className="hint">{l.aviso}</span>}
        </div>
      </td>
      {oQue.tipo && <td className="fraco">{l.caixa.tipo}</td>}
      {oQue.ano && <td className="num">{l.caixa.ano}</td>}
      {oQue.caixa && <td>{l.numero}</td>}
      {oQue.envelopes && <td>{mesesDaLinha(l, oQue)}</td>}
      {oQue.local && <td className="af-quebra">{l.ondeEsta}{l.localDeAntes && <div className="hint">{l.localDeAntes}</div>}</td>}
      <td>
        {podeRetirar && (
          // abre a caixa já com o "Quem leva" da caixa inteira; os meses ficam logo abaixo
          <button type="button" className="btn btn-outline btn-sm afn-lista-retirar" aria-label={'Retirar a ' + qualCaixa(l)}
            onClick={e => { e.stopPropagation(); vm.abrirCaixa(l.id); vm.hoje.comecarRetirada(null); }}>Retirar</button>
        )}
      </td>
    </tr>
  );
}

function Cartoes({ vm, oQue }: { vm: ArquivoNovo; oQue: OQueMostrar }) {
  return <ul className="afn-cartoes">{vm.linhasMostradas.map(l => <Cartao key={l.id} vm={vm} l={l} oQue={oQue} />)}</ul>;
}

function Cartao({ vm, l, oQue }: { vm: ArquivoNovo; l: af.LinhaDaCaixa; oQue: OQueMostrar }) {
  const apontada = vm.caixaApontada === l.id;
  const ref = useAVista<HTMLLIElement>(apontada);
  const meses = mesesDaLinha(l, oQue);
  const detalhe = [oQue.tipo && l.caixa.tipo, oQue.ano && l.caixa.ano, oQue.caixa && 'Caixa ' + l.numero, meses === 'nenhum' ? 'sem envelopes' : meses].filter(Boolean).join(' · ');
  return (
    <li ref={ref} className={'afn-cartao' + (apontada ? ' afn-apontada' : '')} aria-current={apontada || undefined}>
      {vm.selecionando && <MarcarCaixa vm={vm} l={l} />}
      <div className="afn-cartao-corpo">
        <button type="button" className="afn-abre" onClick={() => vm.abrirCaixa(l.id)}>
          <span><Empresa codigo={l.caixa.codigo} nome={l.caixa.nome} /></span>
          {detalhe && <span className="hint">{detalhe}</span>}
          {oQue.local && <span className="hint">{l.ondeEsta}</span>}
          {oQue.local && l.localDeAntes && <span className="hint">{l.localDeAntes}</span>}
          {oQue.aviso && l.podeVoltar && <span className="hint">{l.aviso}</span>}
        </button>
        <CoisasFora vm={vm} fora={l.fora} />
      </div>
    </li>
  );
}
