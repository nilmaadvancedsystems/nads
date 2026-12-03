// O Balancete e o Razão do Alterdata lidos do backup do banco (02/12/2026; SÓ no modo desenvolvedor, para testar antes de
// liberar). O "Balancete Dinâmico" do Alterdata é a soma do razão já gravado (wcont.mv<empresa>), sem recalcular nada: foi
// reproduzido na 292. A tela recebe as duas listas PRONTAS e só desenha; o contrato de exibição é o mesmo da página do SCI.
// A tela (o módulo Alterdata) lê o que o robô guardar no banco, por empresa e competência (o formato mais abaixo); enquanto
// ele não grava, dá para abrir o .json gerado nesta máquina (scripts/alterdata-balancete.mjs, só leitura no Postgres do
// backup restaurado). O razão NÃO traz o texto do histórico nem complemento: pode ter nome de pessoa (LGPD).
//
// Sinais (os do Alterdata): débito NEGATIVO, crédito POSITIVO, saldo atual = anterior + débito + crédito (devedor negativo).
// No lançamento, o valor é sempre positivo: o lado (débito ou crédito) dá o sinal.

export interface ContaDoBalancete {
  reduzida: number;
  classificador: string;
  descricao: string;
  /** 0 = sintética, 1 = analítica */
  tipo: number;
  nivel: number;
  /** 1 = o saldo aparece com o sinal trocado */
  inverteSinal: number;
  saldoAnterior: number;
  debito: number;
  credito: number;
  saldoAtual: number;
}

export interface LadoDoLancamento { reduzida: number; classificador: string; descricao: string }

export interface LancamentoDoRazao {
  chave: string;
  /** AAAA-MM-DD */
  data: string;
  debito: LadoDoLancamento | null;
  credito: LadoDoLancamento | null;
  valor: number;
  lote: string;
  documento: string;
  historico: number;
}

export interface DadosDoBalancete {
  /** o aviso do robô sobre estes números (ex.: o saldo anterior não fecha na origem); sem aviso, não vem */
  alertaDados?: string;
  codigo: number;
  empresa: string;
  /** AAAA-MM (um mês) ou AAAA (o ano inteiro) */
  competencia: string;
  /** num período de vários meses juntados na tela: o primeiro mês (a competencia é o último) */
  desde?: string;
  geradoEm: string;
  /** de onde saiu (o nome do backup, ou "exemplo") */
  origem: string;
  contas: readonly ContaDoBalancete[];
  lancamentos: readonly LancamentoDoRazao[];
}

export const FORMATO_DO_BALANCETE = 'nads-balancete-alterdata';

const centavos = (n: number) => Math.round(n * 100) / 100;

/** O saldo como se mostra: o da conta que inverte sai com o sinal trocado. */
export const saldoNaTela = (c: Pick<ContaDoBalancete, 'inverteSinal'>, v: number) => (c.inverteSinal && v ? -v : v);

export const temValor = (c: ContaDoBalancete) => !!(c.saldoAnterior || c.debito || c.credito || c.saldoAtual);

/** Os totais do período, só das analíticas (a sintética já é a soma delas). Na partida dobrada, a diferença é zero. */
export function totaisDoBalancete(contas: readonly ContaDoBalancete[]) {
  let debito = 0, credito = 0;
  for (const c of contas) if (c.tipo === 1) { debito += c.debito; credito += c.credito; }
  return { debito: centavos(debito), credito: centavos(credito), diferenca: centavos(debito + credito) };
}

/** A conta que teve débito ou crédito no período ("o que mexeu"). */
export const mexeu = (c: ContaDoBalancete) => !!(c.debito || c.credito);

/** O grupo do balancete escolhido nos números do topo (03/12/2026): o ativo, o passivo e o PL, ou as contas de resultado. */
export type GrupoDoBalancete = '' | 'ativo' | 'passivo' | 'resultado';
export function noGrupo(c: Pick<ContaDoBalancete, 'classificador'>, grupo: GrupoDoBalancete) {
  const p = Number(c.classificador.split('.')[0]);
  return !grupo || (grupo === 'ativo' ? p === 1 : grupo === 'passivo' ? p === 2 : p >= 3);
}

/**
 * soMovimento: só as que mexeram no período (03/12/2026, a tela nova); senão todas ou as com saldo ou movimento.
 * grupo: só as do ativo, do passivo (com o PL) ou de resultado.
 */
export function filtrarContas(contas: readonly ContaDoBalancete[], { todas, busca, soMovimento, grupo = '' }: { todas: boolean; busca: string; soMovimento?: boolean; grupo?: GrupoDoBalancete }) {
  const q = semAcento(busca.trim());
  return contas.filter(c => noGrupo(c, grupo) && (soMovimento ? mexeu(c) : todas || temValor(c))
    && (!q || semAcento(c.classificador + ' ' + (c.reduzida < 0 ? '' : c.reduzida) + ' ' + c.descricao).includes(q)));
}
const semAcento = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export interface LinhaDoRazao { l: LancamentoDoRazao; ehDebito: boolean; contrapartida: LadoDoLancamento | null; saldo: number }

/** O código reduzido para mostrar: negativo é a conta que não tem um (o robô põe um número só para identificar). */
export const reduzidaNaTela = (reduzida: number) => (reduzida < 0 ? '—' : String(reduzida));

/** O que identifica a conta na tela: há contas diferentes com a mesma classificação (o plano padrão tem milhares). */
export const chaveDaConta = (c: { classificador: string; reduzida: number }) => c.classificador + '#' + c.reduzida;

/** O razão de uma conta analítica, na ordem das datas, com o saldo acumulado a partir do saldo anterior dela. */
export function razaoDaConta(conta: ContaDoBalancete, lancamentos: readonly LancamentoDoRazao[]): LinhaDoRazao[] {
  let saldo = conta.saldoAnterior;
  const linhas: LinhaDoRazao[] = [];
  const emOrdem = lancamentos
    .filter(l => l.debito?.reduzida === conta.reduzida || l.credito?.reduzida === conta.reduzida)
    .sort((a, b) => a.data.localeCompare(b.data) || a.chave.localeCompare(b.chave));
  for (const l of emOrdem) {
    const ehDebito = l.debito?.reduzida === conta.reduzida;
    saldo = centavos(saldo + (ehDebito ? -l.valor : l.valor));
    linhas.push({ l, ehDebito, contrapartida: ehDebito ? l.credito : l.debito, saldo });
  }
  return linhas;
}

/**
 * O balancete em árvore (03/12/2026: "deixar o mais dinâmico e bonito possível"): as contas na ordem que chegam (cada grupo
 * seguido das de baixo dele), cada uma com a profundidade na lista, se tem contas embaixo e se está aberta. A conta só
 * aparece com todos os grupos de cima abertos. A profundidade conta só o que está na lista (a busca pode tirar um grupo).
 */
export interface LinhaDaArvore { conta: ContaDoBalancete; chave: string; fundo: number; temFilhos: boolean; aberta: boolean }

export function arvoreDoBalancete(contas: readonly ContaDoBalancete[], aberta: (c: ContaDoBalancete) => boolean): LinhaDaArvore[] {
  const linhas: LinhaDaArvore[] = [];
  // os grupos de cima da conta da vez, e se o que está embaixo de cada um aparece
  const acima: { classificador: string; mostra: boolean }[] = [];
  contas.forEach((c, i) => {
    while (acima.length && !c.classificador.startsWith(acima[acima.length - 1].classificador + '.')) acima.pop();
    const aparece = acima.every(g => g.mostra);
    const proxima = contas[i + 1];
    const temFilhos = !!proxima && proxima.classificador.startsWith(c.classificador + '.');
    const abre = temFilhos && aberta(c);
    if (aparece) linhas.push({ conta: c, chave: chaveDaConta(c), fundo: acima.length, temFilhos, aberta: abre });
    if (temFilhos) acima.push({ classificador: c.classificador, mostra: aparece && abre });
  });
  return linhas;
}

const primeiraParte = (c: Pick<ContaDoBalancete, 'classificador'>) => Number(c.classificador.split('.')[0]);

/**
 * A variação do saldo no período, em % sobre o tamanho do saldo anterior (sem o lado: o saldo de 1.000 que vai a 1.100
 * subiu 10%, devedor ou credor). Subir é ruim no passivo (grupo 2) e na despesa (devedora fora do ativo). Sem saldo
 * anterior, ou sem mudar, null (a tela mostra um traço).
 */
export function variacaoDaConta(c: ContaDoBalancete): { pct: number | null; subirEhRuim: boolean } {
  const antes = Math.abs(c.saldoAnterior), agora = Math.abs(c.saldoAtual);
  const grupo = primeiraParte(c);
  const subirEhRuim = grupo === 2 || (grupo >= 3 && (c.saldoAtual || c.saldoAnterior) < 0);
  if (!antes || antes === agora) return { pct: null, subirEhRuim };
  return { pct: Math.round(((agora - antes) / antes) * 1000) / 10, subirEhRuim };
}

/** Um número do resumo: o saldo no começo e no fim do período, do tamanho (sem o lado). */
export interface SaldoDoResumo { anterior: number; atual: number }

/**
 * Os números do topo da tela (03/12/2026): o Ativo (grupo 1), o Passivo (grupo 2 sem o patrimônio líquido, quando o plano
 * tem um grupo "Patrimônio líquido" no 2), o Patrimônio líquido e o Resultado do período (o movimento das contas de
 * resultado, do grupo 3 em diante: crédito menos débito; positivo é lucro). Pelos sinais do Alterdata (devedor negativo),
 * nunca pelo inverteSinal, que é só de mostrar. O que o plano não tem sai null.
 */
export interface ResumoDoBalancete {
  ativo: SaldoDoResumo | null;
  passivo: (SaldoDoResumo & { semPl: boolean }) | null;
  pl: SaldoDoResumo | null;
  resultado: { receitas: number; despesas: number; valor: number } | null;
}

export function resumoDoBalancete(contas: readonly ContaDoBalancete[]): ResumoDoBalancete {
  const grupo = (classificador: string) => contas.find(c => c.tipo === 0 && c.classificador === classificador);
  const tamanho = (c: ContaDoBalancete | undefined, lado: 1 | -1): SaldoDoResumo | null =>
    c ? { anterior: centavos(lado * c.saldoAnterior), atual: centavos(lado * c.saldoAtual) } : null;
  const ativo = tamanho(grupo('1'), -1);
  const doPassivo = grupo('2');
  const plConta = contas.find(c => c.tipo === 0 && c.nivel === 2 && c.classificador.startsWith('2.') && semAcento(c.descricao).includes('patrimonio'));
  const pl = tamanho(plConta, 1);
  const todoPassivo = tamanho(doPassivo, 1);
  const passivo = todoPassivo && (pl
    ? { anterior: centavos(todoPassivo.anterior - pl.anterior), atual: centavos(todoPassivo.atual - pl.atual), semPl: true }
    : { ...todoPassivo, semPl: false });
  const deResultado = contas.filter(c => c.tipo === 0 && !c.classificador.includes('.') && primeiraParte(c) >= 3);
  let receitas = 0, despesas = 0;
  for (const c of deResultado) { receitas += c.credito; despesas -= c.debito; }
  const resultado = deResultado.length ? { receitas: centavos(receitas), despesas: centavos(despesas), valor: centavos(receitas - despesas) } : null;
  return { ativo, passivo, pl, resultado };
}

/**
 * O valor como nos relatórios dos sistemas contábeis (03/12/2026: "olha como sistemas contábeis fazem"): sem o sinal, com o
 * lado. Pelos sinais do Alterdata, o negativo é devedor (D) e o positivo, credor (C); zero não tem lado.
 */
export function comLado(v: number): { valor: number; lado: 'D' | 'C' | '' } {
  const c = centavos(v);
  return { valor: Math.abs(c), lado: c < 0 ? 'D' : c > 0 ? 'C' : '' };
}

/** Os totais do razão de uma conta em cada mês (AAAA-MM), na ordem: os débitos e os créditos (sem sinal) e o saldo no fim do mês. */
export function totaisDoRazaoPorMes(linhas: readonly LinhaDoRazao[]): { mes: string; debito: number; credito: number; saldo: number }[] {
  const meses: { mes: string; debito: number; credito: number; saldo: number }[] = [];
  for (const x of linhas) {
    const mes = x.l.data.slice(0, 7);
    let m = meses[meses.length - 1];
    if (!m || m.mes !== mes) meses.push(m = { mes, debito: 0, credito: 0, saldo: 0 });
    if (x.ehDebito) m.debito = centavos(m.debito + x.l.valor); else m.credito = centavos(m.credito + x.l.valor);
    m.saldo = x.saldo;
  }
  return meses;
}

/** Os dados que valem para o mês escolhido: os daquele mês; sem eles, os do ano inteiro. */
export function dadosDaCompetencia(lista: readonly DadosDoBalancete[], competencia: string): DadosDoBalancete | null {
  return lista.find(d => d.competencia === competencia) || lista.find(d => d.competencia === competencia.slice(0, 4)) || null;
}

/** O período que se vê, sempre terminando no mês escolhido: só ele, o trimestre do calendário ou desde janeiro. */
export type Periodo = 'mes' | 'trimestre' | 'ano';

export function mesesDoPeriodo(competencia: string, periodo: Periodo): string[] {
  const ano = competencia.slice(0, 4), mes = Number(competencia.slice(5, 7));
  if (periodo === 'mes' || !mes) return [competencia];
  const primeiro = periodo === 'ano' ? 1 : mes - ((mes - 1) % 3);
  return Array.from({ length: mes - primeiro + 1 }, (_, i) => ano + '-' + String(primeiro + i).padStart(2, '0'));
}

/**
 * Os meses (em ordem, sem buraco) num balancete só: o saldo anterior do primeiro, os débitos e créditos somados, o saldo
 * atual do último e todos os lançamentos. A conta que um mês não traz está zerada nele (o plano grande vem sem as zeradas).
 * Onde o saldo anterior de um mês não é o saldo atual do mês antes, o aviso diz em quantas contas.
 */
export function juntarMeses(meses: readonly DadosDoBalancete[]): DadosDoBalancete {
  const ultimo = meses[meses.length - 1];
  if (meses.length === 1) return ultimo;
  const porMes = meses.map(m => new Map(m.contas.map(c => [chaveDaConta(c), c])));
  const todas = new Map<string, ContaDoBalancete>();
  for (const m of porMes) for (const [k, c] of m) todas.set(k, c);
  let quebradas = 0;
  const contas = [...todas].map(([k, c]) => {
    const dela = porMes.map(m => m.get(k));
    if (dela.some((x, i) => i > 0 && Math.abs((dela[i - 1]?.saldoAtual || 0) - (x?.saldoAnterior || 0)) > 0.005) && c.tipo === 1) quebradas++;
    return {
      ...c,
      saldoAnterior: dela[0]?.saldoAnterior || 0,
      debito: centavos(dela.reduce((t, x) => t + (x?.debito || 0), 0)),
      credito: centavos(dela.reduce((t, x) => t + (x?.credito || 0), 0)),
      saldoAtual: dela[dela.length - 1]?.saldoAtual || 0,
    };
  }).sort((a, b) => a.classificador.localeCompare(b.classificador) || a.reduzida - b.reduzida);
  const avisos = [...new Set(meses.map(m => m.alertaDados || '').filter(Boolean))];
  if (quebradas) avisos.push('Em ' + (quebradas === 1 ? '1 conta' : quebradas + ' contas') + ', o saldo anterior de um mês não é o saldo atual do mês antes: o saldo do período não fecha com o movimento.');
  return {
    codigo: ultimo.codigo, empresa: ultimo.empresa, competencia: ultimo.competencia, desde: meses[0].competencia,
    // a leitura mais antiga: é até onde todos os meses valem
    geradoEm: meses.map(m => m.geradoEm).sort()[0], origem: [...new Set(meses.map(m => m.origem))].join(' + '),
    contas, lancamentos: meses.flatMap(m => m.lancamentos.map(l => ({ ...l, chave: m.competencia + ':' + l.chave }))),
    ...(avisos.length ? { alertaDados: avisos.join(' ') } : {}),
  };
}

const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const texto = (v: unknown) => (v == null ? '' : String(v));
function numero(v: unknown, onde: string): number {
  const n = Number(v);
  if (v == null || v === '' || !Number.isFinite(n)) throw new Error('O arquivo tem um número inválido em ' + onde + '.');
  return n;
}

function lado(v: unknown): LadoDoLancamento | null {
  if (!objeto(v)) return null;
  return { reduzida: numero(v.reduzida, 'um lançamento'), classificador: texto(v.classificador), descricao: texto(v.descricao) };
}

/** Lê o .json gerado pelo scripts/alterdata-balancete.mjs. Só entram os campos do contrato (o resto fica de fora). */
export function lerArquivoDoBalancete(conteudo: string): DadosDoBalancete {
  let j: unknown;
  try { j = JSON.parse(conteudo.replace(/^\uFEFF/, '')); } catch { throw new Error('O arquivo não é um .json válido.'); }
  if (!objeto(j) || j.formato !== FORMATO_DO_BALANCETE || !Array.isArray(j.contas) || !Array.isArray(j.lancamentos)) {
    throw new Error('Esse arquivo não é um balancete do Alterdata gerado para o nads.');
  }
  const competencia = texto(j.competencia);
  if (!/^\d{4}(-(0[1-9]|1[0-2]))?$/.test(competencia)) throw new Error('O arquivo está sem a competência.');
  return {
    ...(texto(j.alertaDados).trim() ? { alertaDados: texto(j.alertaDados).trim() } : {}),
    codigo: numero(j.codigo, 'código da empresa'), empresa: texto(j.empresa), competencia, geradoEm: texto(j.geradoEm), origem: texto(j.origem),
    contas: j.contas.map((v: unknown) => {
      if (!objeto(v)) throw new Error('O arquivo tem uma conta inválida.');
      const onde = 'conta ' + texto(v.classificador);
      return {
        reduzida: numero(v.reduzida, onde), classificador: texto(v.classificador), descricao: texto(v.descricao).trim(),
        tipo: v.tipo === 0 ? 0 : 1, nivel: numero(v.nivel, onde), inverteSinal: v.inverteSinal ? 1 : 0,
        saldoAnterior: numero(v.saldoAnterior, onde), debito: numero(v.debito, onde), credito: numero(v.credito, onde), saldoAtual: numero(v.saldoAtual, onde),
      };
    }),
    lancamentos: j.lancamentos.map((v: unknown) => {
      if (!objeto(v)) throw new Error('O arquivo tem um lançamento inválido.');
      return {
        chave: texto(v.chave), data: texto(v.data).slice(0, 10), debito: lado(v.debito), credito: lado(v.credito),
        valor: Math.abs(numero(v.valor, 'um lançamento')), lote: texto(v.lote), documento: texto(v.documento), historico: Number(v.historico) || 0,
      };
    }),
  };
}

/** O que o robô noturno guarda no banco para a tela ler (o contrato combinado com ele em 02/12/2026), um documento por mês
 *  (não há o do ano): balancetesAlterdata/{codigo}_{AAAA-MM} = {formato, codigo, empresa, competencia, geradoEm, origem,
 *  versao, partes: {contas: N, lancamentos: M}, alertaDados} e os pedaços em .../partes/{versao}-contas-000 e
 *  {versao}-lancamentos-000 (três dígitos, de 000 a N-1) = {n, versao, json}, com json = o JSON de um pedaço da lista. */
export const COLECAO_DOS_BALANCETES = 'balancetesAlterdata';
export const idDoBalancete = (codigo: number, competencia: string) => codigo + '_' + competencia;

export interface CabecaDoBalancete {
  formato: string; codigo: number; empresa: string; competencia: string; geradoEm: string; origem: string;
  versao: string; partes: { contas: number; lancamentos: number }; alertaDados?: string;
}
type Lista = 'contas' | 'lancamentos';
const idDaParte = (versao: string, lista: Lista, n: number) => versao + '-' + lista + '-' + String(n).padStart(3, '0');

/** Os pedaços que o documento pede, só os da versão dele (os de outra versão nem são lidos). */
export function idsDasPartes({ versao, partes }: CabecaDoBalancete): string[] {
  if (!versao || !(partes.contas > 0) || !(partes.lancamentos >= 0)) throw new Error('o balancete guardado está sem a versão ou os pedaços');
  return (['contas', 'lancamentos'] as const).flatMap(l => Array.from({ length: partes[l] }, (_, n) => idDaParte(versao, l, n)));
}

/** Junta os pedaços (por id) na ordem e passa pela mesma leitura do arquivo, que só deixa o que é do contrato. */
export function balanceteDosPedacos(cabeca: CabecaDoBalancete, pedacos: ReadonlyMap<string, string>): DadosDoBalancete {
  const ids = idsDasPartes(cabeca);
  const faltam = ids.filter(id => !pedacos.get(id)).length;
  if (faltam) throw new Error('faltam pedaços do balancete (' + faltam + ' de ' + ids.length + '); o robô pode estar gravando');
  const juntar = (lista: Lista) => ids.filter(id => id.startsWith(cabeca.versao + '-' + lista + '-')).flatMap(id => {
    const v: unknown = JSON.parse(pedacos.get(id)!);
    if (!Array.isArray(v)) throw new Error('o balancete guardado tem um pedaço que não é lista');
    return v;
  });
  const { formato, codigo, empresa, competencia, geradoEm, origem, alertaDados } = cabeca;
  return lerArquivoDoBalancete(JSON.stringify({ formato, codigo, empresa, competencia, geradoEm, origem, alertaDados, contas: juntar('contas'), lancamentos: juntar('lancamentos') }));
}

/** Um balancete como está no banco: carregando, pronto (dados), sem nada (dados null) ou com erro. */
export interface BalanceteGuardado { carregado: boolean; dados: DadosDoBalancete | null; erro: string }

/** O balancete de exemplo (inventado), para ver a tela rodando local sem arquivo nenhum: as analíticas com o saldo anterior e
 *  os lançamentos; o débito, o crédito e as sintéticas saem da soma (03/12/2026: com o PL e o resultado, para o resumo). */
export function balanceteDeExemplo(codigo: number): DadosDoBalancete {
  const lado = (reduzida: number, classificador: string, descricao: string): LadoDoLancamento => ({ reduzida, classificador, descricao });
  const caixa = lado(10101, '1.1.1.01.001', 'Caixa Geral');
  const banco = lado(10503, '1.1.1.02.001', 'Banco Exemplo');
  const clientes = lado(11201, '1.1.2.01.001', 'Clientes Diversos');
  const maquinas = lado(12301, '1.2.3.01.001', 'Máquinas e Equipamentos');
  const fornecedores = lado(40001, '2.1.1.01.001', 'Fornecedores Diversos');
  const semMovimento = lado(40002, '2.1.1.01.002', 'Fornecedor sem movimento');
  const salariosAPagar = lado(21201, '2.1.2.01.001', 'Salários a Pagar');
  const capital = lado(23101, '2.3.1.01.001', 'Capital Social');
  const lucros = lado(23301, '2.3.3.01.001', 'Lucros Acumulados');
  const vendas = lado(31101, '3.1.1.01.001', 'Venda de Mercadorias');
  const salarios = lado(41101, '4.1.1.01.001', 'Salários e Ordenados');
  const aluguel = lado(41201, '4.1.2.01.001', 'Aluguel');
  const anterior = new Map([[caixa, -1000], [banco, -500], [clientes, -2000], [maquinas, -8000], [fornecedores, 1500], [semMovimento, 0], [salariosAPagar, 900], [capital, 9000], [lucros, 100], [vendas, 0], [salarios, 0], [aluguel, 0]]);
  const sinteticas: [number, string, string][] = [
    [1, '1', 'ATIVO'], [10, '1.1', 'CIRCULANTE'], [100, '1.1.1', 'DISPONIVEL'], [101, '1.1.1.01', 'CAIXA'], [105, '1.1.1.02', 'BANCOS CONTA MOVIMENTO'],
    [110, '1.1.2', 'CREDITOS'], [112, '1.1.2.01', 'CLIENTES'], [12, '1.2', 'NAO CIRCULANTE'], [120, '1.2.3', 'IMOBILIZADO'], [123, '1.2.3.01', 'BENS EM OPERACAO'],
    [2, '2', 'PASSIVO'], [20, '2.1', 'CIRCULANTE'], [200, '2.1.1', 'OBRIGACOES'], [400, '2.1.1.01', 'FORNECEDORES'], [210, '2.1.2', 'OBRIGACOES TRABALHISTAS'], [212, '2.1.2.01', 'SALARIOS'],
    [23, '2.3', 'PATRIMONIO LIQUIDO'], [230, '2.3.1', 'CAPITAL SOCIAL'], [231, '2.3.1.01', 'CAPITAL SUBSCRITO'], [233, '2.3.3', 'LUCROS OU PREJUIZOS'], [234, '2.3.3.01', 'LUCROS'],
    [3, '3', 'RECEITAS'], [30, '3.1', 'RECEITA BRUTA'], [310, '3.1.1', 'VENDAS'], [311, '3.1.1.01', 'VENDAS DE MERCADORIAS'],
    [4, '4', 'CUSTOS E DESPESAS'], [40, '4.1', 'DESPESAS OPERACIONAIS'], [410, '4.1.1', 'DESPESAS COM PESSOAL'], [411, '4.1.1.01', 'SALARIOS'], [412, '4.1.2', 'DESPESAS GERAIS'], [413, '4.1.2.01', 'OCUPACAO'],
  ];
  const lanc = (chave: string, data: string, debito: LadoDoLancamento, credito: LadoDoLancamento, valor: number, documento: string): LancamentoDoRazao =>
    ({ chave, data, debito, credito, valor, lote: '00001', documento, historico: 0 });
  const lancamentos = [
    lanc('ex1', '2026-09-03', caixa, fornecedores, 500, 'NF 101'),
    lanc('ex2', '2026-09-10', banco, caixa, 300, 'DEP 7'),
    lanc('ex3', '2026-09-20', fornecedores, banco, 350, 'NF 101'),
    lanc('ex4', '2026-09-05', clientes, vendas, 1800, 'NF 2051'),
    lanc('ex5', '2026-09-15', banco, clientes, 1200, 'DUP 2051'),
    lanc('ex6', '2026-09-30', salarios, salariosAPagar, 950, 'FOLHA 09'),
    lanc('ex7', '2026-09-05', salariosAPagar, banco, 900, 'FOLHA 08'),
    lanc('ex8', '2026-09-12', aluguel, banco, 200, 'ALUGUEL 09'),
  ];
  const analiticas = [...anterior].map(([l, saldoAnterior]) => {
    const debito = -lancamentos.filter(x => x.debito === l).reduce((t, x) => t + x.valor, 0);
    const credito = lancamentos.filter(x => x.credito === l).reduce((t, x) => t + x.valor, 0);
    return { ...l, tipo: 1, nivel: l.classificador.split('.').length, inverteSinal: 0, saldoAnterior, debito: centavos(debito) || 0, credito, saldoAtual: centavos(saldoAnterior + debito + credito) };
  });
  const somar = (classificador: string, campo: 'saldoAnterior' | 'debito' | 'credito' | 'saldoAtual') =>
    centavos(analiticas.filter(a => a.classificador.startsWith(classificador + '.')).reduce((t, a) => t + a[campo], 0));
  const contas: ContaDoBalancete[] = [
    ...analiticas,
    ...sinteticas.map(([reduzida, classificador, descricao]) => ({
      reduzida, classificador, descricao, tipo: 0, nivel: classificador.split('.').length, inverteSinal: 0,
      saldoAnterior: somar(classificador, 'saldoAnterior'), debito: somar(classificador, 'debito'), credito: somar(classificador, 'credito'), saldoAtual: somar(classificador, 'saldoAtual'),
    })),
  ].sort((a, b) => ordemDoClassificador(a.classificador, b.classificador));
  return { codigo, empresa: 'Empresa de exemplo', competencia: '2026-09', geradoEm: '2026-10-02T06:00:00.000Z', origem: 'exemplo', contas, lancamentos };
}
/** a ordem do plano: parte por parte, como número (o 1.10 vem depois do 1.9) */
const ordemDoClassificador = (a: string, b: string) => {
  const x = a.split('.'), y = b.split('.');
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return Number(x[i]) - Number(y[i]) || x[i].localeCompare(y[i]);
  return x.length - y.length;
};
