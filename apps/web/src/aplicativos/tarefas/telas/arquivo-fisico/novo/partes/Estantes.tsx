// As estantes desenhadas: cada uma com a placa no alto, as fileiras (as tábuas) e, em cima de cada uma, uma linha só de
// caixas com o código da empresa: na sala de verdade não há caixa em cima de caixa. A tábua é um botão só; a caixa é um
// desenho dentro dele, e o clique nela abre a fileira já apontando a caixa.
import { arquivoFisico as af } from '@nads/core';
import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { andarComAsSetas } from './andarComAsSetas';
import '../estantes.css';

/** a largura da caixa (a mesma de estantes.css) e o vão entre elas */
const CAIXA = 26, CAIXA_NO_CELULAR = 30, VAO = 2;
/** o que pode faltar na linha sem perder uma caixa: elas encolhem uma fração de pixel cada */
const FOLGA = 2;
/** sem como medir (nos testes) */
const POR_LINHA = 10;

/** `quais`: só estas prateleiras (a da fileira aberta, ao lado da lista); sem ele, todas (no celular, a escolhida). */
export function Estantes({ vm, quais }: { vm: ArquivoNovo; quais?: readonly number[] }) {
  const mostradas = quais ?? (vm.estreita ? [vm.prateleira] : vm.mapa.prateleiras);
  const porTabela = quais || vm.estreita ? mostradas.length : vm.media ? 2 : 3;
  const grupos: number[][] = [];
  for (let i = 0; i < mostradas.length; i += porTabela) grupos.push(mostradas.slice(i, i + porTabela));
  return <>{grupos.map((g, i) => <Tabela key={i} vm={vm} prateleiras={g} sobra={porTabela - g.length} sozinha={!!quais} />)}</>;
}

/** Quantas caixas cabem na tábua, pela largura dela agora (todas as da tabela têm a mesma). */
function usePorLinha(caixa: number) {
  const tabela = useRef<HTMLTableElement>(null);
  const [porLinha, setPorLinha] = useState(POR_LINHA);
  useLayoutEffect(() => {
    const el = tabela.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const medir = () => {
      const tabua = el.querySelector<HTMLElement>('.afn-tabua');
      if (!tabua?.offsetWidth) return;
      const { paddingLeft, paddingRight } = getComputedStyle(tabua);
      const largura = tabua.offsetWidth - (parseFloat(paddingLeft) || 0) - (parseFloat(paddingRight) || 0);
      setPorLinha(Math.floor((largura + VAO + FOLGA) / (caixa + VAO)));
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, [caixa]);
  return { tabela, porLinha };
}

/** As estantes lado a lado numa tabela só: é ela que alinha as tábuas da mesma fileira. `sobra`: as que faltam para encher.
    `sozinha`: fora da sala, ela mesma ouve as setas (na sala quem ouve é a página, para passar de uma tabela à outra). */
function Tabela({ vm, prateleiras, sobra, sozinha }: { vm: ArquivoNovo; prateleiras: readonly number[]; sobra: number; sozinha: boolean }) {
  const { mapa } = vm;
  const { tabela, porLinha } = usePorLinha(vm.estreita ? CAIXA_NO_CELULAR : CAIXA);
  const colunas = prateleiras.map(p => mapa.prateleiras.indexOf(p)).filter(j => j >= 0);
  return (
    <table ref={tabela} className={'afn-estantes' + (vm.acesas ? ' buscando' : '')} onKeyDown={sozinha ? andarComAsSetas : undefined}>
      <thead>
        <tr>
          <th scope="col" className="afn-num">Fileira</th>
          {colunas.map(j => {
            const { prateleira, anoDaPlaca } = mapa.resumoDasPrateleiras[j];
            return (
              <th key={prateleira} scope="col">
                <span className="afn-placa"><span>Prateleira {prateleira}</span>{anoDaPlaca != null && <> <span className="fraco">{anoDaPlaca}</span></>}</span>
              </th>
            );
          })}
          {sobra > 0 && <td colSpan={sobra} />}
        </tr>
      </thead>
      <tbody>
        {mapa.linhas.map((celulas, i) => (
          <tr key={mapa.fileiras[i]}>
            <th scope="row" className={'afn-num' + (colunas.some(j => ehAAberta(vm, celulas[j])) ? ' aberta' : '')}>{mapa.fileiras[i]}</th>
            {colunas.map(j => <td key={celulas[j].local}><Tabua vm={vm} c={celulas[j]} celula={i + '-' + j} porLinha={porLinha} /></td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const mesmoLugar = (a: af.Lugar | null, b: af.Lugar) => a?.prateleira === b.prateleira && a.fileira === b.fileira;
const ehAAberta = (vm: ArquivoNovo, c: af.CelulaDoMapa) => mesmoLugar(vm.lugar, c.lugar);

function Tabua({ vm, c, celula, porLinha }: { vm: ArquivoNovo; c: af.CelulaDoMapa; celula: string; porLinha: number }) {
  const { visiveis, mais } = af.caixasAVista(c.marcas, porLinha, vm.acesas?.ids);
  const achada = !!vm.acesas?.locais.has(c.local);
  const abrir = (e: MouseEvent<HTMLButtonElement>) => {
    const caixa = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-caixa]')?.dataset.caixa : undefined;
    // com uma fileira já aberta, a estante ao lado troca de fileira sem empilhar no histórico
    if (caixa) vm.verFileira(c.lugar, !!vm.lugar, caixa);
    else if (vm.lugar) vm.verFileira(c.lugar, true);
    else vm.verFileira(c.lugar);
  };
  return (
    <button type="button" className={'afn-tabua' + (achada ? ' achada' : '')} data-celula={celula} data-ultima={mesmoLugar(vm.ultimoLugar, c.lugar) || undefined}
      aria-label={c.nome + (achada ? ', está aqui' : '')} aria-current={ehAAberta(vm, c) || undefined} title={c.titulo || undefined} onClick={abrir}>
      <span className="afn-caixas">
        {visiveis.map(m => <span key={m.id} className={classeDaCaixa(m, !!vm.acesas?.ids.has(m.id))} data-caixa={m.id} title={m.nome}>{m.codigo}</span>)}
        {mais > 0 && <span className="afn-e-mais">+{mais}</span>}
      </span>
      {(c.outrosAnos || c.retiradoCurto) && (
        <span className="afn-excecao">
          {c.outrosAnos && <span>{c.outrosAnos}</span>}
          {c.retiradoCurto && <span className="afn-retirado">{c.retiradoCurto}</span>}
        </span>
      )}
    </button>
  );
}

const classeDaCaixa = (m: af.MarcaDaCaixa, achada: boolean) =>
  'afn-caixa' + (m.estado === 'no-lugar' ? '' : ' ' + m.estado) + (achada ? ' achada' : '') + (m.codigo > 999 ? ' comprido' : '');
