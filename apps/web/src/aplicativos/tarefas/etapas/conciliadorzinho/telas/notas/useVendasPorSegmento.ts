// ViewModel das Notas fiscais com os segmentos do Cadastro (Vitor, 21/12/2026: "Coloca tbm algo de cadastro, se a empresa tiver
// (comercio, industria ou prestacao de servicos). Peca para colocar as vendas em cada um deles... Mesmo layout de importacao, mas
// esse vc nao arquiva no drive, apenas feedback visual"): um bloco por segmento, com a grade dos meses da Tarefa. A planilha sobe no
// mês (só as vendas daquele mês ficam) ou vem inteira pelo robô (o razão da conta de vendas do segmento, do Cadastro). As vendas de
// todos os segmentos juntas são as notas da conciliação; a conta de vendas da conciliação é a do primeiro segmento.
import { conciliadorzinho as cz } from '@nads/core';
import { useState } from 'react';
import { comExtratosDeTeste, notasDeTeste } from '../../casca/dadosDeTeste';
import { lerVendasForaDaTela } from '../../casca/leitorForaDaTela';
import { mesDaChave, rotuloDoMes, type FalhaArquivo } from '../../casca/lerExtratos';
import { todasTransacoes, useSessao, type Estado, type PlanilhaDoSegmento } from '../../casca/sessao';
import { useConcluirConciliacao } from '../../casca/useConcluirConciliacao';
import { useTesteDaTela, useTudoDeTeste } from '../../casca/useTesteDaTela';
import type { CelulaDoMes, SituacaoDoMes } from '../extratos/GradeDeMeses';

let proximoId = 1;

/** As vendas de todas as planilhas viram as notas da conciliação (e os meses que ficam, contra o cartão). */
export function comPlanilhas(e: Estado, planilhas: PlanilhaDoSegmento[]): Estado {
  const vendas = planilhas.flatMap(p => p.vendas);
  if (!vendas.length) return { ...e, planilhas, vendas: null, mesesPermitidos: null, excluidos: [], resultado: null };
  const meses = cz.contarMeses(vendas);
  const mesesCartao = cz.contarMeses(todasTransacoes(e));
  const { extras, comuns } = cz.compararMeses(mesesCartao, meses);
  const chaves = new Set(meses.map(cz.chaveMes));
  const permitidos = extras.length && comuns.length ? comuns : null;
  return {
    ...e, planilhas, resultado: null,
    vendas: { nome: planilhas.map(p => p.nome).join(', '), tamanho: planilhas.reduce((t, p) => t + p.tamanho, 0), vendas, meses },
    mesesPermitidos: permitidos,
    excluidos: permitidos ? mesesCartao.filter(m => !chaves.has(cz.chaveMes(m))) : [],
  };
}

export function useVendasPorSegmento() {
  const s = useSessao();
  const conclusao = useConcluirConciliacao();
  const concluiAqui = !s.lista.some(x => x.id === 'contas');
  const [lendo, setLendo] = useState<string | null>(null);
  const [falhas, setFalhas] = useState<FalhaArquivo[]>([]);
  const meses = [...s.meses].sort();
  const planilhas = s.estado.planilhas;

  const doMes = (seg: string, mes: string) =>
    planilhas.filter(p => p.segmento === seg && (p.mes ? p.mes === mes : p.vendas.some(v => mesDaChave(v.chaveData) === mes)));

  /** Lê e põe as planilhas: no mês, só as vendas dele; sem o mês (a do robô), a planilha inteira no lugar das do segmento. */
  async function subir(seg: string, mes: string | null, arquivos: File[]) {
    if (!arquivos.length) return;
    setFalhas([]);
    setLendo(seg + '|' + (mes || '*'));
    const lidas: PlanilhaDoSegmento[] = [];
    const erros: FalhaArquivo[] = [];
    const andamento = s.acompanhar('Lendo a planilha de vendas' + (mes ? ' de ' + rotuloDoMes(mes) : ''), arquivos[0].name, 45);
    for (const f of arquivos) {
      if (!cz.extensaoValida(f.name, cz.EXTENSOES_VENDAS)) { erros.push({ nome: f.name, motivo: 'envie a planilha em .xls ou .xlsx.' }); continue; }
      const r = await lerVendasForaDaTela(f);
      if (!r) { erros.push({ nome: f.name, motivo: 'confira se segue o padrão: C = Data, G = Valor Bruto, I = Histórico.' }); continue; }
      const vendas = mes ? r.vendas.filter(v => mesDaChave(v.chaveData) === mes) : r.vendas;
      if (!vendas.length) { erros.push({ nome: f.name, motivo: mes ? 'nenhuma venda de ' + rotuloDoMes(mes) + ' nessa planilha.' : 'nenhuma venda na planilha.' }); continue; }
      lidas.push({ id: proximoId++, segmento: seg, ...(mes ? { mes } : {}), nome: f.name, tamanho: f.size, vendas });
    }
    setLendo(null);
    setFalhas(erros);
    if (!lidas.length) { andamento.desistir(); return; }
    s.mudar(e => {
      const ficam = mes
        ? e.planilhas.filter(p => !(p.segmento === seg && p.mes === mes))
        : e.planilhas.filter(p => p.segmento !== seg);
      return comPlanilhas(e, [...ficam, ...lidas]);
    });
    andamento.terminar('Planilha de vendas lida', lidas.reduce((t, p) => t + p.vendas.length, 0).toLocaleString('pt-BR') + ' notas');
  }

  /** Tira o mês: a planilha do mês sai; da planilha inteira (a do robô), só as vendas daquele mês. */
  function excluir(seg: string, mes: string) {
    s.mudar(e => comPlanilhas(e, e.planilhas.flatMap(p => {
      if (p.segmento !== seg) return [p];
      if (p.mes) return p.mes === mes ? [] : [p];
      const vendas = p.vendas.filter(v => mesDaChave(v.chaveData) !== mes);
      return vendas.length ? [{ ...p, vendas }] : [];
    })));
  }

  // o ⚡ do modo desenvolvedor: as notas de teste no primeiro segmento (sem extrato ainda, o extrato de teste vem junto)
  const notas = (comSobras: boolean) => () => {
    setFalhas([]);
    s.mudar(e => {
      const base: Estado = todasTransacoes(e).length ? e : comExtratosDeTeste(e, s.meses);
      const seg = base.segmentos[0]?.id || 'comercio';
      const arq = notasDeTeste(base, comSobras);
      return comPlanilhas(base, [{ id: proximoId++, segmento: seg, nome: arq.nome, tamanho: arq.tamanho, vendas: arq.vendas }]);
    });
  };
  const tudo = useTudoDeTeste('totais');
  useTesteDaTela([
    { id: 'notas', rotulo: 'Notas de teste (todas batendo com o cartão)', fazer: notas(false) },
    { id: 'sobras', rotulo: 'Notas de teste com vendas do cartão sem nota', fazer: notas(true) },
    tudo,
  ]);

  const linhas = s.estado.segmentos.map(sg => {
    const doSegmento = planilhas.filter(p => p.segmento === sg.id);
    const celulas: CelulaDoMes[] = meses.map(mes => {
      const ps = doMes(sg.id, mes);
      const qtd = ps.reduce((t, p) => t + p.vendas.filter(v => mesDaChave(v.chaveData) === mes).length, 0);
      const situacao: SituacaoDoMes = lendo === sg.id + '|' + mes || lendo === sg.id + '|*' ? 'lendo' : ps.length && qtd ? 'feito' : 'vazio';
      return { mes, rotulo: rotuloDoMes(mes), situacao, dica: ps.map(p => p.nome).join(', ') + (qtd ? ' · ' + qtd + ' notas no mês' : '') };
    });
    return { ...sg, celulas, notas: doSegmento.reduce((t, p) => t + p.vendas.length, 0) };
  });

  return {
    linhas,
    aceitar: cz.EXTENSOES_VENDAS.join(','),
    subir: (seg: string, mes: string | null, fs: File[]) => { void subir(seg, mes, fs); },
    excluir,
    falhas, fecharFalhas: () => setFalhas([]),
    // sem a etapa Contas contábeis (as contas vêm do Cadastro), o Continuar já concilia e abre os Totais
    concluiAqui,
    conciliando: conclusao.conciliando,
    podeContinuar: !lendo && !!s.estado.vendas && (!concluiAqui || conclusao.pode),
    continuar: concluiAqui ? conclusao.concluir : s.proxima,
  };
}
