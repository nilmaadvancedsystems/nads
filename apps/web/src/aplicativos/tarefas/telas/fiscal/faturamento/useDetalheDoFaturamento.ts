// ViewModel do faturamento detalhado de um cliente (Fiscal › Faturamento; 22/10/2026: "quando eu clique no cliente abra
// um faturamento detalhado"): os números do período, a evolução mês a mês (core tarefas.sieg.mesesDoDetalhe) e, no mês
// escolhido, as notas para procurar e abrir, por comprador ou por CFOP, pelas notas do "Baixar XMLs" (core
// tarefas.sieg.resumoDasEmitidas). Sem os XMLs do mês, diz onde baixar. E as despesas do mês pelo balancete
// dinâmico do Contábil (core tarefas.despesasDoMes: água, energia, FGTS…) e a guia do FGTS emitida pelo robô.
import { formatos, tarefas as t } from '@nads/core';
import { useMemo, useState } from 'react';
import { useContabilDaEmpresa } from '../../../../../comum/contabilDaEmpresa';
import { useAlterdata, useFgts, useSieg } from '../../../dados/repo';
import { documentoCombina } from '../../../../../comum/documentoNaBusca';

const f = t.sieg;

/** "1,54 mi", "980 mil", "750" (o número em cima da barra) */
function compacto(v: number): string {
  if (v >= 1e6) return (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi';
  if (v >= 1e3) return Math.round(v / 1e3).toLocaleString('pt-BR') + ' mil';
  return Math.round(v).toLocaleString('pt-BR');
}
const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export type ModoDasNotas = 'comprador' | 'cfop';
export interface NotaDoGrupo { nota: t.sieg.NotaDoSieg; valor: number }
export interface GrupoDeNotas { chave: string; rotulo: string; doc: string; valor: number; notas: NotaDoGrupo[] }

/** as notas do mês agrupadas por comprador ou por CFOP (no CFOP, o valor da nota é o dos itens daquele CFOP) */
function agrupar(vendas: readonly t.sieg.NotaDoSieg[], modo: ModoDasNotas): GrupoDeNotas[] {
  const grupos = new Map<string, GrupoDeNotas>();
  const somar = (chave: string, rotulo: string, doc: string, nota: t.sieg.NotaDoSieg, valor: number) => {
    const g = grupos.get(chave) || { chave, rotulo, doc, valor: 0, notas: [] };
    g.valor += valor; g.notas.push({ nota, valor });
    grupos.set(chave, g);
  };
  for (const n of vendas) {
    if (modo === 'comprador') {
      const doc = String(n.destinatario?.doc || '');
      const nome = String(n.destinatario?.nome || '').trim();
      somar(doc || nome || '—', nome || 'Consumidor (sem identificação)', doc, n, n.valor || 0);
    } else if (n.tipo === 'NFS-e') {
      // a NFS-e não tem CFOP (02/12/2026): no Por CFOP, o grupo dos serviços
      somar(f.CFOP_DO_SERVICO, f.CFOP_DO_SERVICO, '', n, n.valor || 0);
    } else if (n.itens?.length) {
      const porCfop = new Map<string, number>();
      for (const i of n.itens) porCfop.set(i.cfop || '—', (porCfop.get(i.cfop || '—') || 0) + (i.valor || 0));
      for (const [cfop, v] of porCfop) somar(cfop, cfop, '', n, v);
    } else somar(n.cfop || '—', n.cfop || '—', '', n, n.valor || 0);
  }
  return [...grupos.values()].map(g => ({ ...g, valor: Math.round(g.valor * 100) / 100, notas: g.notas.sort((a, b) => b.valor - a.valor) }))
    .sort((a, b) => b.valor - a.valor);
}
const POR_VEZ = 30;

/** mostrarVazios: os meses sem dado entram na tabela (só no período Ano; 22/10/2026: "se não tá marcado anual não tem por que estar ali comendo espaço") */
export function useDetalheDoFaturamento(codigo: number, nome: string, competencias: readonly string[], mostrarVazios = false, regime = '', mesInicial: string | null = null) {
  const sieg = useSieg();
  const alterdata = useAlterdata();
  const fgts = useFgts();
  const contabil = useContabilDaEmpresa(nome, codigo);
  const doSieg = f.mesesDoDetalhe(competencias, c => sieg.doMes(c).saidas.get(String(codigo)));
  // a Receita ao lado das notas (25/11/2026): a receita declarada no PGDAS-D que o robô do e-CAC trouxe, mês a mês
  const daReceita = sieg.pgdas().empresas.get(codigo) || null;
  const naReceita = f.mesesNaReceita(doSieg, daReceita);
  // as vendas escrituradas no Alterdata, pelo backup (30/12/2026: "era pra puxar via backup"): um documento por ano
  const anos = f.anosDosMeses(competencias).map(ano => ({ ano, lido: alterdata.totaisDoFiscal(codigo, ano) }));
  const escriturado = f.juntarAnosDoAlterdata(anos.flatMap(a => (a.lido.dados ? [{ ano: a.ano, totais: a.lido.dados }] : [])));
  // o número que vale no mês: a Receita, o Alterdata, o SIEG (core receitaDoMes); as notas, o mix e o ticket seguem do SIEG
  const meses = f.mesesComAReceita(doSieg, { pgdas: daReceita, regime, alterdata: escriturado, hoje: new Date() });
  const comDado = meses.filter(m => m.total != null);
  const doSiegComDado = doSieg.filter(m => m.total != null);
  // começa no mês da barra de cima (30/11/2026: o mês escolhido em destaque, com as notas dele); sem dado nele, o último com dado
  const [escolhido, setEscolhido] = useState<string | null>(mesInicial);
  const mes = (escolhido && meses.find(m => m.competencia === escolhido && m.total != null)) || comDado[comDado.length - 1] || null;
  const notas = mes ? sieg.notas(String(codigo), mes.competencia) : null;
  const resumo = notas?.dados ? f.resumoDasEmitidas(notas.dados) : null;
  const total = comDado.reduce((s, m) => s + (m.total || 0), 0);
  const maior = comDado.reduce<t.sieg.MesDoDetalhe | null>((a, m) => (!a || (m.total || 0) > (a.total || 0) ? m : a), null);
  const totalDoResumo = resumo?.valor || 0;
  const despesas = mes && contabil.dinamico ? t.despesasDoMes(contabil.dinamico.d, mes.competencia) : null;
  // a guia do FGTS do mês, se o robô emitiu (o valor vem como texto, "917,42")
  const guiaFgts = mes ? [...fgts.pedidos(mes.competencia).porCnpj.values()].find(p => p.codigo === String(codigo) && p.valor) : undefined;
  const pct = (v: number, de: number) => (de > 0 ? (v / de) * 100 : 0);
  // o painel do cliente (23/10/2026: "abre o dashboard de maneira muito simplista… procura referências"), como nos painéis
  // de faturamento por cliente: o ticket médio, o último mês com a variação, o mix NF-e × NFC-e, a evolução em barras e,
  // no mês, as notas para procurar (a curva ABC saiu em 23/10/2026: "o que é A, B, C? não tá intuitivo")
  const notasNoPeriodo = doSiegComDado.reduce((s, m) => s + m.notas, 0);
  const totalDasNotas = doSiegComDado.reduce((s, m) => s + (m.total || 0), 0);
  const nfe = doSiegComDado.reduce((s, m) => s + (m.nfe || 0), 0), nfce = doSiegComDado.reduce((s, m) => s + (m.nfce || 0), 0);
  // o número do mês (30/11/2026): o mês em destaque (o da barra ou o clicado no gráfico), contra o mês com dado anterior a ele
  const ultimo = mes;
  const antesDoUltimo = mes ? comDado.filter(m => m.competencia < mes.competencia).pop() || null : null;
  // as notas do mês, para procurar e abrir (23/10/2026: "por que não tem como eu ver todos os clientes / abrir e ver /
  // pesquisar as notas por aqui?" e "por que não ter como ver as notas por CFOP se eu clicar?"): por comprador ou por
  // CFOP, todos (de 30 em 30), a busca pelo nome, o CNPJ, o CFOP ou o número da nota; clicar abre as notas do grupo
  const [vendo, setVendo] = useState('');
  const [modo, setModo] = useState<ModoDasNotas>('comprador');
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState('');
  const [limite, setLimite] = useState(POR_VEZ);
  const emitidas = notas?.dados?.emitidas;
  // as notas de venda: NF-e, NFC-e e, desde 02/12/2026, a NFS-e (o tomador é o comprador; a Zelo só emite NFS-e)
  const vendas = useMemo(() => (emitidas || []).filter(n => f.notaDeVenda(n) && !n.cancelada && !n.entrada && !f.ehMultaJuros(n)), [emitidas]); // sem a nota de entrada (28/12/2026) e a de multa e juros, como o total
  const grupos = useMemo(() => agrupar(vendas, modo), [vendas, modo]);
  const q = normal(busca.trim());
  const soDigitos = busca.replace(/\D/g, '');
  const achados = q ? grupos.flatMap(g => {
    if (normal(g.rotulo).includes(q) || documentoCombina(g.doc, busca, 3)) return [g];
    const notasAchadas = soDigitos ? g.notas.filter(x => x.nota.numero.includes(soDigitos)) : [];
    return notasAchadas.length ? [{ ...g, notas: notasAchadas }] : [];
  }) : grupos;
  return {
    /** o backup ainda não chegou: sem isto, o número do SIEG aparecia e trocava */
    carregando: anos.some(a => !a.lido.carregado),
    /** o backup não abriu (a internet): os números são só da Receita e do SIEG */
    semBackup: anos.some(a => !!a.lido.erro),
    /** de onde vieram os números do período, na ordem em que valem */
    fontes: [t.pgdas.FONTE_RECEITA_CURTA, f.FONTE_ALTERDATA_CURTA, 'SIEG'].filter(x => meses.some(m => m.fonte === x))
      .map(x => (x === t.pgdas.FONTE_RECEITA_CURTA ? 'Receita (PGDAS-D)' : x === f.FONTE_ALTERDATA_CURTA ? 'Alterdata (notas escrituradas)' : 'notas do SIEG')).join(', '),
    /** null = a empresa ainda não tem o PGDAS-D no nads (o Presumido e o Real nunca têm) */
    receita: naReceita ? {
      consultado: t.pgdas.consultadoEmTexto(daReceita?.consultadoEm || ''),
      linhas: naReceita.map(l => ({ ...l, rotulo: f.mesCurto(l.competencia) })),
    } : null,
    numeros: {
      total,
      media: comDado.length ? total / comDado.length : 0,
      mesesComDado: comDado.length,
      maior: maior ? { rotulo: t.rotuloCompetencia(maior.competencia), valor: maior.total || 0 } : null,
      notas: notasNoPeriodo,
      canceladas: doSiegComDado.reduce((s, m) => s + m.canceladas, 0),
      ticket: notasNoPeriodo ? totalDasNotas / notasNoPeriodo : 0,
      ultimo: ultimo ? { rotulo: t.rotuloCompetencia(ultimo.competencia), valor: ultimo.total || 0, fonte: ultimo.fonte || '', variacao: ultimo.variacao, anterior: antesDoUltimo ? f.mesCurto(antesDoUltimo.competencia) : '' } : null,
      mix: { nfe, nfce, pctNfe: Math.round(pct(nfe, nfe + nfce)), pctNfce: Math.round(pct(nfce, nfe + nfce)) },
    },
    /** a evolução: uma barra por mês (fora do período Ano, só os meses com dado), o valor em cima; clicar escolhe o mês */
    barras: meses.filter(m => mostrarVazios || m.total != null).map((m, i) => ({
      chave: m.competencia, rotulo: f.mesCurto(m.competencia).slice(0, 3), sub: m.competencia.slice(5) === '01' || i === 0 ? m.competencia.slice(0, 4) : '',
      total: m.total ? Math.max(1, Math.round(m.total)) : 0,
      valor: m.total ? compacto(m.total) : '',
      leitura: f.mesCurto(m.competencia) + ': ' + (m.total == null ? 'sem dado' : 'R$ ' + m.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + (m.variacao == null ? '' : ', ' + (m.variacao > 0 ? '+' : '') + m.variacao + '% sobre o mês anterior')),
    })),
    /**
     * o gráfico do período no visual da Área do Cliente (30/11/2026: "a pessoa seleciona a empresa e vê só da empresa, assim
     * como na área do cliente"): todos os meses do período, o eixo redondo e o mês escolhido em destaque, com o valor
     */
    grafico: (() => {
      const topo = formatos.topoDoEixo(Math.max(0, ...meses.map(m => m.total || 0)));
      return {
        colunas: meses.map(m => ({
          chave: m.competencia, rotulo: f.mesCurto(m.competencia), vazia: m.total == null, foco: m.competencia === mes?.competencia,
          altura: m.total == null ? 0 : Math.max(1, Math.round((m.total / topo) * 1000) / 10),
          valor: m.total == null ? '' : 'R$ ' + formatos.valorCurto(m.total),
          aria: t.rotuloCompetencia(m.competencia) + ': ' + (m.total == null ? 'sem dado' : formatos.reais(m.total)),
        })),
        eixo: [0, topo / 2, topo].map(v => ({ valor: v ? formatos.valorCurto(v) : '0', posicao: Math.round((v / topo) * 1000) / 10 })),
        foco: mes ? { rotulo: t.rotuloCompetencia(mes.competencia), valor: formatos.reais(mes.total || 0), variacao: mes.variacao } : null,
      };
    })(),
    /** quantos meses do período ficaram de fora por não ter dado */
    semDado: mostrarVazios ? 0 : meses.length - comDado.length,
    escolher: (c: string) => setEscolhido(c),
    mes: mes ? { competencia: mes.competencia, rotulo: t.rotuloCompetencia(mes.competencia) } : null,
    carregandoNotas: !!notas && !notas.carregadas,
    /** as notas do mês escolhido (null = o "Baixar XMLs" ainda não foi feito para o mês) */
    resumo: resumo ? { quantidade: resumo.quantidade, canceladas: resumo.canceladas } : null,
    /** o explorador das notas: o modo, a busca, os grupos (de 30 em 30) e o grupo aberto */
    modo, setModo: (m: ModoDasNotas) => { setModo(m); setAberto(''); setLimite(POR_VEZ); },
    busca, setBusca: (b: string) => { setBusca(b); setLimite(POR_VEZ); },
    grupos: achados.slice(0, limite).map(g => ({
      chave: g.chave, rotulo: g.rotulo, doc: g.doc, valor: g.valor, pct: Math.round(pct(g.valor, totalDoResumo) * 10) / 10,
      barra: pct(g.valor, achados[0]?.valor || 0),
      aberto: aberto === g.chave || (!!q && achados.length <= 3),
      notas: g.notas.map(x => ({ chave: x.nota.chave, titulo: x.nota.tipo + ' ' + x.nota.numero, data: x.nota.data, para: x.nota.destinatario?.nome || 'Consumidor (sem identificação)', valor: x.valor })),
    })),
    totalDeGrupos: grupos.length,
    gruposAchados: achados.length,
    faltam: Math.max(0, achados.length - limite),
    mostrarMais: () => setLimite(l => l + POR_VEZ),
    abrirGrupo: (chave: string) => setAberto(a => (a === chave ? '' : chave)),
    vendo: vendo ? vendas.find(n => n.chave === vendo) || null : null,
    verNota: (c: string) => setVendo(c),
    fecharNota: () => setVendo(''),
    /** o balancete dinâmico do Contábil: importado? tem o mês? as despesas do mês */
    temDinamico: !!contabil.dinamico,
    despesas: despesas ? {
      total: despesas.total,
      destaques: despesas.destaques,
      contas: despesas.contas.slice(0, 10).map(c => ({ ...c, pct: pct(c.valor, despesas.contas[0]?.valor || 0) })),
      outras: Math.max(0, despesas.contas.length - 10),
    } : null,
    guiaFgts: guiaFgts ? { valor: guiaFgts.valor, vencimento: guiaFgts.vencimento } : null,
  };
}
