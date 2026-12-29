// Copiar um texto (a linha digitável, o e-mail, o telefone) e avisar (Área do Cliente, 16/10/2026).
import { useRetorno } from '@nads/ui';

export function useCopiar() {
  const { toast } = useRetorno();
  /** `calado`: o botão mostra que copiou nele mesmo; o aviso só aparece quando não deu. Devolve se copiou. */
  return async (texto: string, oQue: string, calado = false): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(texto);
      if (!calado) toast(oQue + ' copiado.');
      return true;
    } catch {
      toast('Não deu para copiar. Selecione e copie à mão: ' + texto);
      return false;
    }
  };
}
