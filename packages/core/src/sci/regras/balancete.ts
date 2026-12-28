// O balancete do SCI de volta no nads (23/11/2026, docs/sci item 1): no SCI o tratamento é só pelo balancete ("fornecedor
// devedor, nads importou a mais, exclui por lá"); aqui o nads lê o balancete exportado (Relatórios › Balancete › Exportar CSV
// com cabeçalho, FAQ 5378) e aponta onde olhar: as contas com o saldo contrário à natureza e a diferença entre o que o nads
// mandou e o movimento que está no SCI.
// O formato real (conferido em 23/11/2026 com um balancete exportado do SCI): Windows-1252, ";", vírgula decimal, sem aspas;
// "BALANCETE DE dd/mm/aaaa A dd/mm/aaaa", "EMPRESA: 583 - NOME;CIDADE/UF -CNPJ:..." e os títulos "CONTA;CLASSIFICAÇÃO;NOME DA
// CONTA CONTÁBIL;SALDO ANTERIOR;DÉBITO;CRÉDITO;SALDO ATUAL" (CONTA = o código curto). Precisa da opção "Imprimir conta:
// Curta + Longa"; sem ela não vem a classificação. Os saldos vêm SEM D/C, com o sinal natural do grupo: positivo = do
// lado da natureza, "(4.692,44)" entre parênteses = ao contrário. Sem linha de totais. O leitor aceita também D/C no fim.
import { lerPlanilhaDoPlano } from '../../empresas/cadastro/plano';
import { cnpjsComLetrasNoTexto } from '../../formatos';
import type { LancamentoSci } from '../tipos';
import { classificacaoNormal } from './dePara';
import { semAcento, type ContaDoPlanoSci, type PlanoSci } from './plano';

export interface ContaDoBalanceteSci {
  classificacao: string;
  codigo: string;
  nome: string;
  /** sem contas filhas no balancete */
  analitica: boolean;
  /**
   * o nível no .xls que o robô exporta (27/11/2026): o nome cai numa coluna de C a I conforme o nível (1 = a do título "NOME DA
   * CONTA CONTÁBIL"). Ausente no CSV, que traz o nome numa coluna só.
   */
  nivel?: number;
  /**
   * a linha de um participante (o cliente ou o fornecedor) embaixo da conta-mãe (27/11/2026, o .xls do SCI: repete o código reduzido
   * da conta-mãe, e a classificação ganha o código do participante, 01.1.2.01.000001577). Não é conta: não soma com a mãe.
   */
  participante?: boolean;
  /** centavos; + = devedor, − = credor */
  anterior: number;
  debito: number;
  credito: number;
  atual: number;
}

export interface BalanceteSci {
  empresa: string;
  cnpj: string;
  /** aaaa-mm-dd do "BALANCETE DE ... A ..." ('' se não vier) */
  inicio: string;
  fim: string;
  contas: ContaDoBalanceteSci[];
}

export type LeituraDoBalanceteSci = { balancete: BalanceteSci; erro: null } | { balancete: null; erro: string };

type Coluna = 'classificacao' | 'codigo' | 'nome' | 'anterior' | 'debito' | 'credito' | 'atual';

const norm = (s: unknown) => semAcento(String(s ?? '')).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Qual coluna é qual, pelo título. null se a linha não for a de títulos. */
function colunasDoTitulo(linha: readonly string[]): Partial<Record<Coluna, number>> | null {
  const c: Partial<Record<Coluna, number>> = {};
  linha.forEach((t, i) => {
    const n = norm(t);
    if (!n) return;
    if (/classifica/.test(n) && c.classificacao == null) c.classificacao = i;
    else if (/^(conta|codigo|cod|reduzido|conta reduzida|cod reduzido|codigo reduzido|conta curta)$/.test(n) && c.codigo == null) c.codigo = i;
    else if (/(descricao|^nome)/.test(n) && c.nome == null) c.nome = i;
    else if (/anterior/.test(n) && c.anterior == null) c.anterior = i;
    else if (/^(debito|debitos)/.test(n) && c.debito == null) c.debito = i;
    else if (/^(credito|creditos)/.test(n) && c.credito == null) c.credito = i;
    else if (/(atual|saldo final|^saldo$)/.test(n) && c.atual == null) c.atual = i;
  });
  return c.classificacao != null && c.debito != null && c.credito != null && c.atual != null ? c : null;
}

/**
 * O valor do balancete em centavos, com o sinal da natureza: "1.234,56D" ou "1.234,56 D" = devedor (+), "C" = credor (−),
 * "-1.234,56" = credor. Sem D/C e sem sinal, positivo. NaN se não for número.
 */
export function valorDoBalancete(v: unknown, dcAoLado = ''): number {
  if (typeof v === 'number') return Math.round(v * 100);
  let s = String(v ?? '').trim().toUpperCase();
  if (!s) return 0;
  let dc = /([DC])\s*$/.exec(s)?.[1] || dcAoLado.trim().toUpperCase().slice(0, 1);
  s = s.replace(/[DC]\s*$/, '').replace(/[R$\s]/g, '');
  const negativo = /^-|^\(.*\)$/.test(s);
  s = s.replace(/[-()]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  if (!isFinite(n)) return NaN;
  if (!dc) dc = negativo ? 'C' : 'D';
  return Math.round(n * 100) * (dc === 'C' ? -1 : 1);
}

/** Lê o balancete exportado do SCI (CSV ou planilha). */
export function lerBalanceteDoSci(bytes: Uint8Array, nome = 'balancete.csv'): LeituraDoBalanceteSci {
  const linhas = lerPlanilhaDoPlano(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, nome);
  const iTitulo = linhas.findIndex(l => colunasDoTitulo(l));
  if (iTitulo < 0) {
    const semClassificacao = linhas.some(l => l.some(t => /saldo atual/.test(norm(t))));
    return {
      balancete: null,
      erro: semClassificacao
        ? 'O balancete veio sem a classificação. No SCI, marque "Imprimir conta: Curta" e "Longa" e exporte de novo (CSV com cabeçalho).'
        : 'Não achei a linha de títulos (Classificação, Débito, Crédito, Saldo atual). Exporte o balancete do SCI em CSV com cabeçalho.',
    };
  }
  const col = colunasDoTitulo(linhas[iTitulo])!;
  const cabeca = linhas.slice(0, iTitulo).flat().map(s => String(s).trim()).filter(Boolean);
  // o primeiro CNPJ do cabeçalho, de número ou com letras, como está escrito
  const noCabecalho = cabeca.join(' ');
  const comLetras = cnpjsComLetrasNoTexto(noCabecalho)[0];
  const soNumeros = noCabecalho.match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/);
  const cnpj = comLetras && !(soNumeros && soNumeros.index! < comLetras.inicio) ? noCabecalho.slice(comLetras.inicio, comLetras.fim) : soNumeros?.[0] || '';
  const empresa = (cabeca.find(s => /[a-z]/i.test(s) && !/\d{2}\/\d{2}\/\d{4}/.test(s) && !s.includes(cnpj || '§')) || '')
    .replace(/^empresa:\s*/i, '').replace(/^\d+\s*-\s*/, '').trim();
  const datas = cabeca.join(' ').match(/(\d{2})\/(\d{2})\/(\d{4})\D+(\d{2})\/(\d{2})\/(\d{4})/);
  const inicio = datas ? datas[3] + '-' + datas[2] + '-' + datas[1] : '';
  const fim = datas ? datas[6] + '-' + datas[5] + '-' + datas[4] : '';
  // com D/C nos valores, o sinal é o do D/C; sem (o jeito do SCI), é o natural do grupo: positivo = do lado da natureza
  const comDC = linhas.slice(iTitulo + 1).some(l => [col.anterior, col.atual].some(i => i != null && (/[DC]\s*$/i.test(String(l[i] ?? '').trim()) || /^[DC]$/i.test(String(l[i + 1] ?? '').trim()))));
  const comSinal = (v: number, classificacao: string) => (comDC ? v : naturezaDaConta(classificacao) === 'C' ? -v : v);
  // a coluna logo depois do saldo, quando o D/C vem separado
  const dcDe = (l: readonly string[], i: number | undefined) => (i != null && /^[DC]$/i.test(String(l[i + 1] ?? '').trim()) ? String(l[i + 1]) : '');
  const contas: ContaDoBalanceteSci[] = [];
  for (const l of linhas.slice(iTitulo + 1)) {
    const classificacao = String(l[col.classificacao!] ?? '').trim();
    if (!/^\d+([.-]\d+)*$/.test(classificacao)) continue;
    const pega = (k: Coluna) => (col[k] != null ? l[col[k]!] : '');
    const debito = Math.abs(valorDoBalancete(pega('debito')));
    const credito = Math.abs(valorDoBalancete(pega('credito')));
    const anterior = comSinal(valorDoBalancete(pega('anterior'), dcDe(l, col.anterior)), classificacao);
    const atual = comSinal(valorDoBalancete(pega('atual'), dcDe(l, col.atual)), classificacao);
    if ([debito, credito, anterior, atual].some(n => isNaN(n))) continue;
    // o nome: no .xls do robô (27/11/2026) ele cai numa das colunas entre o título do nome e o saldo anterior, conforme o nível
    // (as contas de participante, na última); no CSV, na própria coluna do título
    const fimDoNome = Math.min(...[col.anterior, col.debito].filter((i): i is number => i != null));
    let nome = String(pega('nome') ?? '').trim();
    let nivel: number | undefined;
    if (col.nome != null && fimDoNome - col.nome > 1) {
      const i = l.findIndex((t, k) => k >= col.nome! && k < fimDoNome && String(t ?? '').trim() !== '');
      if (i >= 0) { nome = String(l[i]).trim(); nivel = i - col.nome + 1; }
    }
    contas.push({ classificacao, codigo: String(pega('codigo') ?? '').trim(), nome, analitica: true, ...(nivel ? { nivel } : {}), anterior, debito, credito, atual });
  }
  if (!contas.length) return { balancete: null, erro: 'Achei os títulos, mas nenhuma conta com valor.' };
  // os participantes (27/11/2026, o .xls do SCI): a linha do cliente ou do fornecedor tem a classificação terminada no código dele (6
  // algarismos ou mais: 01.1.2.01.000001577) e repete o reduzido da conta-mãe. Quando o SCI não traz a linha da conta-mãe (só o grupo
  // e os participantes), o nads põe a analítica no lugar: o reduzido deles, o nome do grupo e a soma deles. Assim a analítica é a
  // conta e todos os participantes ficam embaixo dela, nunca o primeiro cliente no lugar da conta.
  const ehParticipante = (c: ContaDoBalanceteSci) => /\.\d{6,}$/.test(c.classificacao.trim());
  const comMae: ContaDoBalanceteSci[] = [];
  contas.forEach((c, i) => {
    if (!ehParticipante(c)) { comMae.push(c); return; }
    const grupo = c.classificacao.trim().replace(/\.\d{6,}$/, '');
    if (!comMae.some(x => !x.participante && x.codigo === c.codigo && !ehParticipante(x))) {
      const pai = [...comMae].reverse().find(x => !x.participante && classificacaoNormal(x.classificacao) === classificacaoNormal(grupo));
      const irmaos = contas.slice(i).filter(x => ehParticipante(x) && x.codigo === c.codigo && x.classificacao.trim().startsWith(grupo + '.'));
      const soma = (k: 'anterior' | 'debito' | 'credito' | 'atual') => irmaos.reduce((t, x) => t + x[k], 0);
      comMae.push({
        classificacao: grupo + '.000', codigo: c.codigo, nome: pai?.nome || 'Conta ' + c.codigo, analitica: true,
        ...(pai?.nivel ? { nivel: pai.nivel + 1 } : {}),
        anterior: soma('anterior'), debito: soma('debito'), credito: soma('credito'), atual: soma('atual'),
      });
    }
    comMae.push({ ...c, participante: true, analitica: false });
  });
  contas.splice(0, contas.length, ...comMae);
  // sintética = tem alguma conta abaixo (o balancete pode pular níveis: todos os prefixos contam); o participante não conta
  const comFilhas = new Set<string>();
  for (const c of contas) {
    if (c.participante) continue;
    const p = classificacaoNormal(c.classificacao).split('.');
    for (let n = 1; n < p.length; n++) comFilhas.add(p.slice(0, n).join('.'));
  }
  for (const c of contas) c.analitica = !c.participante && !comFilhas.has(classificacaoNormal(c.classificacao));
  // o participante também pelo reduzido repetido de uma conta que veio antes (o balancete sem o código longo do participante)
  const codigosVistos = new Set<string>();
  for (const c of contas) {
    if (c.codigo && codigosVistos.has(c.codigo)) { c.participante = true; c.analitica = false; }
    if (c.codigo && !c.participante) codigosVistos.add(c.codigo);
  }
  return { balancete: { empresa, cnpj, inicio, fim, contas }, erro: null };
}

/** A natureza pelo grupo: 1 ativo e 4 custos/despesas são devedoras; 2 passivo/PL e 3 receitas, credoras. */
export function naturezaDaConta(classificacao: string): 'D' | 'C' | null {
  const g = classificacaoNormal(classificacao).split('.')[0];
  return g === '1' || g === '4' ? 'D' : g === '2' || g === '3' ? 'C' : null;
}

/**
 * As redutoras têm a natureza ao contrário de propósito: depreciação acumulada, "(-)", provisões para perdas e as deduções
 * da receita (o Simples sobre vendas, as devoluções). Vale o nome da conta ou o de um grupo de cima.
 */
const REDUTORA = /^\s*\(-\)|deprecia|amortiza|exaust|provisao para perda|(perdas|creditos) de liquidacao duvidosa|deduc|devoluc|abatiment|cancelament/;

/** As analíticas com o saldo contrário à natureza (ex.: fornecedor devedor, cliente credor, caixa credor). */
export function saldosInvertidos(b: BalanceteSci): ContaDoBalanceteSci[] {
  const nomes = new Map(b.contas.map(c => [classificacaoNormal(c.classificacao), c.nome]));
  const ehRedutora = (c: ContaDoBalanceteSci) => {
    const p = classificacaoNormal(c.classificacao).split('.');
    for (let n = p.length; n >= 1; n--) if (REDUTORA.test(semAcento(nomes.get(p.slice(0, n).join('.')) || ''))) return true;
    return false;
  };
  return b.contas.filter(c => {
    if (!c.analitica || !c.atual || ehRedutora(c)) return false;
    const n = naturezaDaConta(c.classificacao);
    return (n === 'D' && c.atual < 0) || (n === 'C' && c.atual > 0);
  });
}

export interface ConferenciaDaConta {
  classificacao: string;
  codigo: string;
  nome: string;
  /** centavos que o nads mandou para a conta */
  nadsDebito: number;
  nadsCredito: number;
  /** o movimento da conta no balancete do SCI */
  sciDebito: number;
  sciCredito: number;
  /** 'faltou' = o SCI tem menos que o nads mandou (não importou?); 'a mais' = o SCI tem mais (outra origem ou importado duas vezes) */
  situacao: 'bate' | 'faltou' | 'a mais' | 'fora do balancete';
}

/**
 * O que o nads mandou × o movimento no SCI, conta a conta (só as contas que o nads tocou). Casa a conta pelo código reduzido
 * do balancete; sem ele, pela classificação do plano padrão.
 */
export function conferirComOBalancete(lancamentos: readonly LancamentoSci[], b: BalanceteSci, plano?: PlanoSci | null): ConferenciaDaConta[] {
  const porCodigo = new Map(b.contas.filter(c => c.codigo).map(c => [c.codigo, c]));
  const porClassificacao = new Map(b.contas.map(c => [classificacaoNormal(c.classificacao), c]));
  const achar = (codigo: string) => {
    const pelo = porCodigo.get(codigo);
    if (pelo) return pelo;
    const daConta = plano?.porCodigo.get(codigo)?.classificacao ?? (codigo.includes('.') ? codigo : '');
    return daConta ? porClassificacao.get(classificacaoNormal(daConta)) : undefined;
  };
  const somas = new Map<string, { d: number; c: number }>();
  for (const l of lancamentos) {
    if (l.problemas.length) continue;
    for (const [conta, lado] of [[l.debito, 'd'], [l.credito, 'c']] as const) {
      const s = somas.get(conta) || { d: 0, c: 0 };
      s[lado] += l.valor;
      somas.set(conta, s);
    }
  }
  return [...somas].map(([codigo, s]) => {
    const c = achar(codigo);
    const base = { codigo, nadsDebito: s.d, nadsCredito: s.c };
    if (!c) return { ...base, classificacao: plano?.porCodigo.get(codigo)?.classificacao || '', nome: plano?.porCodigo.get(codigo)?.nome || '', sciDebito: 0, sciCredito: 0, situacao: 'fora do balancete' as const };
    const situacao = c.debito < s.d || c.credito < s.c ? 'faltou' as const : c.debito > s.d || c.credito > s.c ? 'a mais' as const : 'bate' as const;
    return { ...base, classificacao: c.classificacao, nome: c.nome, sciDebito: c.debito, sciCredito: c.credito, situacao };
  }).sort((a, b) => a.classificacao.localeCompare(b.classificacao));
}

/**
 * O plano do nads com as contas do balancete do SCI (27/11/2026: a cópia do plano no nads é de 23/11 e não tem as contas criadas
 * depois, como a 12 do Banco do Brasil da 583): o balancete vem do próprio SCI, então a conta que está nele existe lá. As contas do
 * balancete entram por cima das do plano (o nome e se é analítica valem os do SCI); o participante não é conta e fica de fora.
 */
export function planoComOBalancete(plano: PlanoSci, b: BalanceteSci): PlanoSci {
  const porCodigo = new Map(plano.porCodigo);
  for (const c of b.contas) {
    if (c.participante || !c.codigo) continue;
    const antes = porCodigo.get(c.codigo);
    porCodigo.set(c.codigo, {
      ...(antes || { apelido: '', participante: null }),
      codigo: c.codigo, classificacao: c.classificacao, nome: c.nome || antes?.nome || '', analitica: c.analitica,
      nivel: antes?.nivel ?? c.classificacao.split('.').length,
    } as ContaDoPlanoSci);
  }
  return { id: plano.id, contas: [...porCodigo.values()], porCodigo };
}

