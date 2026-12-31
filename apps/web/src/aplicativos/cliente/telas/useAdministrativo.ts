// ViewModels das telas do Administrativo da Área do Cliente (12/11/2026: "quero uma tela melhor disso aqui"; "também
// melhor desse"; "quero o faturamento do cliente aqui via fiscal"): os Dados cadastrais, o Fale com o escritório e o
// Faturamento, que eram janelas (os dois primeiros) e agora são telas do menu.
import { areaCliente as ac, formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { baixarArquivo } from '../dados/baixar';
import { repoAreaCliente } from '../dados/repo';
import { dadosParaCopiar, dataBr, iniciaisDaEmpresa, seloDoRegime, tempoDeEmpresa } from '../dados/regras';
import { leituraDoBanco, semAno } from '../dados/faturamentoEnxuto';
import type { DaCasca } from './useAreaCliente';

/** Os Dados cadastrais: a ficha da empresa em blocos (a identificação, a tributação, o endereço e os sócios). */
/**
 * Os Dados cadastrais como o cartão da empresa (12/11/2026: "refaz esses 2"): no alto a logo (ou as iniciais), a razão
 * social, o nome fantasia, o CNPJ com o copiar e o regime; embaixo os outros dados em duas colunas (a atividade e o
 * endereço na largura toda) e os sócios numa linha só, com a participação.
 */
const MIUDAS = new Set(['a', 'as', 'da', 'das', 'de', 'do', 'dos', 'e', 'em', 'na', 'nas', 'no', 'nos']);
/** "RUA SANTA RITA DE CASSIA, TAIOBEIRAS/MG" vira "Rua Santa Rita de Cassia, Taiobeiras/MG" (a Receita manda tudo em maiúsculas). O que já vem misturado fica como está. */
export function semCaixaAlta(t: string): string {
  if (t !== t.toUpperCase()) return t;
  return t.replace(/\p{L}+/gu, (p, i: number) => {
    // a sigla do estado, depois da barra ou do traço, no fim ou antes do CEP
    if (p.length === 2 && /[/-]\s*$/.test(t.slice(0, i)) && /^\s*(,|$)/.test(t.slice(i + 2))) return p;
    const m = p.toLowerCase();
    return i > 0 && MIUDAS.has(m) ? m : m.charAt(0).toUpperCase() + m.slice(1);
  });
}

export function useEmpresa({ area, copiar, hoje }: DaCasca) {
  const f = area.ficha;
  const cnae = /^([\d./-]+)\s*\(?(.*?)\)?$/.exec(f?.cnae ?? '');
  return {
    tem: !!f,
    razaoSocial: f?.razaoSocial ?? '', nomeFantasia: f?.nomeFantasia ?? '', cnpj: f?.cnpj ?? '',
    regime: f?.regime ?? '', seloDoRegime: seloDoRegime(f?.regime ?? ''),
    logo: area.logo, iniciais: iniciaisDaEmpresa(f?.nomeFantasia || f?.razaoSocial || ''),
    abertura: f?.abertura ? dataBr(f.abertura) : '', tempo: f?.abertura ? tempoDeEmpresa(f.abertura, hoje) : '',
    // a atividade: o código à parte da descrição
    cnaeCodigo: cnae ? cnae[1] : '', cnaeTexto: (cnae ? cnae[2] : f?.cnae ?? '').replace(/^[-–·\s]+/, ''),
    inscricaoEstadual: f?.inscricaoEstadual ?? '', inscricaoMunicipal: f?.inscricaoMunicipal ?? '',
    endereco: semCaixaAlta(f?.endereco ?? ''),
    mapa: f?.endereco ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(f.endereco) : '',
    socios: (f?.socios ?? []).map(s => ({ nome: semCaixaAlta(s.nome), participacao: s.participacao ?? '', largura: Math.max(0, Math.min(100, Number((s.participacao ?? '').replace(',', '.').replace(/[^\d.]/g, '')) || 0)) })),
    copiar: (valor: string, rotulo: string) => copiar(valor, rotulo),
    copiarTudo: () => { if (f) copiar(dadosParaCopiar(f), 'Dados da empresa'); },
  };
}

const mesPorExtenso = (c: string) => formatos.capital(formatos.rot(c).toLowerCase());

/** O valor curto do eixo, do topo da barra e do limite: 120 mil, 4,8 mi (com o R$ fora do eixo). Vive no core desde 30/11/2026. */
export const curto = formatos.valorCurto;
const reaisCurto = (n: number) => 'R$ ' + curto(n);

/** O topo redondo do eixo (um degrau redondo logo acima do maior mês: 120 mil, 150 mil, 2 mi…). Vive no core desde 30/11/2026. */
export const topoDoEixo = formatos.topoDoEixo;

const numero = (n: number) => n.toLocaleString('pt-BR');
const plural = (n: number, um: string, varios: string) => numero(n) + ' ' + (n === 1 ? um : varios);

const SITUACAO_DO_LIMITE: Record<ac.LimiteDoRegime['situacao'], { rotulo: string; tom?: 'atencao' | 'ruim' }> = {
  ok: { rotulo: 'Dentro do limite' },
  perto: { rotulo: 'Perto do limite', tom: 'atencao' },
  sublimite: { rotulo: 'Passou do sublimite', tom: 'atencao' },
  passou: { rotulo: 'Passou do limite', tom: 'ruim' },
};

const DIAS_DA_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const fracao = (parte: number, todo: number) => (todo > 0 ? Math.round((parte / todo) * 1000) / 10 : 0);
const pctTexto = (n: number) => String(n).replace('.', ',') + '%';

/** A subida ou a queda contra outro período: a seta já diz o lado, o texto vai sem sinal. */
const variacaoDe = (v: number, sobre: string) => ({ texto: pctTexto(Math.abs(v)), subiu: v >= 0, sobre: 'sobre ' + sobre });

/** As colunas de um gráfico (os meses do ano, os do banco): a altura em % do topo redondo do eixo. No do banco, a segunda
 *  coluna do par é o que entrou (null: o mês sem extrato). */
export interface ColunaDoGrafico { chave: string; altura: number; banco?: number | null; foco: boolean; apagada?: boolean; aria: string; rotulo: string; rotuloCurto: string }
const alturaNo = (topo: number) => (v: number | null) => (v ? Math.max(1, Math.round((v / topo) * 1000) / 10) : 0);
const eixoAte = (topo: number) => [0, topo / 2, topo].map(v => ({ valor: v ? curto(v) : '0', posicao: Math.round((v / topo) * 1000) / 10 }));

/** A soma dia a dia: o dia 3 leva os dias 1, 2 e 3. */
const somandoDias = (dias: readonly number[]) => { let t = 0; return dias.map(v => (t = Math.round((t + v) * 100) / 100)); };

/** O gráfico do mês: uma coluna por dia (28/12/2026, o dono sobre as duas linhas somadas: "confuso"). O mês em andamento para no
 *  último dia lido; o de maior venda sai na cor do escritório. */
export function graficoDoMes(o: { dias: readonly number[]; ate: number; dataDoDia: (i: number) => string; nome: string }) {
  const lidos = o.dias.slice(0, o.ate), topo = topoDoEixo(Math.max(0, ...lidos)), maior = Math.max(0, lidos.indexOf(Math.max(...lidos)));
  return {
    eixo: eixoAte(topo), inicial: maior,
    dias: o.dias.map((v, i) => {
      const valor = v ? formatos.reais(v) : 'Sem venda';
      return { dia: i + 1, altura: i < o.ate ? alturaNo(topo)(v) : 0, lido: i < o.ate, maior: i === maior, data: formatos.capital(o.dataDoDia(i)), curta: (i + 1) + ' de ' + o.nome, valor,
        marca: i === 0 || (i + 1) % 5 === 0, aria: formatos.capital(o.dataDoDia(i)) + ': ' + (v ? valor : 'sem venda') + '. Ver as notas' };
    }),
  };
}
export type GraficoDoMes = ReturnType<typeof graficoDoMes>;

/** O relatório do dia já em texto (a janela que abre no clique do dia; no estilo da lista do portal do SIEG). */
export function vistaDoRelatorio(r: ac.RelatorioDoDia, titulo: string, cortadas: boolean, nota?: { codigo: number; competencia: string }) {
  // a NFS-e (30/11/2026): o pedido leva a empresa, o mês e o número
  const chaveDe = (n: ac.RelatorioDoDia['notas'][number]) => ac.chaveDeNota(n.chave) || (n.tipo === 'NFS-e' && nota ? ac.chaveDaNfse(nota.codigo, nota.competencia, n.numero) : '');
  return {
    titulo,
    resumo: [
      { rotulo: 'Vendas', valor: formatos.reais(r.vendas) },
      ...(r.servicos ? [{ rotulo: 'Serviços', valor: formatos.reais(r.servicos) }] : []),
      { rotulo: 'Notas', valor: numero(r.quantidade) },
      ...(r.canceladas ? [{ rotulo: 'Canceladas', valor: numero(r.canceladas) }] : []),
    ],
    porTipo: r.porTipo.map(t => t.tipo + ': ' + plural(t.notas, 'nota', 'notas') + ', ' + formatos.reais(t.valor)).join('  ·  '),
    notas: r.notas.map(n => ({
      chave: chaveDe(n) || n.chave || n.tipo + n.numero, temDanfe: !!chaveDe(n) && !n.cancelada, rotuloDanfe: n.tipo === 'NFS-e' ? 'DANFSe' : 'DANFE', numero: n.numero, serie: n.serie, tipo: n.tipo, cliente: n.cliente,
      // de um cliente ou de um tipo, as notas são de vários dias: cada uma leva o seu
      dia: r.dia || !nota ? '' : String(n.dia).padStart(2, '0') + '/' + nota.competencia.slice(5, 7),
      cfop: n.cfop || '—', valor: formatos.reais(n.valor), cancelada: !!n.cancelada,
      chaveCurta: n.chave ? n.chave.slice(0, 4) + '…' + n.chave.slice(-6) : '', chaveInteira: n.chave.replace(/([A-Z\d]{4})(?=[A-Z\d])/g, '$1 '),
    })),
    vazio: !r.notas.length,
    vazioTexto: r.dia ? 'Nenhuma nota emitida neste dia.' : 'As notas ainda não estão aqui.',
    aviso: cortadas ? 'O mês tem notas demais para a lista: algumas podem faltar aqui.' : '',
  };
}
export type VistaDoRelatorio = ReturnType<typeof vistaDoRelatorio>;

export function useFaturamento({ token, area, hoje, copiar }: DaCasca) {
  const { toast } = useRetorno();
  const empresas = area.faturamento?.empresas ?? [];
  const [escolhida, setEscolhida] = useState(0);
  const [mesEscolhido, setMesEscolhido] = useState<string | null>(null);
  // as abas do Faturamento (13/11/2026: "muita informação aqui"; a escolhida: abas dentro da tela)
  const [secaoEscolhida, setSecao] = useState<'mes' | 'banco' | 'clientes' | 'impostos'>('mes');
  // a escolha do banco na aba Banco (13/11/2026: "quero uma subseleção por banco"); '' = todas as contas
  const [bancoEscolhido, setBancoEscolhido] = useState('');
  // os lançamentos do mês (13/11/2026: "escolhendo um banco, os lançamentos do mês"): lidos ao abrir a aba Banco
  const [extrato, setExtrato] = useState<{ chave: string; dados: { lancamentos: ac.LancamentoDoCliente[]; cortados: number } | null } | null>(null);
  const [filtroDoExtrato, setFiltroDoExtrato] = useState<'todos' | 'entradas' | 'saidas'>('todos');
  // (16/11/2026, "muita informação") os 10 primeiros lançamentos; o resto no "Mostrar mais"
  const [quantosLancamentos, setQuantosLancamentos] = useState(10);
  const e = empresas[Math.min(escolhida, Math.max(0, empresas.length - 1))];
  const todos = e?.meses ?? [];
  const p = ac.painelDoFaturamento(todos, e?.regime, hoje);
  const fonte = area.faturamento?.fonte ?? '';
  const mes = mesEscolhido ?? p.ultimo?.competencia ?? p.emAndamento;
  const d = ac.detalheDoMes(todos, mes, hoje);
  const m = d?.mes;
  const n = m?.notasDoMes;

  // ---------- o mês ----------
  const antes = d?.anterior;
  const nomeDoMes = semAno(mesPorExtenso(mes)), nomeAntes = antes ? semAno(mesPorExtenso(antes.competencia)) : '';
  const porDia = n?.porDia ?? [];
  const melhor = porDia.length ? porDia.indexOf(Math.max(...porDia)) : -1;
  const ano = Number(mes.slice(0, 4)), numMes = Number(mes.slice(5, 7));
  const dataDoDia = (i: number) => DIAS_DA_SEMANA[new Date(ano, numMes - 1, i + 1).getDay()] + ', ' + (i + 1) + ' de ' + nomeDoMes;
  // o mês em andamento vai até o dia em que as notas foram lidas, e a comparação é com o mesmo pedaço do mês anterior
  const lidasEm = new Date(n?.em ?? ''), lidasNoMes = lidasEm.getFullYear() === ano && lidasEm.getMonth() === numMes - 1;
  const ateHoje = !d?.emAndamento ? porDia.length : Math.min(porDia.length, hoje.getDate(), lidasNoMes ? lidasEm.getDate() : 31);
  const notasAntes = antes ? todos.find(x => x.competencia === antes.competencia)?.notasDoMes : null;
  const diasAntes = notasAntes?.porDia ?? [];
  // o total das notas escrituradas não vai até o dia de hoje: não se compara com o pedaço do mês anterior (30/12/2026)
  const pedacoAntes = d?.emAndamento && !m?.escriturado && ateHoje && diasAntes.length ? somandoDias(diasAntes.slice(0, ateHoje)).at(-1) ?? null : null;
  const variacao = !antes || m?.total == null ? null : !d?.emAndamento ? antes.variacao : pedacoAntes ? Math.round(((m.total - pedacoAntes) / pedacoAntes) * 1000) / 10 : null;

  const somaDosClientes = (n?.clientes ?? []).reduce((t, c) => t + c.valor, 0) + (n?.outrosClientes?.valor ?? 0);
  // como vendeu: a nota de venda, o cupom e o serviço, cada um com a parte dele
  const formas = ([['NF-e', 'NF-e', 'Nota de venda', m?.nfe], ['NFC-e', 'NFC-e', 'Cupom do balcão', m?.nfce], ['NFS-e', 'Serviços', n?.servicos ? plural(n.servicos.notas, 'nota de serviço', 'notas de serviço') : '', n?.servicos?.valor]] as const)
    .flatMap(([id, nome, sub, valor]) => (valor ? [{ id, nome, sub, valor }] : []));
  const somaDasFormas = formas.reduce((t, x) => t + x.valor, 0);

  const painel = !m ? null : {
    nome: nomeDoMes, titulo: 'Faturado em ' + nomeDoMes + (!d?.emAndamento ? '' : ateHoje && !m.escriturado ? ' até o dia ' + ateHoje : ', em andamento'),
    total: m.total ?? 'Sem nota',
    // a comparação numa frase: "5,8% a mais que outubro"
    variacao: variacao == null ? null : { ...variacaoDe(variacao, nomeAntes), sobre: (variacao >= 0 ? 'a mais que ' : 'a menos que ') + nomeAntes + (d?.emAndamento ? ' até o dia ' + ateHoje : '') },
    // o mês que veio do PGDAS-D (25/11/2026: "um relatório fiel"): o que a empresa declarou à Receita, e quando o escritório consultou
    fonte: m.receita ? 'Declarado à Receita (e-CAC)' + (Number.isFinite(Date.parse(m.receita.consultadoEm)) ? ', consultado em ' + new Date(m.receita.consultadoEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '') + (n ? '. As colunas são das notas emitidas' : '') : m.escriturado ? 'Pelas notas escrituradas no escritório' + (n ? '. As colunas são das notas emitidas' : '') : '',
    notas: m.total == null ? '—' : numero(m.notas) + (m.canceladas ? ' (' + plural(m.canceladas, 'cancelada', 'canceladas') + ')' : ''), media: d?.ticketMedio ?? null,
    melhorDia: porDia[melhor] > 0 ? (melhor + 1) + ' de ' + nomeDoMes : '',
    grafico: porDia.slice(0, ateHoje).some(v => v > 0) ? graficoDoMes({ nome: nomeDoMes, dias: porDia, ate: ateHoje, dataDoDia }) : null,
    quantosClientes: n?.totalClientes ? plural(n.totalClientes, 'cliente', 'clientes') : '',
    formas: formas.map(x => { const parte = fracao(x.valor, somaDasFormas); return { ...x, parte, texto: pctTexto(parte) }; }),
    clientes: (n?.clientes ?? []).map((c, i) => ({ chave: i + c.nome, nome: c.nome, valor: c.valor, notas: numero(c.notas), parte: pctTexto(fracao(c.valor, somaDosClientes)) })),
    outrosClientes: n?.outrosClientes ? { texto: 'Mais ' + plural(n.outrosClientes.clientes, 'cliente', 'clientes'), valor: n.outrosClientes.valor, parte: pctTexto(fracao(n.outrosClientes.valor, somaDosClientes)) } : null,
  };

  // ---------- o ano ----------
  const topo = topoDoEixo(Math.max(0, ...p.meses.map(x => x.total ?? 0)));
  const lim = p.limite;
  const alturaDoMes = alturaNo(topo);
  const mesesNoEixo = (c: string) => ({ rotulo: formatos.mesCurto(c), rotuloCurto: formatos.mesCurto(c).split('/')[0] });
  const meses: ColunaDoGrafico[] = p.meses.map(x => ({
    chave: x.competencia, altura: alturaDoMes(x.total), foco: x.competencia === mes, apagada: x.competencia === p.emAndamento,
    aria: mesPorExtenso(x.competencia) + ': ' + (x.total == null ? 'sem nota' : formatos.reais(x.total)) + '. Abrir o mês', ...mesesNoEixo(x.competencia),
  }));

  // o faturado contra o que entrou no banco (13/11/2026: "comparação com os extratos bancários")
  const bancosDaEmpresa = ac.bancosDoFaturamento(todos);
  const bancoAtual = bancosDaEmpresa.some(b => b.id === bancoEscolhido) ? bancoEscolhido : '';
  const fb = ac.faturadoXBanco(todos, mes, bancoAtual || undefined);
  const topoBanco = topoDoEixo(Math.max(0, ...fb.serie.flatMap(x => [x.faturado ?? 0, x.entradas ?? 0])));
  const alturaNoBanco = alturaNo(topoBanco);
  // o movimento de cada conta no mês
  const contasDoMes = ac.movimentoDasContas(todos, mes)?.contas ?? [];
  const banco = fb.temBanco ? {
    faturado: fb.mes.faturado ?? '—', entradas: fb.mes.entradas ?? '—', tom: fb.mes.tom,
    // (16/11/2026, "muita informação") a leitura curta: a parte que entrou e a explicação só quando pede atenção
    leitura: leituraDoBanco({ cobertura: fb.mes.cobertura != null ? pctTexto(fb.mes.cobertura) : '', leitura: fb.mes.leitura, tom: fb.mes.tom }),
    // a escolha do banco: todas as contas ou uma
    escolhas: bancosDaEmpresa.length > 1 ? [{ id: '', nome: 'Todas as contas' }, ...bancosDaEmpresa] : [], escolhida: bancoAtual,
    escolher: (id: string) => setBancoEscolhido(id),
    // o saldo de verdade (13/11/2026: "muda o nome para saldo atual"): o último que o extrato imprime no mês
    contas: contasDoMes.map(x => ({ id: x.id, nome: x.nome, marca: x.marca, fora: !!bancoAtual && x.id !== bancoAtual, saiu: x.saidas == null ? '' : 'Saiu ' + formatos.reais(x.saidas), saldo: x.saldo?.valor ?? null, saldoEm: x.saldo ? 'saldo em ' + x.saldo.data.slice(8, 10) + '/' + x.saldo.data.slice(5, 7) : 'sem saldo no extrato' })),
    rotuloEntradas: bancoAtual ? 'Entrou no ' + (bancosDaEmpresa.find(b => b.id === bancoAtual)?.nome ?? 'banco') : 'Entrou no banco',
    // os 6 meses lado a lado
    eixo: eixoAte(topoBanco),
    colunas: fb.serie.map((x): ColunaDoGrafico => ({
      chave: x.competencia, foco: x.competencia === mes, altura: alturaNoBanco(x.faturado), banco: x.entradas == null ? null : alturaNoBanco(x.entradas), ...mesesNoEixo(x.competencia),
      aria: mesPorExtenso(x.competencia) + ': faturado ' + (x.faturado != null ? formatos.reais(x.faturado) : 'sem nota') + ', entrou no banco ' + (x.entradas != null ? formatos.reais(x.entradas) : 'sem extrato') + '. Abrir o mês',
    })),
  } : null;

  const secoes = [
    { id: 'mes' as const, rotulo: 'O mês' },
    ...(banco ? [{ id: 'banco' as const, rotulo: 'Banco' }] : []),
    ...(n ? [{ id: 'clientes' as const, rotulo: 'Clientes' }] : []),
    // os impostos do ano (23/11/2026: "impostos entram dentro do faturamento")
    { id: 'impostos' as const, rotulo: 'Impostos' },
  ];
  const secao = secoes.some(x => x.id === secaoEscolhida) ? secaoEscolhida : 'mes';

  // lê os lançamentos do mês quando a aba Banco está aberta (uma leitura por empresa e mês)
  const chaveDoExtrato = secao === 'banco' && e ? e.codigo + '|' + mes : '';
  useEffect(() => {
    if (!chaveDoExtrato || extrato?.chave === chaveDoExtrato) return;
    let vivo = true;
    const [cod, m2] = chaveDoExtrato.split('|');
    void repoAreaCliente.extratoDoMes(token, Number(cod), m2).then(d => { if (vivo) { setExtrato({ chave: chaveDoExtrato, dados: d }); setQuantosLancamentos(10); } });
    return () => { vivo = false; };
  }, [chaveDoExtrato, extrato?.chave, token]);
  const contaPorId = new Map(bancosDaEmpresa.map(b => [b.id, b]));
  const lancs = extrato?.chave === chaveDoExtrato ? extrato.dados : null;
  const filtrados = (lancs?.lancamentos ?? []).filter(l => (!bancoAtual || l.conta === bancoAtual)
    && (filtroDoExtrato === 'todos' || (filtroDoExtrato === 'entradas' ? l.valor > 0 : l.valor < 0)));
  const lancamentos = chaveDoExtrato ? {
    carregando: !lancs && extrato?.chave !== chaveDoExtrato,
    tem: !!lancs && lancs.lancamentos.length > 0,
    filtro: filtroDoExtrato, filtrar: (f: 'todos' | 'entradas' | 'saidas') => { setFiltroDoExtrato(f); setQuantosLancamentos(10); },
    linhas: filtrados.slice(0, quantosLancamentos).map((l, k) => {
      const conta = contaPorId.get(l.conta);
      return { chave: k + '-' + l.dia + '-' + l.valor, data: String(l.dia).padStart(2, '0') + '/' + mes.slice(5, 7), historico: l.historico || 'Lançamento',
        conta: !bancoAtual && bancosDaEmpresa.length > 1 ? { nome: conta?.nome ?? l.conta, marca: conta?.marca } : null,
        valor: (l.valor > 0 ? '+' : '−') + formatos.reais(Math.abs(l.valor)), entrada: l.valor > 0 };
    }),
    mais: filtrados.length > quantosLancamentos ? filtrados.length - quantosLancamentos : 0,
    verMais: () => setQuantosLancamentos(q => q + 40),
    cortados: lancs?.cortados ?? 0,
  } : null;

  return {
    tem: empresas.length > 0,
    banco,
    secao, secoes: secoes.map(x => ({ ...x, ativa: x.id === secao })), escolherSecao: setSecao,
    lancamentos,
    empresas: empresas.map((x, i) => ({ id: i, nome: x.nome })), empresa: e ? empresas.indexOf(e) : 0,
    escolher: (i: number) => { setEscolhida(i); setMesEscolhido(null); },
    mes, maxMes: p.emAndamento,
    /** troca o mês do painel (o seletor, a coluna do ano ou do banco) */
    abrirMes: (c: string) => setMesEscolhido(c),
    /** o relatório do dia (12/11/2026: "quando eu clico no dia, um relatório do dia com as notas no estilo do SIEG") */
    async relatorioDoDia(i: number): Promise<VistaDoRelatorio | null> {
      if (!e) return null;
      const notas = await repoAreaCliente.notasDoMes(token, e.codigo, mes);
      if (!notas) { toast('As notas deste mês ainda não chegaram. Tente mais tarde.'); return null; }
      return vistaDoRelatorio(ac.relatorioDoDia(notas, i + 1), formatos.capital(dataDoDia(i)), false, { codigo: e.codigo, competencia: mes });
    },
    /** as notas de um cliente, de um tipo ou dos clientes que ficaram fora da lista (28/12/2026: "não é nada clicável") */
    async relatorioDe(q: { cliente: string } | { tipo: string } | 'outros'): Promise<VistaDoRelatorio | null> {
      if (!e) return null;
      const notas = await repoAreaCliente.notasDoMes(token, e.codigo, mes);
      if (!notas) { toast('As notas deste mês ainda não chegaram. Tente mais tarde.'); return null; }
      const naLista = new Set((n?.clientes ?? []).map(c => c.nome));
      const dela = notas.filter(x => (q === 'outros' ? !naLista.has(x.cliente) : 'tipo' in q ? x.tipo === q.tipo : x.cliente === q.cliente));
      const titulo = q === 'outros' ? 'Outros clientes' : 'cliente' in q ? q.cliente : q.tipo === 'NFS-e' ? 'Notas de serviço' : 'Notas ' + q.tipo;
      return vistaDoRelatorio(ac.relatorioDasNotas(dela), titulo + ' em ' + nomeDoMes, false, { codigo: e.codigo, competencia: mes });
    },
    copiarChave: (chave: string) => copiar(chave.replace(/[^A-Z\d]/g, ''), 'Chave de acesso'),
    /** a DANFE da nota (12/11/2026: "quero poder clicar e ver a danfe da nota"): pede ao robô e devolve o PDF */
    pegarDanfe: (chave: string) => repoAreaCliente.pedirDanfe(token, chave),
    painel,
    ano: {
      total: p.ano?.total ?? p.doze.total,
      periodo: p.ano ? (p.ano.ate.endsWith('-01') ? 'em janeiro' : 'de janeiro a ' + semAno(mesPorExtenso(p.ano.ate))) : 'nos últimos 12 meses',
      variacao: p.ano?.variacao ? { ...variacaoDe(p.ano.variacao, ''), sobre: (p.ano.variacao >= 0 ? 'a mais que em ' : 'a menos que em ') + (p.ano.ano - 1) } : null,
      colunas: meses,
    },
    limite: lim ? {
      titulo: 'Limite do ' + lim.nome + ' em ' + hoje.getFullYear(), situacao: SITUACAO_DO_LIMITE[lim.situacao],
      fracao: Math.min(100, Math.round(lim.fracao * 1000) / 10), texto: pctTexto(Math.round(lim.fracao * 1000) / 10) + ' do limite',
      // como no Início: a parte usada e, embaixo da faixa, quanto ainda cabe
      usado: pctTexto(Math.round(lim.fracao * 100)),
      cabe: lim.usado < lim.teto ? 'Ainda cabem ' + reaisCurto(lim.teto - lim.usado) + ' de ' + reaisCurto(lim.teto) : reaisCurto(lim.usado - lim.teto) + ' acima do limite de ' + reaisCurto(lim.teto),
    } : null,
    baixarPlanilha: () => {
      if (!e) return;
      baixarArquivo('faturamento-' + formatos.slug(e.nome) + '.xlsx', new Blob([ac.planilhaDoFaturamento(e, fonte)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      toast('Planilha baixada.');
    },
  };
}
