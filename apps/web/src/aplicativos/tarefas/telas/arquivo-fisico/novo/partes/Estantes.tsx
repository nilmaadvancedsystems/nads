// As estantes desenhadas: cada uma com a placa no alto, as fileiras (as tábuas) e, em cima de cada uma, uma linha só de
// caixas com o código da empresa: na sala de verdade não há caixa em cima de caixa. Cada prateleira são três juntas, lado a
// lado, e todas as caixas aparecem (o dono, 28/12/2026). A tábua é um botão só; a caixa é um
// desenho dentro dele, e o clique nela abre a fileira já apontando a caixa.
import { arquivoFisico as af } from '@nads/core';
import { useLayoutEffect, useRef, type CSSProperties, type MouseEvent, type RefObject } from 'react';
import { useNavigationType } from 'react-router';
import type { ArquivoNovo } from '../useArquivoNovo';
import { andarComAsSetas } from './andarComAsSetas';
import '../estantes.css';

/** cada prateleira é a junção de três, lado a lado */
const PARTES = [0, 1, 2];
/** quantas caixas cabem em cada parte (o dono, 28/12/2026). O cadastro diz a fileira, e não a parte: elas enchem da esquerda para
    a direita */
const POR_PARTE = 6;
/** as caixas de uma parte; a última fica também com as que passam das 18, para nenhuma sumir */
const daParte = (marcas: readonly af.MarcaDaCaixa[], k: number) => marcas.slice(k * POR_PARTE, k === PARTES.length - 1 ? undefined : (k + 1) * POR_PARTE);

/** `quais`: só estas prateleiras (a da fileira aberta, em cima da lista); sem ele, todas (no celular, a escolhida), uma embaixo
    da outra. Na busca, só as que têm caixa acesa: assim ela aparece sem rolar. */
export function Estantes({ vm, quais }: { vm: ArquivoNovo; quais?: readonly number[] }) {
  const { acesas, mapa } = vm;
  const mostradas = quais ?? (vm.estreita ? [vm.prateleira] : mapa.prateleiras);
  const aparece = (coluna: number) => coluna >= 0 && (!acesas || mapa.linhas.some(l => acesas.locais.has(l[coluna].local)));
  return <>{mostradas.map(p => mapa.prateleiras.indexOf(p)).filter(aparece).map(j => <Estante key={j} vm={vm} coluna={j} sozinha={!!quais} />)}</>;
}

/** Quem abriu a fileira pela sala continua nas setas: a tábua sumiu com ela, e o foco vai para a mesma, aqui ao lado. Antes do
    useEffect da barra, que só pega o foco perdido; ao abrir pelo endereço ou voltar (POP), quem pega é ela. */
function useFocoNaAberta(tabela: RefObject<HTMLTableElement | null>, sozinha: boolean) {
  const veioDeUmClique = useNavigationType() !== 'POP';
  const deve = useRef(sozinha && veioDeUmClique);
  useLayoutEffect(() => {
    if (deve.current && document.activeElement === document.body) tabela.current?.querySelector<HTMLElement>('.afn-tabua[aria-current]')?.focus({ preventScroll: true });
  }, [tabela]);
}

/** Uma prateleira. `sozinha`: fora da sala, ela mesma ouve as setas (na sala quem ouve é a página, para passar de uma à outra). */
function Estante({ vm, coluna, sozinha }: { vm: ArquivoNovo; coluna: number; sozinha: boolean }) {
  const { mapa } = vm;
  const tabela = useRef<HTMLTableElement>(null);
  useFocoNaAberta(tabela, sozinha);
  const { prateleira, anoDaPlaca } = mapa.resumoDasPrateleiras[coluna];
  // a parte mais cheia, para a largura mínima
  const porParte = Math.max(POR_PARTE, ...mapa.linhas.map(l => daParte(l[coluna].marcas, PARTES.length - 1).length));
  return (
    <div className="afn-estante">
      <table ref={tabela} data-por-tabela={1} style={{ '--por-parte': porParte } as CSSProperties} className={'afn-estantes' + (vm.acesas ? ' buscando' : '')} onKeyDown={sozinha ? andarComAsSetas : undefined}>
        <thead>
          <tr>
            <th scope="col" className="afn-num">Fileira</th>
            <th scope="col">
              <span className="afn-placa"><span>Prateleira {prateleira}</span>{anoDaPlaca != null && <> <span className="fraco">{anoDaPlaca}</span></>}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {mapa.linhas.map((celulas, i) => (
            <tr key={mapa.fileiras[i]}>
              <th scope="row" className={'afn-num' + (ehAAberta(vm, celulas[coluna]) ? ' aberta' : '')}>{mapa.fileiras[i]}</th>
              <td><Tabua vm={vm} c={celulas[coluna]} celula={i + '-' + coluna} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const mesmoLugar = (a: af.Lugar | null, b: af.Lugar) => a?.prateleira === b.prateleira && a.fileira === b.fileira;
const ehAAberta = (vm: ArquivoNovo, c: af.CelulaDoMapa) => mesmoLugar(vm.lugar, c.lugar);

/** O aviso cabe à direita das caixas em até duas linhas ("565 com" e "Clara"): o espaço mais perto do meio é o único que quebra. */
function emDuasLinhas(texto: string) {
  const meio = texto.length / 2;
  const espacos = [...texto.matchAll(/ /g)].map(m => m.index);
  const quebra = espacos.sort((a, b) => Math.abs(a - meio) - Math.abs(b - meio))[0];
  return texto.replace(/ /g, (_, i: number) => (i === quebra ? ' ' : '\u00a0'));
}

function Tabua({ vm, c, celula }: { vm: ArquivoNovo; c: af.CelulaDoMapa; celula: string }) {
  // o aviso fica junto da última caixa
  const ultima = Math.min(PARTES.length, Math.max(1, Math.ceil(c.marcas.length / POR_PARTE))) - 1;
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
      {PARTES.map(k => (
        <span key={k} className="afn-parte">
          <span className="afn-caixas" style={{ '--quantas': Math.min(POR_PARTE, daParte(c.marcas, k).length) } as CSSProperties}>
            {daParte(c.marcas, k).map(m => <span key={m.id} className={classeDaCaixa(m, !!vm.acesas?.ids.has(m.id), m.id === vm.caixaApontada)} data-caixa={m.id} title={m.nome}>{m.codigo}</span>)}
          </span>
          {k === ultima && (c.outrosAnos || c.retiradoCurto) && (
            <span className="afn-excecao">
              {c.outrosAnos && <span>{emDuasLinhas(c.outrosAnos)}</span>}
              {c.retiradoCurto && <span className="afn-retirado">{emDuasLinhas(c.retiradoCurto)}</span>}
            </span>
          )}
        </span>
      ))}
    </button>
  );
}

const classeDaCaixa = (m: af.MarcaDaCaixa, achada: boolean, apontada: boolean) =>
  'afn-caixa' + (m.estado === 'no-lugar' ? '' : ' ' + m.estado) + (achada ? ' achada' : '') + (apontada ? ' apontada' : '') + (m.codigo > 999 ? ' comprido' : '');
