// O painel da lista de empresas do Infinitus (17/12/2026, como o Mister: "Lançamentos conciliados (%)" e "Exportação/Período"):
// o resumo do mês de cada empresa, somando as contas bancárias, de um documento só (extrator/_resumo/lancatudo/{aaaa-mm}).
// 18/12/2026, o fechamento do mês: o que falta em cada empresa (com o Cadastro que a lista já lê; nenhuma leitura a mais).
import { formatos, lancatudo as lt, type empresas } from '@nads/core';
import { useMemo } from 'react';
import { useRepoLancatudo, useTodosOsCadastros } from '../../dados/repo';
import { useEmpresasDaPessoa, useEmpresasPermitidas } from '../empresas/andamento';
import { contagemDoFechamento, rotuloDoFechamento, tituloDoFechamento } from './fechamentoDaTela';

export interface ResumoDaEmpresa extends lt.FechamentoDaEmpresa {
  /** a coluna "O que falta": as faltas, ou o rótulo da situação */
  texto: string;
  /** o title: todas as faltas e o que não se sabe */
  titulo: string;
}

export function usePainelDoInfinitus(competencia: string) {
  const repo = useRepoLancatudo();
  const r = repo.resumos(competencia);
  // quem vê quais empresas (17/12/2026, como o Mister: cada usuário só as dele): a mesma regra do Fiscal e do Contábil no nads —
  // o responsável no Cadastro vê as suas; o diretor e o sênior, as da equipe; o admin, todas
  const permitidas = useEmpresasPermitidas();
  const daPessoa = useEmpresasDaPessoa();
  // o Cadastro de todas (já lido para a regra acima): pelo código e pelo nome, como na Andamento
  const cadastros = useTodosOsCadastros();
  const porCodigo = useMemo(() => {
    const m = new Map<number, empresas.cadastro.CadastroDaEmpresa>();
    for (const c of cadastros.porId.values()) if (c.codigo != null) m.set(c.codigo, c);
    return m;
  }, [cadastros.porId]);
  const cadastroDe = (codigo: number, nome: string) => porCodigo.get(codigo) || cadastros.porId.get(formatos.slug(nome)) || null;

  function resumoDe(codigo: number, nome: string): ResumoDaEmpresa {
    const c = cadastroDe(codigo, nome);
    const f = lt.fechamentoDaEmpresa({
      bancosDoCadastro: c?.bancos ? c.bancos.map(b => ({ id: b.id, nome: b.nome, contaContabil: b.contaContabil, desde: b.desde, ate: b.ate })) : null,
      guardados: r.porEmpresa.get(codigo),
      // sem o Cadastro (ou antes de ele chegar) não se sabe do CNPJ
      cnpj: c ? c.cnpj || c.receita?.cnpj || '' : null,
      noSci: !!c?.noSci,
      competencia,
    });
    return { ...f, texto: rotuloDoFechamento(f), titulo: tituloDoFechamento(f) };
  }

  return {
    carregado: r.carregado,
    // enquanto o Cadastro não chega, todas (para a lista não piscar vazia)
    pode: (e: { nome: string; codigo: number | null }) => !permitidas.carregada || permitidas.pode(e),
    soAsMinhas: permitidas.filtra,
    quemCuida: (e: { nome: string; codigo: number | null }) => daPessoa.responsavel(e, 'contabil') || '',
    /** o fechamento da empresa no mês */
    resumoDe,
    /** quantas empresas da lista em cada filtro (sem as "no SCI") */
    contagem: (lista: readonly { codigo: number; nome: string }[]) => contagemDoFechamento(lista.map(e => resumoDe(e.codigo, e.nome).situacao)),
  };
}
