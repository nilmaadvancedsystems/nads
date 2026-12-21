// ViewModel da etapa Vendas no cartão: as bandeiras do Cadastro da empresa (a novidade 'bandeiras-no-cadastro'; Vitor, 21/12/2026:
// "bandeiras, eu acho que deveria estar no cadastro da empresa, pode tirar daqui"). Sem a novidade, undefined: a tela Bandeiras
// de antes; com ela e o Cadastro ainda carregando, null.
import type { conciliadorzinho as cz } from '@nads/core';
import { useMemo } from 'react';
import { useContabilDaEmpresa } from '../../../../../../comum/contabilDaEmpresa';
import { useNovidade } from '../../../../../../comum/novidades';
import { useBandeirasDoCartao } from '../../../../dados/repo';
import type { ContaDoPlano } from '../../../../etapas/conciliadorzinho/casca/contaDaBandeira';
import { useContasDoBalancete } from '../../../../etapas/conferencia/importadosNaEtapa';

export function useBandeirasDaEtapa(nome: string, codigo: number | null): readonly cz.IdBandeira[] | null | undefined {
  const doCadastro = useNovidade('bandeiras-no-cadastro');
  const bandeiras = useBandeirasDoCartao(doCadastro ? nome : null, codigo) as readonly cz.IdBandeira[] | null;
  return doCadastro ? bandeiras : undefined;
}

/**
 * O plano da empresa para achar a conta de cada bandeira (Vitor, 21/12/2026: "ja tem no balancete, ja puxa isso de uma vez"): as
 * analíticas do balancete da Conferência (com o grupo) e as do dinâmico da tarefa (o Ativo é a classificação que começa por 1).
 */
export function usePlanoDasBandeiras(nome: string, codigo: number | null): ContaDoPlano[] {
  const contas = useContasDoBalancete(nome);
  const linhas = useContabilDaEmpresa(nome, codigo).dinamico?.d?.linhas || null;
  return useMemo(() => {
    const todas = new Map<string, ContaDoPlano>();
    for (const c of contas || []) if (!c.sintetica && c.codigo) todas.set(c.codigo, { codigo: c.codigo, nome: c.nome, ativo: c.grupo === 'Ativo' });
    if (linhas?.length) {
      const comFilhas = new Set<string>();
      for (const l of linhas) { const p = l.classificacao.split('.'); for (let i = 1; i < p.length; i++) comFilhas.add(p.slice(0, i).join('.')); }
      for (const l of linhas) if (l.codigo && !comFilhas.has(l.classificacao) && !todas.has(l.codigo)) todas.set(l.codigo, { codigo: l.codigo, nome: l.descricao, ativo: l.classificacao.startsWith('1') });
    }
    return [...todas.values()];
  }, [contas, linhas]);
}
