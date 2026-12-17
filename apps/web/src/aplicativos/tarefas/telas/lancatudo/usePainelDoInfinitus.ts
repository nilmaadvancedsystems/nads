// O painel da lista de empresas do Infinitus (17/12/2026, como o Mister: "Lançamentos conciliados (%)" e "Exportação/Período"):
// o resumo do mês de cada empresa, somando as contas bancárias, de um documento só (extrator/_resumo/lancatudo/{aaaa-mm}).
import { useRepoLancatudo } from '../../dados/repo';
import { useEmpresasDaPessoa, useEmpresasPermitidas } from '../empresas/andamento';

export interface ResumoDaEmpresa { linhas: number; pendentes: number; pct: number; exportadoEm: string | null; exportadoPor: string; bancos: number }

export function usePainelDoInfinitus(competencia: string) {
  const repo = useRepoLancatudo();
  const r = repo.resumos(competencia);
  // quem vê quais empresas (17/12/2026, como o Mister: cada usuário só as dele): a mesma regra do Fiscal e do Contábil no nads —
  // o responsável no Cadastro vê as suas; o diretor e o sênior, as da equipe; o admin, todas
  const permitidas = useEmpresasPermitidas();
  const daPessoa = useEmpresasDaPessoa();
  return {
    carregado: r.carregado,
    // enquanto o Cadastro não chega, todas (para a lista não piscar vazia)
    pode: (e: { nome: string; codigo: number | null }) => !permitidas.carregada || permitidas.pode(e),
    soAsMinhas: permitidas.filtra,
    quemCuida: (e: { nome: string; codigo: number | null }) => daPessoa.responsavel(e, 'contabil') || '',
    /** o resumo da empresa no mês; null = ninguém abriu este mês dela no Infinitus ainda */
    resumoDe(codigo: number): ResumoDaEmpresa | null {
      const bancos = Object.values(r.porEmpresa.get(codigo) || {});
      if (!bancos.length) return null;
      const linhas = bancos.reduce((s, b) => s + b.linhas, 0);
      const prontas = bancos.reduce((s, b) => s + b.prontas, 0);
      const ultima = bancos.filter(b => b.exportadoEm).sort((a, b) => (b.exportadoEm || '').localeCompare(a.exportadoEm || ''))[0];
      return {
        linhas, pendentes: bancos.reduce((s, b) => s + b.pendentes, 0), pct: linhas ? Math.floor((prontas / linhas) * 100) : 0,
        exportadoEm: ultima?.exportadoEm || null, exportadoPor: ultima?.exportadoPor || '', bancos: bancos.length,
      };
    },
  };
}
