// As peças que as listas, as filas, o cadastro e o mover dividem: marcar, o andamento, o que não gravou e o mostrar mais.
import { Alerta } from '@nads/ui';
import type { ArquivoNovo } from '../useArquivoNovo';

/** A caixinha com o alvo de toque folgado. `parcial`: só uma parte está marcada (o traço). */
export function Marcar({ nome, marcado, parcial, desligado, dica, mudar }: { nome: string; marcado: boolean; parcial?: boolean; desligado?: boolean; dica?: string; mudar: (sim: boolean) => void }) {
  return (
    <label className="afn-marcar" title={dica} onClick={e => e.stopPropagation()}>
      <input type="checkbox" checked={marcado && !desligado} disabled={desligado} aria-label={nome}
        ref={el => { if (el) el.indeterminate = !!parcial && !marcado && !desligado; }} onChange={e => mudar(e.target.checked)} />
    </label>
  );
}

/** A caixinha de marcar todas: marcada com todas, o traço com uma parte. `nome`: "Marcar todas as 15 caixas". */
export function MarcarTodas({ nome, quantas, marcaveis, marcarTodas, desmarcar }: { nome: string; quantas: number; marcaveis: number; marcarTodas: () => void; desmarcar: () => void }) {
  return <Marcar nome={nome} marcado={marcaveis > 0 && quantas >= marcaveis} parcial={quantas > 0} desligado={!marcaveis} mudar={sim => (sim ? marcarTodas() : desmarcar())} />;
}

/** A barra do lote; a gravação de uma coisa só não precisa dela. */
export function Andamento({ vm }: { vm: ArquivoNovo }) {
  const a = vm.andamento;
  if (!a || a.total < 2) return null;
  return (
    <div className="afn-andamento">
      <span className="tarefas-barra larga" role="progressbar" aria-valuemin={0} aria-valuemax={a.total} aria-valuenow={a.feitos} aria-valuetext={a.texto} aria-label="Gravando"><span style={{ width: Math.round(100 * a.feitos / a.total) + '%' }} /></span>
      <span className="num">{a.texto}</span>
    </div>
  );
}

export function FalhasDoLote({ falhas, fechar }: { falhas: readonly string[]; fechar: () => void }) {
  if (!falhas.length) return null;
  return (
    <Alerta naLinha className="afn-falhas" titulo={falhas.length === 1 ? 'Uma não foi gravada' : falhas.length + ' não foram gravadas'} onFechar={fechar}>
      <ul>{falhas.map(f => <li key={f}>{f}</li>)}</ul>
    </Alerta>
  );
}

/** O resto da lista, 50 por vez. `artigo`: "os" para os envelopes e os retirados. */
export function MaisLinhas({ faltam, mostrar, artigo = 'as' }: { faltam: number; mostrar: () => void; artigo?: 'as' | 'os' }) {
  if (!faltam) return null;
  return (
    <div className="afn-mais">
      <button type="button" className="btn btn-outline" onClick={mostrar}>{faltam > 50 ? 'Mostrar mais 50 (faltam ' + faltam + ')' : faltam === 1 ? 'Mostrar ' + artigo[0] + ' que falta' : 'Mostrar ' + artigo + ' ' + faltam + ' que faltam'}</button>
    </div>
  );
}

/** Faz a ação do botão e, se a linha dele sumiu, passa o foco para o mesmo botão da linha seguinte (quem usa o teclado segue a pilha). */
export async function seguirNaFila(botao: HTMLElement, acao: () => Promise<unknown>): Promise<void> {
  const botoes = [...(botao.closest('section')?.querySelectorAll<HTMLElement>('[data-segue]') || [])];
  const i = botoes.indexOf(botao);
  const vizinho = botoes[i + 1] || botoes[i - 1];
  await acao();
  window.setTimeout(() => { if (!botao.isConnected && document.activeElement === document.body) vizinho?.focus({ preventScroll: true }); }, 0);
}
