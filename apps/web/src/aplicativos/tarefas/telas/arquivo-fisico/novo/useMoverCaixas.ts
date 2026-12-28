// Mudar o lugar de uma ou de várias caixas e, se a pessoa quiser, imprimir as etiquetas com o lugar novo. Depois de gravar,
// a página mostra a linha com o Desfazer (vm.movimento).
import { arquivoFisico as af } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useRef, useState } from 'react';
import { imprimirEtiquetasDasCaixas } from '../imprimirEtiquetas';
import type { ArquivoNovo, CaixaMovida } from './useArquivoNovo';
import { naOrdemDoLugar, useImpressao } from './useImpressao';

export function useMoverCaixas(vm: ArquivoNovo, caixas: readonly af.Caixa[]) {
  const { toast } = useRetorno();
  const { gerando, imprimir } = useImpressao();
  // nada vem escolhido: a janela pergunta para onde vai
  const [para, setPara] = useState<{ prateleira: number | null; fileira: number | null }>({ prateleira: null, fileira: null });
  const [comEtiquetas, setComEtiquetas] = useState(true);
  const [falhas, setFalhas] = useState<readonly string[]>([]);
  /** o que está sendo movido: a lista muda no meio da gravação, e o que a janela diz não pode mudar junto */
  const [movendo, setMovendo] = useState<{ todas: readonly af.Caixa[]; mudam: readonly af.Caixa[] } | null>(null);
  /** as que já foram nesta janela: repetir as que falharam não tira as primeiras do Desfazer */
  const foramAntes = useRef<{ local: string; movidas: readonly CaixaMovida[] }>({ local: '', movidas: [] });
  const { prateleira, fileira } = para;
  const lugar = prateleira != null && fileira != null ? { prateleira, fileira } : null;
  const todas = movendo?.todas ?? caixas;
  const mudam = movendo?.mudam ?? (lugar ? caixas.filter(c => !af.mesmoLocal(c.local, af.rotuloDoLugar(lugar))) : caixas);
  return {
    prateleira, fileira, lugar, mudam, falhas, comEtiquetas, setComEtiquetas,
    hoje: af.ondeEstaoHoje(todas),
    /** quantas das marcadas já estão no lugar escolhido */
    jaEstao: todas.length - mudam.length,
    ocupado: !!movendo || gerando || vm.ocupado,
    podeMover: !!lugar && mudam.length > 0 && !movendo && !gerando && !vm.ocupado,
    mudarPara(l: Partial<af.Lugar>) { setPara(p => ({ ...p, ...l })); setFalhas([]); },
    fechar() { if (movendo) toast('Espere terminar a gravação.'); else vm.fecharJanela(); },
    async mover() {
      if (!lugar || !mudam.length || movendo || vm.ocupado) return;
      const local = af.rotuloDoLugar(lugar);
      setFalhas([]); setMovendo({ todas: caixas, mudam });
      const r = await vm.lote.mover(mudam.map(c => c.id), lugar);
      if (r.problema) { setMovendo(null); return; }
      const naoDeu = new Map(r.itens.filter(i => !i.feito).map(i => [i.chave, i.motivo]));
      // `mudam` é de antes de gravar: o `local` de cada uma ainda é o antigo
      const foram = mudam.filter(c => !naoDeu.has(c.id));
      if (foram.length) {
        const antes = foramAntes.current.local === local ? foramAntes.current.movidas : [];
        foramAntes.current = { local, movidas: [...antes, ...foram.map(c => ({ id: c.id, localAntigo: c.local }))] };
        vm.registrarMovimento(foramAntes.current.movidas, lugar);
        if (comEtiquetas) await imprimir(() => imprimirEtiquetasDasCaixas(naOrdemDoLugar(foram.map(c => ({ ...c, local })))));
      }
      setMovendo(null);
      if (naoDeu.size) { setFalhas(mudam.filter(c => naoDeu.has(c.id)).map(c => af.rotuloDaCaixa(c) + ': ' + naoDeu.get(c.id))); return; }
      // moveu as marcadas da lista: a seleção já serviu (a caixa movida pela janela dela não mexe nas marcadas)
      if (caixas.every(c => vm.estaMarcada(c.id))) vm.terminarSelecao();
      vm.fecharJanela();
    },
  };
}
