// ViewModel da janela de digitar o aluguel e o parcelamento da DEFIS (08/12/2026). O mês vazio fica com o do Alterdata.
import { defis } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { useAlterdata } from '../../dados/repo';
import { valorDigitado, valorNoCampo } from '../financeiro/formatosDaNota';

export type Campos = Record<defis.ColunaDigitada, string[]>;

/** a célula da planilha onde a mesma coluna também se digita */
const celulaDe = (c: defis.ColunaDigitada, i: number) => 'DRE!' + defis.COLUNAS_DA_DRE.find(x => x.id === c)!.letra + (3 + i);

/** Os campos da janela: o que vale na planilha (a célula digitada direto nela vem antes). */
export const camposDe = (d: defis.DigitadoDaDefis): Campos => {
  const coluna = (c: defis.ColunaDigitada) => Array.from({ length: 12 }, (_, i) => valorNoCampo(Number(d.celulas[celulaDe(c, i)] ?? d[c][defis.mesDaDefis(i)] ?? 0)));
  return { aluguel: coluna('aluguel'), parcelamento: coluna('parcelamento') };
};

/** O digitado com o que mudou na janela: só o mês mexido, que passa a valer no lugar da célula digitada na planilha. */
export function comAJanela(d: defis.DigitadoDaDefis, campos: Campos): defis.DigitadoDaDefis {
  const antes = camposDe(d);
  const celulas = { ...d.celulas };
  const coluna = (c: defis.ColunaDigitada) => {
    const novo = { ...d[c] };
    campos[c].forEach((v, i) => { if (v !== antes[c][i]) { novo[defis.mesDaDefis(i)] = valorDigitado(v); delete celulas[celulaDe(c, i)]; } });
    return novo;
  };
  return defis.lerDigitado({ aluguel: coluna('aluguel'), parcelamento: coluna('parcelamento'), celulas });
}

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
        await alterdata.guardarDigitado(codigo, ano, comAJanela(guardado.dados, campos));
        toast('Aluguel e parcelamento salvos');
        fechar();
      } catch (e) {
        setErro('Não salvou: ' + (e instanceof Error ? e.message : String(e)));
        setSalvando(false);
      }
    },
  };
}
