// ViewModel da janela de digitar o aluguel e o parcelamento da DEFIS (08/12/2026). O mês vazio fica com o do Alterdata.
import { defis } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { useAlterdata } from '../../dados/repo';
import { valorDigitado, valorNoCampo } from '../financeiro/formatosDaNota';

export type Campos = Record<defis.ColunaDigitada, string[]>;
/** só os meses em que a pessoa mexeu; os outros seguem o que está gravado, que outra pessoa pode mudar enquanto isso */
export type Mexidos = Record<defis.ColunaDigitada, readonly (string | undefined)[]>;
const NADA_MEXIDO: Mexidos = { aluguel: [], parcelamento: [] };

/** a célula da planilha onde a mesma coluna também se digita */
const celulaDe = (c: defis.ColunaDigitada, i: number) => 'DRE!' + defis.COLUNAS_DA_DRE.find(x => x.id === c)!.letra + (3 + i);

/** Os campos da janela: o que vale na planilha (a célula digitada direto nela vem antes, também quando é zero). */
export const camposDe = (d: defis.DigitadoDaDefis): Campos => {
  const coluna = (c: defis.ColunaDigitada) => Array.from({ length: 12 }, (_, i) => {
    const celula = d.celulas[celulaDe(c, i)];
    return celula === 0 ? '0,00' : valorNoCampo(Number(celula ?? d[c][defis.mesDaDefis(i)] ?? 0));
  });
  return { aluguel: coluna('aluguel'), parcelamento: coluna('parcelamento') };
};

/** Os campos com o que a pessoa mexeu por cima. */
export const comOMexido = (campos: Campos, mexidos: Mexidos): Campos => {
  const coluna = (c: defis.ColunaDigitada) => campos[c].map((v, i) => mexidos[c][i] ?? v);
  return { aluguel: coluna('aluguel'), parcelamento: coluna('parcelamento') };
};

/** Marca os meses que ficaram diferentes do que está gravado; o que voltou ao valor gravado deixa de contar como mexido. */
export const mexer = (gravados: Campos, mexidos: Mexidos, c: defis.ColunaDigitada, novos: readonly string[]): Mexidos => {
  const antes = comOMexido(gravados, mexidos)[c];
  return { ...mexidos, [c]: novos.map((v, i) => (v === antes[i] ? mexidos[c][i] : v === gravados[c][i] ? undefined : v)) };
};

/** O digitado com o que mudou na janela: só o mês mexido, que passa a valer no lugar da célula digitada na planilha. */
export function comAJanela(d: defis.DigitadoDaDefis, campos: Mexidos): defis.DigitadoDaDefis {
  const antes = camposDe(d);
  const celulas = { ...d.celulas };
  const coluna = (c: defis.ColunaDigitada) => {
    const novo = { ...d[c] };
    campos[c].forEach((v, i) => { if (v !== undefined && v !== antes[c][i]) { novo[defis.mesDaDefis(i)] = valorDigitado(v); delete celulas[celulaDe(c, i)]; } });
    return novo;
  };
  return defis.lerDigitado({ aluguel: coluna('aluguel'), parcelamento: coluna('parcelamento'), celulas });
}

/** Cada mês vazio recebe o valor digitado antes dele (o zero digitado fica e não se repete); o mês que já vem do Alterdata não é mexido. */
export function repetirParaBaixo(valores: readonly string[], doAlterdata: readonly number[]): string[] {
  let ultimo = '';
  return valores.map((v, i) => { if (valorDigitado(v)) ultimo = v; return v || (doAlterdata[i] ? '' : ultimo); });
}

export function useJanelaDoDigitado(codigo: number, ano: number, doAlterdata: Record<defis.ColunaDigitada, number[]>, fechar: () => void) {
  const alterdata = useAlterdata();
  const { toast } = useRetorno();
  const guardado = alterdata.digitadoDaDefis(codigo, ano);
  const [mexidos, setMexidos] = useState<Mexidos>(NADA_MEXIDO);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const gravados = camposDe(guardado.dados);
  const campos = comOMexido(gravados, mexidos);

  return {
    campos,
    erro: guardado.erro || erro,
    por: guardado.por,
    podeGravar: guardado.carregado && !guardado.erro && !salvando,
    total: (c: defis.ColunaDigitada) => campos[c].reduce((s, v, i) => s + (v ? valorDigitado(v) : doAlterdata[c][i] || 0), 0),
    mudar: (c: defis.ColunaDigitada, i: number, v: string) => setMexidos(mexer(gravados, mexidos, c, campos[c].map((x, k) => (k === i ? v : x)))),
    repetir: (c: defis.ColunaDigitada) => setMexidos(mexer(gravados, mexidos, c, repetirParaBaixo(campos[c], doAlterdata[c]))),
    async gravar() {
      setSalvando(true);
      setErro('');
      try {
        await alterdata.guardarDigitado(codigo, ano, comAJanela(guardado.dados, mexidos));
        toast('Aluguel e parcelamento salvos');
        fechar();
      } catch (e) {
        setErro('Não salvou: ' + (e instanceof Error ? e.message : String(e)));
        setSalvando(false);
      }
    },
  };
}
