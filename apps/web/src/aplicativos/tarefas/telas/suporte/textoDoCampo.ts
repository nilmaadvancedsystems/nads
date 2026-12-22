// O que está escrito no campo da conversa do WhatsApp (22/12/2026), fora do estado do useClientesNoWhatsapp: cada tecla redesenha
// só quem lê o texto (o campo de escrever e a legenda do arquivo), e não a lista de conversas e as mensagens.
import { useSyncExternalStore } from 'react';

export interface TextoDoCampo {
  ler: () => string;
  /** troca o texto (ou calcula o novo pelo de agora, como o setState) */
  por: (novo: string | ((antes: string) => string)) => void;
  assinar: (f: () => void) => () => void;
}

export function criarTextoDoCampo(): TextoDoCampo {
  let texto = '';
  const ouvintes = new Set<() => void>();
  return {
    ler: () => texto,
    por: novo => {
      const t = typeof novo === 'function' ? novo(texto) : novo;
      if (t === texto) return;
      texto = t;
      for (const f of ouvintes) f();
    },
    assinar: f => { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
  };
}

/** o texto do campo, ao vivo */
export const useTextoDoCampo = (campo: TextoDoCampo): string => useSyncExternalStore(campo.assinar, campo.ler, campo.ler);
