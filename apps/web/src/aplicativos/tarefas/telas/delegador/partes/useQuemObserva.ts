// Quem escreveu cada observação da conta no checklist (11/12/2026): a pessoa deste login, a equipe para escolher e o nome e a foto.
import { usuarios } from '@nads/core';
import { useNovidade } from '../../../../../comum/novidades';
import { useAcesso, useTarefasDelegadas } from '../../../dados/repo';

export interface QuemObserva {
  ligado: boolean; eu: { uid: string; nome: string } | null;
  equipe: { uid: string; nome: string; voce: boolean }[];
  de: (uid: string) => { nome: string; primeiro: string; foto: string | null; iniciais: string };
}

export function useQuemObserva(): QuemObserva {
  const ligado = useNovidade('observacao-por-pessoa');
  const eu = useTarefasDelegadas().eu();
  const { lista, docs } = useAcesso().equipe();
  return {
    ligado, eu,
    /** a equipe ativa, quem está no login primeiro */
    equipe: eu ? [{ uid: eu.uid, nome: eu.nome, voce: true }, ...lista.filter(u => u.ativo && u.uid !== eu.uid).map(u => ({ uid: u.uid, nome: u.nome, voce: false }))] : [],
    de(uid: string) {
      const nome = lista.find(u => u.uid === uid)?.nome || (uid === eu?.uid ? eu.nome : 'Outra pessoa');
      return { nome, primeiro: nome.split(' ')[0], foto: String(docs[uid]?.fotoPerfil || '') || null, iniciais: usuarios.iniciais(nome) };
    },
  };
}
