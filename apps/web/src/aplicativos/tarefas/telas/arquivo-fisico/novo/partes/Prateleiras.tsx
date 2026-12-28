// A sala: o arquivo como ele é. As prateleiras uma embaixo da outra e, no fim, o que não está nelas. No celular, uma estante por vez.
import { useEffect, useRef } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { andarComAsSetas } from './andarComAsSetas';
import { Estantes } from './Estantes';
import '../estantes.css';

/** ao voltar de uma fileira, a sala mostra e foca a tábua dela (só se o foco se perdeu ou ficou guardado na barra, que só
    recebe foco pelo código: quem está digitando continua onde está) */
function useFocoNaUltima() {
  const sala = useRef<HTMLElement>(null);
  useEffect(() => {
    const com = document.activeElement;
    if (com && com !== document.body && !com.matches('[tabindex="-1"]')) return;
    const tabua = sala.current?.querySelector<HTMLButtonElement>('[data-ultima]');
    tabua?.focus({ preventScroll: true });
    // o jsdom não tem o scrollIntoView
    tabua?.scrollIntoView?.({ block: 'center' });
  }, []);
  return sala;
}

export function Sala({ vm }: { vm: ArquivoNovo }) {
  const sala = useFocoNaUltima();
  const { mapa } = vm;
  const verTodas = () => { vm.limparFiltro(); vm.verLista(); };
  return (
    <section ref={sala} aria-label="Prateleiras" onKeyDown={andarComAsSetas}>
      {vm.estreita && <QualPrateleira vm={vm} />}
      <Estantes vm={vm} />
      {mapa.total === 0 ? <p className="hint">Nenhuma caixa ainda. Escolha uma fileira para cadastrar a primeira.</p> : (
        <div className="afn-embaixo">
          {mapa.rotuloForaDasPrateleiras && <button type="button" className="link-btn afn-soltas" onClick={vm.verSoltas}>{mapa.rotuloForaDasPrateleiras}</button>}
          {mapa.rotuloDeTodas && <button type="button" className="link-btn" onClick={verTodas}>{mapa.rotuloDeTodas}</button>}
        </div>
      )}
    </section>
  );
}

function QualPrateleira({ vm }: { vm: ArquivoNovo }) {
  return (
    <div className="afn-quais" role="group" aria-label="Prateleira">
      {vm.mapa.resumoDasPrateleiras.map(({ prateleira: p, anoDaPlaca }) => (
        <button key={p} type="button" className={'chip-f' + (p === vm.prateleira ? ' on' : '')} aria-pressed={p === vm.prateleira}
          aria-label={'Prateleira ' + p + (anoDaPlaca == null ? '' : ', ' + anoDaPlaca)} onClick={() => vm.escolherPrateleira(p)}>
          <strong>{p}</strong><span>{anoDaPlaca}</span>
        </button>
      ))}
    </div>
  );
}
