// Gera as etiquetas (o QR de cada uma leva um instante) com o botão desligado enquanto isso e o erro no toast.
import { useRetorno } from '@nads/ui';
import { useState } from 'react';

export function useImpressao() {
  const { toast } = useRetorno();
  const [gerando, setGerando] = useState(false);
  return {
    gerando,
    /** devolve se a impressão foi aberta */
    async imprimir(gerar: () => Promise<void> | void): Promise<boolean> {
      if (gerando) return false;
      setGerando(true);
      try { await gerar(); return true; } catch (e) {
        toast('Não deu para gerar as etiquetas: ' + (e instanceof Error ? e.message : String(e)));
        return false;
      } finally { setGerando(false); }
    },
  };
}
