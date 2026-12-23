// A abertura: o arquivo como ele é na sala. As colunas são as prateleiras e as linhas são as fileiras; cada célula abre as
// caixas dela. No celular, uma prateleira por vez.
import type { arquivoFisico as af } from '@nads/core';
import { Icone } from '@nads/ui';
import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';

/** ao voltar de uma fileira, o foco cai nela (só se o foco se perdeu: quem está digitando continua onde está) */
function useFocoNaUltima() {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!document.activeElement || document.activeElement === document.body) caixa.current?.querySelector<HTMLButtonElement>('[data-ultima]')?.focus({ preventScroll: true });
  }, []);
  return caixa;
}

const PASSOS: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
/** as setas andam de célula em célula; o Tab continua na ordem natural */
function andarComAsSetas(e: KeyboardEvent<HTMLElement>) {
  const passo = PASSOS[e.key];
  const de = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-celula]') : null;
  if (!passo || !de) return;
  const [linha, coluna] = (de.dataset.celula || '').split('-').map(Number);
  const para = e.currentTarget.querySelector<HTMLElement>('[data-celula="' + (linha + passo[0]) + '-' + (coluna + passo[1]) + '"]');
  if (!para) return;
  e.preventDefault();
  para.focus();
}

export function Prateleiras({ vm }: { vm: ArquivoNovo }) {
  const caixa = useFocoNaUltima();
  const { mapa } = vm;
  return (
    <section className="card dp-lista" aria-label="Prateleiras">
      <div ref={caixa}>{vm.estreita ? <UmaPrateleira vm={vm} /> : <Grade vm={vm} />}</div>
      {mapa.rotuloForaDasPrateleiras && (
        <div className="afn-soltas"><button type="button" className="link-btn" onClick={vm.verSoltas}>{mapa.rotuloForaDasPrateleiras}</button></div>
      )}
    </section>
  );
}

const ehAUltima = (vm: ArquivoNovo, c: af.CelulaDoMapa) => (vm.ultimoLugar?.prateleira === c.lugar.prateleira && vm.ultimoLugar.fileira === c.lugar.fileira ? true : undefined);

function Grade({ vm }: { vm: ArquivoNovo }) {
  const { mapa } = vm;
  return (
    <div className="table-wrap afn-mapa-caixa">
      <table className="afn-mapa" onKeyDown={andarComAsSetas}>
        <thead><tr><td />{mapa.prateleiras.map(p => <th key={p} scope="col">Prateleira {p}</th>)}</tr></thead>
        <tbody>
          {mapa.linhas.map((celulas, i) => (
            <tr key={mapa.fileiras[i]}>
              <th scope="row">Fileira {mapa.fileiras[i]}</th>
              {celulas.map((c, j) => (
                <td key={c.local}>
                  <button type="button" className="afn-celula" data-celula={i + '-' + j} data-ultima={ehAUltima(vm, c)} aria-label={c.nome} title={c.titulo || undefined} onClick={() => vm.verFileira(c.lugar)}>
                    <Conteudo c={c} />
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Conteudo = ({ c }: { c: af.CelulaDoMapa }) => (
  <>
    <span className={c.caixas ? undefined : 'fraco'}>{c.rotulo}</span>
    {c.rotuloDeFora && <span className="afn-perigo">{c.rotuloDeFora}</span>}
  </>
);

function UmaPrateleira({ vm }: { vm: ArquivoNovo }) {
  const { mapa, prateleira } = vm;
  const coluna = mapa.prateleiras.indexOf(prateleira);
  return (
    <>
      <div className="chip-row afn-chips" role="group" aria-label="Prateleira">
        <span className="hint" aria-hidden="true">Prateleira</span>
        {mapa.prateleiras.map(p => <button key={p} type="button" className={'chip-f' + (p === prateleira ? ' on' : '')} aria-pressed={p === prateleira} aria-label={'Prateleira ' + p} onClick={() => vm.escolherPrateleira(p)}>{p}</button>)}
      </div>
      <ul className="afn-cartoes" onKeyDown={andarComAsSetas}>
        {mapa.linhas.map((celulas, i) => {
          const c = celulas[coluna];
          return (
            <li key={c.local}>
              <button type="button" className="afn-fileira" data-celula={i + '-0'} data-ultima={ehAUltima(vm, c)} aria-label={c.nome} onClick={() => vm.verFileira(c.lugar)}>
                <strong>Fileira {c.lugar.fileira}</strong><Conteudo c={c} /><Icone nome="chevronRight" width={16} height={16} />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
