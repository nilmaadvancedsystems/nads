// ViewModel da "checklist disfarçada" do Fiscal (Vitor, 06/10/2026: "com tabelinha, gráfico para evitar de ficar sem
// graça; o que pode ser importado coloque para importar"): as notas importadas na Conferência (a mesma do Contábil) e a
// contagem do SIEG, resumidas para o painel de cada tarefa; e a janela de importar (os relatórios da tarefa).
import { tarefas as t } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNotasDaConferencia } from '../../etapas/conferencia/importadosNaEtapa';
import { zipNoFormato } from '../../dados/siegZip';
import { useExecucoes, useExecucoesDoPeriodo, useRegimesDoEntregas, useSieg } from '../../dados/repo';

const VAZIO: t.painel.NotasDoPainel = { entradas: [], saidas: [], tomados: [], prestados: [] };

/** Um tópico da janela de importar: um relatório do Alterdata ou os XMLs que o cliente mandou. */
export type TopicoDeImportar = t.RelatorioImportavel | 'xmls';

export const ROTULO_DO_RELATORIO: Record<t.RelatorioImportavel, string> = { entradas: 'Entradas', saidas: 'Saídas', tomados: 'Tomados', prestados: 'Prestados' };

export function usePainelDoFiscal(empresa: string, codigo: string, competencia: string, meses: readonly string[]) {
  useRegimesDoEntregas(); // o regime do Entregas, quando chega
  const lidas = useNotasDaConferencia(empresa);
  const sieg = useSieg();
  const cont = codigo ? sieg.contagem(codigo, competencia) : null;
  // os XMLs do "Baixar XMLs do SIEG" (Vitor, 08/10/2026: "usa os dados do xml nas tabelas de verificação"): quando há,
  // as tabelas de NCM/CST/CEST e dos serviços saem deles (o item e a retenção vêm da própria nota); sem eles, do Alterdata
  const xmlDados = (codigo ? sieg.notas(codigo, competencia) : null)?.dados || null;
  // o .zip das notas que faltam no Alterdata (08/10/2026: "3"): o robô pega as chaves no SIEG; quando entrega, baixa aqui
  const { toast } = useRetorno();
  const pedidoFaltam = codigo ? sieg.pedido(codigo, competencia, 'zipFaltam') : null;
  // o pedido que já estava no banco no clique não é o desta vez (31/10/2026: com um pedido de antes já pronto, o .zip
  // antigo baixava na hora, ou o erro antigo aparecia, e o novo era largado)
  const [pediuFaltam, setPediuFaltam] = useState<{ antes: string } | null>(null);
  const baixouFaltam = useRef('');
  const novoFaltam = pediuFaltam && pedidoFaltam && pedidoFaltam.id !== pediuFaltam.antes ? pedidoFaltam : null;
  const zipFaltam = novoFaltam?.status === 'concluido' && novoFaltam.zip && novoFaltam.id ? novoFaltam : null;
  useEffect(() => {
    if (!zipFaltam || baixouFaltam.current === zipFaltam.id) return;
    baixouFaltam.current = zipFaltam.id!;
    setPediuFaltam(null);
    sieg.baixarZip(zipFaltam.zip!).then(async b => baixarBytes((await zipNoFormato(b, 'ambos')).bytes, zipFaltam.zip!.nome, 'application/zip'))
      .catch(err => toast('Não consegui baixar o .zip: ' + (err instanceof Error ? err.message : String(err))));
  }, [zipFaltam, sieg, toast]);
  useEffect(() => {
    if (novoFaltam?.status === 'erro') { setPediuFaltam(null); toast('O .zip das que faltam não saiu: ' + (novoFaltam.erro || 'o robô não conseguiu')); }
  }, [novoFaltam, toast]);
  const doXml = useMemo(() => (xmlDados ? t.sieg.notasDoXml(xmlDados) : null), [xmlDados]);
  const n = lidas || VAZIO;
  const chave = (meses.length ? meses : [competencia]).join(',');
  const { entradas, saidas, tomados, prestados } = n;
  const resumo = useMemo(() => {
    const p = chave.split(',');
    const saidasAlt = t.painel.resumoDeNotas(saidas, p);
    const entradasAlt = t.painel.resumoDeNotas(entradas, p);
    // o XML vale quando trouxe os itens (um resumo grande demais sai sem eles: aí fica o Alterdata)
    const comItens = !!doXml && !doXml.itensCortados;
    const xmlSaidas = comItens && doXml!.saidas.length ? t.painel.porNcmCstCest(doXml!.saidas, p) : null;
    const xmlEntradas = comItens && doXml!.entradas.length ? t.painel.porNcmCstCest(doXml!.entradas, p) : null;
    const xmlServicos = doXml && doXml.prestados.length + doXml.tomados.length ? t.painel.servicosComRetencoes(doXml.tomados, doXml.prestados, p) : null;
    const notasDe = (r: t.painel.ResumoDeNotas) => r.porCfop.flatMap(l => l.notas);
    return {
      importado: t.painel.importadoNoPeriodo({ entradas, saidas, tomados, prestados }, p),
      saidas: saidasAlt,
      entradas: entradasAlt,
      prestados: t.painel.resumoDeServicos(prestados, p),
      receita: t.painel.composicao(saidas, p, prestados),
      base: t.painel.composicao(saidas, p),
      issRetido: t.painel.retencoes(tomados, prestados, p, 'issRet'),
      inssRetido: t.painel.retencoes(tomados, prestados, p, 'inss'),
      // a verificação (Vitor, 07/10/2026): os itens por NCM/CST/CEST, os serviços com o que cada nota retém, as interestaduais
      fiscalSaidas: xmlSaidas || t.painel.porNcmCstCest(saidas, p),
      fiscalEntradas: xmlEntradas || t.painel.porNcmCstCest(entradas, p),
      servicos: xmlServicos || t.painel.servicosComRetencoes(tomados, prestados, p),
      /** de onde saiu cada tabela de verificação */
      doXml: { saidas: !!xmlSaidas, entradas: !!xmlEntradas, servicos: !!xmlServicos },
      /** as notas do XML que o Alterdata ainda não tem (só com o relatório importado daquele lado) */
      faltamSaidas: xmlDados && saidasAlt.qtd ? t.sieg.faltamNoAlterdata(xmlDados.emitidas, notasDe(saidasAlt), 'emitidas') : [],
      faltamEntradas: xmlDados && entradasAlt.qtd ? t.sieg.faltamNoAlterdata(xmlDados.recebidas, notasDe(entradasAlt), 'recebidas') : [],
      // valores nota a nota (09/10/2026: "valores, não só quantidade"), só com o relatório daquele lado importado
      valoresSaidas: xmlDados && saidasAlt.qtd ? t.sieg.conferirValores(xmlDados.emitidas, notasDe(saidasAlt), 'emitidas') : null,
      valoresEntradas: xmlDados && entradasAlt.qtd ? t.sieg.conferirValores(xmlDados.recebidas, notasDe(entradasAlt), 'recebidas') : null,
      // os erros de tributação das notas emitidas (09/10/2026), pelo regime da empresa no mês aberto
      errosTributacao: xmlDados && !xmlDados.itensCortados ? t.sieg.errosDeTributacao(xmlDados, t.regimeDaEmpresa(Number(codigo) || null, competencia)) : [],
      // o Simples pelos XMLs (13/10/2026): a receita separada (monofásico e ST), a de serviços e a REINF
      segregacao: xmlDados && !xmlDados.itensCortados ? t.sieg.segregacaoDasSaidas(xmlDados) : null,
      servicosDoMes: xmlDados ? t.sieg.servicosDoMes(xmlDados) : null,
      reinf: xmlDados ? t.sieg.reinfDasNotas(xmlDados) : [],
      interestaduais: t.painel.interestaduais(entradas, p),
    };
  }, [entradas, saidas, tomados, prestados, chave, doXml, xmlDados, codigo, competencia]);
  const c = cont?.dados || null;
  // a folha do DP (Vitor, 07/10/2026: "trazer quanto é gasto em folha do DP"): o total que o DP informou na etapa Folha
  // de pagamento do mesmo mês (pelo código da empresa)
  const dp = useExecucoes(competencia, 'dp');
  const exDp = codigo ? dp.execucoes.find(e => String(e.codigo) === codigo) : null;
  const folhaDoDp = exDp?.valores?.folha ?? null;
  // o Presumido e o Real pelos XMLs (13/10/2026): a receita do mês, os créditos (Real) e se os XMLs já trazem o ICMS por
  // item; e os outros meses do trimestre (o que a rotina de cada mês guardou), para o IRPJ/CSLL do Presumido
  const lucro = useMemo(() => (xmlDados ? {
    receitas: t.sieg.receitasDoMes(xmlDados), creditos: t.sieg.creditosDoMes(xmlDados), temImpostos: t.sieg.temImpostosNoXml(xmlDados), xmlDados,
  } : null), [xmlDados]);
  const outrosDoTrimestre = t.sieg.mesesDoTrimestre(competencia).filter(m => m !== competencia);
  const trimestre = useExecucoesDoPeriodo(outrosDoTrimestre, 'fiscal');
  const outrosMeses = trimestre.porMes.map(m => ({ competencia: m.competencia, valores: m.execucoes.find(e => e.empresa === empresa)?.valores || {} }));
  // a janela de importar: os relatórios da tarefa, um por tópico, e o "XMLs do cliente" (08/10/2026)
  const [importando, setImportando] = useState<{ relatorios: t.RelatorioImportavel[]; atual: TopicoDeImportar } | null>(null);
  return {
    carregado: !!lidas,
    folhaDoDp,
    /** o regime da empresa na competência aberta (o do cadastro do nads; sem ele, o do Entregas ou o da lista) */
    regime: t.regimeDaEmpresa(Number(codigo) || null, competencia),
    /** o Presumido e o Real pelos XMLs do mês (null = sem XML) */
    lucro,
    /** os outros meses do trimestre (Presumido): os valores que a rotina de cada mês guardou */
    outrosMeses,
    /** o .zip das notas que faltam no Alterdata: pedindo ao robô (até ele entregar e baixar) */
    baixandoFaltam: !!pediuFaltam,
    async baixarFaltam(chaves: string[]) {
      if (!codigo || !chaves.length || pediuFaltam) return;
      setPediuFaltam({ antes: pedidoFaltam?.id || '' });
      try { await sieg.pedirZipFaltam(codigo, competencia, chaves); }
      catch (err) { setPediuFaltam(null); toast('Não consegui pedir o .zip: ' + (err instanceof Error ? err.message : String(err))); }
    },
    /** o último "Baixar XMLs do SIEG" (quando e quantos), para dizer de onde vêm as tabelas */
    xml: xmlDados ? { quando: xmlDados.em ? new Date(xmlDados.em).toLocaleDateString('pt-BR') : '', arquivos: xmlDados.arquivos } : null,
    ...resumo,
    /** a contagem do SIEG do mês (null = ainda não contou) */
    sieg: c ? {
      emitidasNFe: c.emitidas.NFe + c.emitidas.NFCe,
      recebidasNFe: c.recebidas.NFe,
      modelos: t.sieg.TIPOS_DE_NOTA.map(x => ({ rotulo: x.rotulo, emitidas: c.emitidas[x.id], recebidas: c.recebidas[x.id] })).filter(x => x.emitidas || x.recebidas),
    } : null,
    importando,
    importar: (relatorios: t.RelatorioImportavel[], atual?: TopicoDeImportar) => setImportando({ relatorios, atual: atual || relatorios[0] || 'xmls' }),
    trocarRelatorio: (r: TopicoDeImportar) => setImportando(v => (v ? { ...v, atual: r } : v)),
    fecharImportacao: () => setImportando(null),
  };
}

export type VmPainelDoFiscal = ReturnType<typeof usePainelDoFiscal>;
