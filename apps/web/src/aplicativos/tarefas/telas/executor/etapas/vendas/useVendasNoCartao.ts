// ViewModel da etapa Vendas no cartão: as bandeiras da maquininha e a conta contábil de cada uma, no Cadastro da empresa (a novidade
// 'bandeiras-no-cadastro'; Vitor, 21/12/2026: "bandeiras, eu acho que deveria estar no cadastro da empresa"; "pede ja o usuario para
// registrar as bandeiras e colocar a conta contabil... ao inves de tentar adivinhar no balancete"). Sem a novidade, undefined: a tela
// Bandeiras de antes; com ela e o Cadastro ainda carregando, null.
import { empresas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useCallback, useMemo, useState } from 'react';
import { useContabilDaEmpresa } from '../../../../../../comum/contabilDaEmpresa';
import { useNovidade } from '../../../../../../comum/novidades';
import { useOperador } from '../../../../casca/operador';
import { useGravarCadastro, useMaquininhaDoCartao, type MaquininhaDoCartao } from '../../../../dados/repo';
import { useContasDoBalancete } from '../../../../etapas/conferencia/importadosNaEtapa';

export type Maquininha = MaquininhaDoCartao;
type Bandeira = empresas.cadastro.BandeiraDoCartao;

/** Tem tudo para a etapa: ao menos uma bandeira, e a conta de cada uma. */
export const maquininhaCompleta = (m: Maquininha) => m.bandeiras.length > 0 && m.bandeiras.every(b => !!m.contas[b]?.trim());

export function useMaquininhaDaEtapa(nome: string, codigo: number | null): Maquininha | null | undefined {
  const doCadastro = useNovidade('bandeiras-no-cadastro');
  const m = useMaquininhaDoCartao(doCadastro ? nome : null, codigo);
  return doCadastro ? m : undefined;
}

/** As contas do plano da empresa (o balancete da Conferência e o dinâmico): só para mostrar o nome da conta digitada. */
function useNomesDasContas(nome: string, codigo: number | null): Map<string, string> {
  const contas = useContasDoBalancete(nome);
  const linhas = useContabilDaEmpresa(nome, codigo).dinamico?.d?.linhas || null;
  return useMemo(() => {
    const nomes = new Map<string, string>();
    for (const c of contas || []) if (c.codigo) nomes.set(c.codigo, c.nome);
    for (const l of linhas || []) if (l.codigo && !nomes.has(l.codigo)) nomes.set(l.codigo, l.descricao);
    return nomes;
  }, [contas, linhas]);
}

/**
 * A primeira vez da etapa: a pessoa marca as bandeiras e digita a conta de cada uma; Salvar grava no Cadastro da empresa (e a
 * etapa segue com elas). Começa com o que o Cadastro já tem.
 */
export function usePrimeiraVez(nome: string, codigo: number | null, atual: Maquininha) {
  const [bandeiras, setBandeiras] = useState<Bandeira[]>(() => [...atual.bandeiras]);
  const [contas, setContas] = useState<Partial<Record<Bandeira, string>>>(() => ({ ...atual.contas }));
  const [salvando, setSalvando] = useState(false);
  const nomes = useNomesDasContas(nome, codigo);
  const gravar = useGravarCadastro();
  const por = useOperador().operador?.nome || '';
  const { toast } = useRetorno();
  const marcadas = empresas.cadastro.BANDEIRAS_DO_CARTAO.filter(b => bandeiras.includes(b.id));
  const faltaConta = marcadas.filter(b => !empresas.cadastro.contaDaBandeiraLimpa(contas[b.id] || ''));
  const salvar = useCallback(async () => {
    setSalvando(true);
    try {
      await gravar(nome, codigo, c => empresas.cadastro.definirMaquininha(c, bandeiras, contas, por, new Date()));
      toast('Bandeiras e contas gravadas no Cadastro da empresa.');
    } catch { toast('Não deu para gravar no Cadastro. Tente de novo.'); }
    setSalvando(false);
  }, [gravar, nome, codigo, bandeiras, contas, por, toast]);
  return {
    todas: empresas.cadastro.BANDEIRAS_DO_CARTAO,
    marcada: (b: Bandeira) => bandeiras.includes(b),
    marcar(b: Bandeira, sim: boolean) { setBandeiras(x => (sim ? [...x, b] : x.filter(y => y !== b))); },
    marcadas,
    conta: (b: Bandeira) => contas[b] || '',
    setConta(b: Bandeira, v: string) { setContas(x => ({ ...x, [b]: v.replace(/[^0-9.-]/g, '') })); },
    /** o nome da conta digitada no plano da empresa (só confere; nada é escolhido sozinho) */
    nomeDaConta: (b: Bandeira) => { const c = (contas[b] || '').trim(); return c ? nomes.get(c) ?? null : null; },
    temPlano: nomes.size > 0,
    pode: marcadas.length > 0 && !faltaConta.length && !salvando,
    falta: !marcadas.length ? 'Marque as bandeiras da maquininha.' : faltaConta.length ? 'Falta a conta da ' + faltaConta.map(b => b.nome).join(', ') + '.' : '',
    salvando,
    salvar,
  };
}
