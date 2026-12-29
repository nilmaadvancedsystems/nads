// config/whatsappAjustes no banco do Entregas: a equipe lê e só o administrador grava (a regra geral de config/).
import { robos } from '@nads/core';
import { doc, onSnapshot, setDoc as setDocBruto } from 'firebase/firestore';
import { guardarPedido } from '../../../comum/modoDesenvolvedor';
import { bancoDoEntregas } from './entregas.firestore';
import type { RepoAjustesDaSona } from './ajustesDaSona';

const setDoc = guardarPedido(setDocBruto) as typeof setDocBruto;

export function ajustesDaSonaNoBanco(): RepoAjustesDaSona {
  const ref = () => doc(bancoDoEntregas(), 'config', robos.DOC_DOS_AJUSTES);
  return {
    ouvir: (aoMudar, aoFalhar) => onSnapshot(ref(), s => {
      const d = (s.exists() ? s.data() : {}) as Record<string, unknown>;
      aoMudar({ ajustes: robos.lerAjustes(d), por: typeof d.atualizadoPor === 'string' ? d.atualizadoPor : '', em: typeof d.atualizadoEm === 'string' ? d.atualizadoEm : '' });
    }, e => aoFalhar(e.message)),
    async gravar(a, quem) {
      await setDoc(ref(), { ...robos.lerAjustes(a), atualizadoEm: new Date().toISOString(), atualizadoPor: quem.nome.slice(0, 80), atualizadoPorUid: quem.uid });
    },
  };
}
