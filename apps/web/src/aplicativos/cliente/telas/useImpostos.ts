// ViewModel da parte Impostos do Faturamento e impostos da Área do Cliente (23/11/2026; o dono: "a planilha da defis so que
// em dados para o cliente"; "impostos entram dentro do faturamento"; "consegue melhorar isso?"): o quadro do ano mês a mês
// (o faturamento das notas, a folha do DP e as guias que o escritório emitiu por imposto), os números do ano e a planilha.
// É o valor das guias emitidas, não o pago.
import { areaCliente as ac, formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { baixarArquivo } from '../dados/baixar';
import type { DaCasca } from './useAreaCliente';

/** o valor, ou null para a célula vazia (a tela apaga, sem o traço pesado) */
const reais = (n: number | null) => (n ? formatos.reais(n) : null);
const porcento = (n: number | null) => (n == null ? null : (n * 100).toFixed(1).replace('.', ',') + '%');

export function useImpostos({ area, hoje }: DaCasca) {
  const { toast } = useRetorno();
  const anos = [hoje.getFullYear(), hoje.getFullYear() - 1];
  // só o ano que a pessoa escolheu; sem escolha, o de hoje ou, enquanto ele não tem guia (janeiro), o anterior
  const [escolhido, setAno] = useState<number | null>(null);
  const quadroDe = (ano: number) => ac.quadroDosImpostos({ ano, hoje, faturamento: area.faturamento?.empresas ?? [], folha: area.pessoal?.historico ?? [], guias: area.emitidas });
  let q = quadroDe(escolhido ?? anos[0]);
  if (escolhido == null && !q.totais.total) {
    const anterior = quadroDe(anos[1]);
    if (anterior.totais.total) q = anterior;
  }
  const ano = q.ano;
  const nome = area.resumo?.empresas.map(e => e.nome).join(' · ') || 'Empresa';
  // a parte do faturado só nos meses com guia e nota (a mesma conta do Início): com a guia de um mês e a nota de onze, sairia baixa demais
  const comOsDois = q.meses.filter(m => m.total > 0 && m.faturamento), fechaAConta = comOsDois.length === q.meses.filter(m => m.faturamento).length;
  const parte = comOsDois.length ? porcento(comOsDois.reduce((s, m) => s + m.total, 0) / comOsDois.reduce((s, m) => s + (m.faturamento ?? 0), 0)) ?? '—' : '—';
  // (29/12/2026) o ano inteiro, como era: do primeiro mês com algum dado em diante, com o faturamento e a folha
  const doAno = q.meses.slice(Math.max(0, q.meses.findIndex(m => m.total > 0 || m.faturamento || m.folha)));
  return {
    /** a frase embaixo do total: quanto isso é do faturado */
    leitura: comOsDois.length ? parte + ' do que a empresa faturou' + (fechaAConta ? '' : comOsDois.length === 1 ? ' no mês com guia' : ' nos ' + comOsDois.length + ' meses com guia') : 'em guias emitidas',
    ano, anos, setAno,
    temDado: q.temDado,
    variasEmpresas: (area.resumo?.empresas.length ?? 0) > 1,
    numeros: { impostos: q.totais.total },
    colunas: q.colunas,
    // o mais novo primeiro
    linhas: q.totais.total ? doAno.map(m => ({
      competencia: m.competencia, mes: formatos.capital(formatos.rot(m.competencia).toLowerCase().split(' ')[0]), impostos: m.impostos.map(v => reais(v)), total: reais(m.total),
      faturamento: reais(m.faturamento), folha: reais(m.folha), parte: m.total ? porcento(m.porcento) : null,
    })).reverse() : [],
    temFaturamento: q.totais.faturamento > 0, temFolha: q.totais.folha > 0,
    totais: { faturamento: reais(q.totais.faturamento) ?? '–', folha: reais(q.totais.folha) ?? '–', parte, impostos: q.totais.impostos.map(v => reais(v) ?? '–'), total: reais(q.totais.total) ?? '–' },
    baixar: () => {
      baixarArquivo('impostos-' + ano + '-' + formatos.slug(nome) + '.xlsx', new Blob([ac.planilhaDosImpostos(nome, q)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      toast('Planilha dos impostos de ' + ano + ' baixada.');
    },
  };
}
