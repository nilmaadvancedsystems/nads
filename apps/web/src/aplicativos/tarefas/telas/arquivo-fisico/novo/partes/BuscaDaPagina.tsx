// O que as três páginas das filas dividem: o filtro de texto, o alto do cartão e o nome do grupo.
import { BotaoIcone, Icone } from '@nads/ui';
import type { ReactNode } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';

/** Até aqui a lista se lê de uma vez, sem filtrar. */
const LINHAS_SEM_FILTRO = 10;

/** O filtro de texto da página. Com `linhas`, só aparece quando a lista é comprida (ou já há texto escrito). */
export function BuscaDaPagina({ vm, exemplo, nome, linhas }: { vm: ArquivoNovo; exemplo: string; nome: string; linhas?: number }) {
  if (linhas != null && linhas <= LINHAS_SEM_FILTRO && !vm.textoDaPagina) return null;
  return (
    <label className="busca-curta dp-busca-larga">
      <Icone nome="search" />
      <input type="text" value={vm.textoDaPagina} onChange={e => vm.mudarTextoDaPagina(e.target.value)} placeholder={exemplo} aria-label={nome} autoComplete="off"
        onKeyDown={e => { if (e.key === 'Escape' && vm.textoDaPagina) { e.preventDefault(); vm.mudarTextoDaPagina(''); } }} />
    </label>
  );
}

/** O alto do cartão: quantas linhas há, o que fazer com as marcadas (children), o filtro e o Atualizar. */
export function TopoDaFila({ vm, contagem, todas, busca, children }: {
  vm: ArquivoNovo;
  /** "7 envelopes"; '' sem nada */
  contagem: string;
  /** a caixinha de marcar todas, onde a lista não tem o cabeçalho que a leva: nos cartões e em Retirados */
  todas?: ReactNode;
  busca: ReactNode;
  children?: ReactNode;
}) {
  if (!contagem && vm.exemplos && !vm.textoDaPagina) return null;
  return (
    <div className="dp-lista-topo afn-fila-topo">
      {todas}
      {contagem && <h3 className="dp-titulo">{contagem}</h3>}
      {children}
      <span className="tarefas-barra-espaco" />
      {busca}
      {!vm.exemplos && <BotaoIcone icone="repeat" titulo="Atualizar" className="afn-fila-atualizar" disabled={vm.lendo} onClick={vm.reler} />}
    </div>
  );
}

/** "Marcar os 3": só no grupo em que há mais de um para marcar. */
export function MarcarOGrupo({ ids, artigo, nome, estaMarcado, marcar }: { ids: readonly string[]; artigo: 'os' | 'as'; nome: string; estaMarcado: (id: string) => boolean; marcar: (ids: readonly string[], sim: boolean) => void }) {
  if (ids.length < 2) return null;
  const todos = ids.every(estaMarcado);
  const texto = (todos ? 'Desmarcar ' : 'Marcar ') + artigo + ' ' + ids.length;
  return <button type="button" className="link-btn afn-fila-marcar" aria-label={texto + ': ' + nome} onClick={e => { e.stopPropagation(); marcar(ids, !todos); }}>{texto}</button>;
}
