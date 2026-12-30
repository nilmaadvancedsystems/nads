// O que o cadastro da empresa diz sobre a relação de documentos, para ler os arquivos que o cliente mandou (29/12/2026): o nome
// do banco pelo id que vem no nome do arquivo ("Relação 11-2026 extrato-sicoob - …") e o visto que a equipe deu no documento
// (Documentos › Relação do mês). É o mesmo cadastro que monta a relação.
import { empresas as em, formatos } from '@nads/core';
import { useBancosDoEntregas, useTodosOsCadastros } from '../../../dados/repo';

export function useCadastroDaRelacao() {
  const cadastros = useTodosOsCadastros();
  const doEntregas = useBancosDoEntregas();
  const de = (nome: string) => cadastros.porId.get(formatos.slug(nome));
  return {
    /** o nome do banco no cadastro ('' quando o cadastro não tem esse id) */
    banco(e: { codigo: number; nome: string }, id: string): string {
      const bancos = de(e.nome)?.bancos ?? em.cadastro.juntarComEntregas(em.cadastro.pontoDePartida(e.codigo, []), doEntregas.porCodigo.get(e.codigo) ?? null);
      return bancos.find(b => b.id === id)?.nome ?? '';
    },
    /** a equipe já marcou este documento do mês como conferido */
    conferido: (nome: string, competencia: string, item: string): boolean => (de(nome)?.relacaoConferidos ?? []).includes(competencia + ':' + item),
  };
}
