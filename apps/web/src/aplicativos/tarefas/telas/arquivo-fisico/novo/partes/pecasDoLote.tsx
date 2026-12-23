// As peças que as filas, o cadastro e o mover dividem: marcar, o andamento, o que não gravou, o lugar e o mostrar mais.
import type { arquivoFisico as af } from '@nads/core';
import { Alerta, CampoEscolha, Icone } from '@nads/ui';
import type { ReactNode } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import '../filas.css';

/** A caixinha com o alvo de toque folgado. */
export function Marcar({ nome, marcado, desligado, dica, mudar }: { nome: string; marcado: boolean; desligado?: boolean; dica?: string; mudar: (sim: boolean) => void }) {
  return (
    <label className="afn-marcar" title={dica} onClick={e => e.stopPropagation()}>
      <input type="checkbox" checked={marcado && !desligado} disabled={desligado} aria-label={nome} onChange={e => mudar(e.target.checked)} />
    </label>
  );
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

export function MaisLinhas({ faltam, mostrar }: { faltam: number; mostrar: () => void }) {
  if (!faltam) return null;
  return (
    <div className="afn-mais">
      <button type="button" className="btn btn-outline" onClick={mostrar}>{faltam > 50 ? 'Mostrar mais 50 (faltam ' + faltam + ')' : faltam === 1 ? 'Mostrar a que falta' : 'Mostrar as ' + faltam + ' que faltam'}</button>
    </div>
  );
}

/** O filtro de texto da página. */
export function BuscaDaPagina({ vm, exemplo, nome }: { vm: ArquivoNovo; exemplo: string; nome: string }) {
  return (
    <label className="busca-curta dp-busca-larga">
      <Icone nome="search" />
      <input type="text" value={vm.textoDaPagina} onChange={e => vm.mudarTextoDaPagina(e.target.value)} placeholder={exemplo} aria-label={nome} autoComplete="off"
        onKeyDown={e => { if (e.key === 'Escape' && vm.textoDaPagina) { e.preventDefault(); vm.mudarTextoDaPagina(''); } }} />
    </label>
  );
}

/** As ações das marcadas no topo do cartão, ou o "Marcar todos". */
export function AcoesDasMarcadas({ quantas, marcaveis, marcarTodos, desmarcar, children }: { quantas: number; marcaveis: number; marcarTodos: () => void; desmarcar: () => void; children: ReactNode }) {
  return (
    <>
      {quantas < marcaveis && marcaveis > 1 && <button type="button" className="link-btn" onClick={marcarTodos}>{'Marcar todos os ' + marcaveis}</button>}
      {quantas > 0 && (
        <div className="afn-marcadas" role="group" aria-label="Com os marcados">
          {children}
          <button type="button" className="btn btn-ghost btn-sm" onClick={desmarcar}>Desmarcar</button>
        </div>
      )}
    </>
  );
}

const comOAtual = (lista: readonly number[], atual: number | null) => (atual == null || lista.includes(atual) ? [...lista] : [...lista, atual]).sort((a, b) => a - b);

/** A prateleira e a fileira, em dois campos. */
export function EscolherLugar({ mapa, prateleira, fileira, mudar }: { mapa: af.MapaDoArquivo; prateleira: number | null; fileira: number | null; mudar: (l: Partial<af.Lugar>) => void }) {
  return (
    <>
      <div className="field">
        <span className="field-rotulo">Prateleira</span>
        <CampoEscolha rotulo="Prateleira" valor={prateleira == null ? '' : String(prateleira)} onMudar={v => mudar({ prateleira: Number(v) })}
          opcoes={comOAtual(mapa.prateleiras, prateleira).map(n => ({ valor: String(n), rotulo: 'Prateleira ' + n }))} />
      </div>
      <div className="field">
        <span className="field-rotulo">Fileira</span>
        <CampoEscolha rotulo="Fileira" valor={fileira == null ? '' : String(fileira)} onMudar={v => mudar({ fileira: Number(v) })}
          opcoes={comOAtual(mapa.fileiras, fileira).map(n => ({ valor: String(n), rotulo: 'Fileira ' + n }))} />
      </div>
    </>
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
