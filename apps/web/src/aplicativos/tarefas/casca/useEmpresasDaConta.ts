// "Só as minhas empresas" no Concilia aí, no Conciliadorzinho e no Extratudo (29/10/2026: "se eu não sou encarregado dela
// não tem porque eu ter acesso a ela"): a mesma regra das telas da Tarefas (useEmpresasPermitidas), com o operador da conta
// que passou pela trava de acesso. O admin e o diretor, todas; o Fiscal e o Contábil, só as que são o responsável do setor
// no Cadastro; o DP, todas. Nos exemplos não há conta: todas, como antes.
// Imitando alguém da equipe no modo teste (30/11/2026, comum/imitacao.ts), as empresas são as dela.
import { usuarios } from '@nads/core';
import { useImitacao } from '../../../comum/imitacao';
import { useSessao } from '../dados/sessao';
import { useEmpresasPermitidasDoOperador } from '../telas/empresas/andamento';
import { operadorDaConta } from './operador';

export function useEmpresasDaConta() {
  const u = useSessao()?.usuario ?? null;
  const eu = u ? operadorDaConta(u) : null;
  const imitacao = useImitacao();
  return useEmpresasPermitidasDoOperador(imitacao && usuarios.podeImitar(eu) ? imitacao.perfil : eu);
}
