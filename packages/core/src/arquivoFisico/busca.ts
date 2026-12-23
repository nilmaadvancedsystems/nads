// A busca do arquivo físico (23/12/2026, a tela refeita): um campo só, com o código ou o nome da empresa e, se quiser, o mês
// e o ano ("565 03/2026", "565 mar 2026", "565 2025") e o departamento ("565 fiscal"), um lugar ("P4-F2", "P4") ou um ano
// ("2023"). A resposta vem escrita, caso por caso: onde está, com quem, o que falta. O índice por empresa evita varrer todas
// as caixas a cada tecla. Tudo puro.
import { nomeParaMostrar } from '../empresas/razaoSocial';
import type { EmpresaDoEscritorio } from '../empresas/tipos';
import { diaEmBrasilia } from '../formatos';
import {
  codigoDaCaixa, DEPARTAMENTOS, mesesDaCaixa, ordenarEnvelopes, retiradaAberta, rotuloDaCompetencia, saiuDoEscritorio,
  type Alvo, type Caixa, type Departamento, type Envelope,
} from './caixas';
import { anoDoEnvelope, codigoDoEnvelope, type EnvelopeImpresso, type RefDoEnvelope } from './envelopeLido';
import { opcoesParaGuardar, type OpcaoDeCaixa } from './filas';
import { lerLugar, rotuloDoLugar, type Lugar } from './locais';
import { coisasFora, comQuem, linhasDoLugar, type CoisaFora } from './prateleiras';
import { caixasPorEmpresa, compararCaixas, dataBr, impressosQueEsperam, listaEscrita, lugarDaCaixa, mesesDosEnvelopes, nomeDoEnvelope, simples } from './textos';

/** O exemplo escrito dentro do campo. */
export const DICA_DA_BUSCA = 'Empresa e mês, como 565 03/2026';

// ---------------------------------------------------------------------------------------------------------------------
// as empresas
// ---------------------------------------------------------------------------------------------------------------------

/** Uma empresa que pode ter caixa: sempre com código. */
export interface EmpresaDoArquivo { codigo: number; nome: string; regime: string }

/**
 * As empresas de todo o escritório, sem as sem código e sem repetir código (vale a primeira). Quem chama passa
 * [...EMPRESAS_COM_DP, ...empresasNovas()] e o regime do Cadastro (tarefas.regimeDaEmpresa); regime vazio, vale o da lista.
 */
export function empresasDoArquivo(lista: readonly EmpresaDoEscritorio[], regimeDe: (codigo: number) => string): EmpresaDoArquivo[] {
  const achadas = new Map<number, EmpresaDoArquivo>();
  for (const e of lista) if (e.codigo != null && !achadas.has(e.codigo)) achadas.set(e.codigo, { codigo: e.codigo, nome: e.nome, regime: regimeDe(e.codigo) || e.regime });
  return [...achadas.values()];
}

/** O nome que a tela gravou por não achar a empresa ('Empresa 565'), ou nenhum: não diz de quem é a caixa. */
const nomeProvisorio = (c: Pick<Caixa, 'codigo' | 'nome'>) => { const n = simples(c.nome); return !n || n === 'empresa ' + c.codigo; };

/** A caixa mais recente: a do ano mais novo; no mesmo ano, a arquivada por último e, no mesmo dia, a de número maior. */
const maisRecente = (caixas: readonly Caixa[]) => caixas.reduce((a, b) => ((b.ano - a.ano || b.arquivadaEm.localeCompare(a.arquivadaEm) || b.numero - a.numero) > 0 ? b : a));

/**
 * A lista recebida mais as empresas que só existem nas caixas (com o nome da caixa mais recente e sem regime), em ordem de
 * código e sem repetir. É a mesma lista para a busca, o cadastro e o envelope lido: se a caixa está na estante, a empresa vale.
 */
export function empresasComAsDasCaixas(empresas: readonly EmpresaDoArquivo[], caixas: readonly Caixa[]): EmpresaDoArquivo[] {
  return juntarAsDasCaixas(empresas, caixasPorEmpresa(caixas));
}

function juntarAsDasCaixas(empresas: readonly EmpresaDoArquivo[], porEmpresa: ReadonlyMap<number, readonly Caixa[]>): EmpresaDoArquivo[] {
  const todas = new Map<number, EmpresaDoArquivo>();
  for (const e of empresas) if (!todas.has(e.codigo)) todas.set(e.codigo, e);
  // o provisório só fica quando nenhuma caixa dela tem o nome de verdade
  for (const [codigo, dela] of porEmpresa) {
    if (todas.has(codigo)) continue;
    const comNome = dela.filter(c => !nomeProvisorio(c));
    todas.set(codigo, { codigo, nome: maisRecente(comNome.length ? comNome : dela).nome, regime: '' });
  }
  return [...todas.values()].sort((a, b) => a.codigo - b.codigo);
}

// ---------------------------------------------------------------------------------------------------------------------
// ler o que foi digitado
// ---------------------------------------------------------------------------------------------------------------------

export type PedidoDaBusca =
  | { tipo: 'vazio' }
  | { tipo: 'lugar'; lugar: Lugar }
  /** 'P4': a prateleira inteira */
  | { tipo: 'prateleira'; prateleira: number }
  /** 'ano 2023', ou '2023' quando nenhuma empresa tem esse código */
  | { tipo: 'ano'; ano: number }
  | PedidoDeEmpresa;

export interface PedidoDeEmpresa {
  tipo: 'empresa';
  /** o código ou o nome digitado, sem o mês, o ano e o departamento ('' quando só veio o mês e o ano) */
  empresa: string;
  ano: number | null;
  /** 1 a 12 */
  mes: number | null;
  /** só vem quando foi pedido ("565 fiscal") */
  departamento?: Departamento;
}

/**
 * Lê o texto, sem conhecer as empresas (quem confere com elas é responderBusca). Um número de quatro dígitos sozinho é
 * código de empresa; o ano e o departamento só valem junto de outra coisa.
 */
export function lerBusca(texto: string): PedidoDaBusca {
  const t = texto.trim();
  if (!t) return { tipo: 'vazio' };
  const lugar = lerLugar(t);
  if (lugar) return { tipo: 'lugar', lugar };
  const s = simples(t);
  const prateleira = Number(/^(?:prateleira|p)\s*(\d{1,2})$/.exec(s)?.[1] ?? 0);
  if (prateleira) return { tipo: 'prateleira', prateleira };
  const ano = /^ano\s+(?:de\s+)?(\d{4})$/.exec(s);
  if (ano) return Number(ano[1]) >= PRIMEIRO_ANO ? { tipo: 'ano', ano: Number(ano[1]) } : { tipo: 'empresa', empresa: t, ano: null, mes: null };
  const separado = separarDepartamento(t);
  if (separado) {
    const p = lerEmpresa(separado.resto);
    if (p.empresa) return { ...p, departamento: separado.departamento };
  }
  return lerEmpresa(t);
}

/** Antes disto, quatro números não são o ano de uma caixa. */
const PRIMEIRO_ANO = 2000;

const PALAVRA_DO_DEPARTAMENTO: ReadonlyMap<string, Departamento> = new Map([['fiscal', 'Fiscal'], ['contabil', 'Contábil'], ['pessoal', 'Pessoal'], ['dp', 'Pessoal']]);
/** O que se escreve antes dela: '14 do fiscal', '14 departamento pessoal'. */
const ANTES_DO_DEPARTAMENTO: ReadonlySet<string> = new Set(['do', 'da', 'departamento']);
const semPontas = (s: string) => s.replace(/^[\s,;·–—-]+|[\s,;·–—-]+$/g, '');

/** Tira do texto a palavra do departamento; null quando não há ou quando não sobra nada ("fiscal" sozinho é nome). */
function separarDepartamento(texto: string): { resto: string; palavra: string; departamento: Departamento } | null {
  const palavras = texto.trim().split(/\s+/);
  for (let i = palavras.length - 1; i >= 0; i--) {
    const palavra = simples(semPontas(palavras[i])), departamento = PALAVRA_DO_DEPARTAMENTO.get(palavra);
    if (!departamento) continue;
    let de = i;
    while (de > 0 && ANTES_DO_DEPARTAMENTO.has(simples(semPontas(palavras[de - 1])))) de--;
    const resto = semPontas(palavras.filter((_, j) => j < de || j > i).join(' '));
    return resto ? { resto, palavra, departamento } : null;
  }
  return null;
}

/** A empresa e a data, sem olhar o departamento. */
function lerEmpresa(texto: string): PedidoDeEmpresa {
  const palavras = texto.trim().replace(/\s*\/\s*/g, '/').split(/\s+/);
  // a data costuma vir no fim ("565 03/2026"); no começo ("03/2026 565") também vale
  for (const noFim of [true, false]) {
    for (const n of [3, 2, 1]) {
      if (palavras.length < n) continue;
      const data = lerData(noFim ? palavras.slice(-n) : palavras.slice(0, n), noFim ? palavras.slice(0, -n) : palavras.slice(n), noFim);
      if (!data) continue;
      const resto = (noFim ? palavras.slice(0, -n) : palavras.slice(n)).join(' ');
      return { tipo: 'empresa', empresa: semPontas(resto).replace(/\s+de$/i, ''), ...data };
    }
  }
  return { tipo: 'empresa', empresa: palavras.join(' '), ano: null, mes: null };
}

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesEscrito = (s: string) => MESES.findIndex(m => s === m || s === m.slice(0, 3)) + 1;

/** O mês e o ano de um pedaço do texto (de uma a três palavras: "março de 2026"); null quando não é data. */
function lerData(pedaco: readonly string[], resto: readonly string[], noFim: boolean): { ano: number | null; mes: number | null } | null {
  const ps = pedaco.map(simples);
  const vale = (ano: number, mes: number | null) => (ano >= 1950 && ano <= 2099 && (mes == null || (mes >= 1 && mes <= 12)) ? { ano, mes } : null);
  if (ps.length === 3) {
    const mes = mesEscrito(ps[0]);
    return mes && ps[1] === 'de' && /^\d{4}$/.test(ps[2]) ? vale(Number(ps[2]), mes) : null;
  }
  if (ps.length === 2) {
    const mes = mesEscrito(ps[0]);
    if (mes && /^(\d{4}|\d{2})$/.test(ps[1])) return vale(anoCheio(ps[1]), mes);
    if (/^\d{4}$/.test(ps[0]) && mesEscrito(ps[1]) && resto.length) return vale(Number(ps[0]), mesEscrito(ps[1]));
    // "565 03 2026"; sozinho, "10 2025" é a empresa 10 no ano 2025
    return resto.length && /^\d{1,2}$/.test(ps[0]) && /^\d{4}$/.test(ps[1]) ? vale(Number(ps[1]), Number(ps[0])) : null;
  }
  const p = ps[0];
  let m = /^(\d{1,2}|[a-z]+)[/.-](\d{4}|\d{2})$/.exec(p);
  if (m) { const mes = /^\d/.test(m[1]) ? Number(m[1]) : mesEscrito(m[1]); return mes ? vale(anoCheio(m[2]), mes) : null; }
  m = /^(\d{4})[/-](\d{2})$/.exec(p);
  if (m) return vale(Number(m[1]), Number(m[2]));
  if (!resto.length) return null;
  if (/^(19|20)\d{2}$/.test(p)) return vale(Number(p), null);
  if (!noFim) return null;
  if (mesEscrito(p)) return { ano: null, mes: mesEscrito(p) };
  // "565 03": depois de um código, dois números são o mês
  return resto.length === 1 && /^\d+$/.test(resto[0]) && /^(0[1-9]|1[0-2])$/.test(p) ? { ano: null, mes: Number(p) } : null;
}

const anoCheio = (s: string) => (s.length === 2 ? 2000 + Number(s) : Number(s));

// ---------------------------------------------------------------------------------------------------------------------
// o índice
// ---------------------------------------------------------------------------------------------------------------------

/** O que a busca precisa, pronto: monta uma vez por mudança das caixas, das empresas ou dos impressos (useMemo). */
export interface IndiceDoArquivo {
  caixas: readonly Caixa[];
  /** todas as caixas de cada empresa, inclusive as que saíram do escritório; a do ano mais novo primeiro */
  porEmpresa: ReadonlyMap<number, readonly Caixa[]>;
  /** as do Cadastro e as que só aparecem nas caixas (empresasComAsDasCaixas) */
  empresas: readonly EmpresaDoArquivo[];
  /** todos os nomes de cada empresa, sem repetir: o da lista (o primeiro), o trocado no Cadastro e os escritos nas caixas */
  nomes: ReadonlyMap<number, readonly string[]>;
  /** os mesmos nomes já sem acento nem maiúscula, para não refazer a conta a cada tecla */
  nomesSimples: ReadonlyMap<number, readonly string[]>;
  /** os que esperam, pelo código do envelope */
  impressos: ReadonlyMap<string, EnvelopeImpresso>;
}

export function montarIndice(caixas: readonly Caixa[], empresas: readonly EmpresaDoArquivo[], impressos: readonly EnvelopeImpresso[]): IndiceDoArquivo {
  const porEmpresa = caixasPorEmpresa(caixas);
  const todas = juntarAsDasCaixas(empresas, porEmpresa);
  const nomes = new Map<number, string[]>(), nomesSimples = new Map<number, string[]>();
  for (const e of todas) {
    const dela = new Map<string, string>();
    for (const escrito of new Set([e.nome, ...(porEmpresa.get(e.codigo) || []).map(c => c.nome)])) {
      for (const nome of [escrito, nomeParaMostrar(escrito)]) if (nome.trim() && !dela.has(simples(nome))) dela.set(simples(nome), nome);
    }
    nomes.set(e.codigo, [...dela.values()]);
    nomesSimples.set(e.codigo, [...dela.keys()]);
  }
  return { caixas, porEmpresa, empresas: todas, nomes, nomesSimples, impressos: new Map(impressosQueEsperam(impressos, porEmpresa).map(x => [x.id, x])) };
}

/**
 * As empresas do texto: só números, o código exato; em letras, as que têm todas as palavras num mesmo nome; "565
 * COMÉRCIO", os dois. `direta` é a que foi pedida sem dúvida, pelo código ou pelo nome completo.
 */
function empresasDoTexto(indice: IndiceDoArquivo, texto: string): { empresa: EmpresaDoArquivo; direta: boolean }[] {
  const q = simples(texto);
  if (!q) return [];
  if (/^\d+$/.test(q)) return indice.empresas.filter(e => e.codigo === Number(q)).map(empresa => ({ empresa, direta: true }));
  const temTodas = (e: EmpresaDoArquivo, palavras: readonly string[]) => (indice.nomesSimples.get(e.codigo) || []).some(n => palavras.every(p => n.includes(p)));
  const achadas = indice.empresas.filter(e => temTodas(e, q.split(' ')));
  if (achadas.length) return achadas.map(empresa => ({ empresa, direta: (indice.nomes.get(empresa.codigo) || []).some(n => simples(n) === q) }));
  const m = /^(\d+)[\s\-–—·]+(.+)$/.exec(q);
  return m ? indice.empresas.filter(e => e.codigo === Number(m[1]) && temTodas(e, m[2].split(' '))).map(empresa => ({ empresa, direta: true })) : [];
}

// ---------------------------------------------------------------------------------------------------------------------
// responder
// ---------------------------------------------------------------------------------------------------------------------

export type CasoDaBusca =
  /** com mês: o envelope está na caixa, e a caixa no lugar */
  | 'envelope-na-caixa'
  /** com mês: o envelope, ou a caixa inteira em que ele está, está com alguém */
  | 'envelope-fora'
  /** com mês: a etiqueta saiu e ele espera ser arquivado */
  | 'envelope-impresso'
  /** com mês: há caixa do ano, mas ele não está nela */
  | 'envelope-falta'
  /** sem mês: a caixa, no lugar ou com algo fora */
  | 'caixa'
  /** não há caixa do ano (ou nenhuma) */
  | 'sem-caixa'
  /** a caixa foi entregue ao cliente ou descartada */
  | 'saiu';

export interface LinhaDaBusca {
  chave: string;
  caso: CasoDaBusca;
  /** a coluna "Onde está": 'Prateleira 1 · Fileira 2', 'Sem prateleira', o lugar escrito à mão, 'Com o cliente', 'Descartada' ou '' (sem caixa) */
  onde: string;
  /** a coluna "Empresa": '565 COMÉRCIO EXEMPLO LTDA' */
  empresa: string;
  codigo: number;
  /** o nome escrito na caixa; o do Cadastro quando não há caixa ou quando o da caixa é o provisório ('Empresa 565') */
  nome: string;
  /** null no caso sem-caixa e no impresso ou falta com mais de uma caixa possível */
  caixa: Caixa | null;
  /** 'Caixa 001 · 2026 · PJ-F' ou '' */
  rotuloDaCaixa: string;
  /** a resposta escrita: '03/2026 na caixa', '03/2026 com Clara há 4 dias', 'Não há caixa de 2026 para 565. Há de 2025 e 2024.'… Sem mês, os envelopes ('12 envelopes, jan–dez') */
  resposta: string;
  /** qual envelope (com mês); null sem mês */
  ref: RefDoEnvelope | null;
  /** o texto que fez achar, quando não foi a empresa: a observação da caixa, ou o envelope com a dele ('03/2026 (contrato social)'); senão '' */
  achadaPor: string;
  /** o que está fora: o botão Devolver de cada um */
  fora: CoisaFora[];
  /** o que o botão Retirar leva: o envelope (com mês) ou a caixa inteira; null quando não há o que retirar */
  retirar: Alvo | null;
  /** onde dá para guardar (impresso e falta); vazio, não há botão Guardar */
  guardarEm: OpcaoDeCaixa[];
  /** oferece criar esta caixa (impresso sem caixa e sem-caixa); null, não oferece */
  criar: { codigo: number; ano: number; departamento: Departamento } | null;
  /** o da caixa; null sem caixa */
  ano: number | null;
  /** os meses da caixa, como em LinhaDaCaixa ('jan–dez', 'nenhum'); '' sem caixa */
  meses: string;
  /** só o que distingue a caixa das outras da mesma empresa e ano na resposta: '', 'PJ-C', 'Caixa 002' ou 'Caixa 002 · PJ-C'; no envelope sem caixa certa, o departamento ('Pessoal') */
  detalhe: string;
}

/** A linha antes de ganhar o que sai dos outros campos e das outras linhas. */
type LinhaCrua = Omit<LinhaDaBusca, 'empresa' | 'ano' | 'meses' | 'detalhe' | 'achadaPor'> & { achadaPor?: string };

/** As empresas que batem com um nome parcial e não têm caixa: um link só, no lugar de uma linha para cada. */
export interface SemCaixaDaBusca {
  quantas: number;
  empresas: EmpresaDoArquivo[];
  /** '19 empresas com "com" ainda não têm caixa' ou '' */
  rotulo: string;
}

export interface RespostaDaBusca {
  /** o que foi entendido, depois de conferir com as empresas ("POSTO 2000" pode ser o nome) */
  pedido: PedidoDaBusca;
  linhas: LinhaDaBusca[];
  /** quando não há linha: 'Nenhuma empresa com "xyz".', 'Não existe a empresa 90.', 'Nenhuma caixa na Prateleira 4 · Fileira 2.' */
  vazio: string;
  /** sem empresa com o código digitado, até 6 códigos que começam com ele, em ordem; senão vazio */
  comecamCom: number[];
  semCaixa: SemCaixaDaBusca;
  /** o outro sentido do que foi digitado ('2023' é código de empresa e também ano): o link, e o texto que ele põe no campo; null quando não há */
  tambem: { rotulo: string; texto: string } | null;
}

/**
 * A resposta. Com mês, uma linha por envelope e departamento (sem o ano, um mês em cada ano que tem caixa); sem mês, uma por
 * caixa. O texto em letras também acha pelo lugar escrito à mão e pelas observações da caixa e dos envelopes, como hoje.
 */
export function responderBusca(texto: string, indice: IndiceDoArquivo, agora: Date): RespostaDaBusca {
  const pedido = entender(texto, indice, agora);
  const responder = (linhas: readonly LinhaCrua[], vazio: string, mais: Partial<RespostaDaBusca> = {}): RespostaDaBusca =>
    ({ pedido, linhas: comOsTextos(linhas), vazio: linhas.length ? '' : vazio, comecamCom: [], semCaixa: { quantas: 0, empresas: [], rotulo: '' }, tambem: null, ...mais });
  const porCaixa = (caixas: readonly Caixa[]) => caixas.map(c => linhaPorCaixa(c, nomeNaLinha(c, indice), agora));

  if (pedido.tipo === 'vazio') return responder([], '');
  if (pedido.tipo === 'lugar') return responder(porCaixa(linhasDoLugar(indice.caixas, pedido.lugar, agora).map(l => l.caixa)), 'Nenhuma caixa na ' + rotuloDoLugar(pedido.lugar) + '.');
  if (pedido.tipo === 'prateleira') return responder(porCaixa(caixasDaPrateleira(indice.caixas, pedido.prateleira)), 'Nenhuma caixa na Prateleira ' + pedido.prateleira + '.');
  if (pedido.tipo === 'ano') return responder(porCaixa(indice.caixas.filter(c => c.ano === pedido.ano).sort(compararCaixas)), 'Nenhuma caixa de ' + pedido.ano + '.');

  const { empresa, ano, mes, departamento = null } = pedido;
  const achadas = empresa ? empresasDoTexto(indice, empresa) : indice.empresas.map(e => ({ empresa: e, direta: false }));
  const anosImpressos = mes == null ? null : anosDosImpressos(indice, mes, departamento);
  const linhas: LinhaCrua[] = [];
  // as sem caixa do que foi pedido vêm depois: no nome que serve a muitas empresas, as que têm resposta ficam em cima
  const semCaixaDoPedido: LinhaCrua[] = [];
  const semCaixa: EmpresaDoArquivo[] = [];
  // o nome que serve a várias não vira uma linha de "Não há caixa de 2023 para…" para cada uma que tem outras caixas
  const soUma = achadas.filter(a => a.direta || indice.porEmpresa.has(a.empresa.codigo)).length === 1;
  let comOutras = false;
  for (const { empresa: e, direta } of achadas) {
    const dela = indice.porEmpresa.get(e.codigo) || [];
    const antes = linhas.length;
    if (mes == null) linhas.push(...porCaixa(dela.filter(c => (ano == null || c.ano === ano) && (!departamento || c.departamento === departamento))));
    else {
      const anos = ano != null ? [ano] : [...new Set([...dela.map(c => c.ano), ...(anosImpressos?.get(e.codigo) || [])])].sort((a, b) => b - a);
      for (const a of anos) linhas.push(...linhasDoMes(e, dela, a, mes, departamento, indice, agora));
    }
    // só o mês, sem empresa: não lista todas as que não têm caixa
    if (linhas.length > antes || !empresa) continue;
    if (direta || (dela.length && soUma)) semCaixaDoPedido.push(linhaSemCaixa(e, dela, ano, departamento, indice, agora));
    else if (dela.length) comOutras = true;
    else semCaixa.push(e);
  }
  if (empresa) linhas.push(...pelasObservacoes(pedido, indice, new Set(achadas.map(a => a.empresa.codigo)), agora));
  linhas.push(...semCaixaDoPedido);
  const qual = mes == null ? '' : ano != null ? doisDigitos(mes) + '/' + ano : doisDigitos(mes) + ' de cada ano';
  // o código que não existe: quem digita só o começo ('90') escolhe entre os que começam assim
  const semOCodigo = !achadas.length && /^\d+$/.test(empresa.trim()) ? empresa.trim().replace(/^0+(?=\d)/, '') : '';
  const comecamCom = semOCodigo ? indice.empresas.map(e => e.codigo).filter(c => String(c).startsWith(semOCodigo)).slice(0, MAXIMO_QUE_COMECAM) : [];
  const vazio = semOCodigo ? 'Não existe a empresa ' + semOCodigo + '.'
    : !empresa ? 'Nenhum envelope de ' + qual + '.'
    : comOutras ? 'Nenhuma caixa ' + (departamento ? 'do ' + departamento + ' ' : '') + (ano != null ? 'de ' + ano + ' ' : '') + 'de empresa com "' + empresa + '".'
    : semCaixa.length ? 'Nenhuma caixa de empresa com "' + empresa + '".' : 'Nenhuma empresa com "' + empresa + '".';
  return responder(linhas, vazio, {
    comecamCom,
    semCaixa: { quantas: semCaixa.length, empresas: semCaixa, rotulo: rotuloSemCaixa(semCaixa.length, empresa) },
    tambem: outroSentido(texto, indice, agora),
  });
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');
const anoDeHoje = (agora: Date) => Number(diaEmBrasilia(agora).slice(0, 4));
const ehAnoDeCaixa = (ano: number, agora: Date) => ano >= PRIMEIRO_ANO && ano <= anoDeHoje(agora) + 1;
const anoSozinho = (texto: string, agora: Date) => { const t = texto.trim(); return /^\d{4}$/.test(t) && ehAnoDeCaixa(Number(t), agora) ? Number(t) : null; };

const rotuloSemCaixa = (quantas: number, texto: string) =>
  (!quantas ? '' : quantas + (quantas === 1 ? ' empresa' : ' empresas') + ' com "' + texto + '" ainda não ' + (quantas === 1 ? 'tem' : 'têm') + ' caixa');

const MAXIMO_QUE_COMECAM = 6;

/** O que sai dos outros campos (os textos, o ano, os meses) e das outras linhas (o detalhe). */
function comOsTextos(linhas: readonly LinhaCrua[]): LinhaDaBusca[] {
  const doAno = (l: LinhaCrua, c: Caixa) => l.codigo + '/' + c.ano;
  // as caixas da resposta por empresa e ano, cada uma uma vez: dois envelopes da mesma não a distinguem dela mesma
  const porAno = new Map<string, Map<string, Caixa>>();
  for (const l of linhas) {
    if (!l.caixa) continue;
    const k = doAno(l, l.caixa);
    porAno.set(k, (porAno.get(k) || new Map<string, Caixa>()).set(l.caixa.id, l.caixa));
  }
  // o envelope sem caixa certa também conta: do mesmo ano, o que separa as linhas é o departamento
  const semCaixa = linhas.flatMap(l => (!l.caixa && l.ref ? [{ codigo: l.codigo, ano: anoDoEnvelope(l.ref), departamento: l.ref.departamento }] : []));
  const temDeOutroDepartamento = (l: LinhaCrua, ano: number, departamento: Departamento) =>
    semCaixa.some(o => o.codigo === l.codigo && o.ano === ano && o.departamento !== departamento) || [...(porAno.get(l.codigo + '/' + ano)?.values() ?? [])].some(o => o.departamento !== departamento);
  return linhas.map(l => {
    const c = l.caixa;
    const outras = c ? [...porAno.get(doAno(l, c))!.values()].filter(o => o.id !== c.id) : [];
    const detalhe = c ? [outras.some(o => o.tipo === c.tipo) ? 'Caixa ' + codigoDaCaixa(c.numero) : '', outras.some(o => o.tipo !== c.tipo) || temDeOutroDepartamento(l, c.ano, c.departamento) ? c.tipo : ''].filter(Boolean).join(' · ')
      : l.ref && temDeOutroDepartamento(l, anoDoEnvelope(l.ref), l.ref.departamento) ? l.ref.departamento : '';
    return {
      ...l, empresa: l.codigo + ' ' + l.nome, achadaPor: l.achadaPor ?? '',
      ano: c ? c.ano : null, meses: c ? mesesDosEnvelopes(c) : '', detalhe,
    };
  });
}

/** O pedido conferido com as empresas: o departamento só vale com quem bate, e o ano sozinho só sem empresa desse código. */
function entender(texto: string, indice: IndiceDoArquivo, agora: Date): PedidoDaBusca {
  const p = lerBusca(texto);
  if (p.tipo === 'ano') return ehAnoDeCaixa(p.ano, agora) ? p : { tipo: 'empresa', empresa: texto.trim(), ano: null, mes: null };
  if (p.tipo !== 'empresa') return p;
  const ano = anoSozinho(texto, agora);
  if (ano != null && !empresasDoTexto(indice, texto).length) return { tipo: 'ano', ano };
  const separado = p.departamento ? separarDepartamento(texto) : null;
  if (separado) {
    const semEle = conferirNome(separado.resto, indice);
    const inteiro = conferirNome(texto, indice);
    // "pessoal 2025", sem empresa 2025: o número é o ano, e a palavra é o nome
    if (/^(19|20)\d{2}$/.test(semEle.empresa) && !empresasDoTexto(indice, semEle.empresa).length) return inteiro;
    // a palavra pode ser do nome da empresa ("ESPAÇO PESSOAL LTDA"): aí o texto inteiro é o nome
    const doNome = () => empresasDoTexto(indice, inteiro.empresa).some(a => (indice.nomesSimples.get(a.empresa.codigo) || []).some(n => new RegExp('\\b' + separado.palavra + '\\b').test(n)));
    const ehCodigo = /^\d+$/.test(semEle.empresa);
    return ehCodigo || (empresasDoTexto(indice, semEle.empresa).length && !doNome()) ? { ...semEle, departamento: separado.departamento } : inteiro;
  }
  return conferirNome(texto, indice, p);
}

/** A empresa e a data; em "POSTO 2000" ou "SILVA MAR", o texto inteiro é parte de um nome, e não data. */
function conferirNome(texto: string, indice: IndiceDoArquivo, p: PedidoDeEmpresa = lerEmpresa(texto)): PedidoDeEmpresa {
  const q = simples(texto);
  if (!p.empresa || (p.ano == null && p.mes == null) || !/[a-z]/.test(q) || ![...indice.nomesSimples.values()].some(ns => ns.some(n => n.includes(q)))) return p;
  return { tipo: 'empresa', empresa: texto.trim().replace(/\s+/g, ' '), ano: null, mes: null };
}

/** '2023' respondeu pela empresa desse código: oferece as caixas do ano, quando há alguma. */
function outroSentido(texto: string, indice: IndiceDoArquivo, agora: Date): RespostaDaBusca['tambem'] {
  const ano = anoSozinho(texto, agora);
  return ano != null && indice.caixas.some(c => c.ano === ano) ? { rotulo: 'Ver as caixas do ano ' + ano, texto: 'ano ' + ano } : null;
}

/** As caixas da prateleira que estão no escritório, na ordem das fileiras; no fim, as de lugar escrito à mão que cita a prateleira ("Prateleira 4, em cima"). */
function caixasDaPrateleira(caixas: readonly Caixa[], prateleira: number): Caixa[] {
  // o número inteiro: "prateleira 4" não é a 40, nem "P4" é a P14
  const citada = new RegExp('\\b(?:prateleira|p)\\s*0*' + prateleira + '(?!\\d)');
  return caixas.flatMap(c => {
    if (saiuDoEscritorio(c)) return [];
    const l = lerLugar(c.local);
    if (l) return l.prateleira === prateleira ? [{ c, fileira: l.fileira }] : [];
    return citada.test(simples(c.local)) ? [{ c, fileira: Number.MAX_SAFE_INTEGER }] : [];
  }).sort((a, b) => a.fileira - b.fileira || compararCaixas(a.c, b.c)).map(x => x.c);
}

/** Os anos em que cada empresa tem impresso esperando naquele mês. */
function anosDosImpressos(indice: IndiceDoArquivo, mes: number, departamento: Departamento | null): Map<number, Set<number>> {
  const r = new Map<number, Set<number>>();
  for (const x of indice.impressos.values()) {
    if (x.competencia.slice(5) !== doisDigitos(mes) || (departamento && x.departamento !== departamento)) continue;
    const anos = r.get(x.codigo) || new Set<number>();
    r.set(x.codigo, anos.add(Number(x.competencia.slice(0, 4))));
  }
  return r;
}

const rotuloCurto = (c: Caixa) => ['Caixa ' + codigoDaCaixa(c.numero), c.ano, c.tipo].filter(Boolean).join(' · ');

/** O nome escrito na caixa, que é o da etiqueta; o provisório dá lugar ao do Cadastro. */
const nomeNaLinha = (c: Caixa, indice: IndiceDoArquivo) => (nomeProvisorio(c) ? indice.nomes.get(c.codigo)?.[0] || c.nome : c.nome);
/** O nome da empresa numa linha sem uma caixa certa: o da caixa mais recente ou, sem caixa nenhuma, o do Cadastro. */
const nomeDaEmpresa = (e: EmpresaDoArquivo, dela: readonly Caixa[], indice: IndiceDoArquivo) => (dela.length ? nomeNaLinha(maisRecente(dela), indice) : e.nome);

/** O lugar escrito: o da prateleira no jeito padrão, o texto livre como está; '' sem lugar. */
const lugarEscrito = (local: string) => { const l = lerLugar(local); return l ? rotuloDoLugar(l) : local.trim(); };
/** Onde ela está: o lugar, ou para onde foi (nunca o endereço antigo). */
const ondeEsta = (c: Caixa) => (c.devolvidaEm ? 'Com o cliente' : c.descartadaEm ? 'Descartada' : lugarEscrito(c.local) || 'Sem prateleira');
/** 'Com o cliente desde 05/02/2026' ou 'Descartada em 05/02/2026'. */
const comoSaiu = (c: Caixa) => (c.devolvidaEm ? 'Com o cliente desde ' + dataBr(c.devolvidaEm) : 'Descartada em ' + dataBr(c.descartadaEm));

/** O que é igual em toda linha de uma caixa. */
const daCaixa = (c: Caixa, nome: string) => ({ onde: ondeEsta(c), codigo: c.codigo, nome, caixa: c, rotuloDaCaixa: rotuloCurto(c), guardarEm: [], criar: null });

function linhaPorCaixa(c: Caixa, nome: string, agora: Date): LinhaCrua {
  const saiu = saiuDoEscritorio(c);
  const n = c.envelopes.length, meses = mesesDaCaixa(c);
  return {
    ...daCaixa(c, nome), chave: c.id, caso: saiu ? 'saiu' : 'caixa',
    resposta: saiu ? comoSaiu(c) : !n ? 'nenhum envelope' : n + (n === 1 ? ' envelope' : ' envelopes') + (meses ? ', ' + meses : ''),
    ref: null, fora: coisasFora(c, agora), retirar: saiu || retiradaAberta(c.retiradas) ? null : { envelope: null },
  };
}

/** Um envelope que está numa caixa: com ela no lugar, com alguém, ou com a caixa fora do escritório. */
function linhaDoEnvelope(c: Caixa, e: Envelope, nome: string, agora: Date): LinhaCrua {
  const qual = nomeDoEnvelope(e);
  const saiu = saiuDoEscritorio(c);
  const fora = coisasFora(c, agora).filter(f => f.alvo.envelope == null || f.alvo.envelope === e.id);
  const doEnvelope = fora.find(f => f.alvo.envelope === e.id);
  const f = doEnvelope || fora[0];
  return {
    ...daCaixa(c, nome), chave: c.id + '/' + e.id, caso: saiu ? 'saiu' : f ? 'envelope-fora' : 'envelope-na-caixa',
    resposta: saiu ? comoSaiu(c) : f ? qual + ' ' + comQuem(f.retirada, f.dias) + (doEnvelope ? '' : ', na caixa inteira') : qual + ' na caixa',
    ref: { codigo: c.codigo, departamento: e.departamento, competencia: e.competencia }, fora, retirar: saiu || f ? null : { envelope: e.id },
  };
}

/** As respostas de um mês de um ano, por departamento (ou só do pedido); vazio quando a empresa não tem caixa nem impresso daquele ano. */
function linhasDoMes(e: EmpresaDoArquivo, dela: readonly Caixa[], ano: number, mes: number, so: Departamento | null, indice: IndiceDoArquivo, agora: Date): LinhaCrua[] {
  const competencia = ano + '-' + doisDigitos(mes);
  const linhas: LinhaCrua[] = [];
  for (const departamento of so ? [so] : DEPARTAMENTOS) {
    const ref: RefDoEnvelope = { codigo: e.codigo, departamento, competencia };
    const achados = dela.flatMap(c => ordenarEnvelopes(c.envelopes).filter(x => x.competencia === competencia && x.departamento === departamento).map(x => ({ c, x })));
    linhas.push(...achados.map(a => linhaDoEnvelope(a.c, a.x, nomeNaLinha(a.c, indice), agora)));
    if (achados.some(a => !saiuDoEscritorio(a.c))) continue;
    const opcoes = opcoesParaGuardar(dela, ref);
    const impresso = indice.impressos.get(codigoDoEnvelope(ref));
    if (impresso || (opcoes.length && !achados.length)) { linhas.push(linhaParaGuardar(nomeDaEmpresa(e, opcoes.length ? opcoes.map(o => o.caixa) : dela, indice), ref, opcoes, !!impresso, agora)); continue; }
    if (achados.length) continue;
    // só há caixa do ano entre as que saíram: diz para onde foi e que o mês não foi registrado nela
    for (const c of dela) {
      if (c.ano !== ano || c.departamento !== departamento) continue;
      linhas.push({ ...linhaPorCaixa(c, nomeNaLinha(c, indice), agora), chave: c.id + '/' + competencia, ref, resposta: comoSaiu(c) + ' (' + rotuloDaCompetencia(competencia) + ' não está registrado nela)' });
    }
  }
  return linhas;
}

/** O envelope que não está em caixa nenhuma: impresso, esperando quem arquive, ou o que falta na caixa do ano. */
function linhaParaGuardar(nome: string, ref: RefDoEnvelope, opcoes: OpcaoDeCaixa[], impresso: boolean, agora: Date): LinhaCrua {
  const qual = rotuloDaCompetencia(ref.competencia), ano = Number(ref.competencia.slice(0, 4));
  const unica = opcoes.length === 1 ? opcoes[0].caixa : null;
  return {
    chave: codigoDoEnvelope(ref), caso: impresso ? 'envelope-impresso' : 'envelope-falta', onde: [...new Set(opcoes.map(o => ondeEsta(o.caixa)))].join(' ou '),
    codigo: ref.codigo, nome, caixa: unica, rotuloDaCaixa: unica ? rotuloCurto(unica) : '',
    resposta: impresso ? qual + ' impresso, falta arquivar'
      : unica ? 'A caixa de ' + ano + ' existe, mas ' + qual + ' não está nela' : 'Há ' + opcoes.length + ' caixas de ' + ano + ', mas ' + qual + ' não está nelas',
    // a caixa inteira com alguém: o botão Devolver é o primeiro passo para guardar
    ref, fora: unica ? coisasFora(unica, agora).filter(f => f.alvo.envelope == null) : [], retirar: null, guardarEm: opcoes,
    criar: opcoes.length ? null : { codigo: ref.codigo, ano, departamento: ref.departamento },
  };
}

function linhaSemCaixa(e: EmpresaDoArquivo, dela: readonly Caixa[], ano: number | null, departamento: Departamento | null, indice: IndiceDoArquivo, agora: Date): LinhaCrua {
  const esteAno = anoDeHoje(agora);
  const doPedido = departamento ? dela.filter(c => c.departamento === departamento) : dela;
  const anosDe = (cs: readonly Caixa[]) => [...new Set(cs.map(c => c.ano))].sort((a, b) => b - a);
  const aqui = anosDe(doPedido.filter(c => !saiuDoEscritorio(c))), sairam = anosDe(doPedido.filter(saiuDoEscritorio));
  // nenhuma do departamento pedido: diz de quais há
  const deOutros = doPedido.length ? [] : DEPARTAMENTOS.filter(d => dela.some(c => c.departamento === d && !saiuDoEscritorio(c)));
  const paraCriar = ano ?? esteAno;
  return {
    chave: 'sem-caixa/' + e.codigo + '/' + (ano ?? ''), caso: 'sem-caixa', onde: '', codigo: e.codigo, nome: nomeDaEmpresa(e, dela, indice), caixa: null, rotuloDaCaixa: '',
    resposta: 'Não há caixa ' + (departamento ? 'do ' + departamento + ' ' : '') + (ano != null ? 'de ' + ano + ' ' : '') + 'para ' + e.codigo + '.'
      + (aqui.length ? ' Há de ' + listaEscrita(aqui) + '.' : '') + (deOutros.length ? ' Há ' + listaEscrita(deOutros.map(d => 'do ' + d)) + '.' : '')
      + (sairam.length ? ' Já saíram do escritório: ' + listaEscrita(sairam) + '.' : ''),
    ref: null, fora: [], retirar: null, guardarEm: [],
    criar: paraCriar <= esteAno + 1 ? { codigo: e.codigo, ano: paraCriar, departamento: departamento || 'Fiscal' } : null,
  };
}

/** O texto em letras no nome e no lugar escritos na caixa e nas observações dela e dos envelopes (das empresas que o nome não achou). */
function pelasObservacoes({ empresa, ano, mes, departamento }: PedidoDeEmpresa, indice: IndiceDoArquivo, jaAchadas: ReadonlySet<number>, agora: Date): LinhaCrua[] {
  const q = simples(empresa);
  if (!/[a-z]/.test(q)) return [];
  // pedido à parte: "prateleira" não pode trazer justo as que não estão em nenhuma. "sem lugar" era o nome até 23/12/2026
  const pedeSemLugar = q === 'sem prateleira' || q === 'sem lugar';
  const linhas: LinhaCrua[] = [];
  for (const c of indice.caixas) {
    if (jaAchadas.has(c.codigo)) continue;
    const naCaixa = (pedeSemLugar && !c.local.trim() && !saiuDoEscritorio(c)) || simples([c.nome, lugarEscrito(c.local), c.observacoes].join(' | ')).includes(q);
    const nosEnvelopes = c.envelopes.filter(e => e.observacao && simples(e.observacao).includes(q));
    if (!naCaixa && !nosEnvelopes.length) continue;
    // achada pela observação: a tela diz qual, para ninguém estranhar a resposta
    const daCaixa = c.observacoes && simples(c.observacoes).includes(q) ? c.observacoes.trim() : '';
    if (mes == null) {
      if ((ano != null && c.ano !== ano) || (departamento && c.departamento !== departamento)) continue;
      linhas.push({ ...linhaPorCaixa(c, nomeNaLinha(c, indice), agora), achadaPor: naCaixa ? daCaixa : nosEnvelopes.map(nomeDoEnvelope).join(', ') });
      continue;
    }
    for (const e of naCaixa ? c.envelopes : nosEnvelopes) {
      if (departamento && e.departamento !== departamento) continue;
      if (e.competencia.slice(5) === doisDigitos(mes) && (ano == null || e.competencia.startsWith(ano + '-'))) linhas.push({ ...linhaDoEnvelope(c, e, nomeNaLinha(c, indice), agora), achadaPor: daCaixa });
    }
  }
  return linhas.sort((a, b) => a.codigo - b.codigo || (b.caixa?.ano ?? 0) - (a.caixa?.ano ?? 0));
}

// ---------------------------------------------------------------------------------------------------------------------
// a resposta na tela
// ---------------------------------------------------------------------------------------------------------------------

export interface GrupoDaResposta { codigo: number; nome: string; linhas: LinhaDaBusca[] }

/** As linhas seguidas da mesma empresa, na ordem que já vem (o código e o nome aparecem uma vez no alto). */
export function gruposDaResposta(linhas: readonly LinhaDaBusca[]): GrupoDaResposta[] {
  const grupos: GrupoDaResposta[] = [];
  for (const l of linhas) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.codigo === l.codigo) ultimo.linhas.push(l);
    else grupos.push({ codigo: l.codigo, nome: l.nome, linhas: [l] });
  }
  return grupos;
}

/** As caixas e as fileiras (o valor de `local`, como 'Prateleira 5 · Fileira 2') que a resposta aponta. */
export interface OndeAcende { ids: ReadonlySet<string>; locais: ReadonlySet<string> }

/** Acender muita coisa não aponta nada. */
const MAXIMO_PARA_ACENDER = 8;

/**
 * O que acender nas estantes. null na busca por lugar, prateleira ou ano, com mais de uma empresa, com mais de 8 linhas ou
 * sem nada nas prateleiras. Vale a caixa da linha e as em que dá para guardar; a que saiu do escritório não acende.
 */
export function ondeAcende({ pedido, linhas }: Pick<RespostaDaBusca, 'pedido' | 'linhas'>): OndeAcende | null {
  if (pedido.tipo !== 'empresa' || linhas.length > MAXIMO_PARA_ACENDER || new Set(linhas.map(l => l.codigo)).size > 1) return null;
  const ids = new Set<string>(), locais = new Set<string>();
  for (const l of linhas) {
    for (const c of [l.caixa, ...l.guardarEm.map(o => o.caixa)]) {
      if (!c || saiuDoEscritorio(c)) continue;
      const lugar = lugarDaCaixa(c.local);
      if (!lugar) continue;
      ids.add(c.id);
      locais.add(rotuloDoLugar(lugar));
    }
  }
  return ids.size ? { ids, locais } : null;
}
