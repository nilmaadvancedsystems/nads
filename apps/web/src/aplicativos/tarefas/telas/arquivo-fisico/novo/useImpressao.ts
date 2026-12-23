// Gera o que vai para a impressora (o QR de cada etiqueta leva um instante) com o botão desligado enquanto isso e o erro no toast.
import { arquivoFisico as af } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';

/** Na ordem das prateleiras: quem cola anda uma vez só pelo arquivo. */
export const naOrdemDoLugar = (caixas: readonly af.Caixa[]) => [...caixas].sort((a, b) => af.compararLugares(af.lerLugar(a.local), af.lerLugar(b.local)) || a.codigo - b.codigo || b.ano - a.ano || a.numero - b.numero);

export function useImpressao() {
  const { toast } = useRetorno();
  const [gerando, setGerando] = useState(false);
  return {
    gerando,
    /** devolve se a impressão foi aberta; `oQue` entra na frase do erro ("o recibo") */
    async imprimir(gerar: () => Promise<void> | void, oQue = 'as etiquetas'): Promise<boolean> {
      if (gerando) return false;
      setGerando(true);
      try { await gerar(); return true; } catch (e) {
        toast('Não deu para gerar ' + oQue + ': ' + (e instanceof Error ? e.message : String(e)));
        return false;
      } finally { setGerando(false); }
    },
  };
}
