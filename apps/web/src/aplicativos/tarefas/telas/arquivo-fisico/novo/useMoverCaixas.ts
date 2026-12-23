// Mudar o lugar de uma ou de várias caixas e, se a pessoa quiser, imprimir as etiquetas com o lugar novo.
import { arquivoFisico as af } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { imprimirEtiquetasDasCaixas } from '../imprimirEtiquetas';
import type { ArquivoNovo } from './useArquivoNovo';
import { useImpressao } from './useImpressao';

/** O lugar em que todas estão; null quando estão em lugares diferentes ou fora das prateleiras. */
function lugarDeTodas(caixas: readonly af.Caixa[]): af.Lugar | null {
  const primeiro = caixas.length ? af.lerLugar(caixas[0].local) : null;
  return primeiro && caixas.every(c => af.mesmoLocal(c.local, caixas[0].local)) ? primeiro : null;
}

export function useMoverCaixas(vm: ArquivoNovo, caixas: readonly af.Caixa[]) {
  const { toast } = useRetorno();
  const { gerando, imprimir } = useImpressao();
  const [de] = useState(() => lugarDeTodas(caixas));
  const [para, setPara] = useState<{ prateleira: number | null; fileira: number | null }>({ prateleira: de?.prateleira ?? null, fileira: de?.fileira ?? null });
  const [comEtiquetas, setComEtiquetas] = useState(true);
  const [falhas, setFalhas] = useState<readonly string[]>([]);
  /** as que estão sendo movidas: a lista muda no meio da gravação, e a contagem da janela não pode mudar junto */
  const [movendo, setMovendo] = useState<readonly af.Caixa[] | null>(null);
  const { prateleira, fileira } = para;
  const lugar = prateleira != null && fileira != null ? { prateleira, fileira } : null;
  const mudam = movendo ?? (lugar ? caixas.filter(c => !af.mesmoLocal(c.local, af.rotuloDoLugar(lugar))) : caixas);
  return {
    de, prateleira, fileira, mudam, falhas, comEtiquetas, setComEtiquetas,
    /** quantas das marcadas já estão no lugar escolhido */
    jaEstao: caixas.length - mudam.length,
    ocupado: !!movendo || gerando || vm.ocupado,
    podeMover: !!lugar && mudam.length > 0 && !movendo && !gerando && !vm.ocupado,
    mudarPara(l: Partial<af.Lugar>) { setPara(p => ({ ...p, ...l })); setFalhas([]); },
    fechar() { if (movendo) toast('Espere terminar a gravação.'); else vm.fecharJanela(); },
    async mover() {
      if (!lugar || !mudam.length || movendo || vm.ocupado) return;
      const local = af.rotuloDoLugar(lugar);
      setFalhas([]); setMovendo(mudam);
      const r = await vm.lote.mover(mudam.map(c => c.id), lugar);
      if (r.problema) { setMovendo(null); return; }
      const naoDeu = new Map(r.itens.filter(i => !i.feito).map(i => [i.chave, i.motivo]));
      const foram = mudam.filter(c => !naoDeu.has(c.id)).map(c => ({ ...c, local }));
      if (foram.length) toast(af.rotuloDeCaixas(foram.length) + ' em ' + local + '.');
      if (comEtiquetas && foram.length) await imprimir(() => imprimirEtiquetasDasCaixas(foram));
      setMovendo(null);
      if (naoDeu.size) { setFalhas(mudam.filter(c => naoDeu.has(c.id)).map(c => af.rotuloDaCaixa(c) + ': ' + naoDeu.get(c.id))); return; }
      // moveu as marcadas da lista: a marcação já serviu (a caixa movida pela janela dela não mexe nas marcadas)
      if (caixas.every(c => vm.estaMarcada(c.id))) vm.desmarcar();
      vm.fecharJanela();
    },
  };
}
