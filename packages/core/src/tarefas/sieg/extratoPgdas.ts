// O extrato do PGDAS-D (15/12/2026: módulo que sobe o extrato, monta um relatório de uma página e manda ao cliente).
// Esta parte é só a LEITURA e as CONFERÊNCIAS. Puro: recebe o TEXTO que o leitor de PDF tirou do extrato (o extrato é
// gerado pelo sistema da Receita, com texto de verdade, sem foto) e devolve os campos. Sem PDF, sem banco, sem rede.
// Leu pouco ou nada (não é um extrato), devolve null: quem chama avisa a pessoa em vez de adivinhar.
//
// O extrato tem sempre as mesmas partes, na mesma ordem: 1) contribuinte; 2) apuração (2.1 receitas, 2.2 os meses
// anteriores, 2.3 a folha, 2.4 o fator r); 3) cada estabelecimento e cada atividade, com o imposto por tributo; 4) o
// total da empresa; 6) o DAS. O CNPJ do cabeçalho vem só com os 8 dígitos (básico): o completo está no estabelecimento.
//
// conferirExtrato não decide nada: lista o que não fecha, para a tela travar o envio e mostrar a diferença. Os valores
// que valem são os do extrato; o código só confere (a conta da alíquota usa a mesma tabela da prévia do DAS).
import { limparDocumento } from '../../formatos/documento';
import { aliquotaEfetiva, type Anexo } from './simples';

export const TRIBUTOS = ['IRPJ', 'CSLL', 'COFINS', 'PIS', 'CPP', 'ICMS', 'IPI', 'ISS'] as const;
export type TributoDoDas = (typeof TRIBUTOS)[number];
export type Tributos = Record<TributoDoDas, number> & { total: number };

/** Os três valores que o extrato mostra lado a lado: mercado interno, mercado externo e o total. */
export interface ValoresDoExtrato { interno: number; externo: number; total: number }

export interface MesDoExtrato {
  /** 'aaaa-mm' */
  competencia: string;
  interno: number;
  externo: number;
}

export interface AtividadeDoExtrato {
  /** o texto da atividade, como o extrato escreve (uma linha só) */
  descricao: string;
  receita: number;
  tributos: Tributos;
  /** "com retenção/substituição tributária de ISS": o ISS sai do DAS (já foi retido pelo tomador) */
  comRetencaoDeIss: boolean;
  /** "com substituição tributária" ou "com tributação monofásica" (o ICMS ou o PIS/COFINS saem do DAS) */
  comStOuMonofasico: boolean;
  /** receita de exportação ("para o exterior", sem o "exceto"): ICMS, PIS, COFINS e ISS não entram */
  exportacao: boolean;
}

export interface EstabelecimentoDoExtrato {
  /** só dígitos */
  cnpj: string;
  municipio: string;
  uf: string;
  sublimite: number;
  impedidoDeRecolherIcmsIss: boolean;
}

export interface DasDoExtrato {
  /** o número do documento (17 dígitos) */
  numero: string;
  /** 'dd/mm/aaaa' */
  vencimento: string;
  limiteDeAcolhimento: string;
  tributos: Tributos;
  principal: number;
  multa: number;
  juros: number;
  total: number;
  /** false = "Não foi reconhecido pagamento até a presente data" */
  pagamentoReconhecido: boolean;
}

export interface ExtratoPgdas {
  /** 'Original' ou 'Retificadora' (como o extrato diz) */
  tipoDaApuracao: string;
  cnpjBasico: string;
  nome: string;
  /** 'dd/mm/aaaa' */
  abertura: string;
  regimeDeApuracao: string;
  optante: boolean;
  /** o número da apuração (17 dígitos) */
  apuracao: string;
  /** 'aaaa-mm' */
  periodo: string;
  receitaDoPeriodo: ValoresDoExtrato;
  rbt12: ValoresDoExtrato;
  /** só vem preenchido na empresa com menos de 12 meses de atividade */
  rbt12Proporcional: ValoresDoExtrato | null;
  receitaDoAno: ValoresDoExtrato;
  receitaDoAnoAnterior: ValoresDoExtrato;
  limite: number;
  /** os meses que o extrato lista (costuma vir mais de 12), do mais antigo ao mais recente */
  meses: MesDoExtrato[];
  folha: { competencia: string; valor: number }[];
  totalDaFolha: number | null;
  /** 0,40 = 40% */
  fatorR: number | null;
  anexoDoFatorR: Anexo | null;
  estabelecimentos: EstabelecimentoDoExtrato[];
  atividades: AtividadeDoExtrato[];
  totalDeclarado: Tributos | null;
  das: DasDoExtrato | null;
}

// ---------- leitura ----------

const DIN = '(\\d{1,3}(?:\\.\\d{3})*,\\d{2})';
const NOVE = Array(9).fill(DIN).join(' ');
const num = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));
const centavos = (v: number) => Math.round(v * 100) / 100;

/** Uma linha só: sem número de página, sem os pontos soltos que o extrato põe entre as partes, espaços simples. */
function limpo(texto: string): string {
  const semPagina = String(texto ?? '').replace(/\r/g, '').replace(/Página \d+/g, ' ').replace(/\s+/g, ' ').trim();
  return semPagina.split(' ').filter(p => p !== '.').join(' ');
}

/** O trecho entre dois marcadores (o fim pode ser qualquer um da lista; sem fim, até o final). */
function entre(t: string, inicio: string, fins: readonly string[]): string {
  const i = t.indexOf(inicio);
  if (i < 0) return '';
  const resto = t.slice(i + inicio.length);
  const posicoes = fins.map(f => resto.indexOf(f)).filter(p => p >= 0);
  return posicoes.length ? resto.slice(0, Math.min(...posicoes)) : resto;
}

// `folga` é o que pode haver entre o rótulo e o primeiro valor: o RPA tem " - Competência"; o RBT12p, quando está em
// branco, NÃO pode pular nada (senão pega os números da linha de baixo, o RBA).
function valores3(t: string, rotulo: string, opcional = false, folga = '[^\\d]*'): ValoresDoExtrato | null {
  const m = new RegExp(rotulo + folga + DIN + ' ' + DIN + ' ' + DIN).exec(t);
  if (m) return { interno: num(m[1]), externo: num(m[2]), total: num(m[3]) };
  return opcional ? null : { interno: 0, externo: 0, total: 0 };
}

function pares(trecho: string): { competencia: string; valor: number }[] {
  return [...trecho.matchAll(new RegExp('(\\d{2})/(\\d{4}) ' + DIN, 'g'))].map(m => ({ competencia: m[2] + '-' + m[1], valor: num(m[3]) }));
}

function tributosDe(grupo: string[]): Tributos {
  const v = grupo.map(num);
  return { IRPJ: v[0], CSLL: v[1], COFINS: v[2], PIS: v[3], CPP: v[4], ICMS: v[5], IPI: v[6], ISS: v[7], total: v[8] };
}

const anexoDoTexto = (s: string): Anexo | null => {
  const m = /Anexo (I{1,3}|IV|V)\b/.exec(s);
  return m ? (m[1] as Anexo) : null;
};

export function lerExtratoPgdas(texto: string): ExtratoPgdas | null {
  const t = limpo(texto);
  if (!/Extrato do Simples Nacional/i.test(t)) return null;
  const cab = /CNPJ Básico: ([A-Z\d.]+) Nome Empresarial: (.+?) Data de Abertura: (\d{2}\/\d{2}\/\d{4}) Regime de Apuração: (.+?) Optante pelo Simples Nacional: (Sim|Não)/.exec(t);
  const pa = /Período de Apuração \(PA\): (\d{2})\/(\d{4})/.exec(t);
  const rbt12 = valores3(t, '\\(RBT12\\)', true);
  if (!cab || !pa || !rbt12) return null;

  // 2.2: os meses anteriores (mercado interno e externo, lado a lado por competência)
  const interno = pares(entre(t, '2.2.1)', ['2.2.2)', '2.3)']));
  const externo = pares(entre(t, '2.2.2)', ['2.3)', '2.4)']));
  const porMes = new Map<string, MesDoExtrato>();
  for (const x of interno) porMes.set(x.competencia, { competencia: x.competencia, interno: x.valor, externo: 0 });
  for (const x of externo) {
    const m = porMes.get(x.competencia) ?? { competencia: x.competencia, interno: 0, externo: 0 };
    m.externo = x.valor;
    porMes.set(x.competencia, m);
  }
  const meses = [...porMes.values()].sort((a, b) => a.competencia.localeCompare(b.competencia));

  const folha = pares(entre(t, '2.3) Folha de Salários Anteriores', ['2.3.1)', '2.4)']));
  const totalDaFolha = /2\.3\.1\) Total de Folhas de Salários Anteriores \(R\$\) R\$ ([\d.]+,\d{2})/.exec(t);
  const fator = /2\.4\) Fator r Fator r = ([\d,]+|Não se aplica)(?: - (Anexo [IV]+))?/.exec(t);

  const estabelecimentos = [...t.matchAll(/CNPJ Estabelecimento: ([A-Z\d./-]+) Município: (.+?) UF: (\w{2}) Sublimite de Receita Anual \(R\$\): ([\d.]+,\d{2}) Impedido de recolher ICMS\/ISS no DAS: (Sim|Não)/g)]
    .map(m => ({ cnpj: limparDocumento(m[1]), municipio: m[2], uf: m[3], sublimite: num(m[4]), impedidoDeRecolherIcmsIss: m[5] === 'Sim' }));

  const atividades = [...t.matchAll(new RegExp('Valor do Débito por Tributo para a Atividade \\(R\\$\\): (.+?) Receita Bruta Informada: R\\$ ' + DIN + ' IRPJ CSLL COFINS PIS/Pasep INSS/CPP ICMS IPI ISS Total ' + NOVE, 'g'))]
    .map((m): AtividadeDoExtrato => {
      const descricao = m[1].trim();
      return {
        descricao,
        receita: num(m[2]),
        tributos: tributosDe(m.slice(3, 12)),
        comRetencaoDeIss: /\bcom reten[cç][aã]o/i.test(descricao),
        comStOuMonofasico: /\bcom (substitui[cç][aã]o|tributa[cç][aã]o monof[aá]sica)/i.test(descricao),
        exportacao: /para o exterior/i.test(descricao) && !/exceto para o exterior/i.test(descricao),
      };
    });

  const total = new RegExp('4\\) Total Geral da Empresa Total do Débito Declarado \\(exigível \\+ suspenso\\) \\(R\\$\\):? IRPJ CSLL COFINS PIS/Pasep INSS/CPP ICMS IPI ISS Total ' + NOVE).exec(t);
  const dasM = new RegExp('6\\) Informações sobre DAS Gerado na apuração: ([A-Z\\d]{8}\\d{9}) Número: (\\d+) Data de Vencimento: (\\d{2}/\\d{2}/\\d{4}) Data limite para acolhimento: (\\d{2}/\\d{2}/\\d{4}) IRPJ ' + DIN + ' CSLL ' + DIN + ' COFINS ' + DIN + ' PIS/PASEP ' + DIN + ' INSS/CPP ' + DIN + ' ICMS ' + DIN + ' IPI ' + DIN + ' ISS ' + DIN + ' Principal ' + DIN + ' Multa ' + DIN + ' Juros ' + DIN + ' Total ' + DIN).exec(t);
  const fatorR = fator && fator[1] !== 'Não se aplica' ? num(fator[1]) : null;

  return {
    tipoDaApuracao: /Apuração (Original|Retificadora)/i.exec(t)?.[1] ?? '',
    cnpjBasico: cab[1].replace(/[^A-Z\d]/g, ''),
    nome: cab[2].trim(),
    abertura: cab[3],
    regimeDeApuracao: cab[4].trim(),
    optante: cab[5] === 'Sim',
    apuracao: /Informações da Apuração ([A-Z\d]{8}\d{9})/.exec(t)?.[1] ?? '',
    periodo: pa[2] + '-' + pa[1],
    receitaDoPeriodo: valores3(t, '\\(RPA\\)') as ValoresDoExtrato,
    rbt12,
    rbt12Proporcional: valores3(t, '\\(RBT12p\\)', true, ' ?'),
    receitaDoAno: valores3(t, '\\(RBA\\)') as ValoresDoExtrato,
    receitaDoAnoAnterior: valores3(t, '\\(RBAA\\)') as ValoresDoExtrato,
    limite: num((/Limite de receita bruta proporcionalizado ([\d.]+,\d{2})/.exec(t)?.[1]) ?? '0,00'),
    meses,
    folha,
    totalDaFolha: totalDaFolha ? num(totalDaFolha[1]) : null,
    fatorR,
    anexoDoFatorR: fator?.[2] ? anexoDoTexto(fator[2]) : null,
    estabelecimentos,
    atividades,
    totalDeclarado: total ? tributosDe(total.slice(1, 10)) : null,
    das: dasM ? {
      numero: dasM[2],
      vencimento: dasM[3],
      limiteDeAcolhimento: dasM[4],
      tributos: tributosDe(dasM.slice(5, 13).concat(dasM[13])),
      principal: num(dasM[13]),
      multa: num(dasM[14]),
      juros: num(dasM[15]),
      total: num(dasM[16]),
      pagamentoReconhecido: !/Não foi reconhecido pagamento/.test(entre(t, '6.2)', [])),
    } : null,
  };
}

// ---------- conferências ----------

export interface AvisoDoExtrato {
  /** erro = não fecha, trava o envio; aviso = vale olhar; info = só informa */
  nivel: 'erro' | 'aviso' | 'info';
  codigo: string;
  texto: string;
}

const perto = (a: number, b: number, tolerancia = 0.01) => Math.abs(a - b) <= tolerancia + 1e-9;
const reais = (v: number) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const somaDos = (t: Tributos) => centavos(TRIBUTOS.reduce((s, k) => s + t[k], 0));

/** A atividade é das sujeitas ao fator r? ("Sujeitos ao fator r"; não "Não sujeitos ao fator r e tributados pelo Anexo III") */
export function sujeitaAoFatorR(descricao: string): boolean {
  const d = descricao.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return /sujeit[oa]s? ao fator/.test(d) && !/nao sujeit[oa]s? ao fator/.test(d);
}

/**
 * O anexo da atividade, pelo texto que o extrato escreve. Quando ele diz o anexo, vale o dele (28/12/2026): "Não sujeitos
 * ao fator r e tributados pelo Anexo III", "Sujeitos ao Anexo IV". Senão: a revenda de mercadorias é o I, a venda de
 * produtos industrializados o II, a locação de bens móveis o III e os serviços "sujeitos ao fator r" o III ou o V (o
 * fator r do extrato, 28%). null = não reconheceu (a conferência da alíquota fica de fora, sem chutar).
 */
export function anexoDaAtividade(descricao: string, fatorR: number | null, anexoDoFatorR: Anexo | null = null): Anexo | null {
  const d = descricao.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const escrito = /(?:tributad[oa]s? pelo|sujeit[oa]s? ao) anexo (iii|ii|iv|i|v)\b/.exec(d);
  if (escrito) return escrito[1].toUpperCase() as Anexo;
  if (/revenda de mercadorias/.test(d)) return 'I';
  if (/venda de mercadorias industrializadas/.test(d)) return 'II';
  if (/locacao de bens moveis/.test(d)) return 'III';
  if (/servicos?.*sujeitos? ao fator/.test(d)) {
    if (anexoDoFatorR === 'III' || anexoDoFatorR === 'V') return anexoDoFatorR;
    return fatorR === null ? null : fatorR >= 0.28 ? 'III' : 'V';
  }
  return null;
}

/**
 * O que o extrato precisa para fechar. Cada conferência que falha vira um aviso; lista vazia = tudo fecha.
 *   1. os 12 meses anteriores ao PA somam o RBT12 (interno e externo);
 *   2. as receitas das atividades somam a receita do período;
 *   3. cada atividade: os tributos somam o total dela; e juntas, o total declarado;
 *   4. o principal do DAS é o total declarado;
 *   5. a alíquota efetiva de cada atividade (sem ST, monofásico ou exportação) bate com a da tabela do anexo. O PGDAS-D
 *      calcula com o RBT12 do mercado interno quando há exportação: as duas bases são tentadas e o aviso diz qual valeu.
 */
export function conferirExtrato(e: ExtratoPgdas): AvisoDoExtrato[] {
  const av: AvisoDoExtrato[] = [];
  const erro = (codigo: string, texto: string) => av.push({ nivel: 'erro', codigo, texto });
  const aviso = (codigo: string, texto: string) => av.push({ nivel: 'aviso', codigo, texto });
  const info = (codigo: string, texto: string) => av.push({ nivel: 'info', codigo, texto });

  if (!e.optante) aviso('NAO_OPTANTE', 'O extrato diz que a empresa não é optante pelo Simples Nacional.');
  if (/retific/i.test(e.tipoDaApuracao)) info('RETIFICADORA', 'É uma apuração retificadora: confira se é a versão que vale.');

  // 1) os 12 meses anteriores ao PA
  const anteriores = e.meses.filter(m => m.competencia < e.periodo).slice(-12);
  const somaInterno = centavos(anteriores.reduce((s, m) => s + m.interno, 0));
  const somaExterno = centavos(anteriores.reduce((s, m) => s + m.externo, 0));
  if (anteriores.length < 12) info('MENOS_DE_12_MESES', 'O extrato lista ' + anteriores.length + ' meses antes do PA (empresa em início de atividade?)' + (e.rbt12Proporcional ? ': o RBT12 proporcional vale para a alíquota.' : '.'));
  if (!perto(somaInterno, e.rbt12.interno)) erro('RBT12_INTERNO', 'Os meses anteriores somam ' + reais(somaInterno) + ' no mercado interno e o RBT12 do extrato é ' + reais(e.rbt12.interno) + '.');
  if (!perto(somaExterno, e.rbt12.externo)) erro('RBT12_EXTERNO', 'Os meses anteriores somam ' + reais(somaExterno) + ' no mercado externo e o RBT12 do extrato é ' + reais(e.rbt12.externo) + '.');
  if (!perto(e.rbt12.interno + e.rbt12.externo, e.rbt12.total)) erro('RBT12_TOTAL', 'O RBT12 do extrato (interno + externo) não fecha com o total.');

  // 2) e 3) as atividades
  if (!e.atividades.length) erro('SEM_ATIVIDADES', 'Não achei nenhuma atividade com o valor do débito no extrato.');
  const receitas = centavos(e.atividades.reduce((s, a) => s + a.receita, 0));
  if (e.atividades.length && !perto(receitas, e.receitaDoPeriodo.total, 0.02)) erro('RECEITA_DAS_ATIVIDADES', 'As atividades somam ' + reais(receitas) + ' e a receita do período é ' + reais(e.receitaDoPeriodo.total) + '.');
  for (const a of e.atividades) {
    if (!perto(somaDos(a.tributos), a.tributos.total, 0.02)) erro('TRIBUTOS_DA_ATIVIDADE', 'Os tributos da atividade "' + a.descricao.slice(0, 60) + '" somam ' + reais(somaDos(a.tributos)) + ' e o total dela é ' + reais(a.tributos.total) + '.');
  }
  if (e.totalDeclarado) {
    const soAtividades = centavos(e.atividades.reduce((s, a) => s + a.tributos.total, 0));
    if (e.atividades.length && !perto(soAtividades, e.totalDeclarado.total, 0.05)) erro('TOTAL_DECLARADO', 'As atividades somam ' + reais(soAtividades) + ' de tributos e o total declarado é ' + reais(e.totalDeclarado.total) + '.');
  } else erro('SEM_TOTAL', 'Não achei o total geral da empresa (item 4).');

  // 4) o DAS
  if (!e.das) aviso('SEM_DAS', 'O extrato não tem DAS gerado (apuração sem valor a pagar, ou item 6 não lido).');
  else if (e.totalDeclarado && !perto(e.das.principal, e.totalDeclarado.total, 0.02)) erro('DAS_PRINCIPAL', 'O principal do DAS é ' + reais(e.das.principal) + ' e o total declarado é ' + reais(e.totalDeclarado.total) + '.');
  if (e.das && !e.das.pagamentoReconhecido) info('SEM_PAGAMENTO', 'O extrato diz que ainda não foi reconhecido pagamento do DAS.');

  // 5) a alíquota efetiva pela tabela do anexo
  for (const a of e.atividades) {
    if (a.receita <= 0 || a.exportacao || a.comStOuMonofasico) continue;
    const anexo = anexoDaAtividade(a.descricao, e.fatorR, e.anexoDoFatorR);
    if (!anexo) { info('ANEXO_NAO_RECONHECIDO', 'Não reconheci o anexo de "' + a.descricao.slice(0, 60) + '": a alíquota dela não foi conferida.'); continue; }
    const bases = [
      ...(e.rbt12Proporcional ? [{ nome: 'proporcional', valor: e.rbt12Proporcional.total }] : []),
      { nome: 'total', valor: e.rbt12.total },
      ...(e.rbt12.externo > 0 ? [{ nome: 'interno', valor: e.rbt12.interno }] : []),
    ];
    const esperado = (rbt12: number) => {
      const r = aliquotaEfetiva(anexo, rbt12);
      const efetiva = a.comRetencaoDeIss ? r.efetiva * (1 - (r.reparte.ISS ?? 0) / 100) : r.efetiva;
      return centavos((a.receita * efetiva) / 100);
    };
    const tolerancia = 0.05 + a.receita * 0.000001;
    const achou = bases.find(b => perto(esperado(b.valor), a.tributos.total, tolerancia));
    if (!achou) aviso('ALIQUOTA_DIFERENTE', 'A alíquota de "' + a.descricao.slice(0, 60) + '" (Anexo ' + anexo + ') daria ' + bases.map(b => reais(esperado(b.valor)) + ' pelo RBT12 ' + b.nome).join(' ou ') + ', e o extrato cobra ' + reais(a.tributos.total) + '.');
    else if (achou.nome === 'interno') info('ALIQUOTA_PELO_MERCADO_INTERNO', 'A alíquota de "' + a.descricao.slice(0, 60) + '" fecha com o RBT12 do mercado interno (há exportação nos 12 meses).');
  }
  return av;
}
