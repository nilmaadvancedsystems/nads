// ViewModel das pendências das certidões no Painel do Início (01/12/2026, o dono: "quero que apareça na tela da pessoa
// responsável pela empresa"). O robô das certidões grava, no resumo da empresa, o que o órgão respondeu quando a certidão não
// sai por pendência (débito na prefeitura, impedimento no FGTS, pendência na SEF-MG). Aqui: cada pessoa vê as das empresas em
// que é a responsável do Fiscal no Cadastro, e só elas, sem exceção para o admin (o dono: "até eu que não tenho nenhuma
// aparece"; "tira a exceção"). A empresa sem responsável no Fiscal não aparece para ninguém até alguém escolher no Cadastro.
import { tarefas } from '@nads/core';
import { useRepo, useSieg } from '../../dados/repo';
import { useEmpresasDaPessoa } from '../empresas/andamento';

export interface LinhaDaPendencia {
  chave: string;
  /** "149 ROSILENE MARQUES MARTINS - ME" */
  empresa: string;
  /** "Débito na prefeitura (certidão municipal)" */
  rotulo: string;
  /** o que o órgão respondeu */
  texto: string;
  /** "01/12" */
  quando: string;
  /** para quem vê todas: o responsável do Fiscal ('' na própria) */
  responsavel: string;
}

const diaEMes = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '');

export function usePendenciasDoInicio(): { carregado: boolean; titulo: string; linhas: LinhaDaPendencia[] } {
  const sieg = useSieg();
  const daPessoa = useEmpresasDaPessoa();
  const empresas = useRepo().listarEmpresas();
  const { carregado, lista } = sieg.pendenciasDasCertidoes();
  const porCodigo = new Map(empresas.filter(e => e.codigo != null).map(e => [Number(e.codigo), e.nome]));
  const linhas = lista
    .map(p => {
      const emp = { nome: porCodigo.get(p.codigo) || p.empresa, codigo: p.codigo };
      return { p, emp, minha: daPessoa.minha(emp, 'fiscal'), responsavel: daPessoa.responsavel(emp, 'fiscal') };
    })
    // só as da própria pessoa, sem exceção para o admin (o dono, 01/12/2026: "tira a exceção")
    .filter(x => x.minha)
    .map(({ p, emp }): LinhaDaPendencia => ({
      chave: p.codigo + '|' + p.orgao,
      empresa: p.codigo + ' ' + (emp.nome || 'Empresa ' + p.codigo),
      rotulo: tarefas.certidoes.ROTULO_DA_PENDENCIA[p.orgao],
      texto: p.texto,
      quando: diaEMes(p.em),
      responsavel: '',
    }));
  return {
    carregado: carregado && daPessoa.carregada,
    titulo: 'Pendências das minhas empresas',
    linhas,
  };
}
