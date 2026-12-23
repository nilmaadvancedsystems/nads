// Gera o que vai para a impressora (o QR de cada etiqueta leva um instante) com o botão desligado enquanto isso e o erro no toast.
// O botão continua desligado por mais um segundo: o segundo clique do clique duplo não manda outro papel (23/12/2026).
import { arquivoFisico as af } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';

const ESPERA_DO_SEGUNDO_CLIQUE = 1000;

/** Na ordem das prateleiras: quem cola anda uma vez só pelo arquivo. */
export const naOrdemDoLugar = (caixas: readonly af.Caixa[]) => [...caixas].sort((a, b) => af.compararLugares(af.lerLugar(a.local), af.lerLugar(b.local)) || a.codigo - b.codigo || b.ano - a.ano || a.numero - b.numero);

export function useImpressao() {
  const { toast } = useRetorno();
  const [gerando, setGerando] = useState(false);
  // o estado só vale no desenho seguinte; a trava vale já no segundo clique
  const travado = useRef(false);
  const montado = useRef(false);
  const espera = useRef(0);
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; window.clearTimeout(espera.current); };
  }, []);
  const soltar = () => { travado.current = false; setGerando(false); };
  return {
    gerando,
    /** devolve se a impressão foi aberta; `oQue` entra na frase do erro ("o recibo") */
    async imprimir(gerar: () => Promise<void> | void, oQue = 'as etiquetas'): Promise<boolean> {
      if (travado.current) return false;
      travado.current = true;
      setGerando(true);
      try {
        await gerar();
        if (montado.current) espera.current = window.setTimeout(soltar, ESPERA_DO_SEGUNDO_CLIQUE);
        return true;
      } catch (e) {
        // não saiu papel nenhum: dá para tentar de novo na hora
        soltar();
        toast('Não deu para gerar ' + oQue + ': ' + (e instanceof Error ? e.message : String(e)));
        return false;
      }
    },
  };
}
