// ViewModel da janela de digitar o aluguel e o parcelamento da DEFIS (08/12/2026). O mês vazio fica com o do Alterdata.
import { defis } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { useAlterdata } from '../../dados/repo';
import { valorDigitado, valorNoCampo } from '../financeiro/formatosDaNota';

export type Campos = Record<defis.ColunaDigitada, string[]>;

const camposDe = (d: defis.DigitadoDaDefis): Campos => {
  const coluna = (c: defis.ColunaDigitada) => Array.from({ length: 12 }, (_, i) => valorNoCampo(d[c][defis.mesDaDefis(i)] ?? 0));
  return { aluguel: coluna('aluguel'), parcelamento: coluna('parcelamento') };
};

/** Cada mês vazio recebe o valor digitado antes dele; o mês que já vem do Alterdata não é mexido. */
export function repetirParaBaixo(valores: readonly string[], doAlterdata: readonly number[]): string[] {
  let ultimo = '';
  return valores.map((v, i) => { if (v) ultimo = v; return v || (doAlterdata[i] ? '' : ultimo); });
}

export function useJanelaDoDigitado(codigo: number, ano: number, doAlterdata: Record<defis.ColunaDigitada, number[]>, fechar: () => void) {
  const alterdata = useAlterdata();
  const { toast } = useRetorno();
  const guardado = alterdata.digitadoDaDefis(codigo, ano);
  // null = nada mexido ainda: mostra o que está gravado
  const [mexido, setMexido] = useState<Campos | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const campos = mexido ?? camposDe(guardado.dados);

  return {
    campos,
    erro: guardado.erro || erro,
    por: guardado.por,
    podeGravar: guardado.carregado && !guardado.erro && !salvando,
    total: (c: defis.ColunaDigitada) => campos[c].reduce((s, v, i) => s + (v ? valorDigitado(v) : doAlterdata[c][i] || 0), 0),
    mudar: (c: defis.ColunaDigitada, i: number, v: string) => setMexido({ ...campos, [c]: campos[c].map((x, k) => (k === i ? v : x)) }),
    repetir: (c: defis.ColunaDigitada) => setMexido({ ...campos, [c]: repetirParaBaixo(campos[c], doAlterdata[c]) }),
    async gravar() {
      setSalvando(true);
      setErro('');
      try {
        const coluna = (c: defis.ColunaDigitada) => Object.fromEntries(campos[c].map((v, i) => [defis.mesDaDefis(i), valorDigitado(v)]));
        await alterdata.guardarDigitado(codigo, ano, defis.lerDigitado({ ...guardado.dados, aluguel: coluna('aluguel'), parcelamento: coluna('parcelamento') }));
        toast('Aluguel e parcelamento gravados');
        fechar();
      } catch (e) {
        setErro('Não gravou: ' + (e instanceof Error ? e.message : String(e)));
        setSalvando(false);
      }
    },
  };
}
