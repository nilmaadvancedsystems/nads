// A busca do arquivo físico (23/12/2026, a tela refeita): um campo só, com o código ou o nome da empresa e, se quiser, o mês
// e o ano ("565 03/2026", "565 mar 2026", "565 2025"), ou um lugar ("P4-F2"). A resposta vem escrita, caso por caso: onde
// está, com quem, o que falta. O índice por empresa evita varrer todas as caixas a cada tecla. Tudo puro.
import type { EmpresaDoEscritorio } from '../empresas/tipos';
import { diaEmBrasilia } from '../formatos';
import {
  codigoDaCaixa, DEPARTAMENTOS, mesesDaCaixa, ordenarEnvelopes, retiradaAberta, rotuloDaCompetencia, saiuDoEscritorio,
  type Alvo, type Caixa, type Departamento, type Envelope,
} from './caixas';
import { codigoDoEnvelope, type EnvelopeImpresso, type RefDoEnvelope } from './envelopeLido';
import { opcoesParaGuardar, type OpcaoDeCaixa } from './filas';
import { lerLugar, rotuloDoLugar, type Lugar } from './locais';
import { coisasFora, comQuem, linhaDaCaixa, linhasDoLugar, type CoisaFora } from './prateleiras';
import { caixasPorEmpresa, ehParteDeUmNome, empresasQueBatem, impressosQueEsperam, listaEscrita, localEscrito, nomeDoEnvelope, simples } from './textos';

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

// ---------------------------------------------------------------------------------------------------------------------
// ler o que foi digitado
// ---------------------------------------------------------------------------------------------------------------------

export type PedidoDaBusca =
  | { tipo: 'vazio' }
  | { tipo: 'lugar'; lugar: Lugar }
  | {
    tipo: 'empresa';
    /** o código ou o nome digitado, sem o mês e o ano ('' quando só veio o mês e o ano) */
    empresa: string;
    ano: number | null;
    /** 1 a 12 */
    mes: number | null;
  };

/** Lê o texto. Um número de quatro dígitos sozinho é código de empresa; o ano só vale junto de outra coisa. */
export function lerBusca(texto: string): PedidoDaBusca {
  const t = texto.trim();
  if (!t) return { tipo: 'vazio' };
  const lugar = lerLugar(t);
  if (lugar) return { tipo: 'lugar', lugar };
  const palavras = t.replace(/\s*\/\s*/g, '/').split(/\s+/);
  // a data costuma vir no fim ("565 03/2026"); no começo ("03/2026 565") também vale
  for (const noFim of [true, false]) {
    for (const n of [3, 2, 1]) {
      if (palavras.length < n) continue;
      const data = lerData(noFim ? palavras.slice(-n) : palavras.slice(0, n), noFim ? palavras.slice(0, -n) : palavras.slice(n), noFim);
      if (!data) continue;
      const resto = (noFim ? palavras.slice(0, -n) : palavras.slice(n)).join(' ');
      return { tipo: 'empresa', empresa: resto.replace(/^[\s,;·–—-]+|[\s,;·–—-]+$/g, '').replace(/\s+de$/i, ''), ...data };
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
// responder
// ---------------------------------------------------------------------------------------------------------------------

/** O que a busca precisa, pronto: monta uma vez por mudança das caixas, das empresas ou dos impressos (useMemo). */
export interface IndiceDoArquivo {
  caixas: readonly Caixa[];
  /** todas as caixas de cada empresa, inclusive as que saíram do escritório; a do ano mais novo primeiro */
  porEmpresa: ReadonlyMap<number, readonly Caixa[]>;
  /** as do Cadastro e as que só aparecem nas caixas */
  empresas: readonly EmpresaDoArquivo[];
  /** os que esperam, pelo código do envelope */
  impressos: ReadonlyMap<string, EnvelopeImpresso>;
}

export function montarIndice(caixas: readonly Caixa[], empresas: readonly EmpresaDoArquivo[], impressos: readonly EnvelopeImpresso[]): IndiceDoArquivo {
  const porEmpresa = caixasPorEmpresa(caixas);
  const doCadastro = new Set(empresas.map(e => e.codigo));
  const soDasCaixas = [...porEmpresa].filter(([codigo]) => !doCadastro.has(codigo)).map(([codigo, dela]) => ({ codigo, nome: dela[0].nome, regime: '' }));
  return {
    caixas, porEmpresa, empresas: [...empresas, ...soDasCaixas].sort((a, b) => a.codigo - b.codigo),
    impressos: new Map(impressosQueEsperam(impressos, porEmpresa).map(x => [x.id, x])),
  };
}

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
  /** a caixa voltou para o cliente ou foi descartada */
  | 'saiu';

export interface LinhaDaBusca {
  chave: string;
  caso: CasoDaBusca;
  /** a primeira coluna: 'Prateleira 1 · Fileira 2', 'Com o cliente', 'Sem lugar' ou '' (sem caixa) */
  onde: string;
  codigo: number;
  nome: string;
  /** null no caso sem-caixa e no impresso ou falta com mais de uma caixa possível */
  caixa: Caixa | null;
  /** 'Caixa 001 · 2026 · PJ-F' ou '' */
  rotuloDaCaixa: string;
  /** a resposta escrita: '03/2026 na caixa', '03/2026 com Clara há 4 dias', 'Não há caixa de 2026 para 565. Há de 2025 e 2024.'… Sem mês, os envelopes ('12 envelopes, jan–dez') */
  resposta: string;
  /** qual envelope (com mês); null sem mês */
  ref: RefDoEnvelope | null;
  envelope: Envelope | null;
  /** o que está fora: o botão Devolvido de cada um */
  fora: CoisaFora[];
  /** o que o botão Retirar leva: o envelope (com mês) ou a caixa inteira; null quando não há o que retirar */
  retirar: Alvo | null;
  /** onde dá para guardar (impresso e falta); vazio, não há botão Guardar */
  guardarEm: OpcaoDeCaixa[];
  /** oferece criar esta caixa (impresso sem caixa e sem-caixa); null, não oferece */
  criar: { codigo: number; ano: number; departamento: Departamento } | null;
}

export interface RespostaDaBusca {
  /** o que foi entendido, depois de conferir com as empresas ("POSTO 2000" pode ser o nome) */
  pedido: PedidoDaBusca;
  /** 'Procurando o envelope de 03/2026' quando há mês; senão '' */
  dica: string;
  linhas: LinhaDaBusca[];
  /** quando não há linha: 'Nenhuma empresa com "xyz".', 'Nenhuma caixa na Prateleira 4 · Fileira 2.' */
  vazio: string;
}

/**
 * A resposta. Com mês, uma linha por envelope e departamento (sem o ano, um mês em cada ano que tem caixa); sem mês, uma por
 * caixa. O texto em letras também acha pelo lugar escrito à mão e pelas observações da caixa e dos envelopes, como hoje.
 */
export function responderBusca(texto: string, indice: IndiceDoArquivo, agora: Date): RespostaDaBusca {
  const pedido = entender(texto, indice);
  if (pedido.tipo === 'vazio') return { pedido, dica: '', linhas: [], vazio: '' };
  if (pedido.tipo === 'lugar') {
    const linhas = linhasDoLugar(indice.caixas, pedido.lugar, agora).map(l => linhaPorCaixa(l.caixa, l.caixa.nome, agora));
    return { pedido, dica: '', linhas, vazio: linhas.length ? '' : 'Nenhuma caixa na ' + rotuloDoLugar(pedido.lugar) + '.' };
  }
  const { empresa, ano, mes } = pedido;
  const achadas = empresa ? empresasQueBatem(indice.empresas, empresa) : indice.empresas;
  const anosImpressos = mes == null ? null : anosDosImpressos(indice, mes);
  const linhas: LinhaDaBusca[] = [];
  // as sem caixa vêm depois: no nome que serve a muitas empresas, as que têm resposta ficam em cima
  const semCaixa: LinhaDaBusca[] = [];
  for (const e of achadas) {
    const dela = indice.porEmpresa.get(e.codigo) || [];
    const antes = linhas.length;
    if (mes == null) linhas.push(...dela.filter(c => ano == null || c.ano === ano).map(c => linhaPorCaixa(c, e.nome, agora)));
    else {
      const anos = ano != null ? [ano] : [...new Set([...dela.map(c => c.ano), ...(anosImpressos?.get(e.codigo) || [])])].sort((a, b) => b - a);
      for (const a of anos) linhas.push(...linhasDoMes(e, dela, a, mes, indice, agora));
    }
    // só o mês, sem empresa: não lista todas as que não têm caixa
    if (linhas.length === antes && empresa) semCaixa.push(linhaSemCaixa(e, dela, ano, agora));
  }
  if (empresa) linhas.push(...pelasObservacoes(empresa, ano, mes, indice, new Set(achadas.map(e => e.codigo)), agora));
  linhas.push(...semCaixa);
  const qual = mes == null ? '' : ano != null ? doisDigitos(mes) + '/' + ano : doisDigitos(mes) + ' de cada ano';
  return {
    pedido, linhas,
    dica: !qual ? '' : (empresa ? 'Procurando o envelope de ' : 'Procurando os envelopes de ') + qual,
    vazio: linhas.length ? '' : empresa ? 'Nenhuma empresa com "' + empresa + '".' : 'Nenhum envelope de ' + qual + '.',
  };
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** O pedido conferido com as empresas: em "POSTO 2000" ou "SILVA MAR", o texto inteiro é parte de um nome, e não data. */
function entender(texto: string, indice: IndiceDoArquivo): PedidoDaBusca {
  const p = lerBusca(texto);
  if (p.tipo !== 'empresa' || !p.empresa || (p.ano == null && p.mes == null) || !ehParteDeUmNome(texto, indice.empresas)) return p;
  return { tipo: 'empresa', empresa: texto.trim().replace(/\s+/g, ' '), ano: null, mes: null };
}

/** Os anos em que cada empresa tem impresso esperando naquele mês. */
function anosDosImpressos(indice: IndiceDoArquivo, mes: number): Map<number, Set<number>> {
  const r = new Map<number, Set<number>>();
  for (const x of indice.impressos.values()) {
    if (x.competencia.slice(5) !== doisDigitos(mes)) continue;
    const anos = r.get(x.codigo) || new Set<number>();
    r.set(x.codigo, anos.add(Number(x.competencia.slice(0, 4))));
  }
  return r;
}

const rotuloCurto = (c: Caixa) => ['Caixa ' + codigoDaCaixa(c.numero), c.ano, c.tipo].filter(Boolean).join(' · ');

/** Onde ela está: o lugar, ou para onde foi. */
const ondeEsta = (c: Caixa) => (c.devolvidaEm ? 'Com o cliente' : c.descartadaEm ? 'Descartada' : localEscrito(c.local));

/** O que é igual em toda linha de uma caixa. */
const daCaixa = (c: Caixa, nome: string) => ({ onde: ondeEsta(c), codigo: c.codigo, nome, caixa: c, rotuloDaCaixa: rotuloCurto(c), guardarEm: [], criar: null });

function linhaPorCaixa(c: Caixa, nome: string, agora: Date): LinhaDaBusca {
  const saiu = saiuDoEscritorio(c);
  const n = c.envelopes.length, meses = mesesDaCaixa(c);
  return {
    ...daCaixa(c, nome), chave: c.id, caso: saiu ? 'saiu' : 'caixa',
    resposta: saiu ? linhaDaCaixa(c, agora).aviso : !n ? 'nenhum envelope' : n + (n === 1 ? ' envelope' : ' envelopes') + (meses ? ', ' + meses : ''),
    ref: null, envelope: null, fora: coisasFora(c, agora), retirar: saiu || retiradaAberta(c.retiradas) ? null : { envelope: null },
  };
}

/** Um envelope que está numa caixa: com ela no lugar, com alguém, ou com a caixa fora do escritório. */
function linhaDoEnvelope(c: Caixa, e: Envelope, nome: string, agora: Date): LinhaDaBusca {
  const qual = nomeDoEnvelope(e);
  const saiu = saiuDoEscritorio(c);
  const fora = coisasFora(c, agora).filter(f => f.alvo.envelope == null || f.alvo.envelope === e.id);
  const doEnvelope = fora.find(f => f.alvo.envelope === e.id);
  const f = doEnvelope || fora[0];
  return {
    ...daCaixa(c, nome), chave: c.id + '/' + e.id, caso: saiu ? 'saiu' : f ? 'envelope-fora' : 'envelope-na-caixa',
    resposta: saiu ? linhaDaCaixa(c, agora).aviso : f ? qual + ' ' + comQuem(f.retirada, f.dias) + (doEnvelope ? '' : ', na caixa inteira') : qual + ' na caixa',
    ref: { codigo: c.codigo, departamento: e.departamento, competencia: e.competencia }, envelope: e, fora, retirar: saiu || f ? null : { envelope: e.id },
  };
}

/** As respostas de um mês de um ano, por departamento; vazio quando a empresa não tem caixa nem impresso daquele ano. */
function linhasDoMes(e: EmpresaDoArquivo, dela: readonly Caixa[], ano: number, mes: number, indice: IndiceDoArquivo, agora: Date): LinhaDaBusca[] {
  const competencia = ano + '-' + doisDigitos(mes);
  const linhas: LinhaDaBusca[] = [];
  for (const departamento of DEPARTAMENTOS) {
    const ref: RefDoEnvelope = { codigo: e.codigo, departamento, competencia };
    const achados = dela.flatMap(c => ordenarEnvelopes(c.envelopes).filter(x => x.competencia === competencia && x.departamento === departamento).map(x => ({ c, x })));
    linhas.push(...achados.map(a => linhaDoEnvelope(a.c, a.x, e.nome, agora)));
    if (achados.some(a => !saiuDoEscritorio(a.c))) continue;
    const opcoes = opcoesParaGuardar(dela, ref);
    const impresso = indice.impressos.get(codigoDoEnvelope(ref));
    if (impresso || (opcoes.length && !achados.length)) { linhas.push(linhaParaGuardar(e, ref, opcoes, !!impresso, agora)); continue; }
    if (achados.length) continue;
    // só há caixa do ano entre as que saíram: diz para onde foi e que o mês não foi registrado nela
    for (const c of dela) {
      if (c.ano !== ano || c.departamento !== departamento) continue;
      linhas.push({ ...linhaPorCaixa(c, e.nome, agora), chave: c.id + '/' + competencia, ref, resposta: linhaDaCaixa(c, agora).aviso + ' (' + rotuloDaCompetencia(competencia) + ' não está registrado nela)' });
    }
  }
  return linhas;
}

/** O envelope que não está em caixa nenhuma: impresso, esperando quem arquive, ou o que falta na caixa do ano. */
function linhaParaGuardar(e: EmpresaDoArquivo, ref: RefDoEnvelope, opcoes: OpcaoDeCaixa[], impresso: boolean, agora: Date): LinhaDaBusca {
  const qual = rotuloDaCompetencia(ref.competencia), ano = Number(ref.competencia.slice(0, 4));
  const unica = opcoes.length === 1 ? opcoes[0].caixa : null;
  return {
    chave: codigoDoEnvelope(ref), caso: impresso ? 'envelope-impresso' : 'envelope-falta', onde: [...new Set(opcoes.map(o => o.local))].join(' ou '),
    codigo: e.codigo, nome: e.nome, caixa: unica, rotuloDaCaixa: unica ? rotuloCurto(unica) : '',
    resposta: impresso ? qual + ' impresso, falta arquivar'
      : unica ? 'A caixa de ' + ano + ' existe, mas ' + qual + ' não está nela' : 'Há ' + opcoes.length + ' caixas de ' + ano + ', mas ' + qual + ' não está nelas',
    // a caixa inteira com alguém: o botão Devolvido é o primeiro passo para guardar
    ref, envelope: null, fora: unica ? coisasFora(unica, agora).filter(f => f.alvo.envelope == null) : [], retirar: null, guardarEm: opcoes,
    criar: opcoes.length ? null : { codigo: e.codigo, ano, departamento: ref.departamento },
  };
}

function linhaSemCaixa(e: EmpresaDoArquivo, dela: readonly Caixa[], ano: number | null, agora: Date): LinhaDaBusca {
  const anoDeHoje = Number(diaEmBrasilia(agora).slice(0, 4));
  const anosDe = (cs: readonly Caixa[]) => [...new Set(cs.map(c => c.ano))].sort((a, b) => b - a);
  const aqui = anosDe(dela.filter(c => !saiuDoEscritorio(c))), sairam = anosDe(dela.filter(saiuDoEscritorio));
  const paraCriar = ano ?? anoDeHoje;
  return {
    chave: 'sem-caixa/' + e.codigo + '/' + (ano ?? ''), caso: 'sem-caixa', onde: '', codigo: e.codigo, nome: e.nome, caixa: null, rotuloDaCaixa: '',
    resposta: 'Não há caixa ' + (ano != null ? 'de ' + ano + ' ' : '') + 'para ' + e.codigo + '.'
      + (aqui.length ? ' Há de ' + listaEscrita(aqui) + '.' : '') + (sairam.length ? ' Já saíram do escritório: ' + listaEscrita(sairam) + '.' : ''),
    ref: null, envelope: null, fora: [], retirar: null, guardarEm: [],
    criar: paraCriar <= anoDeHoje + 1 ? { codigo: e.codigo, ano: paraCriar, departamento: 'Fiscal' } : null,
  };
}

/** O texto em letras no lugar escrito à mão e nas observações da caixa e dos envelopes (das empresas que o nome não achou). */
function pelasObservacoes(texto: string, ano: number | null, mes: number | null, indice: IndiceDoArquivo, jaAchadas: ReadonlySet<number>, agora: Date): LinhaDaBusca[] {
  const q = simples(texto);
  if (!/[a-z]/.test(q)) return [];
  const linhas: LinhaDaBusca[] = [];
  for (const c of indice.caixas) {
    if (jaAchadas.has(c.codigo)) continue;
    const naCaixa = simples(localEscrito(c.local) + ' ' + c.observacoes).includes(q);
    const nosEnvelopes = c.envelopes.filter(e => e.observacao && simples(e.observacao).includes(q));
    if (!naCaixa && !nosEnvelopes.length) continue;
    if (mes == null) {
      if (ano != null && c.ano !== ano) continue;
      const l = linhaPorCaixa(c, c.nome, agora);
      // achada pelo envelope: diz qual é
      linhas.push(naCaixa || l.caso === 'saiu' ? l : { ...l, resposta: l.resposta + '. ' + nosEnvelopes.map(nomeDoEnvelope).join(', ') });
      continue;
    }
    for (const e of naCaixa ? c.envelopes : nosEnvelopes) {
      if (e.competencia.slice(5) === doisDigitos(mes) && (ano == null || e.competencia.startsWith(ano + '-'))) linhas.push(linhaDoEnvelope(c, e, c.nome, agora));
    }
  }
  return linhas.sort((a, b) => a.codigo - b.codigo || (b.caixa?.ano ?? 0) - (a.caixa?.ano ?? 0));
}
