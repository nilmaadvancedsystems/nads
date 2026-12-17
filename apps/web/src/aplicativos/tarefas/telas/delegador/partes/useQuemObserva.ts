// Quem escreveu cada observação da conta no checklist (11/12/2026): a pessoa deste login e o nome e a foto.
import { usuarios } from '@nads/core';
import { useNovidade } from '../../../../../comum/novidades';
import { useAcesso, useTarefasDelegadas } from '../../../dados/repo';

export interface QuemObserva {
  ligado: boolean; eu: { uid: string; nome: string } | null;
  de: (uid: string) => { nome: string; primeiro: string; foto: string | null; iniciais: string };
  /** o uid de quem tem esse nome ('' = não achei) */ uidDe: (nome: string) => string;
}

export function useQuemObserva(): QuemObserva {
  const ligado = useNovidade('observacao-por-pessoa');
  const eu = useTarefasDelegadas().eu();
  const { lista, docs } = useAcesso().equipe();
  return {
    ligado, eu,
    uidDe(nome: string) { return lista.find(u => u.nome === nome)?.uid || (eu && eu.nome === nome ? eu.uid : ''); },
    de(uid: string) {
      const nome = lista.find(u => u.uid === uid)?.nome || (uid === eu?.uid ? eu.nome : 'Outra pessoa');
      return { nome, primeiro: nome.split(' ')[0], foto: String(docs[uid]?.fotoPerfil || '') || null, iniciais: usuarios.iniciais(nome) };
    },
  };
}
