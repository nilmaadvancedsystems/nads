// Regras do cadastro da empresa: ler e montar o documento do banco, as contas bancárias (incluir, editar,
// encerrar), as contas padrão e o que os aplicativos leem daqui (o Extrator, os bancos da competência).
// Nada é apagado de onde já estava: enquanto a empresa não tem os bancos cadastrados, vale o que o Extrator
// usava (a lista provisória de empresas/bancos.ts e os bancos adicionados na tela dele).
import { documentoDigitado, ehCnpj, limparDocumento, nomeNorm } from '../../formatos';
import { cnpjFormatado, documentoValido } from './receita';
import { razaoSocialDoDocumento } from './razaoSocial';
import { receitaDoDocumento } from './receitaNoCadastro';
import { BANCOS_CONHECIDOS, bancosDaEmpresa, idDaConta, rotuloDaConta, type BancoDaEmpresa } from '../bancos';
import {
  type BancoDoRelatorio, BANCOS_DO_RELATORIO, type BandeiraDoCartao, BANDEIRAS_DO_CARTAO, type ContasDoCartao, type CadastroDaEmpresa, type EmprestimoDaEmpresa, type CampoContaDoRazao, type CampoContaPadrao, type ContaBancaria, type ContaDoPlano, type ContaPadraoDoPlano, type ContasPadrao, type PlanoDeContas, type RegistroCadastro, type Socio, type TipoContaBancaria, type DepartamentoDoResponsavel, type ParametrosDoDp, type ParametrosDoDpDoMes, DEPARTAMENTOS_DO_RESPONSAVEL, type TransferenciaDeResponsavel, type ResponsavelAte, type ArquivoDoFiscal, type DocumentosDoFiscal, type PlanilhaDoFiscal, type AntecipacaoDoFiscal,
  type AjusteDaEtapa, type AjustesDasEtapas, type RegimeDesde, type SetorDoAjuste,
  type DadosManuaisDaEmpresa, type InativacaoDaEmpresa, type LembreteDaEmpresa, type PlanoDoSci, type ParametrosDoFiscal, type SegmentoFiscal, MAX_TEXTO_DO_FISCAL, PARAMETROS_FISCAIS, SEGMENTOS_FISCAIS,
} from './tipos';

/** Quantos registros do histórico ficam guardados (os mais novos). */
export const MAX_HISTORICO = 200;
/** Os limites da regra do banco (firestore.rules do Entregas, coleção `cadastro`). */
export const MAX_BANCOS = 60;
export const MAX_CONTAS_NO_PLANO = 5000;

export const CAMPOS_CONTA_PADRAO: readonly CampoContaPadrao[] = ['banco', 'juros', 'desconto', 'histPrincipal', 'histJuros', 'histDesconto', 'cartao'];
/** as contas do razão informadas nas etapas (fora da tela Contas padrão; 19/11/2026) */
export const CAMPOS_CONTA_DO_RAZAO: readonly CampoContaDoRazao[] = ['razao-caixa', 'razao-inss', 'razao-salarios', 'razao-fgts', 'razao-prolabore', 'razao-simples', 'razao-honorarios',
  'razao-adiantamento-fornecedores', 'razao-adiantamento-clientes', 'razao-adiantamento-salarial', 'razao-emprestimos'];
export const CONTAS_PADRAO_DO_PLANO: readonly ContaPadraoDoPlano[] = ['banco', 'juros', 'desconto', 'cartao'];
export const TIPOS_CONTA: readonly { id: TipoContaBancaria; rotulo: string }[] = [
  { id: 'corrente', rotulo: 'Conta corrente' },
  { id: 'aplicacao', rotulo: 'Aplicação' },
  { id: 'poupanca', rotulo: 'Poupança' },
  { id: 'outra', rotulo: 'Outra' },
];

/** O banco "Outro" (não está na lista de logos). */
export const BANCO_OUTRO: BancoDaEmpresa = { id: 'outro', nome: 'Outro banco' };

const texto = (v: unknown) => (v == null ? '' : String(v).trim());
const competencia = (v: unknown) => (/^\d{4}-\d{2}$/.test(texto(v)) ? texto(v) : undefined);
const opcional = (v: unknown) => texto(v) || undefined;

export function cadastroVazio(nome: string, codigo: number | null): CadastroDaEmpresa {
  return { nome, codigo, bancos: null, contasPadrao: null, historico: [] };
}

// ─── o documento do banco ───────────────────────────────────────────────────

function contaDoDocumento(v: unknown): ContaBancaria | null {
  const o = (v || {}) as Record<string, unknown>;
  const id = texto(o.id);
  const marca = texto(o.marca) || id;
  if (!id) return null;
  const tipo = TIPOS_CONTA.some(t => t.id === o.tipo) ? (o.tipo as TipoContaBancaria) : undefined;
  const c: ContaBancaria = { id, marca, nome: texto(o.nome) || nomeDoBanco(marca) };
  const extras: Partial<ContaBancaria> = {
    agencia: opcional(o.agencia), conta: opcional(o.conta), tipo, apelido: opcional(o.apelido),
    contaContabil: opcional(o.contaContabil), contaChequeEspecial: opcional(o.contaChequeEspecial), desde: competencia(o.desde), ate: competencia(o.ate),
  };
  for (const [k, val] of Object.entries(extras)) if (val !== undefined) (c as unknown as Record<string, unknown>)[k] = val;
  return c;
}

function contasPadraoDoDocumento(v: unknown): ContasPadrao | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const c = (o.contas || {}) as Record<string, unknown>;
  const n = (o.nomes || {}) as Record<string, unknown>;
  const contas: ContasPadrao['contas'] = {};
  const nomes: ContasPadrao['nomes'] = {};
  for (const k of [...CAMPOS_CONTA_PADRAO, ...CAMPOS_CONTA_DO_RAZAO]) if (texto(c[k])) contas[k] = texto(c[k]);
  for (const k of CONTAS_PADRAO_DO_PLANO) if (texto(n[k])) nomes[k] = texto(n[k]);
  return { contas, nomes };
}

function responsaveisDoDocumento(v: unknown): { responsaveis?: Partial<Record<DepartamentoDoResponsavel, string>> } {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  const r: Partial<Record<DepartamentoDoResponsavel, string>> = {};
  for (const d of DEPARTAMENTOS_DO_RESPONSAVEL) if (texto(o[d.id])) r[d.id] = texto(o[d.id]);
  return Object.keys(r).length ? { responsaveis: r } : {};
}

function responsaveisAntesDoDocumento(v: unknown): { responsaveisAntes?: Partial<Record<DepartamentoDoResponsavel, ResponsavelAte[]>> } {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  const r: Partial<Record<DepartamentoDoResponsavel, ResponsavelAte[]>> = {};
  for (const d of DEPARTAMENTOS_DO_RESPONSAVEL) {
    const l = (Array.isArray(o[d.id]) ? o[d.id] as Record<string, unknown>[] : [])
      .map(x => ({ nome: texto(x?.nome), ate: texto(x?.ate) })).filter(x => x.nome && COMPETENCIA.test(x.ate))
      .sort((a, b) => a.ate.localeCompare(b.ate));
    if (l.length) r[d.id] = l;
  }
  return Object.keys(r).length ? { responsaveisAntes: r } : {};
}

function transferenciasDoDocumento(v: unknown): { transferencias?: Partial<Record<DepartamentoDoResponsavel, TransferenciaDeResponsavel>> } {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  const r: Partial<Record<DepartamentoDoResponsavel, TransferenciaDeResponsavel>> = {};
  for (const d of DEPARTAMENTOS_DO_RESPONSAVEL) {
    const t = (o[d.id] || null) as Record<string, unknown> | null;
    if (!t || !texto(t.de) || !texto(t.para)) continue;
    r[d.id] = {
      de: texto(t.de), para: texto(t.para), pedidoPor: texto(t.pedidoPor), em: texto(t.em),
      ...(texto(t.aceiteDe) ? { aceiteDe: texto(t.aceiteDe) } : {}), ...(texto(t.aceitePara) ? { aceitePara: texto(t.aceitePara) } : {}),
      ...(texto(t.troca) ? { troca: texto(t.troca) } : {}),
    };
  }
  return Object.keys(r).length ? { transferencias: r } : {};
}

function dpDoDocumento(v: unknown): { dp?: ParametrosDoDp } {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  const p: ParametrosDoDp = camposDoDp(o);
  if (o.porCompetencia && typeof o.porCompetencia === 'object') {
    const pc: Record<string, ParametrosDoDpDoMes> = {};
    for (const [k, x] of Object.entries(o.porCompetencia as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}$/.test(k) || !x || typeof x !== 'object') continue;
      const m = camposDoDp(x as Record<string, unknown>);
      if (Object.keys(m).length) pc[k] = m;
    }
    if (Object.keys(pc).length) p.porCompetencia = pc;
  }
  return Object.keys(p).length ? { dp: p } : {};
}

/** Os parâmetros do Fiscal do documento: só os conhecidos e do tipo certo (o resto fica de fora). */
function fiscalDoDocumento(v: unknown): { fiscal?: ParametrosDoFiscal } {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  const p: ParametrosDoFiscal = {};
  for (const { id } of PARAMETROS_FISCAIS) if (typeof o[id] === 'boolean') p[id] = o[id] as boolean;
  if (Array.isArray(o.segmentos)) p.segmentos = SEGMENTOS_FISCAIS.map(s => s.id).filter(s => (o.segmentos as unknown[]).includes(s));
  for (const k of ['especificidades', 'observacoes'] as const) if (typeof o[k] === 'string') p[k] = (o[k] as string).slice(0, MAX_TEXTO_DO_FISCAL);
  return Object.keys(p).length ? { fiscal: p } : {};
}

function camposDoDp(o: Record<string, unknown>): ParametrosDoDpDoMes {
  const p: ParametrosDoDpDoMes = {};
  if (texto(o.movimento)) p.movimento = texto(o.movimento);
  if (Array.isArray(o.obrigacoes)) p.obrigacoes = o.obrigacoes.map(texto).filter(Boolean);
  if (typeof o.reinfAutorizada === 'boolean') p.reinfAutorizada = o.reinfAutorizada;
  if (typeof o.entrega === 'string') p.entrega = texto(o.entrega);
  if (typeof o.agrupamento === 'string') p.agrupamento = texto(o.agrupamento);
  return p;
}

/** O pagamento do pró-labore guardado (a conta do crédito, só dígitos; o dia útil, 1 a 5). */
function proLaboreDoDocumento(v: unknown): Pick<CadastroDaEmpresa, 'proLabore'> {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  const conta = texto(o.contaCredito).replace(/\D/g, '');
  const dia = typeof o.diaUtil === 'number' && o.diaUtil >= 1 && o.diaUtil <= 5 ? Math.round(o.diaUtil) : 0;
  const p = { ...(conta ? { contaCredito: conta } : {}), ...(dia ? { diaUtil: dia } : {}) };
  return Object.keys(p).length ? { proLabore: p } : {};
}

// ─── os documentos do Fiscal (Heverton, 20/10/2026: "Cadastro = Fiscal (inserir)") ──────────────────────────────────

export const PLANILHAS_DO_FISCAL: readonly { id: PlanilhaDoFiscal; rotulo: string }[] = [
  { id: 'defis', rotulo: 'Planilha DEFIS' }, { id: 'fatorR', rotulo: 'Planilha Projeção Fator R' }, { id: 'rateio', rotulo: 'Planilha de Rateio' },
];
/** no máximo tantos documentos a mais por empresa (o documento do cadastro é lido inteiro pela lista) */
export const MAX_DOCUMENTOS_DO_FISCAL = 30;

function arquivoDoFiscalDoDocumento(v: unknown): ArquivoDoFiscal | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const link = texto(o.link).trim();
  return /^https:\/\//.test(link) ? { nome: texto(o.nome).trim().slice(0, 120), link: link.slice(0, 500), atualizadoEm: texto(o.atualizadoEm), por: texto(o.por) } : null;
}

function documentosFiscaisDoDocumento(v: unknown): { documentosFiscais?: DocumentosDoFiscal } {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  const planilhas: Partial<Record<PlanilhaDoFiscal, ArquivoDoFiscal>> = {};
  const p = (o.planilhas && typeof o.planilhas === 'object' ? o.planilhas : {}) as Record<string, unknown>;
  for (const { id } of PLANILHAS_DO_FISCAL) { const a = arquivoDoFiscalDoDocumento(p[id]); if (a) planilhas[id] = a; }
  const outros = Array.isArray(o.outros) ? o.outros.map(arquivoDoFiscalDoDocumento).filter((a): a is ArquivoDoFiscal => !!a).slice(0, MAX_DOCUMENTOS_DO_FISCAL) : [];
  return Object.keys(planilhas).length || outros.length ? { documentosFiscais: { ...(Object.keys(planilhas).length ? { planilhas } : {}), ...(outros.length ? { outros } : {}) } } : {};
}

// ─── a antecipação do ICMS do ES (Heverton, 22/10/2026) ─────────────────────────────────────────────────────────────

/** no máximo tantas situações marcadas por empresa (as mais velhas saem; o documento do cadastro tem 1 MB) */
export const MAX_SITUACOES_DA_ANTECIPACAO = 3000;
const SITUACOES_VALIDAS = ['a-conferir', 'conferido', 'revisar', 'dispensado', 'nao-se-aplica'];

function antecipacaoDoDocumento(v: unknown): { antecipacaoIcmsEs?: AntecipacaoDoFiscal } {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  const aliquota = typeof o.aliquota === 'number' && o.aliquota > 0 && o.aliquota < 100 ? o.aliquota : undefined;
  const situacoes: NonNullable<AntecipacaoDoFiscal['situacoes']> = {};
  const s = (o.situacoes && typeof o.situacoes === 'object' ? o.situacoes : {}) as Record<string, Record<string, unknown> | null>;
  for (const [id, m] of Object.entries(s)) {
    if (m && SITUACOES_VALIDAS.includes(texto(m.situacao)) && id.length <= 200) situacoes[id] = { situacao: texto(m.situacao), por: texto(m.por), em: texto(m.em) };
  }
  const aliquotas: NonNullable<AntecipacaoDoFiscal['aliquotas']> = {};
  const al = (o.aliquotas && typeof o.aliquotas === 'object' ? o.aliquotas : {}) as Record<string, Record<string, unknown> | null>;
  for (const [id, m] of Object.entries(al)) {
    if (m && aliquotaDaLinhaValida(m.aliquota) && id.length <= 200) aliquotas[id] = { aliquota: m.aliquota, por: texto(m.por), em: texto(m.em) };
  }
  const a: AntecipacaoDoFiscal = { ...(aliquota != null ? { aliquota } : {}), ...(Object.keys(situacoes).length ? { situacoes } : {}), ...(Object.keys(aliquotas).length ? { aliquotas } : {}) };
  return Object.keys(a).length ? { antecipacaoIcmsEs: a } : {};
}

/** a alíquota interestadual de uma linha: de 0 a 99,99% (o zero vale: a nota que não destacou e não tinha de destacar) */
const aliquotaDaLinhaValida = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 100;

/**
 * A alíquota interestadual corrigida de uma linha da antecipação (Heverton, ticket PK6RIE, 12/11/2026: "deixar campo de
 * alíquota editável"); null volta à da nota. `rotulo` é o que vai no histórico ("NF-e 123"). As mais velhas saem depois de
 * MAX_SITUACOES_DA_ANTECIPACAO, como as situações.
 */
export function corrigirAliquotaDaLinhaDaAntecipacao(c: CadastroDaEmpresa, id: string, aliquota: number | null, rotulo: string, por: string, agora: Date): CadastroDaEmpresa | { erro: string } {
  if (!id || id.length > 200) return c;
  if (aliquota != null && !aliquotaDaLinhaValida(aliquota)) return { erro: 'A alíquota vai de 0 a 99,99%.' };
  const nova = aliquota == null ? null : Math.round(aliquota * 100) / 100;
  if ((c.antecipacaoIcmsEs?.aliquotas?.[id]?.aliquota ?? null) === nova) return c;
  const aliquotas = { ...(c.antecipacaoIcmsEs?.aliquotas || {}) };
  if (nova == null) delete aliquotas[id];
  else aliquotas[id] = { aliquota: nova, por: por || '—', em: agora.toISOString() };
  const ids = Object.keys(aliquotas);
  if (ids.length > MAX_SITUACOES_DA_ANTECIPACAO) {
    ids.sort((x, y) => aliquotas[x].em.localeCompare(aliquotas[y].em));
    for (const velho of ids.slice(0, ids.length - MAX_SITUACOES_DA_ANTECIPACAO)) delete aliquotas[velho];
  }
  const a: AntecipacaoDoFiscal = { ...(c.antecipacaoIcmsEs || {}), aliquotas };
  if (!Object.keys(aliquotas).length) delete a.aliquotas;
  return registrar({ ...c, antecipacaoIcmsEs: a }, por, agora, 'Antecipação ICMS-ES', 'Alíquota da ' + rotulo + ': ' + (nova == null ? 'a da nota' : String(nova).replace('.', ',') + '%'));
}

/** A alíquota interna da antecipação (de 0,01 a 99,99%; vazio volta à padrão). Fica no histórico. */
export function definirAliquotaDaAntecipacao(c: CadastroDaEmpresa, aliquota: number | null, por: string, agora: Date): CadastroDaEmpresa | { erro: string } {
  if (aliquota != null && !(Number.isFinite(aliquota) && aliquota > 0 && aliquota < 100)) return { erro: 'A alíquota vai de 0,01 a 99,99%.' };
  const atual = c.antecipacaoIcmsEs?.aliquota ?? null;
  const nova = aliquota == null ? null : Math.round(aliquota * 100) / 100;
  if (atual === nova) return c;
  const a: AntecipacaoDoFiscal = { ...(c.antecipacaoIcmsEs || {}) };
  if (nova == null) delete a.aliquota; else a.aliquota = nova;
  return registrar({ ...c, antecipacaoIcmsEs: a }, por, agora, 'Antecipação ICMS-ES', 'Alíquota interna: ' + (nova == null ? 'a padrão' : String(nova).replace('.', ',') + '%'));
}

/**
 * A situação de uma linha da antecipação (sem o histórico: são muitas; a marca guarda quem e quando). As mais velhas
 * saem depois de MAX_SITUACOES_DA_ANTECIPACAO.
 */
export function marcarSituacaoDaAntecipacao(c: CadastroDaEmpresa, id: string, situacao: string, por: string, agora: Date): CadastroDaEmpresa {
  if (!SITUACOES_VALIDAS.includes(situacao) || !id || id.length > 200) return c;
  if (c.antecipacaoIcmsEs?.situacoes?.[id]?.situacao === situacao) return c;
  const situacoes = { ...(c.antecipacaoIcmsEs?.situacoes || {}), [id]: { situacao, por: por || '—', em: agora.toISOString() } };
  const ids = Object.keys(situacoes);
  if (ids.length > MAX_SITUACOES_DA_ANTECIPACAO) {
    ids.sort((x, y) => situacoes[x].em.localeCompare(situacoes[y].em));
    for (const velho of ids.slice(0, ids.length - MAX_SITUACOES_DA_ANTECIPACAO)) delete situacoes[velho];
  }
  return { ...c, antecipacaoIcmsEs: { ...(c.antecipacaoIcmsEs || {}), situacoes }, atualizadoEm: agora.toISOString() };
}

/** o link do Drive (ou de outro lugar seguro) que vale: https://; senão, o erro */
export function linkValido(link: string): string {
  const l = String(link || '').trim();
  if (!l) return 'Cole o link do arquivo.';
  if (!/^https:\/\/\S+$/.test(l)) return 'O link precisa começar com https:// (abra o arquivo no Drive e copie o link).';
  return '';
}

/** Põe, troca ou tira (link vazio) a planilha do Fiscal. Fica no histórico; link que não vale, o erro. */
export function definirPlanilhaDoFiscal(c: CadastroDaEmpresa, id: PlanilhaDoFiscal, link: string, por: string, agora: Date): CadastroDaEmpresa | { erro: string } {
  const rotulo = PLANILHAS_DO_FISCAL.find(x => x.id === id)?.rotulo || id;
  const l = String(link || '').trim();
  const atuais = { ...(c.documentosFiscais?.planilhas || {}) };
  if ((atuais[id]?.link || '') === l) return c;
  if (l) { const erro = linkValido(l); if (erro) return { erro }; atuais[id] = { nome: rotulo, link: l, atualizadoEm: agora.toISOString(), por: por || '—' }; } else delete atuais[id];
  const docs: DocumentosDoFiscal = { ...(c.documentosFiscais || {}), planilhas: atuais };
  return registrar({ ...c, documentosFiscais: docs }, por, agora, rotulo, l ? 'Link posto ou trocado' : 'Link tirado');
}

/** Acrescenta um documento da empresa (o nome e o link). Fica no histórico; sem nome ou link que não vale, o erro. */
export function acrescentarDocumentoDoFiscal(c: CadastroDaEmpresa, nome: string, link: string, por: string, agora: Date): CadastroDaEmpresa | { erro: string } {
  const n = String(nome || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!n) return { erro: 'Dê um nome ao documento (ex.: Contrato social).' };
  const erro = linkValido(link);
  if (erro) return { erro };
  const outros = [...(c.documentosFiscais?.outros || [])];
  if (outros.length >= MAX_DOCUMENTOS_DO_FISCAL) return { erro: 'Já são ' + MAX_DOCUMENTOS_DO_FISCAL + ' documentos: tire um antes.' };
  outros.push({ nome: n, link: String(link).trim(), atualizadoEm: agora.toISOString(), por: por || '—' });
  return registrar({ ...c, documentosFiscais: { ...(c.documentosFiscais || {}), outros } }, por, agora, 'Documento da empresa', n);
}

/** Tira um documento da empresa (pela posição). Fica no histórico. */
export function tirarDocumentoDoFiscal(c: CadastroDaEmpresa, indice: number, por: string, agora: Date): CadastroDaEmpresa {
  const outros = [...(c.documentosFiscais?.outros || [])];
  const [saiu] = outros.splice(indice, 1);
  if (!saiu) return c;
  return registrar({ ...c, documentosFiscais: { ...(c.documentosFiscais || {}), outros } }, por, agora, 'Documento da empresa', 'Tirado: ' + saiu.nome);
}

/** O documento `cadastro/{slug}` conferido (campo estranho ou vazio fica de fora). */
export function cadastroDoDocumento(nome: string, codigo: number | null, doc: Record<string, unknown> | null | undefined): CadastroDaEmpresa {
  if (!doc) return cadastroVazio(nome, codigo);
  const bancos = Array.isArray(doc.bancos) ? doc.bancos.map(contaDoDocumento).filter((c): c is ContaBancaria => !!c) : null;
  const historico = Array.isArray(doc.historico)
    ? (doc.historico as Record<string, unknown>[]).map(h => ({ ts: texto(h?.ts), por: texto(h?.por), acao: texto(h?.acao), detalhe: texto(h?.detalhe) })).filter(h => h.ts)
    : [];
  const pl = (doc.plano || null) as Record<string, unknown> | null;
  const plano = pl && typeof pl.contas === 'number' ? { contas: pl.contas, importadoEm: texto(pl.importadoEm) } : undefined;
  return {
    nome, codigo, bancos, contasPadrao: contasPadraoDoDocumento(doc.contasPadrao), historico, ...(plano ? { plano } : {}),
    ...(Array.isArray(doc.bancosExcluidos) && doc.bancosExcluidos.length ? { bancosExcluidos: doc.bancosExcluidos.map(texto).filter(Boolean) } : {}),
    ...(typeof doc.prestaServico === 'boolean' ? { prestaServico: doc.prestaServico } : {}),
    ...(typeof doc.cartaoEmpresarial === 'boolean' ? { cartaoEmpresarial: doc.cartaoEmpresarial } : {}),
    ...(typeof doc.vendeNoCartao === 'boolean' ? { vendeNoCartao: doc.vendeNoCartao } : {}),
    ...(typeof doc.credLiquidacao === 'boolean' ? { credLiquidacao: doc.credLiquidacao } : {}),
    ...(inativacaoDoDocumento(doc.inativa) ? { inativa: inativacaoDoDocumento(doc.inativa) as InativacaoDaEmpresa } : {}),
    ...relatoriosDoDocumento(doc.relatoriosDeLiquidacao),
    ...bandeirasDoDocumento(doc.bandeirasDoCartao),
    ...contasDasBandeirasDoDocumento(doc.contasDasBandeiras),
    ...contasDeVendasDoDocumento(doc.contasDeVendas),
    ...(Array.isArray(doc.relacaoDesmarcados) && doc.relacaoDesmarcados.length ? { relacaoDesmarcados: doc.relacaoDesmarcados.map(texto).filter(Boolean) } : {}),
    ...(Array.isArray(doc.relacaoExtras) && doc.relacaoExtras.length ? { relacaoExtras: doc.relacaoExtras.map(texto).filter(Boolean) } : {}),
    ...(Array.isArray(doc.relacaoObrigatorios) && doc.relacaoObrigatorios.length ? { relacaoObrigatorios: doc.relacaoObrigatorios.map(texto).filter(Boolean) } : {}),
    ...(Array.isArray(doc.relacaoNomes) && doc.relacaoNomes.length ? { relacaoNomes: (doc.relacaoNomes as Record<string, unknown>[]).map(n => ({ id: texto(n?.id), nome: texto(n?.nome) })).filter(n => n.id && n.nome) } : {}),
    ...(Array.isArray(doc.relacaoConferidos) && doc.relacaoConferidos.length ? { relacaoConferidos: doc.relacaoConferidos.map(texto).filter(Boolean) } : {}),
    ...(typeof doc.relacaoNaArea === 'boolean' ? { relacaoNaArea: doc.relacaoNaArea } : {}),
    ...contasDoCartaoDoDocumento(doc.contasDoCartao),
    ...(typeof doc.emiteNotaHonorario === 'boolean' ? { emiteNotaHonorario: doc.emiteNotaHonorario } : {}),
    ...(doc.noSci === true ? { noSci: true, ...(planoSciValido(doc.planoSci) ? { planoSci: doc.planoSci } : {}),
      ...(typeof doc.sciDesde === 'string' && COMPETENCIA.test(doc.sciDesde) ? { sciDesde: doc.sciDesde } : {}) } : {}),
    ...lembreteDoDocumento(doc.lembreteVencimento),
    ...manualDoDocumento(doc.manual),
    ...proLaboreDoDocumento(doc.proLabore),
    ...(REGIMES.includes(texto(doc.regime) as Regime) ? { regime: texto(doc.regime) } : {}),
    ...regimesDoDocumento(doc.regimes),
    ...ajustesDoDocumento(doc.etapas),
    ...(/^\d{11}$/.test(texto(doc.cnpj)) || ehCnpj(texto(doc.cnpj)) ? { cnpj: texto(doc.cnpj) } : {}),
    ...contatoDoDocumento(doc.contato),
    ...(Array.isArray(doc.emprestimos) ? { emprestimos: (doc.emprestimos as Record<string, unknown>[]).map(e => ({ numero: texto(e?.numero), banco: texto(e?.banco), desde: texto(e?.desde), ...(texto(e?.ate) ? { ate: texto(e?.ate) } : {}) })).filter(e => e.numero && e.banco) } : {}),
    ...(Array.isArray(doc.socios) ? { socios: (doc.socios as Record<string, unknown>[]).map(s => ({ nome: texto(s?.nome), cpf: texto(s?.cpf) })).filter(s => s.nome || s.cpf) } : {}), atualizadoEm: opcional(doc.atualizadoEm),
    ...responsaveisDoDocumento(doc.responsaveis), ...responsaveisAntesDoDocumento(doc.responsaveisAntes), ...dpDoDocumento(doc.dp), ...fiscalDoDocumento(doc.fiscal), ...transferenciasDoDocumento(doc.transferencias),
    ...documentosFiscaisDoDocumento(doc.documentosFiscais),
    ...antecipacaoDoDocumento(doc.antecipacaoIcmsEs),
    ...razaoSocialDoDocumento(doc.razaoSocial),
    ...receitaDoDocumento(doc.receita),
    ...(doc.nova && typeof doc.nova === 'object' && texto((doc.nova as Record<string, unknown>).regime)
      ? { nova: { regime: texto((doc.nova as Record<string, unknown>).regime), criadaEm: texto((doc.nova as Record<string, unknown>).criadaEm) } } : {}),
  };
}

/** O que vai para o banco (o que nunca foi cadastrado fica de fora, para não virar "cadastrado vazio"). */
export function documentoDoCadastro(c: CadastroDaEmpresa): Record<string, unknown> {
  return {
    nome: c.nome, codigo: c.codigo,
    ...(c.bancos ? { bancos: c.bancos } : {}),
    ...(c.bancosExcluidos?.length ? { bancosExcluidos: c.bancosExcluidos } : {}),
    ...(c.contasPadrao ? { contasPadrao: c.contasPadrao } : {}),
    ...(c.plano ? { plano: c.plano } : {}),
    ...(typeof c.prestaServico === 'boolean' ? { prestaServico: c.prestaServico } : {}),
    ...(typeof c.cartaoEmpresarial === 'boolean' ? { cartaoEmpresarial: c.cartaoEmpresarial } : {}),
    ...(typeof c.vendeNoCartao === 'boolean' ? { vendeNoCartao: c.vendeNoCartao } : {}),
    ...(typeof c.credLiquidacao === 'boolean' ? { credLiquidacao: c.credLiquidacao } : {}),
    ...(c.inativa ? { inativa: c.inativa } : {}),
    ...(c.relatoriosDeLiquidacao ? { relatoriosDeLiquidacao: c.relatoriosDeLiquidacao } : {}),
    ...(c.bandeirasDoCartao ? { bandeirasDoCartao: c.bandeirasDoCartao } : {}),
    ...(c.contasDasBandeiras ? { contasDasBandeiras: c.contasDasBandeiras } : {}),
    ...(c.contasDeVendas ? { contasDeVendas: c.contasDeVendas } : {}),
    ...(c.relacaoDesmarcados ? { relacaoDesmarcados: c.relacaoDesmarcados } : {}),
    ...(c.relacaoExtras ? { relacaoExtras: c.relacaoExtras } : {}),
    ...(c.relacaoObrigatorios ? { relacaoObrigatorios: c.relacaoObrigatorios } : {}),
    ...(c.relacaoNomes ? { relacaoNomes: c.relacaoNomes } : {}),
    ...(c.relacaoConferidos ? { relacaoConferidos: c.relacaoConferidos } : {}),
    ...(typeof c.relacaoNaArea === 'boolean' ? { relacaoNaArea: c.relacaoNaArea } : {}),
    ...(c.contasDoCartao ? { contasDoCartao: c.contasDoCartao } : {}),
    ...(typeof c.emiteNotaHonorario === 'boolean' ? { emiteNotaHonorario: c.emiteNotaHonorario } : {}),
    ...(c.noSci ? { noSci: true, ...(c.planoSci ? { planoSci: c.planoSci } : {}), ...(c.sciDesde ? { sciDesde: c.sciDesde } : {}) } : {}),
    ...(c.manual && Object.keys(c.manual).length ? { manual: { ...c.manual } } : {}),
    ...(c.lembreteVencimento ? { lembreteVencimento: c.lembreteVencimento } : {}),
    ...(c.proLabore && (c.proLabore.contaCredito || c.proLabore.diaUtil) ? { proLabore: c.proLabore } : {}),
    ...(c.regime ? { regime: c.regime } : {}),
    ...(c.regimes?.length ? { regimes: c.regimes } : {}),
    ...(c.etapas && Object.values(c.etapas).some(d => d && Object.keys(d).length) ? { etapas: c.etapas } : {}),
    ...(c.cnpj ? { cnpj: c.cnpj } : {}),
    ...(c.contato && (c.contato.email || c.contato.whatsapp || c.contato.outrosEmails?.length) ? { contato: c.contato } : {}),
    ...(c.socios?.length ? { socios: c.socios } : {}),
    ...(c.emprestimos?.length ? { emprestimos: c.emprestimos } : {}),
    ...(c.responsaveis && Object.keys(c.responsaveis).length ? { responsaveis: c.responsaveis } : {}),
    ...(c.responsaveisAntes && Object.keys(c.responsaveisAntes).length ? { responsaveisAntes: c.responsaveisAntes } : {}),
    ...(c.dp && Object.keys(c.dp).length ? { dp: c.dp } : {}),
    ...(c.fiscal && Object.keys(c.fiscal).length ? { fiscal: c.fiscal } : {}),
    ...(c.transferencias && Object.keys(c.transferencias).length ? { transferencias: c.transferencias } : {}),
    ...(c.nova ? { nova: c.nova } : {}),
    ...(c.razaoSocial ? { razaoSocial: c.razaoSocial } : {}),
    ...(c.receita ? { receita: c.receita } : {}),
    ...(c.documentosFiscais && (Object.keys(c.documentosFiscais.planilhas || {}).length || c.documentosFiscais.outros?.length) ? { documentosFiscais: c.documentosFiscais } : {}),
    ...(c.antecipacaoIcmsEs && (c.antecipacaoIcmsEs.aliquota != null || Object.keys(c.antecipacaoIcmsEs.situacoes || {}).length || Object.keys(c.antecipacaoIcmsEs.aliquotas || {}).length) ? { antecipacaoIcmsEs: c.antecipacaoIcmsEs } : {}),
    historico: c.historico.slice(0, MAX_HISTORICO),
    atualizadoEm: c.atualizadoEm || new Date().toISOString(),
  };
}

/**
 * O que gravar do cadastro (30/10/2026, revisão dos dados): só os campos do documento que mudaram de `antes` (o cadastro
 * como estava) para `depois`. Antes o documento inteiro era regravado a partir do que esta versão do nads conhece: a aba
 * aberta com uma versão antiga apagava os campos novos (o `fiscal`), e cada Salvar podia voltar o que outra pessoa tinha
 * mudado em outro campo. campos: o que pôr (o campo inteiro); apagar: o que a pessoa tirou de propósito (estava e não
 * está mais). O nome, o código e a data vão sempre; o histórico, quando muda ou quando o documento ainda não existe (a
 * regra do banco pede os dois na criação).
 * nulosNoBanco (19/11/2026): os campos que estão gravados como null no documento e que a regra do banco não aceita assim
 * (camposNulosQueORegraRecusa); vão junto em `apagar`, senão o banco recusa toda gravação da empresa.
 */
export function gravacaoDoCadastro(antes: CadastroDaEmpresa, depois: CadastroDaEmpresa, existe = true, nulosNoBanco: readonly string[] = []): { campos: Record<string, unknown>; apagar: string[] } {
  const a = documentoDoCadastro(antes), d = documentoDoCadastro(depois);
  const campos: Record<string, unknown> = { nome: d.nome, codigo: d.codigo, atualizadoEm: d.atualizadoEm };
  for (const k of Object.keys(d)) if (!(k in campos) && JSON.stringify(a[k]) !== JSON.stringify(d[k])) campos[k] = d[k];
  if (!existe) campos.historico = d.historico;
  const apagar = Object.keys(a).filter(k => !(k in d));
  for (const k of nulosNoBanco) if (!(k in campos) && !apagar.includes(k)) apagar.push(k);
  return { campos, apagar };
}

/**
 * Os campos do cadastro que a regra do banco só aceita ausentes ou do tipo certo (bancos: lista; contasPadrao: mapa).
 * 19/11/2026 (o Consultar na Receita na 610: "Missing or insufficient permissions"): a importação de 13/10/2026 ("Importado
 * do Toriba") gravou os dois como null em algumas empresas (a 332, a 580 e a 610), e o banco passou a recusar qualquer
 * gravação nelas. Null aqui quer dizer o mesmo que ausente (nunca cadastrado): a próxima gravação tira o campo.
 */
const CAMPOS_SEM_NULO = ['bancos', 'contasPadrao'] as const;

/** Os campos do documento que estão como null e que a regra do banco recusa (a gravação seguinte apaga). */
export function camposNulosQueORegraRecusa(doc: Record<string, unknown> | null | undefined): string[] {
  return doc ? CAMPOS_SEM_NULO.filter(k => k in doc && doc[k] === null) : [];
}

/** O documento `cadastro/{slug}/plano/atual` conferido (null = a empresa ainda não tem plano). */
export function planoDoDocumento(doc: Record<string, unknown> | null | undefined): PlanoDeContas | null {
  if (!doc || !Array.isArray(doc.contas)) return null;
  const contas = (doc.contas as Record<string, unknown>[])
    .map((c, i): ContaDoPlano => {
      const x: ContaDoPlano = { codigo: texto(c?.codigo), nome: texto(c?.nome), ordem: typeof c?.ordem === 'number' ? c.ordem : i };
      if (texto(c?.classificacao)) x.classificacao = texto(c.classificacao);
      if (texto(c?.grupo)) x.grupo = texto(c.grupo);
      if (c?.sintetica === true) x.sintetica = true;
      // PC-5 (17/12/2026): a profundidade do plano sem classificação (o recuo do Alterdata); sem ela a árvore ficava plana na tela
      if (typeof c?.nivel === 'number' && Number.isInteger(c.nivel) && c.nivel >= 1) x.nivel = c.nivel;
      return x;
    })
    .filter(c => c.codigo)
    .sort((a, b) => a.ordem - b.ordem);
  if (!contas.length) return null;
  const p: PlanoDeContas = { contas, origem: doc.origem === 'balancete' ? 'balancete' : 'arquivo', importadoEm: texto(doc.importadoEm) || '' };
  if (texto(doc.arquivo)) p.arquivo = texto(doc.arquivo);
  if (texto(doc.por)) p.por = texto(doc.por);
  return p;
}

// ─── histórico ──────────────────────────────────────────────────────────────

function registrar(c: CadastroDaEmpresa, por: string, agora: Date, acao: string, detalhe: string): CadastroDaEmpresa {
  const r: RegistroCadastro = { ts: agora.toISOString(), por: por || '—', acao, detalhe };
  return { ...c, historico: [r, ...c.historico].slice(0, MAX_HISTORICO), atualizadoEm: r.ts };
}

/**
 * O CNPJ ou o CPF da empresa (Sávio, 20/10/2026: "alguns clientes estão sem CNPJ/CPF e não tem como cadastrar"): sem
 * pontuação; vazio tira. Fica no histórico; sem mudança, devolve o mesmo; número que não confere, o erro.
 */
export function definirDocumento(c: CadastroDaEmpresa, documento: string, por: string, agora: Date): CadastroDaEmpresa | { erro: string } {
  const d = documentoDigitado(documento);
  if ((c.cnpj || '') === d) return c;
  if (d && !documentoValido(d)) {
    return { erro: d.length === 14 ? 'CNPJ inválido: confira os ' + (/[A-Z]/.test(d) ? 'caracteres.' : 'números.') : d.length === 11 ? 'CPF inválido: confira os números.' : 'Digite os 14 caracteres do CNPJ ou os 11 números do CPF.' };
  }
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.cnpj;
  return registrar(d ? { ...resto, cnpj: d } : resto, por, agora, 'Identificação', d ? (d.length === 11 ? 'CPF ' : 'CNPJ ') + cnpjFormatado(d) : 'Sem CNPJ/CPF');
}

function inativacaoDoDocumento(v: unknown): InativacaoDaEmpresa | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return texto(o.em) ? { em: texto(o.em), por: texto(o.por), motivo: texto(o.motivo) } : null;
}

/**
 * Desativa a empresa no nads (02/12/2026: "preciso de um botão para desativar uma empresa que já foi baixada") ou a reativa
 * (motivo null). Fica no histórico; sem mudança, devolve o mesmo.
 */
export function definirInativa(c: CadastroDaEmpresa, motivo: string | null, por: string, agora: Date): CadastroDaEmpresa {
  if (motivo == null && !c.inativa) return c;
  if (motivo != null && c.inativa) return c;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.inativa;
  if (motivo == null) return registrar(resto, por, agora, 'Empresa reativada', 'Volta às listas e às rotinas');
  const m = motivo.trim();
  return registrar({ ...resto, inativa: { em: agora.toISOString(), por, motivo: m } }, por, agora, 'Empresa desativada', m || 'Sai das listas e das rotinas');
}

/** A empresa está desativada no nads */
export const empresaInativa = (c: Pick<CadastroDaEmpresa, 'inativa'> | null | undefined): boolean => !!c?.inativa;

/** Presta serviços: sim, não, ou volta a "não informado" (null). Fica no histórico; sem mudança, devolve o mesmo. */
export function definirPrestaServico(c: CadastroDaEmpresa, sim: boolean | null, por: string, agora: Date): CadastroDaEmpresa {
  if ((c.prestaServico ?? null) === sim) return c;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.prestaServico;
  const novo = sim == null ? resto : { ...resto, prestaServico: sim };
  return registrar(novo, por, agora, 'Presta serviços', sim == null ? 'Não informado' : sim ? 'Sim' : 'Não');
}

/**
 * Os sócios da empresa: o nome (sem espaço sobrando) e o CPF (só os dígitos); sem nome nem CPF fica de fora. Fica no
 * histórico; sem mudança, devolve o mesmo.
 */
export function definirSocios(c: CadastroDaEmpresa, socios: readonly Socio[], por: string, agora: Date): CadastroDaEmpresa {
  const novos = socios.map(s => ({ nome: s.nome.trim().replace(/\s+/g, ' '), cpf: limparDocumento(s.cpf) })).filter(s => s.nome || s.cpf);
  const chave = (l: readonly Socio[]) => l.map(s => s.nome + '#' + s.cpf).join('|');
  if (chave(novos) === chave(c.socios || [])) return c;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.socios;
  return registrar(novos.length ? { ...resto, socios: novos } : resto, por, agora, 'Sócios', novos.map(s => s.nome || s.cpf).join(', ') || 'Nenhum');
}

/**
 * Os empréstimos achados num razão, com o banco escolhido: entram no Cadastro (o mesmo contrato é atualizado, os outros
 * ficam). Igual ao que já está: não muda nada.
 */
export function registrarEmprestimos(c: CadastroDaEmpresa, itens: readonly EmprestimoDaEmpresa[], por: string, agora: Date): CadastroDaEmpresa {
  const atuais = c.emprestimos || [];
  const porNumero = new Map(atuais.map(e => [e.numero, e]));
  for (const e of itens) porNumero.set(e.numero, { numero: e.numero, banco: e.banco, desde: e.desde, ...(e.ate ? { ate: e.ate } : {}) });
  const novos = [...porNumero.values()].sort((a, b) => a.desde.localeCompare(b.desde) || a.numero.localeCompare(b.numero));
  const chave = (l: readonly EmprestimoDaEmpresa[]) => l.map(e => e.numero + '#' + e.banco + '#' + e.desde + '#' + (e.ate || '')).join('|');
  if (chave(novos) === chave(atuais)) return c;
  const mudaram = itens.filter(e => { const a = porNumero.get(e.numero); return a && chave([a]) !== chave(atuais.filter(x => x.numero === e.numero)); });
  return registrar({ ...c, emprestimos: novos }, por, agora, 'Empréstimos', mudaram.map(e => e.numero + ' (' + e.banco + ')').join(', ') || 'atualizados');
}

/** Quem cuida da empresa num departamento (vazio = ninguém). Igual ao que já está: não muda nada. */
export function definirResponsavel(c: CadastroDaEmpresa, dep: DepartamentoDoResponsavel, nome: string, por: string, agora: Date): CadastroDaEmpresa {
  const novo = texto(nome);
  if ((c.responsaveis?.[dep] || '') === novo) return c;
  const responsaveis = { ...(c.responsaveis || {}) };
  if (novo) responsaveis[dep] = novo; else delete responsaveis[dep];
  const rotulo = DEPARTAMENTOS_DO_RESPONSAVEL.find(d => d.id === dep)?.rotulo || dep;
  return registrar({ ...c, responsaveis }, por, agora, 'Responsável', rotulo + ': ' + (novo || 'ninguém'));
}

const mesAntes = (competencia: string) => competenciaDoMes(new Date(Number(competencia.slice(0, 4)), Number(competencia.slice(5, 7)) - 2, 1));

/** A competência em trabalho numa data: o mês anterior (em dezembro se faz novembro). */
export function competenciaEmTrabalho(agora: Date): string {
  return mesAntes(competenciaDoMes(agora));
}

/** Quem cuidava da empresa naquela competência, se não era o de hoje ('' = o de hoje já valia, ou sem competência). */
export function responsavelAntigo(c: Pick<CadastroDaEmpresa, 'responsaveisAntes'> | null | undefined, dep: DepartamentoDoResponsavel, competencia?: string): string {
  return (competencia && c?.responsaveisAntes?.[dep]?.find(x => competencia <= x.ate)?.nome) || '';
}

/**
 * Troca quem cuida da empresa a partir de uma competência (Vitor, 08/12/2026): os meses antes dela ficam com quem cuidava.
 * desde '' = em todos os meses (o que havia antes some). anterior: quem valia até agora quando não está no cadastro (no
 * Fiscal, o da planilha). O novo passa a ser o de hoje na hora.
 */
export function responsavelAPartirDe(c: CadastroDaEmpresa, dep: DepartamentoDoResponsavel, nome: string, desde: string, anterior: string, por: string, agora: Date): CadastroDaEmpresa {
  if (desde && !COMPETENCIA.test(desde)) throw new Error('A competência "' + desde + '" está fora do formato aaaa-mm.');
  const novo = texto(nome);
  const antigos = c.responsaveisAntes?.[dep] || [];
  let lista: ResponsavelAte[] = [];
  if (desde) {
    const ate = mesAntes(desde);
    const quem = responsavelAntigo(c, dep, ate) || c.responsaveis?.[dep] || texto(anterior);
    lista = [...antigos.filter(x => x.ate < ate), ...(quem ? [{ nome: quem, ate }] : [])];
    // dois seguidos da mesma pessoa viram um só; o último igual ao novo não muda nada
    lista = lista.filter((x, i) => !nomeIgual(x.nome, i + 1 < lista.length ? lista[i + 1].nome : novo));
  }
  const mesmos = JSON.stringify(lista) === JSON.stringify(antigos);
  if ((c.responsaveis?.[dep] || '') === novo && mesmos) return c;
  const responsaveis = { ...(c.responsaveis || {}) };
  if (novo) responsaveis[dep] = novo; else delete responsaveis[dep];
  const r: CadastroDaEmpresa = { ...c, responsaveis };
  const antes = { ...(c.responsaveisAntes || {}) };
  if (lista.length) antes[dep] = lista; else delete antes[dep];
  if (Object.keys(antes).length) r.responsaveisAntes = antes; else delete r.responsaveisAntes;
  return registrar(r, por, agora, 'Responsável', rotuloDoDep(dep) + ': ' + (novo || 'ninguém')
    + (lista.length && desde ? ', a partir de ' + competenciaLegivel(desde) : antigos.length ? ', em todos os meses' : ''));
}

/** Muda parâmetros do DP (os que vierem); null tira o parâmetro (volta o da planilha do DP). */
const mesAno = (comp: string) => comp.slice(5, 7) + '/' + comp.slice(0, 4);

/**
 * Muda parâmetros do DP (null = volta o de antes). Com a competência (AAAA-MM), a mudança vale dela em diante (Vitor,
 * 07/10/2026: "configurações por competência"); sem ela, vale sempre (o que vinha antes das competências).
 */
export function definirParametrosDp(c: CadastroDaEmpresa, mudar: { [K in keyof ParametrosDoDpDoMes]?: ParametrosDoDpDoMes[K] | null }, por: string, agora: Date, competencia?: string): CadastroDaEmpresa {
  const dp: ParametrosDoDp = { ...(c.dp || {}) };
  const alvo: ParametrosDoDpDoMes = competencia ? { ...(dp.porCompetencia?.[competencia] || {}) } : dp;
  const partes: string[] = [];
  for (const [k, v] of Object.entries(mudar) as [keyof ParametrosDoDpDoMes, unknown][]) {
    if (v === undefined) continue;
    if (v === null) { delete alvo[k]; partes.push(k + ': o de antes'); continue; }
    (alvo as Record<string, unknown>)[k] = v;
    partes.push(k + ': ' + (Array.isArray(v) ? v.join(', ') || 'nenhuma' : typeof v === 'boolean' ? (v ? 'sim' : 'não') : String(v) || '—'));
  }
  if (!partes.length) return c;
  if (competencia) {
    const pc = { ...(dp.porCompetencia || {}) };
    if (Object.keys(alvo).length) pc[competencia] = alvo; else delete pc[competencia];
    if (Object.keys(pc).length) dp.porCompetencia = pc; else delete dp.porCompetencia;
  }
  return registrar({ ...c, dp }, por, agora, 'DP', (competencia ? 'a partir de ' + mesAno(competencia) + ': ' : '') + partes.join(' · '));
}

/** Tira o que foi mudado no DP: só o de uma competência, ou tudo (volta à planilha). */
export function voltarDpAPlanilha(c: CadastroDaEmpresa, por: string, agora: Date, competencia?: string): CadastroDaEmpresa {
  if (!c.dp) return c;
  if (competencia) {
    if (!c.dp.porCompetencia?.[competencia]) return c;
    const pc = { ...c.dp.porCompetencia };
    delete pc[competencia];
    const dp: ParametrosDoDp = { ...c.dp };
    if (Object.keys(pc).length) dp.porCompetencia = pc; else delete dp.porCompetencia;
    return registrar({ ...c, dp }, por, agora, 'DP', 'desfeito o de ' + mesAno(competencia));
  }
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.dp;
  return registrar(resto, por, agora, 'DP', 'voltou à planilha');
}

/**
 * Muda parâmetros do Fiscal (29/10/2026). null = volta o da planilha. O texto vazio e a lista de segmentos vazia valem
 * como mudança (a pessoa apagou o que a planilha dizia). Fica no histórico; sem mudança, devolve o mesmo.
 */
export function definirParametrosFiscais(c: CadastroDaEmpresa, mudar: { [K in keyof ParametrosDoFiscal]?: ParametrosDoFiscal[K] | null }, por: string, agora: Date): CadastroDaEmpresa {
  const fiscal: ParametrosDoFiscal = { ...(c.fiscal || {}) };
  const partes: string[] = [];
  for (const [k, bruto] of Object.entries(mudar) as [keyof ParametrosDoFiscal, unknown][]) {
    if (bruto === undefined) continue;
    const nome = PARAMETROS_FISCAIS.find(p => p.id === k)?.rotulo || (k === 'segmentos' ? 'Segmento' : k === 'especificidades' ? 'Especificidades' : 'Observações');
    if (bruto === null) {
      if (!(k in fiscal)) continue;
      delete fiscal[k];
      partes.push(nome + ': o da planilha');
      continue;
    }
    const v = k === 'segmentos' ? SEGMENTOS_FISCAIS.map(s => s.id).filter(s => (bruto as SegmentoFiscal[]).includes(s))
      : typeof bruto === 'string' ? bruto.trim().slice(0, MAX_TEXTO_DO_FISCAL) : bruto;
    if (JSON.stringify(fiscal[k]) === JSON.stringify(v)) continue;
    (fiscal as Record<string, unknown>)[k] = v;
    partes.push(nome + ': ' + (Array.isArray(v) ? v.map(s => SEGMENTOS_FISCAIS.find(x => x.id === s)!.rotulo).join(', ') || 'nenhum'
      : typeof v === 'boolean' ? (v ? 'sim' : 'não') : String(v) || '—'));
  }
  if (!partes.length) return c;
  const novo: CadastroDaEmpresa = { ...c, fiscal };
  if (!Object.keys(fiscal).length) delete novo.fiscal;
  return registrar(novo, por, agora, 'Fiscal', partes.join(' · '));
}

/** Tira tudo o que foi mudado nos parâmetros do Fiscal (volta à planilha). */
export function voltarFiscalAPlanilha(c: CadastroDaEmpresa, por: string, agora: Date): CadastroDaEmpresa {
  if (!c.fiscal) return c;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.fiscal;
  return registrar(resto, por, agora, 'Fiscal', 'voltou à planilha');
}

const nomeIgual = (a: string, b: string) => texto(a).toLowerCase() === texto(b).toLowerCase();
const rotuloDoDep = (dep: DepartamentoDoResponsavel) => DEPARTAMENTOS_DO_RESPONSAVEL.find(d => d.id === dep)?.rotulo || dep;
const semTransferencia = (c: CadastroDaEmpresa, dep: DepartamentoDoResponsavel) => {
  const transferencias = { ...(c.transferencias || {}) };
  delete transferencias[dep];
  return transferencias;
};

/**
 * Pede a transferência da empresa de 'de' (o responsável de hoje) para 'para' (Vitor, 07/10/2026). Só vale com o aceite
 * dos dois: quem pede sendo o emitente ou o destinatário, o aceite dele já vai junto. Devolve o erro, se não der.
 */
export function pedirTransferencia(c: CadastroDaEmpresa, dep: DepartamentoDoResponsavel, de: string, para: string, por: string, agora: Date, troca?: string): ResultadoCadastro {
  const emitente = texto(de);
  const destino = texto(para);
  if (!emitente) return { cadastro: c, erro: 'A empresa ainda não tem responsável: escolha um direto.' };
  if (!destino) return { cadastro: c, erro: 'Escolha para quem transferir.' };
  if (nomeIgual(emitente, destino)) return { cadastro: c, erro: 'A empresa já é de ' + destino + '.' };
  if (c.transferencias?.[dep]) return { cadastro: c, erro: 'Já há uma transferência pedida desta empresa no ' + rotuloDoDep(dep) + '.' };
  const em = agora.toISOString();
  const t: TransferenciaDeResponsavel = {
    de: emitente, para: destino, pedidoPor: texto(por), em,
    ...(nomeIgual(por, emitente) ? { aceiteDe: em } : {}), ...(nomeIgual(por, destino) ? { aceitePara: em } : {}),
    ...(troca ? { troca } : {}),
  };
  const novo = registrar({ ...c, transferencias: { ...(c.transferencias || {}), [dep]: t } }, por, agora, 'Pediu transferência',
    rotuloDoDep(dep) + ': de ' + emitente + ' para ' + destino);
  return { cadastro: novo, erro: null };
}

/**
 * O emitente ou o destinatário responde ao pedido. Recusou: o pedido cai. Aceitou: marca o aceite dele; com os dois
 * aceites, o destinatário vira o responsável e o pedido sai. Quem não é nenhum dos dois não muda nada.
 */
export function responderTransferencia(c: CadastroDaEmpresa, dep: DepartamentoDoResponsavel, quem: string, aceita: boolean, agora: Date): CadastroDaEmpresa {
  const t = c.transferencias?.[dep];
  if (!t) return c;
  const ehDe = nomeIgual(quem, t.de);
  const ehPara = nomeIgual(quem, t.para);
  if (!ehDe && !ehPara) return c;
  const detalhe = rotuloDoDep(dep) + ': de ' + t.de + ' para ' + t.para;
  if (!aceita) return registrar({ ...c, transferencias: semTransferencia(c, dep) }, quem, agora, 'Recusou a transferência', detalhe);
  const em = agora.toISOString();
  const novo: TransferenciaDeResponsavel = { ...t, ...(ehDe ? { aceiteDe: em } : {}), ...(ehPara ? { aceitePara: em } : {}) };
  if (novo.aceiteDe && novo.aceitePara) {
    // os meses já fechados ficam com quem cuidava; da competência em trabalho em diante, com quem recebeu (08/12/2026)
    const desde = competenciaEmTrabalho(agora);
    const trocado = responsavelAPartirDe(c, dep, t.para, desde, t.de, quem, agora);
    return registrar({ ...trocado, historico: c.historico, transferencias: semTransferencia(c, dep) },
      quem, agora, 'Transferida', detalhe + ', a partir de ' + competenciaLegivel(desde) + ' (os dois aceitaram)');
  }
  return registrar({ ...c, transferencias: { ...(c.transferencias || {}), [dep]: novo } }, quem, agora, 'Aceitou a transferência', detalhe);
}

/** Quem pediu (ou um administrador) desiste do pedido. */
export function cancelarTransferencia(c: CadastroDaEmpresa, dep: DepartamentoDoResponsavel, por: string, agora: Date): CadastroDaEmpresa {
  const t = c.transferencias?.[dep];
  if (!t) return c;
  return registrar({ ...c, transferencias: semTransferencia(c, dep) }, por, agora, 'Cancelou a transferência', rotuloDoDep(dep) + ': de ' + t.de + ' para ' + t.para);
}

/**
 * O Diretor troca quem cuida da empresa direto, pelo Cadastro › Dados da empresa (Vitor, 17/11/2026: "a função de eu alterar o
 * responsável fiscal e contábil aqui"): sem pedir o aceite, como o definirResponsavel; a transferência que estava pedida
 * no departamento cai, porque a troca direta passa por cima dela. Fica no histórico. Vazio tira o responsável.
 * desde e anterior: os do responsavelAPartirDe (sem desde = em todos os meses).
 */
export function trocarResponsavelDireto(c: CadastroDaEmpresa, dep: DepartamentoDoResponsavel, nome: string, por: string, agora: Date, desde = '', anterior = ''): CadastroDaEmpresa {
  const pedida = c.transferencias?.[dep];
  const semPedido = pedida ? registrar({ ...c, transferencias: semTransferencia(c, dep) }, por, agora, 'Cancelou a transferência', rotuloDoDep(dep) + ': de ' + pedida.de + ' para ' + pedida.para + ' (trocado direto)') : c;
  return responsavelAPartirDe(semPedido, dep, nome, desde, anterior, por, agora);
}

/**
 * Quem pode ser responsável num departamento: as pessoas ativas dele (ou com o papel dele), em ordem de nome. O mesmo
 * filtro de Empresas por responsável.
 */
export function quemPodeSerResponsavel(equipe: readonly { nome: string; ativo: boolean; departamento: string | null; papeis: readonly string[] }[], dep: DepartamentoDoResponsavel): string[] {
  return equipe.filter(p => p.ativo && (p.departamento === dep || p.papeis.includes(dep))).map(p => p.nome).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/** Falta o aceite de quem? (os nomes, emitente primeiro) */
export function faltamAceitar(t: TransferenciaDeResponsavel): string[] {
  return [...(t.aceiteDe ? [] : [t.de]), ...(t.aceitePara ? [] : [t.para])];
}

/** O que a pessoa tem para responder: as transferências em que ela é emitente ou destinatário e ainda não aceitou. */
export function transferenciasParaResponder(cadastros: Iterable<CadastroDaEmpresa>, quem: string): { cadastro: CadastroDaEmpresa; dep: DepartamentoDoResponsavel; t: TransferenciaDeResponsavel; papel: 'emitente' | 'destinatario' }[] {
  const lista: { cadastro: CadastroDaEmpresa; dep: DepartamentoDoResponsavel; t: TransferenciaDeResponsavel; papel: 'emitente' | 'destinatario' }[] = [];
  if (!texto(quem)) return lista;
  for (const c of cadastros) {
    for (const d of DEPARTAMENTOS_DO_RESPONSAVEL) {
      const t = c.transferencias?.[d.id];
      if (!t) continue;
      if (nomeIgual(quem, t.de) && !t.aceiteDe) lista.push({ cadastro: c, dep: d.id, t, papel: 'emitente' });
      else if (nomeIgual(quem, t.para) && !t.aceitePara) lista.push({ cadastro: c, dep: d.id, t, papel: 'destinatario' });
    }
  }
  return lista.sort((a, b) => a.t.em.localeCompare(b.t.em));
}

/** A empresa nova, cadastrada pelo nads: o código do ERP (se tiver), o nome e o regime. */
export function cadastrarEmpresa(nome: string, codigo: number | null, regime: string, por: string, agora: Date, cnpj = ''): CadastroDaEmpresa {
  const n = texto(nome).toUpperCase();
  const doc = limparDocumento(cnpj);
  return registrar({ ...cadastroVazio(n, codigo), nova: { regime: texto(regime), criadaEm: agora.toISOString() }, ...(ehCnpj(doc) ? { cnpj: doc } : {}) }, por, agora,
    'Cadastrou a empresa', (codigo != null ? codigo + ' · ' : '') + n + ' · ' + texto(regime) + (ehCnpj(doc) ? ' · CNPJ ' + doc : ''));
}

/** As empresas cadastradas pelo nads (para juntar à lista do escritório). */
export function empresasCadastradasNoNads(cadastros: Iterable<CadastroDaEmpresa>): { codigo: number | null; nome: string; regime: string }[] {
  const lista: { codigo: number | null; nome: string; regime: string }[] = [];
  for (const c of cadastros) if (c.nova) lista.push({ codigo: c.codigo, nome: c.nome, regime: c.nova.regime });
  return lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Registra no histórico a troca do plano de contas (o plano mora em outro documento). */
export function registrarPlano(c: CadastroDaEmpresa, p: PlanoDeContas, por: string, agora: Date): CadastroDaEmpresa {
  const de = p.origem === 'balancete' ? 'de um balancete' : (p.arquivo ? 'de ' + p.arquivo : 'de um arquivo');
  const comResumo = { ...c, plano: { contas: p.contas.length, importadoEm: p.importadoEm } };
  return registrar(comResumo, por, agora, 'Importou o plano de contas', p.contas.length + ' contas ' + de);
}

// ─── contas bancárias ───────────────────────────────────────────────────────

export function nomeDoBanco(marca: string): string {
  return BANCOS_CONHECIDOS.find(b => b.id === marca)?.nome || (marca === 'outro' ? 'Outro banco' : marca);
}

/** "Sicoob · Ag. 3001 · C/C 12345-6" (o que tiver). */
export function descreverConta(c: Pick<ContaBancaria, 'nome' | 'agencia' | 'conta'>): string {
  const r = rotuloDaConta(c);
  return c.nome + (r ? ' · ' + r : '');
}

/** A conta vale na competência ('aaaa-mm')? */
export function contaValeNa(c: ContaBancaria, comp: string): boolean {
  return (!c.desde || c.desde <= comp) && (!c.ate || c.ate >= comp);
}

/** A conta está encerrada (hoje = a competência de referência)? */
export function contaEncerrada(c: ContaBancaria, hoje: string): boolean {
  return !!c.ate && c.ate < hoje;
}

/**
 * O ponto de partida da empresa que ainda não tem bancos cadastrados: a lista provisória (empresas/bancos.ts)
 * e os bancos que a pessoa já adicionou na tela do Extrator, com os mesmos ids (os arquivos importados
 * continuam na conta certa). A linha genérica "Banco" (empresa sem nada) não entra.
 */
export function pontoDePartida(codigo: number | null, adicionadosNoExtrator: readonly (BancoDaEmpresa & { desde?: string })[] = []): ContaBancaria[] {
  const lista: ContaBancaria[] = [];
  const todos: (BancoDaEmpresa & { desde?: string })[] = [...bancosDaEmpresa(codigo), ...adicionadosNoExtrator];
  for (const b of todos) {
    if (b.id === 'banco' || lista.some(x => x.id === b.id)) continue;
    const marca = b.marca || b.id;
    const c: ContaBancaria = { id: b.id, marca, nome: b.nome || nomeDoBanco(marca) };
    if (b.agencia) c.agencia = b.agencia;
    if (b.conta) c.conta = b.conta;
    const desde = competencia(b.desde);
    if (desde) c.desde = desde;
    lista.push(c);
  }
  return lista;
}

/** O que a pessoa preenche para incluir ou editar uma conta. */
export interface DadosDaConta {
  marca: string;
  agencia: string;
  conta: string;
  tipo?: TipoContaBancaria;
  apelido?: string;
  contaContabil?: string;
  desde?: string;
}

export interface ResultadoCadastro {
  cadastro: CadastroDaEmpresa;
  /** o motivo de não ter mudado (null = mudou) */
  erro: string | null;
}

/**
 * Inclui (id = null) ou edita uma conta. Ao editar, o id NÃO muda (os arquivos do Extrator ficam presos a ele),
 * mesmo que a agência ou a conta sejam corrigidas. Se a empresa ainda não tinha bancos, começa pelo ponto de partida.
 */
/**
 * (Vitor, 16/11/2026: "tirar a obrigatoriedade de banco e agência do registro do banco, obrigatório só a conta contábil"): a agência
 * e a conta são opcionais; no formulário do Cadastro (exigeContaContabil), a conta contábil é obrigatória. Sem agência e conta, o id
 * leva a conta contábil, para o mesmo banco poder ter mais de uma conta assim.
 */
export function salvarConta(c: CadastroDaEmpresa, id: string | null, d: DadosDaConta, partida: readonly ContaBancaria[], por: string, agora: Date, opcoes: { exigeContaContabil?: boolean } = {}): ResultadoCadastro {
  const marca = texto(d.marca);
  const agencia = texto(d.agencia);
  const conta = texto(d.conta);
  if (!marca) return { cadastro: c, erro: 'Escolha o banco.' };
  if (opcoes.exigeContaContabil && !texto(d.contaContabil)) return { cadastro: c, erro: 'Informe a conta contábil.' };
  const bancos = c.bancos ?? [...partida];
  const antes = id ? bancos.find(b => b.id === id) : undefined;
  if (id && !antes) return { cadastro: c, erro: 'Essa conta não está mais no cadastro.' };
  // sem agência e sem conta (Vitor, 20/10/2026: "não tá deixando eu salvar" a Caixa sem agência e conta; 16/11/2026: opcionais)
  const semNumero = !agencia && !conta;
  if (d.desde && !competencia(d.desde)) return { cadastro: c, erro: 'A competência de início está inválida.' };
  const contabil = texto(d.contaContabil).replace(/\D/g, '');
  const chave = semNumero ? idDaConta(marca, '', '') + (contabil ? '-' + contabil : '') : idDaConta(marca, agencia, conta);
  const novoId = antes ? antes.id : chave;
  const repetida = bancos.some(b => b.id !== antes?.id && (b.id === chave || (!semNumero && idDaConta(b.marca, b.agencia || '', b.conta || '') === chave)));
  if (repetida) return { cadastro: c, erro: 'Essa conta já está cadastrada.' };
  const nova: ContaBancaria = { id: novoId, marca, nome: semNumero ? antes?.nome || nomeDoBanco(marca) : nomeDoBanco(marca), ...(agencia ? { agencia } : {}), ...(conta ? { conta } : {}) };
  if (d.tipo) nova.tipo = d.tipo;
  if (texto(d.apelido)) nova.apelido = texto(d.apelido);
  if (texto(d.contaContabil)) nova.contaContabil = texto(d.contaContabil);
  if (d.desde) nova.desde = d.desde;
  if (antes?.ate) nova.ate = antes.ate;
  if (antes?.contaChequeEspecial) nova.contaChequeEspecial = antes.contaChequeEspecial;
  const lista = antes ? bancos.map(b => (b.id === novoId ? nova : b)) : [...bancos, nova];
  if (lista.length > MAX_BANCOS) return { cadastro: c, erro: 'São no máximo ' + MAX_BANCOS + ' contas por empresa.' };
  return { cadastro: registrar({ ...c, bancos: lista }, por, agora, antes ? 'Editou conta' : 'Incluiu conta', descreverConta(nova)), erro: null };
}

/**
 * As contas contábeis de uma conta bancária, sem mexer no resto (a etapa Cheque especial, Vitor, 13/10/2026): o código da
 * conta do banco e o do cheque especial. Vazio = apaga; igual ao que estava = não muda.
 */
export function definirContasDoBanco(c: CadastroDaEmpresa, id: string, d: { contaContabil?: string; contaChequeEspecial?: string }, partida: readonly ContaBancaria[], por: string, agora: Date): ResultadoCadastro {
  const bancos = c.bancos ?? [...partida];
  const b = bancos.find(x => x.id === id);
  if (!b) return { cadastro: c, erro: 'Essa conta não está mais no cadastro.' };
  const nova: ContaBancaria = { ...b };
  const mudou: string[] = [];
  for (const k of ['contaContabil', 'contaChequeEspecial'] as const) {
    if (d[k] === undefined) continue;
    const v = texto(d[k]);
    if ((b[k] || '') === v) continue;
    if (v) nova[k] = v; else delete nova[k];
    mudou.push((k === 'contaContabil' ? 'conta contábil ' : 'cheque especial ') + (v || '(vazio)'));
  }
  if (!mudou.length) return { cadastro: c, erro: null };
  return { cadastro: registrar({ ...c, bancos: bancos.map(x => (x.id === id ? nova : x)) }, por, agora, 'Editou conta', descreverConta(nova) + ': ' + mudou.join(', ')), erro: null };
}

/** Encerra a conta depois da competência 'ate' (ela some das competências seguintes; as anteriores ficam). */
export function encerrarConta(c: CadastroDaEmpresa, id: string, ate: string, partida: readonly ContaBancaria[], por: string, agora: Date): ResultadoCadastro {
  if (!competencia(ate)) return { cadastro: c, erro: 'Escolha a última competência da conta.' };
  const bancos = c.bancos ?? [...partida];
  const b = bancos.find(x => x.id === id);
  if (!b) return { cadastro: c, erro: 'Essa conta não está mais no cadastro.' };
  if (b.desde && ate < b.desde) return { cadastro: c, erro: 'A conta começou depois dessa competência.' };
  const lista = bancos.map(x => (x.id === id ? { ...x, ate } : x));
  return { cadastro: registrar({ ...c, bancos: lista }, por, agora, 'Encerrou conta', descreverConta(b) + ' · última competência ' + ate.slice(5) + '/' + ate.slice(0, 4)), erro: null };
}

export function reabrirConta(c: CadastroDaEmpresa, id: string, partida: readonly ContaBancaria[], por: string, agora: Date): ResultadoCadastro {
  const bancos = c.bancos ?? [...partida];
  const b = bancos.find(x => x.id === id);
  if (!b) return { cadastro: c, erro: 'Essa conta não está mais no cadastro.' };
  const lista = bancos.map(x => { if (x.id !== id) return x; const resto = { ...x }; delete resto.ate; return resto; });
  return { cadastro: registrar({ ...c, bancos: lista }, por, agora, 'Reabriu conta', descreverConta(b)), erro: null };
}

/** Tira a conta do cadastro (para conta cadastrada por engano; a que existiu e fechou se encerra). */
export function excluirConta(c: CadastroDaEmpresa, id: string, partida: readonly ContaBancaria[], por: string, agora: Date): ResultadoCadastro {
  const bancos = c.bancos ?? [...partida];
  const b = bancos.find(x => x.id === id);
  if (!b) return { cadastro: c, erro: 'Essa conta não está mais no cadastro.' };
  return { cadastro: registrar({ ...c, bancos: bancos.filter(x => x.id !== id) }, por, agora, 'Excluiu conta', descreverConta(b)), erro: null };
}

/** A chave de uma conta do robô (banco, agência e conta, sem pontuação nem zeros à esquerda); sem a conta, só o banco. */
export function chaveDoBanco(b: Pick<ContaBancaria, 'marca' | 'agencia' | 'conta'>): string {
  const n = (s?: string) => String(s || '').replace(/[^\dxX]/g, '').replace(/^0+/, '').toLowerCase();
  return n(b.conta) ? [b.marca, n(b.agencia), n(b.conta)].join('|') : b.marca;
}

/** Exclui contas de "O robô já sabe" (23/12/2026: "dá a opção de excluir"): não voltam a ser sugeridas; pela Nova conta ainda entram. */
export function excluirSugestoes(c: CadastroDaEmpresa, contas: readonly ContaBancaria[], por: string, agora: Date): CadastroDaEmpresa {
  const antes = c.bancosExcluidos || [];
  const novas = contas.filter(b => !antes.includes(chaveDoBanco(b)));
  if (!novas.length) return c;
  return registrar({ ...c, bancosExcluidos: [...new Set([...antes, ...novas.map(chaveDoBanco)])] }, por, agora, 'Excluiu do que o robô sabe', novas.map(descreverConta).join('; '));
}

/** Grava o ponto de partida como o cadastro da empresa (a pessoa confirmou a lista que veio do Extrator). */
export function confirmarPontoDePartida(c: CadastroDaEmpresa, partida: readonly ContaBancaria[], por: string, agora: Date): CadastroDaEmpresa {
  if (c.bancos) return c;
  return registrar({ ...c, bancos: [...partida] }, por, agora, 'Confirmou os bancos', partida.length ? partida.map(descreverConta).join('; ') : 'nenhum banco');
}

// ─── confirmar os bancos na Importação (Vitor, 21/10/2026) ──────────────────────
// "Na importação, quando o banco não está cadastrado, faz um procedimento na própria tela: o usuário confirmar os bancos e
// também colocar a conta contábil." A lista começa com o ponto de partida (o que o Extrator usava e o que o Entregas sabe).

/** Uma linha do "Confirme os bancos": a conta do ponto de partida (id; os arquivos já importados ficam nela) ou uma nova (null). */
export interface BancoParaConfirmar {
  id: string | null;
  marca: string;
  agencia: string;
  conta: string;
  contaContabil: string;
  /** a empresa tem este banco (entra no cadastro) */
  marcado: boolean;
}

/**
 * Grava os bancos marcados como o cadastro da empresa, cada um com a conta contábil (obrigatória; com o plano importado,
 * tem de ser uma conta dele que recebe lançamento). A conta do ponto de partida guarda o id; a agência e a conta são opcionais
 * (16/11/2026).
 * Com o plano vindo de um balancete, a conta que não está nele não trava (30/10/2026): o balancete só lista as contas com
 * saldo no mês, e o banco parado não aparece; fica o aviso leve da linha (avisoDaConta).
 */
export function confirmarBancos(c: CadastroDaEmpresa, linhas: readonly BancoParaConfirmar[], partida: readonly ContaBancaria[], plano: PlanoDeContas | null, por: string, agora: Date): ResultadoCadastro {
  if (c.bancos) return { cadastro: c, erro: 'Os bancos desta empresa já estão no Cadastro.' };
  const marcadas = linhas.filter(l => l.marcado);
  if (!marcadas.length) return { cadastro: c, erro: 'Marque os bancos que a empresa tem.' };
  const bancos: ContaBancaria[] = [];
  for (const l of marcadas) {
    const marca = texto(l.marca), agencia = texto(l.agencia), conta = texto(l.conta), contaContabil = texto(l.contaContabil);
    const antes = l.id ? partida.find(b => b.id === l.id) : undefined;
    const nome = antes?.nome || nomeDoBanco(marca);
    if (!marca) return { cadastro: c, erro: 'Escolha o banco.' };
    if (!contaContabil) return { cadastro: c, erro: nome + ': informe a conta contábil.' };
    const aviso = avisoDaConta(contaContabil, plano);
    if (aviso && !foraDoBalancete(contaContabil, plano)) return { cadastro: c, erro: nome + ': ' + aviso };
    const id = antes ? antes.id : agencia || conta ? idDaConta(marca, agencia, conta) : idDaConta(marca, '', '') + '-' + contaContabil.replace(/\D/g, '');
    if (bancos.some(b => b.id === id)) return { cadastro: c, erro: nome + ': essa conta está duas vezes na lista.' };
    const nova: ContaBancaria = { ...(antes || { id, marca, nome }), id, contaContabil };
    if (agencia) nova.agencia = agencia; else delete nova.agencia;
    if (conta) nova.conta = conta; else delete nova.conta;
    bancos.push(nova);
  }
  if (bancos.length > MAX_BANCOS) return { cadastro: c, erro: 'Mais de ' + MAX_BANCOS + ' contas.' };
  return { cadastro: registrar({ ...c, bancos }, por, agora, 'Confirmou os bancos', bancos.map(b => descreverConta(b) + ' · conta ' + b.contaContabil).join('; ')), erro: null };
}

// os nomes que o banco costuma ter no plano de contas (a Caixa é "Caixa Econômica": "Caixa" sozinho é o caixa da empresa)
const NOMES_NO_PLANO: Record<string, string[]> = {
  'banco-do-brasil': ['banco do brasil', 'bco do brasil', 'bb'], bnb: ['banco do nordeste', 'bnb'], caixa: ['caixa economica', 'cef'],
  'mercado-pago': ['mercado pago'], c6: ['c6'], btg: ['btg'], itau: ['itau'],
};

/**
 * A conta contábil do banco pelo nome no plano (ex.: "Banco Nubank" para o Nubank): só quando uma conta que recebe
 * lançamento bate sozinha (a aplicação e a poupança ficam de fora). Sem plano, ou com mais de uma, nada (a pessoa escolhe).
 */
export function sugerirContaContabil(plano: PlanoDeContas | null, marca: string): string {
  if (!plano || !marca || marca === 'outro') return '';
  const nomes = NOMES_NO_PLANO[marca] || [nomeNorm(nomeDoBanco(marca))];
  const bate = (n: string) => nomes.some(t => (' ' + n + ' ').includes(' ' + t + ' '));
  const achadas = plano.contas.filter(k => !k.sintetica && bate(nomeNorm(k.nome)) && !/aplic|poupan|invest|cdb|rdb|fundo|consorc|emprest|financ|cartao|cheque/.test(nomeNorm(k.nome)));
  return achadas.length === 1 ? achadas[0].codigo : '';
}

// o cheque especial no plano ("Cheque Especial - Sicoob", "CH ESPECIAL CEF"); os juros e encargos dele são despesa, não a conta
const EH_CHEQUE_ESPECIAL = /\b(cheques?|cheq|chq|ch) esp(ec(ial|iais)?)?\b/;
const NAO_E_O_CHEQUE = /\b(juros|encargos?|iof|tarifas?|taxas?|despesas?|desp)\b/;
/** O nome da conta é do cheque especial (e não dos juros ou encargos dele). */
export const nomeDeChequeEspecial = (nome: string): boolean => EH_CHEQUE_ESPECIAL.test(nomeNorm(nome)) && !NAO_E_O_CHEQUE.test(nomeNorm(nome));

/**
 * A conta do cheque especial do banco pelo nome no plano (Vitor, 07/12/2026: "da pra puxar automatico nao?"): a que diz o cheque
 * especial e o banco, só quando bate uma; senão, a única conta de cheque especial do plano, se o nome não é de banco nenhum.
 * Com duas contas do mesmo banco na empresa, só a que traz o número da conta. Sem certeza, nada (a etapa pede para informar).
 */
export function sugerirContaChequeEspecial(contas: readonly Pick<ContaDoPlano, 'codigo' | 'nome' | 'sintetica'>[], banco: { marca: string; conta?: string }, maisDeUmaDoBanco = false): string {
  const cheques = contas.filter(k => !k.sintetica && k.codigo && nomeDeChequeEspecial(k.nome));
  if (!cheques.length || !banco.marca || banco.marca === 'outro') return '';
  // aqui "Caixa" é o banco: o caixa da empresa não tem cheque especial
  const nomes = [...(NOMES_NO_PLANO[banco.marca] || []), nomeNorm(nomeDoBanco(banco.marca))];
  const doBanco = cheques.filter(k => nomes.some(t => (' ' + nomeNorm(k.nome) + ' ').includes(' ' + t + ' ')));
  if (maisDeUmaDoBanco) {
    const numero = texto(banco.conta).replace(/\D/g, '').replace(/^0+/, '');
    const comNumero = numero.length >= 4 ? doBanco.filter(k => k.nome.replace(/\D/g, '').includes(numero)) : [];
    return comNumero.length === 1 ? comNumero[0].codigo : '';
  }
  if (doBanco.length) return doBanco.length === 1 ? doBanco[0].codigo : '';
  const semBanco = nomeNorm(cheques[0].nome).replace(EH_CHEQUE_ESPECIAL, ' ').split(' ').every(p => /^(|a|de|do|dos|em|conta|contas|pagar|bancos?|bancarios?|saldo|utilizado|limite)$/.test(p));
  return cheques.length === 1 && semBanco ? cheques[0].codigo : '';
}

// ─── o que o Extrator lê ────────────────────────────────────────────────────

const comoBancoDaEmpresa = (b: ContaBancaria): BancoDaEmpresa => {
  const r: BancoDaEmpresa = { id: b.id, nome: b.nome, marca: b.marca };
  if (b.agencia) r.agencia = b.agencia;
  if (b.conta) r.conta = b.conta;
  return r;
};

/**
 * As linhas de banco do Extrator na competência. Com os bancos cadastrados, são as contas do cadastro que
 * valem nela (nenhuma = a linha genérica "Banco"); sem cadastro, a lista provisória de antes.
 */
export function bancosDoCadastroNa(c: CadastroDaEmpresa | null, codigo: number | null, comp: string): BancoDaEmpresa[] {
  if (!c?.bancos) return bancosDaEmpresa(codigo);
  const valem = c.bancos.filter(b => contaValeNa(b, comp)).map(comoBancoDaEmpresa);
  return valem.length ? valem : bancosDaEmpresa(null);
}

/** O primeiro banco da empresa (os arquivos importados sem banco são dele), em qualquer competência. */
export function primeiroBancoDoCadastro(c: CadastroDaEmpresa | null, codigo: number | null): string {
  if (c?.bancos) return c.bancos[0]?.id ?? 'banco';
  return bancosDaEmpresa(codigo)[0].id;
}

// ─── contas padrão ──────────────────────────────────────────────────────────

export const ROTULO_CONTA_PADRAO: Record<CampoContaPadrao, string> = {
  banco: 'Conta do banco (liquidação de títulos)',
  juros: 'Juros recebidos',
  desconto: 'Descontos concedidos',
  histPrincipal: 'Histórico do principal',
  histJuros: 'Histórico dos juros',
  histDesconto: 'Histórico dos descontos',
  cartao: 'Cartão de crédito',
};

/** O rótulo das contas do razão informadas nas etapas (19/11/2026). */
export const ROTULO_CONTA_DO_RAZAO: Record<CampoContaDoRazao, string> = {
  'razao-caixa': 'Conta do razão do Caixa',
  'razao-inss': 'Conta do razão do INSS a recolher',
  'razao-salarios': 'Conta do razão de Salários a pagar',
  'razao-fgts': 'Conta do razão do FGTS a recolher',
  'razao-prolabore': 'Conta do razão do Pró-labore a pagar',
  'razao-simples': 'Conta do razão do Simples Nacional a recolher',
  'razao-honorarios': 'Conta do razão de Honorários a pagar',
  'razao-adiantamento-fornecedores': 'Conta do razão do Adiantamento a fornecedores',
  'razao-adiantamento-clientes': 'Conta do razão do Adiantamento de clientes',
  'razao-adiantamento-salarial': 'Conta do razão do Adiantamento salarial',
  'razao-emprestimos': 'Contas do razão dos empréstimos',
};

/** Grava uma conta padrão (vazio = volta ao padrão do aplicativo). Se for do plano, guarda o nome dela. */
export function definirContaPadrao(c: CadastroDaEmpresa, campo: CampoContaPadrao | CampoContaDoRazao, codigo: string, plano: PlanoDeContas | null, por: string, agora: Date): CadastroDaEmpresa {
  const v = texto(codigo);
  const atual: ContasPadrao = c.contasPadrao ?? { contas: {}, nomes: {} };
  if ((atual.contas[campo] || '') === v && c.contasPadrao) return c;
  const contas = { ...atual.contas };
  const nomes = { ...atual.nomes };
  if (v) contas[campo] = v; else delete contas[campo];
  if ((CONTAS_PADRAO_DO_PLANO as readonly string[]).includes(campo)) {
    const k = campo as ContaPadraoDoPlano;
    const noPlano = v ? contaNoPlano(plano, v) : null;
    if (noPlano) nomes[k] = noPlano.nome; else delete nomes[k];
  }
  const detalhe = ((ROTULO_CONTA_PADRAO as Record<string, string>)[campo] || (ROTULO_CONTA_DO_RAZAO as Record<string, string>)[campo] || campo) + ': ' + (v || 'padrão do aplicativo');
  return registrar({ ...c, contasPadrao: { contas, nomes } }, por, agora, 'Mudou conta padrão', detalhe);
}

/**
 * Os cartões da empresa e a liquidação de cobrança (o Creditor): tem cartão empresarial / vende no cartão / recebe
 * CRÉD.LIQ.COBRANÇA — sim, não, ou volta a "não informado" (null).
 */
export function definirCartao(c: CadastroDaEmpresa, campo: 'cartaoEmpresarial' | 'vendeNoCartao' | 'credLiquidacao', sim: boolean | null, por: string, agora: Date): CadastroDaEmpresa {
  if ((c[campo] ?? null) === sim) return c;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto[campo];
  const novo = sim == null ? resto : { ...resto, [campo]: sim };
  return registrar(novo, por, agora, campo === 'cartaoEmpresarial' ? 'Compras no cartão' : campo === 'vendeNoCartao' ? 'Possui maquininha' : 'Liquidação de cobrança (Creditor)', sim == null ? 'Não informado' : sim ? 'Sim' : 'Não');
}

// ─── contato (o e-mail e o WhatsApp do Mandei) ──────────────────────────────

/** O e-mail tem cara de e-mail. */
export function emailValido(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
}

/** O WhatsApp só com os números; com DDD são 10 ou 11 dígitos (com o 55 na frente, 12 ou 13). '' = inválido. */
export function whatsappLimpo(numero: string): string {
  const d = numero.replace(/\D/g, '');
  return d.length >= 10 && d.length <= 13 ? d : '';
}

function contatoDoDocumento(v: unknown): Pick<CadastroDaEmpresa, 'contato'> {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const email = texto(o.email);
  const whatsapp = texto(o.whatsapp);
  const outros = outrosEmailsLimpos(Array.isArray(o.outrosEmails) ? o.outrosEmails.map(texto) : []);
  return email || whatsapp || outros.length
    ? { contato: { ...(email ? { email } : {}), ...(whatsapp ? { whatsapp } : {}), ...(outros.length ? { outrosEmails: outros } : {}) } }
    : {};
}

/** Os outros e-mails da empresa (o gmail extra do DP Envios): minúsculas, sem repetir, só os válidos. */
export function outrosEmailsLimpos(lista: readonly string[]): string[] {
  return [...new Set(lista.map(e => e.trim().toLowerCase()).filter(e => e && emailValido(e)))];
}

/**
 * Grava o e-mail ou o WhatsApp da empresa (vazio = tira). O WhatsApp fica só com os números. Valor inválido não grava
 * (quem chama avisa).
 */
export function definirContato(c: CadastroDaEmpresa, campo: 'email' | 'whatsapp', valor: string, por: string, agora: Date): CadastroDaEmpresa {
  const v = campo === 'whatsapp' ? (valor.trim() ? whatsappLimpo(valor) : '') : valor.trim();
  if (valor.trim() && (campo === 'email' ? !emailValido(v) : !v)) return c;
  if ((c.contato?.[campo] || '') === v) return c;
  const contato = { ...(c.contato || {}) };
  if (v) contato[campo] = v; else delete contato[campo];
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.contato;
  const novo = contato.email || contato.whatsapp || contato.outrosEmails?.length ? { ...resto, contato } : resto;
  return registrar(novo, por, agora, campo === 'email' ? 'E-mail da empresa' : 'WhatsApp da empresa', v || 'Tirou');
}

/**
 * Grava os outros e-mails da empresa (a lista inteira; vazia tira). Válido = todos os e-mails confere; senão não grava
 * (quem chama avisa). Não mexe no e-mail principal.
 */
export function definirOutrosEmails(c: CadastroDaEmpresa, valores: readonly string[], por: string, agora: Date): CadastroDaEmpresa {
  const pedidos = valores.map(e => e.trim()).filter(Boolean);
  if (pedidos.some(e => !emailValido(e))) return c;
  const lista = outrosEmailsLimpos(pedidos);
  if (JSON.stringify(lista) === JSON.stringify(c.contato?.outrosEmails || [])) return c;
  const contato = { ...(c.contato || {}) };
  if (lista.length) contato.outrosEmails = lista; else delete contato.outrosEmails;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.contato;
  const novo = contato.email || contato.whatsapp || contato.outrosEmails?.length ? { ...resto, contato } : resto;
  return registrar(novo, por, agora, 'Outros e-mails da empresa', lista.join(', ') || 'Tirou');
}

/** O escritório emite nota de honorário para a empresa: sim, não, ou volta a "não informado" (null). */
/** Os bancos do relatório de liquidação, do documento (só os conhecidos, sem repetir). */
function relatoriosDoDocumento(v: unknown): Pick<CadastroDaEmpresa, 'relatoriosDeLiquidacao'> {
  if (!Array.isArray(v)) return {};
  return { relatoriosDeLiquidacao: BANCOS_DO_RELATORIO.map(b => b.id).filter(id => v.includes(id)) };
}

/** Marca ou desmarca um banco do relatório de liquidação (o Creditor). Registra no histórico. */
export function definirRelatorioDeLiquidacao(c: CadastroDaEmpresa, banco: BancoDoRelatorio, marcado: boolean, por: string, agora: Date): CadastroDaEmpresa {
  const atual = c.relatoriosDeLiquidacao || [];
  if (atual.includes(banco) === marcado) return c;
  const novos = BANCOS_DO_RELATORIO.map(b => b.id).filter(id => (id === banco ? marcado : atual.includes(id)));
  const nome = BANCOS_DO_RELATORIO.find(b => b.id === banco)?.nome || banco;
  return registrar({ ...c, relatoriosDeLiquidacao: novos }, por, agora, 'Relatório de liquidação (Creditor)', nome + (marcado ? ': sim' : ': não'));
}

/** As bandeiras da maquininha, do documento (só as conhecidas, na ordem da grade, sem repetir). */
function bandeirasDoDocumento(v: unknown): Pick<CadastroDaEmpresa, 'bandeirasDoCartao'> {
  if (!Array.isArray(v)) return {};
  return { bandeirasDoCartao: BANDEIRAS_DO_CARTAO.map(b => b.id).filter(id => v.includes(id)) };
}

/** Marca ou desmarca uma bandeira da maquininha (a etapa Vendas no cartão). Registra no histórico. */
export function definirBandeiraDoCartao(c: CadastroDaEmpresa, bandeira: BandeiraDoCartao, marcada: boolean, por: string, agora: Date): CadastroDaEmpresa {
  const atual = c.bandeirasDoCartao || [];
  if (atual.includes(bandeira) === marcada) return c;
  const novas = BANDEIRAS_DO_CARTAO.map(b => b.id).filter(id => (id === bandeira ? marcada : atual.includes(id)));
  const nome = BANDEIRAS_DO_CARTAO.find(b => b.id === bandeira)?.nome || bandeira;
  return registrar({ ...c, bandeirasDoCartao: novas }, por, agora, 'Bandeiras da maquininha', nome + (marcada ? ': sim' : ': não'));
}

/** A conta contábil de cada bandeira, do documento (só as bandeiras conhecidas, só código de conta). */
function contasDasBandeirasDoDocumento(v: unknown): Pick<CadastroDaEmpresa, 'contasDasBandeiras'> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const o = v as Record<string, unknown>;
  const contas: Partial<Record<BandeiraDoCartao, string>> = {};
  for (const b of BANDEIRAS_DO_CARTAO) { const c = contaDaBandeiraLimpa(o[b.id]); if (c) contas[b.id] = c; }
  return { contasDasBandeiras: contas };
}

/** O código da conta como a pessoa digitou, sem espaço; vazio se não parece conta (só dígitos, ponto, traço; até 30). */
export function contaDaBandeiraLimpa(v: unknown): string {
  const c = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
  return /^[0-9][0-9.-]{0,29}$/.test(c) ? c : '';
}

/**
 * As bandeiras da maquininha e a conta de cada uma, de uma vez (a etapa Vendas no cartão, na primeira vez; Vitor, 21/12/2026).
 * Só as bandeiras marcadas ficam com conta. Registra no histórico o que mudou.
 */
export function definirMaquininha(c: CadastroDaEmpresa, bandeiras: readonly BandeiraDoCartao[], contas: Partial<Record<BandeiraDoCartao, string>>, por: string, agora: Date): CadastroDaEmpresa {
  const novas = BANDEIRAS_DO_CARTAO.map(b => b.id).filter(id => bandeiras.includes(id));
  const novasContas: Partial<Record<BandeiraDoCartao, string>> = {};
  for (const b of novas) { const conta = contaDaBandeiraLimpa(contas[b]); if (conta) novasContas[b] = conta; }
  const antes = c.bandeirasDoCartao || [];
  const contasAntes = c.contasDasBandeiras || {};
  const igual = antes.length === novas.length && antes.every((b, i) => b === novas[i])
    && BANDEIRAS_DO_CARTAO.every(b => (contasAntes[b.id] || '') === (novasContas[b.id] || ''));
  if (igual) return c;
  const detalhe = novas.length
    ? novas.map(b => (BANDEIRAS_DO_CARTAO.find(x => x.id === b)?.nome || b) + (novasContas[b] ? ' (' + novasContas[b] + ')' : '')).join(', ')
    : 'nenhuma';
  return registrar({ ...c, bandeirasDoCartao: novas, contasDasBandeiras: novasContas }, por, agora, 'Bandeiras da maquininha', detalhe);
}

/** A conta de vendas de cada segmento, do documento (só os segmentos conhecidos, só código de conta). */
function contasDeVendasDoDocumento(v: unknown): Pick<CadastroDaEmpresa, 'contasDeVendas'> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const o = v as Record<string, unknown>;
  const contas: Partial<Record<SegmentoFiscal, string>> = {};
  for (const sg of SEGMENTOS_FISCAIS) { const c = contaDaBandeiraLimpa(o[sg.id]); if (c) contas[sg.id] = c; }
  return { contasDeVendas: contas };
}

/** Troca a conta de vendas de um segmento (a etapa Vendas no cartão e o Cadastro). Registra no histórico. */
export function definirContaDeVendas(c: CadastroDaEmpresa, segmento: SegmentoFiscal, conta: string, por: string, agora: Date): CadastroDaEmpresa {
  const nova = contaDaBandeiraLimpa(conta);
  const contas = { ...(c.contasDeVendas || {}) };
  if ((contas[segmento] || '') === nova) return c;
  if (nova) contas[segmento] = nova; else delete contas[segmento];
  const nome = SEGMENTOS_FISCAIS.find(s => s.id === segmento)?.rotulo || segmento;
  return registrar({ ...c, contasDeVendas: contas }, por, agora, 'Conta de vendas', nome + ': ' + (nova || 'sem conta'));
}

/** O que deixa de ser pedido deixa também de ser obrigatório. */
const semObrigar = (c: CadastroDaEmpresa, id: string, marcado: boolean): Pick<CadastroDaEmpresa, 'relacaoObrigatorios'> =>
  (!marcado && c.relacaoObrigatorios?.includes(id) ? { relacaoObrigatorios: c.relacaoObrigatorios.filter(x => x !== id) } : {});

/** Marca ou desmarca um item da relação de documentos da empresa. Registra no histórico. */
export function marcarNaRelacao(c: CadastroDaEmpresa, item: { id: string; rotulo: string }, marcado: boolean, por: string, agora: Date): CadastroDaEmpresa {
  const fora = c.relacaoDesmarcados || [];
  if (fora.includes(item.id) !== marcado) return c;
  const novos = marcado ? fora.filter(x => x !== item.id) : [...fora, item.id];
  return registrar({ ...c, relacaoDesmarcados: novos, ...semObrigar(c, item.id, marcado) }, por, agora, 'Relação de documentos', item.rotulo + ': ' + (marcado ? 'pede' : 'não pede'));
}

/** Marca ou desmarca um documento a mais (areaCliente.EXTRAS_DA_RELACAO), que por padrão a empresa não manda. Registra no histórico. */
export function marcarExtraNaRelacao(c: CadastroDaEmpresa, item: { id: string; rotulo: string }, marcado: boolean, por: string, agora: Date): CadastroDaEmpresa {
  const antes = c.relacaoExtras || [];
  if (antes.includes(item.id) === marcado) return c;
  const novos = marcado ? [...antes, item.id] : antes.filter(x => x !== item.id);
  return registrar({ ...c, relacaoExtras: novos, ...semObrigar(c, item.id, marcado) }, por, agora, 'Relação de documentos', item.rotulo + ': ' + (marcado ? 'pede' : 'não pede'));
}

/** Troca o nome de um documento na lista desta empresa ('' = volta ao nome de sempre). Registra no histórico. */
export function renomearNaRelacao(c: CadastroDaEmpresa, item: { id: string; rotulo: string }, nome: string, por: string, agora: Date): CadastroDaEmpresa {
  const antes = c.relacaoNomes || [], limpo = nome.trim();
  if ((antes.find(n => n.id === item.id)?.nome || '') === limpo) return c;
  const novos = [...antes.filter(n => n.id !== item.id), ...(limpo ? [{ id: item.id, nome: limpo }] : [])];
  return registrar({ ...c, relacaoNomes: novos }, por, agora, 'Relação de documentos', item.rotulo + ': ' + (limpo ? 'agora se chama ' + limpo : 'voltou ao nome de sempre'));
}

/** O cliente precisa mandar este antes do "Enviar para a contabilidade", ou volta a ser opcional. Registra no histórico. */
export function obrigarNaRelacao(c: CadastroDaEmpresa, item: { id: string; rotulo: string }, obrigatorio: boolean, por: string, agora: Date): CadastroDaEmpresa {
  const antes = c.relacaoObrigatorios || [];
  if (antes.includes(item.id) === obrigatorio) return c;
  return registrar({ ...c, relacaoObrigatorios: obrigatorio ? [...antes, item.id] : antes.filter(x => x !== item.id) }, por, agora, 'Relação de documentos', item.rotulo + ': ' + (obrigatorio ? 'obrigatório' : 'opcional'));
}

/** O que a configuração em bloco muda numa empresa; o campo que não vem fica como está. */
export interface RelacaoEmBloco { ligada?: boolean; desmarcados?: string[]; extras?: string[]; obrigatorios?: string[] }
/** A mesma configuração em várias empresas (30/12/2026: "configuracao em bloco"): uma linha só no histórico de cada uma. */
export function mudarRelacaoEmBloco(c: CadastroDaEmpresa, m: RelacaoEmBloco, por: string, agora: Date, detalhe: string): CadastroDaEmpresa {
  const igual = (a: readonly string[] | undefined, b: readonly string[] | undefined) => !b || [...(a || [])].sort().join('\n') === [...b].sort().join('\n');
  const liga = m.ligada !== undefined && m.ligada !== relacaoLigada(c);
  if (!liga && igual(c.relacaoDesmarcados, m.desmarcados) && igual(c.relacaoExtras, m.extras) && igual(c.relacaoObrigatorios, m.obrigatorios)) return c;
  return registrar({ ...c, ...(liga ? { relacaoNaArea: m.ligada } : {}), ...(m.desmarcados ? { relacaoDesmarcados: m.desmarcados } : {}), ...(m.extras ? { relacaoExtras: m.extras } : {}), ...(m.obrigatorios ? { relacaoObrigatorios: m.obrigatorios } : {}) }, por, agora, 'Relação de documentos', detalhe);
}

/** Os campos do cadastro que a configuração em bloco muda. */
export type RelacaoGravada = Pick<CadastroDaEmpresa, 'relacaoNaArea' | 'relacaoDesmarcados' | 'relacaoExtras' | 'relacaoObrigatorios'>;
/** O Desfazer do bloco sobre o cadastro como ele está agora: tira o que o bloco pôs e devolve o que ele tirou; o resto fica. */
export function inversoDoBloco(atual: RelacaoGravada, antes: RelacaoGravada, depois: RelacaoGravada): RelacaoEmBloco {
  const voltar = (agora: readonly string[] = [], a: readonly string[] = [], d: readonly string[] = []) => {
    const ficam = agora.filter(x => a.includes(x) || !d.includes(x));
    return [...ficam, ...a.filter(x => !d.includes(x) && !ficam.includes(x))];
  };
  return {
    ...(relacaoLigada(antes) === relacaoLigada(depois) ? {} : { ligada: relacaoLigada(antes) }),
    desmarcados: voltar(atual.relacaoDesmarcados, antes.relacaoDesmarcados, depois.relacaoDesmarcados),
    extras: voltar(atual.relacaoExtras, antes.relacaoExtras, depois.relacaoExtras),
    obrigatorios: voltar(atual.relacaoObrigatorios, antes.relacaoObrigatorios, depois.relacaoObrigatorios),
  };
}

/** O visto da equipe num item da relação, no mês (29/12/2026: "checar esses itens no nads"). */
export function conferirNaRelacao(c: CadastroDaEmpresa, competencia: string, item: { id: string; rotulo: string }, conferido: boolean, por: string, agora: Date): CadastroDaEmpresa {
  const chave = competencia + ':' + item.id;
  const antes = c.relacaoConferidos || [];
  if (antes.includes(chave) === conferido) return c;
  const depois = conferido ? [...antes, chave] : antes.filter(x => x !== chave);
  return registrar({ ...c, relacaoConferidos: depois }, por, agora, 'Relação de documentos', competencia.slice(5, 7) + '/' + competencia.slice(0, 4) + ' ' + item.rotulo + ': ' + (conferido ? 'conferido' : 'visto tirado'));
}

/** O checklist do mês vale para todas as empresas (30/12/2026); só o false, gravado pelo escritório, desliga. */
export const relacaoLigada = (c: Pick<CadastroDaEmpresa, 'relacaoNaArea'> | null | undefined): boolean => c?.relacaoNaArea !== false;

/**
 * Liga ou desliga o checklist do mês na Área do Cliente da empresa (29/12/2026). Ao ligar de novo, os bancos que a tela mostra ficam
 * gravados no cadastro (quem ainda não tinha a lista salva usava a do Entregas): é deles que saem os itens "Extrato" e
 * "Comprovantes" de cada banco, e o cliente e a equipe precisam ver a mesma lista. Registra no histórico.
 */
export function ligarRelacaoNaArea(c: CadastroDaEmpresa, ligada: boolean, bancosDaTela: readonly ContaBancaria[], por: string, agora: Date): CadastroDaEmpresa {
  if (relacaoLigada(c) === ligada) return c;
  const novo: CadastroDaEmpresa = ligada ? { ...c, relacaoNaArea: true, bancos: c.bancos ?? [...bancosDaTela] } : { ...c, relacaoNaArea: false };
  return registrar(novo, por, agora, 'Relação de documentos', 'Checklist na Área do Cliente: ' + (ligada ? 'ligado' : 'desligado'));
}

/** A conta de taxas e a do caixa do cartão, do documento (só código de conta). */
function contasDoCartaoDoDocumento(v: unknown): Pick<CadastroDaEmpresa, 'contasDoCartao'> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const o = v as Record<string, unknown>;
  const taxas = contaDaBandeiraLimpa(o.taxas);
  const caixa = contaDaBandeiraLimpa(o.caixa);
  return { contasDoCartao: { ...(taxas ? { taxas } : {}), ...(caixa ? { caixa } : {}) } };
}

/** Troca a conta de taxas e a do caixa do cartão (a etapa Vendas no cartão, na primeira vez). Registra no histórico o que mudou. */
export function definirContasDoCartao(c: CadastroDaEmpresa, contas: ContasDoCartao, por: string, agora: Date): CadastroDaEmpresa {
  const taxas = contaDaBandeiraLimpa(contas.taxas);
  const caixa = contaDaBandeiraLimpa(contas.caixa);
  const antes = c.contasDoCartao || {};
  if ((antes.taxas || '') === taxas && (antes.caixa || '') === caixa) return c;
  const novas: ContasDoCartao = { ...(taxas ? { taxas } : {}), ...(caixa ? { caixa } : {}) };
  return registrar({ ...c, contasDoCartao: novas }, por, agora, 'Contas do cartão',
    'Taxas: ' + (taxas || 'sem conta') + ' · Caixa: ' + (caixa || 'sem conta'));
}

/** Troca a conta contábil de uma bandeira (o Cadastro da empresa). Registra no histórico. */
export function definirContaDaBandeira(c: CadastroDaEmpresa, bandeira: BandeiraDoCartao, conta: string, por: string, agora: Date): CadastroDaEmpresa {
  const nova = contaDaBandeiraLimpa(conta);
  const contas = { ...(c.contasDasBandeiras || {}) };
  if ((contas[bandeira] || '') === nova) return c;
  if (nova) contas[bandeira] = nova; else delete contas[bandeira];
  const nome = BANDEIRAS_DO_CARTAO.find(b => b.id === bandeira)?.nome || bandeira;
  return registrar({ ...c, contasDasBandeiras: contas }, por, agora, 'Conta da bandeira', nome + ': ' + (nova || 'sem conta'));
}

/** A escolha do lembrete gravada no banco, conferida; a torta fica de fora (= como o escritório). */
function lembreteDoDocumento(x: unknown): { lembreteVencimento?: LembreteDaEmpresa } {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  if (o.modo !== 'sim' && o.modo !== 'nao') return {};
  const d = Number(o.diasAntes);
  return { lembreteVencimento: { modo: o.modo, ...(Number.isInteger(d) && d >= 0 && d <= 10 ? { diasAntes: d } : {}) } };
}

/**
 * Guarda a escolha do lembrete de vencimento da empresa (17/11/2026, o dono: "quero que a parte de vencimento tenha como escolher por cliente"). null = como o
 * escritório. Registra no histórico.
 */
export function definirLembreteDeVencimento(c: CadastroDaEmpresa, escolha: LembreteDaEmpresa | null, por: string, agora: Date): CadastroDaEmpresa {
  const limpa = escolha ? lembreteDoDocumento(escolha).lembreteVencimento ?? null : null;
  if (JSON.stringify(c.lembreteVencimento ?? null) === JSON.stringify(limpa)) return c;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.lembreteVencimento;
  const novo = limpa ? { ...resto, lembreteVencimento: limpa } : resto;
  const texto = !limpa ? 'Como o escritório' : (limpa.modo === 'sim' ? 'Enviar' : 'Não enviar') + (limpa.modo === 'sim' && limpa.diasAntes != null ? ', ' + limpa.diasAntes + ' dia(s) antes' : '');
  return registrar(novo, por, agora, 'Lembrete de vencimento', texto);
}

export function definirNotaDeHonorario(c: CadastroDaEmpresa, sim: boolean | null, por: string, agora: Date): CadastroDaEmpresa {
  if ((c.emiteNotaHonorario ?? null) === sim) return c;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.emiteNotaHonorario;
  const novo = sim == null ? resto : { ...resto, emiteNotaHonorario: sim };
  return registrar(novo, por, agora, 'Nota de honorário', sim == null ? 'Não informado' : sim ? 'Sim' : 'Não');
}

/** Os planos padrão do SCI que o cadastro aceita. */
export const PLANOS_DO_SCI: readonly PlanoDoSci[] = ['90113', '90011'];
/** Qualquer plano do SCI pelo número (os que vêm no nads e os adicionados em Integração SCI, 26/11/2026). */
const planoSciValido = (v: unknown): v is PlanoDoSci => typeof v === 'string' && /^\d{3,8}$/.test(v);

/**
 * Liga ou desliga "está no SCI", já com o plano de contas, se vier (desligado sai do documento com o plano). Registra no
 * histórico.
 */
export function definirNoSci(c: CadastroDaEmpresa, sim: boolean, por: string, agora: Date, plano?: PlanoDoSci): CadastroDaEmpresa {
  if (!sim) {
    if (!c.noSci) return c;
    const resto: CadastroDaEmpresa = { ...c };
    delete resto.noSci;
    delete resto.planoSci;
    delete resto.sciDesde;
    return registrar(resto, por, agora, 'Está no SCI', 'Não');
  }
  const p = plano && planoSciValido(plano) ? plano : c.planoSci;
  if (c.noSci && c.planoSci === p) return c;
  return registrar({ ...c, noSci: true, ...(p ? { planoSci: p } : {}) }, por, agora, 'Está no SCI', p ? 'Sim, plano ' + p : 'Sim');
}

/** Os tamanhos dos dados digitados à mão. */
export const MAX_DADO_MANUAL: Readonly<Record<keyof DadosManuaisDaEmpresa, number>> = { fantasia: 150, inscricaoEstadual: 30, endereco: 300 };
const ROTULO_DO_DADO_MANUAL: Readonly<Record<keyof DadosManuaisDaEmpresa, string>> = { fantasia: 'Nome fantasia', inscricaoEstadual: 'Inscrição estadual', endereco: 'Endereço' };

function manualDoDocumento(v: unknown): Pick<CadastroDaEmpresa, 'manual'> {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  const m: DadosManuaisDaEmpresa = {};
  for (const k of Object.keys(MAX_DADO_MANUAL) as (keyof DadosManuaisDaEmpresa)[]) {
    const t = typeof o[k] === 'string' ? (o[k] as string).trim().slice(0, MAX_DADO_MANUAL[k]) : '';
    if (t) m[k] = t;
  }
  return Object.keys(m).length ? { manual: m } : {};
}

/**
 * Os dados da empresa digitados à mão (26/11/2026: "queria cadastrar a empresa manualmente tbm"): o nome fantasia, a inscrição
 * estadual e o endereço; o vazio tira (volta o da Receita ou do Entregas). Só o que mudou vai para o histórico.
 */
export function definirDadosManuais(c: CadastroDaEmpresa, mudar: Partial<DadosManuaisDaEmpresa>, por: string, agora: Date): CadastroDaEmpresa {
  const atual = c.manual || {};
  const novo: DadosManuaisDaEmpresa = { ...atual };
  const mudou: string[] = [];
  for (const k of Object.keys(mudar) as (keyof DadosManuaisDaEmpresa)[]) {
    if (!(k in MAX_DADO_MANUAL)) continue;
    const t = String(mudar[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_DADO_MANUAL[k]);
    if ((atual[k] || '') === t) continue;
    if (t) novo[k] = t; else delete novo[k];
    mudou.push(ROTULO_DO_DADO_MANUAL[k] + ': ' + (t || 'como na Receita'));
  }
  if (!mudou.length) return c;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.manual;
  return registrar(Object.keys(novo).length ? { ...resto, manual: novo } : resto, por, agora, 'Dados da empresa', mudou.join(' · '));
}

/**
 * A competência (AAAA-MM) em que a empresa entrou no SCI (26/11/2026: "a partir de tal competencia entra na sci"); vazio tira.
 * Só para a empresa que está no SCI. Registra no histórico.
 */
export function definirSciDesde(c: CadastroDaEmpresa, competencia: string, por: string, agora: Date): CadastroDaEmpresa {
  if (!c.noSci) return c;
  const v = String(competencia ?? '').trim();
  if (v && !COMPETENCIA.test(v)) return c;
  if ((c.sciDesde || '') === v) return c;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.sciDesde;
  return registrar(v ? { ...resto, sciDesde: v } : resto, por, agora, 'Está no SCI', v ? 'Desde ' + v.slice(5, 7) + '/' + v.slice(0, 4) : 'Sem a competência de entrada');
}

/** Guarda a conta do crédito e/ou o dia útil do pagamento do pró-labore (o vazio tira). Registra no histórico. */
export function definirPagamentoDoProLabore(c: CadastroDaEmpresa, mudar: { contaCredito?: string; diaUtil?: number }, por: string, agora: Date): CadastroDaEmpresa {
  const atual = c.proLabore || {};
  const novo: { contaCredito?: string; diaUtil?: number } = { ...atual };
  if (mudar.contaCredito !== undefined) {
    const cod = mudar.contaCredito.replace(/\D/g, '');
    if (cod) novo.contaCredito = cod; else delete novo.contaCredito;
  }
  if (mudar.diaUtil !== undefined) novo.diaUtil = Math.min(5, Math.max(1, Math.round(mudar.diaUtil) || 5));
  if (novo.contaCredito === atual.contaCredito && novo.diaUtil === atual.diaUtil) return c;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.proLabore;
  const com = Object.keys(novo).length ? { ...resto, proLabore: novo } : resto;
  const detalhe = [novo.contaCredito ? 'crédito ' + novo.contaCredito : 'sem a conta do crédito', (novo.diaUtil || 5) + 'º dia útil'].join(' · ');
  return registrar(com, por, agora, 'Pagamento do pró-labore', detalhe);
}

/** Os regimes da empresa (os da lista do escritório). */
export const REGIMES = ['Simples', 'MEI', 'Presumido', 'Real', 'Isentas', 'Física', 'Domésticas'] as const;
export type Regime = (typeof REGIMES)[number];

/** O regime que vale: o do cadastro, o da empresa cadastrada pelo nads ou nenhum (então vale o da lista). */
export function regimeDoCadastro(c: Pick<CadastroDaEmpresa, 'regime' | 'nova'>): string {
  return c.regime || c.nova?.regime || '';
}

/**
 * Escolhe o regime (null = volta para o da lista do escritório). Registra no histórico. Com as trocas datadas (ficha
 * E10), escolher um regime vale a partir deste mês (os meses passados não mudam); voltar para o da lista tira as datas.
 */
export function definirRegime(c: CadastroDaEmpresa, regime: Regime | null, por: string, agora: Date): CadastroDaEmpresa {
  if (regime != null && c.regimes?.length) return mudarRegime(c, regime, competenciaDoMes(agora), c.regime || '', por, agora);
  if ((c.regime ?? null) === regime && !c.regimes) return c;
  const resto: CadastroDaEmpresa = { ...c };
  delete resto.regime;
  delete resto.regimes;
  const novo = regime == null ? resto : { ...resto, regime };
  return registrar(novo, por, agora, 'Regime', (c.regime || 'Da lista') + ' → ' + (regime || 'Da lista'));
}

// ─── o regime com data de início (plano do Acessórias, ficha E10) ───────────────────────────────────────────────────

const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;

/** A competência ('aaaa-mm') de uma data, no horário local. */
export function competenciaDoMes(d: Date): string {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

/** 'aaaa-mm' → 'mm/aaaa' ('' = desde o início). */
export function competenciaLegivel(competencia: string): string {
  return competencia ? competencia.slice(5, 7) + '/' + competencia.slice(0, 4) : 'desde o início';
}

function regimesDoDocumento(v: unknown): { regimes?: RegimeDesde[] } {
  if (!Array.isArray(v)) return {};
  const l = (v as Record<string, unknown>[])
    .map(x => ({ regime: texto(x?.regime), desde: texto(x?.desde) }))
    .filter(x => REGIMES.includes(x.regime as Regime) && (x.desde === '' || COMPETENCIA.test(x.desde)))
    .sort((a, b) => a.desde.localeCompare(b.desde));
  return l.length ? { regimes: l } : {};
}

/**
 * O regime da empresa numa competência: o da última troca até ela; antes de todas as trocas (ou sem trocas), o do
 * cadastro. '' = o cadastro não diz (vale o da lista do escritório).
 */
export function regimeNaCompetencia(c: Pick<CadastroDaEmpresa, 'regime' | 'regimes' | 'nova'>, competencia: string): string {
  let r = '';
  for (const x of c.regimes || []) if (x.desde <= competencia) r = x.regime;
  return r || regimeDoCadastro(c);
}

/**
 * Troca o regime a partir de uma competência (os meses antes dela seguem no regime anterior). anterior: o regime que
 * valia até agora (o do cadastro, do Entregas ou da lista do escritório), guardado como "desde o início" na primeira
 * troca, para os meses passados não mudarem. Quando a troca já vale (mês atual ou anterior), `regime` passa a ser o novo.
 */
export function mudarRegime(c: CadastroDaEmpresa, regime: Regime, desde: string, anterior: string, por: string, agora: Date): CadastroDaEmpresa {
  if (!COMPETENCIA.test(desde)) throw new Error('A competência "' + desde + '" está fora do formato aaaa-mm.');
  const base: RegimeDesde[] = c.regimes?.length ? c.regimes.filter(x => x.desde !== desde)
    : anterior && anterior !== regime && REGIMES.includes(anterior as Regime) ? [{ regime: anterior, desde: '' }] : [];
  const lista = juntarRegimes([...base, { regime, desde }]);
  const hoje = regimeNaCompetencia({ regimes: lista }, competenciaDoMes(agora));
  const novo: CadastroDaEmpresa = { ...c, regimes: lista, ...(hoje ? { regime: hoje } : {}) };
  if (JSON.stringify(c.regimes || []) === JSON.stringify(lista) && c.regime === novo.regime) return c;
  return registrar(novo, por, agora, 'Regime', (anterior || 'Da lista') + ' → ' + regime + ', a partir de ' + competenciaLegivel(desde));
}

/** Desfaz uma troca de regime (pela competência). Sobrando uma só, a lista some (vale `regime`). */
export function tirarMudancaDeRegime(c: CadastroDaEmpresa, desde: string, por: string, agora: Date): CadastroDaEmpresa {
  const saiu = c.regimes?.find(x => x.desde === desde);
  if (!saiu || !c.regimes) return c;
  const lista = juntarRegimes(c.regimes.filter(x => x !== saiu));
  const hoje = regimeNaCompetencia({ regimes: lista }, competenciaDoMes(agora));
  const novo: CadastroDaEmpresa = { ...c, ...(hoje ? { regime: hoje } : {}) };
  if (lista.length > 1) novo.regimes = lista; else delete novo.regimes;
  return registrar(novo, por, agora, 'Regime', 'Desfeita a troca para ' + saiu.regime + ' de ' + competenciaLegivel(desde));
}

/** Em ordem, sem duas seguidas do mesmo regime (a segunda não muda nada). */
function juntarRegimes(l: readonly RegimeDesde[]): RegimeDesde[] {
  const ordem = [...l].sort((a, b) => a.desde.localeCompare(b.desde));
  return ordem.filter((x, i) => i === 0 || ordem[i - 1].regime !== x.regime);
}

// ─── as etapas de cada empresa (plano do Acessórias, ficha E08) ─────────────────────────────────────────────────────

export const SETORES_DO_AJUSTE: readonly SetorDoAjuste[] = ['fiscal', 'contabil'];
const NOME_DO_SETOR: Record<SetorDoAjuste, string> = { fiscal: 'Fiscal', contabil: 'Contábil' };

function ajusteDoDocumento(v: unknown): AjusteDaEtapa | null {
  if (!v || typeof v !== 'object') return null;
  const x = v as Record<string, unknown>;
  const a: AjusteDaEtapa = {};
  if (typeof x.ligada === 'boolean') a.ligada = x.ligada;
  if (typeof x.dia === 'number' && Number.isInteger(x.dia) && x.dia >= 1 && x.dia <= 31) a.dia = x.dia;
  if (a.ligada === undefined && a.dia === undefined) return null;
  if (COMPETENCIA.test(texto(x.desde))) a.desde = texto(x.desde);
  return a;
}

function ajustesDoDocumento(v: unknown): { etapas?: AjustesDasEtapas } {
  if (!v || typeof v !== 'object') return {};
  const etapas: AjustesDasEtapas = {};
  for (const setor of SETORES_DO_AJUSTE) {
    const dentro = (v as Record<string, unknown>)[setor];
    if (!dentro || typeof dentro !== 'object') continue;
    const m: Record<string, AjusteDaEtapa> = {};
    for (const [etapa, a] of Object.entries(dentro as Record<string, unknown>)) {
      const ok = ajusteDoDocumento(a);
      if (ok && etapa) m[etapa] = ok;
    }
    if (Object.keys(m).length) etapas[setor] = m;
  }
  return Object.keys(etapas).length ? { etapas } : {};
}

/** O ajuste de uma etapa que vale na competência (o `desde` ainda não chegou = não vale); null = vale a rotina. */
export function ajusteQueVale(etapas: AjustesDasEtapas | undefined, setor: string, etapa: string, competencia: string): AjusteDaEtapa | null {
  const a = etapas?.[setor as SetorDoAjuste]?.[etapa];
  if (!a || (a.desde && competencia < a.desde)) return null;
  return a;
}

/** "não tem, desde 11/2026" / "tem · prazo dia 15" / "como a rotina". */
export function ajusteLegivel(a: AjusteDaEtapa | null | undefined): string {
  if (!a) return 'como a rotina';
  const partes = [a.ligada === true ? 'tem' : a.ligada === false ? 'não tem' : '', a.dia ? 'prazo dia ' + a.dia : ''].filter(Boolean);
  return partes.join(' · ') + (a.desde ? ', desde ' + competenciaLegivel(a.desde) : '');
}

/**
 * Ajusta uma etapa nesta empresa (null ou sem `ligada` e sem `dia` = volta para a rotina). nome: o nome da etapa, para o
 * histórico ("Fiscal › ISS: não tem, desde 11/2026"). A tela só oferece as etapas da rotina do setor.
 */
export function ajustarEtapa(c: CadastroDaEmpresa, setor: SetorDoAjuste, etapa: string, ajuste: AjusteDaEtapa | null, nome: string, por: string, agora: Date): CadastroDaEmpresa {
  if (!SETORES_DO_AJUSTE.includes(setor)) throw new Error('O setor "' + setor + '" não tem ajuste de etapa.');
  if (!etapa) throw new Error('Falta a etapa.');
  if (ajuste?.dia !== undefined && (!Number.isInteger(ajuste.dia) || ajuste.dia < 1 || ajuste.dia > 31)) throw new Error('O dia do prazo vai de 1 a 31.');
  if (ajuste?.desde && !COMPETENCIA.test(ajuste.desde)) throw new Error('A competência "' + ajuste.desde + '" está fora do formato aaaa-mm.');
  const limpo: AjusteDaEtapa | null = ajuste && (ajuste.ligada !== undefined || ajuste.dia !== undefined)
    ? { ...(ajuste.ligada !== undefined ? { ligada: ajuste.ligada } : {}), ...(ajuste.dia !== undefined ? { dia: ajuste.dia } : {}), ...(ajuste.desde ? { desde: ajuste.desde } : {}) }
    : null;
  const antes = c.etapas?.[setor]?.[etapa] || null;
  if (JSON.stringify(antes) === JSON.stringify(limpo)) return c;
  const doSetor = { ...(c.etapas?.[setor] || {}) };
  if (limpo) doSetor[etapa] = limpo; else delete doSetor[etapa];
  const etapas: AjustesDasEtapas = { ...(c.etapas || {}), [setor]: doSetor };
  if (!Object.keys(doSetor).length) delete etapas[setor];
  const novo: CadastroDaEmpresa = { ...c, etapas };
  if (!Object.keys(etapas).length) delete novo.etapas;
  return registrar(novo, por, agora, 'Obrigação', NOME_DO_SETOR[setor] + ' › ' + (nome || etapa) + ': ' + ajusteLegivel(limpo));
}

/**
 * Troca as contas padrão de uma vez (quem grava é outro aplicativo, como o Creditor ao confirmar as contas).
 * Nada mudou = o mesmo cadastro (não grava à toa); mudou = registra quais campos.
 */
export function comContasPadrao(c: CadastroDaEmpresa, novas: ContasPadrao, por: string, agora: Date): CadastroDaEmpresa {
  const antes = c.contasPadrao ?? { contas: {}, nomes: {} };
  const mudaram = CAMPOS_CONTA_PADRAO.filter(k => !(k === 'cartao' && novas.contas.cartao === undefined) && (antes.contas[k] || '') !== (novas.contas[k] || ''));
  const nomesMudaram = CONTAS_PADRAO_DO_PLANO.some(k => !(k === 'cartao' && novas.contas.cartao === undefined) && (antes.nomes[k] || '') !== (novas.nomes[k] || ''));
  if (c.contasPadrao && !mudaram.length && !nomesMudaram) return c;
  const contas: ContasPadrao['contas'] = {};
  const nomes: ContasPadrao['nomes'] = {};
  for (const k of CAMPOS_CONTA_PADRAO) if (texto(novas.contas[k])) contas[k] = texto(novas.contas[k]);
  for (const k of CONTAS_PADRAO_DO_PLANO) if (texto(novas.nomes[k])) nomes[k] = texto(novas.nomes[k]);
  // a conta do cartão é do Cartões, não do Creditor: quem não mandou ela (undefined) não a apaga
  if (novas.contas.cartao === undefined && antes.contas.cartao) { contas.cartao = antes.contas.cartao; if (antes.nomes.cartao) nomes.cartao = antes.nomes.cartao; }
  // as contas do razão informadas nas etapas ficam (a tela Contas padrão não mexe nelas)
  for (const k of CAMPOS_CONTA_DO_RAZAO) { const v = texto(novas.contas[k] ?? antes.contas[k]); if (v) contas[k] = v; }
  const detalhe = mudaram.length ? mudaram.map(k => ROTULO_CONTA_PADRAO[k] + ': ' + (contas[k] || 'padrão do aplicativo')).join('; ') : 'nomes das contas conferidos';
  return registrar({ ...c, contasPadrao: { contas, nomes } }, por, agora, 'Mudou conta padrão', detalhe);
}

/**
 * A conta não está no plano, e o plano veio de um balancete: o balancete só lista as contas com saldo no mês, então ela
 * pode existir e só estar sem saldo (30/10/2026). Não trava nada; o aviso é leve.
 */
export function foraDoBalancete(codigo: string | undefined, plano: PlanoDeContas | null): boolean {
  return !!codigo && plano?.origem === 'balancete' && !contaNoPlano(plano, codigo);
}

/**
 * Aviso de uma conta usada no cadastro que não bate com o plano atual (null = tudo certo ou sem plano). Com o plano do
 * balancete, a conta que não está nele é só "sem saldo neste balancete" (foraDoBalancete): aviso leve, não erro.
 */
export function avisoDaConta(codigo: string | undefined, plano: PlanoDeContas | null, nomeAntes?: string): string | null {
  if (!codigo || !plano) return null;
  const c = contaNoPlano(plano, codigo);
  if (!c && plano.origem === 'balancete') return 'A conta ' + codigo + ' está sem saldo neste balancete (ele só lista as contas com saldo no mês): confira se é ela mesma.';
  if (!c) return 'A conta ' + codigo + ' não está no plano de contas.';
  if (c.sintetica) return 'A conta ' + codigo + ' é sintética (não recebe lançamento).';
  if (nomeAntes && nomeNorm(nomeAntes) !== nomeNorm(c.nome)) return 'Mudou de nome no plano: era "' + nomeAntes + '".';
  return null;
}

// ─── plano de contas ────────────────────────────────────────────────────────

export function contaNoPlano(plano: PlanoDeContas | null, codigo: string): ContaDoPlano | null {
  const v = texto(codigo);
  return (v && plano?.contas.find(c => c.codigo === v)) || null;
}

/** Contas do plano que batem com o texto: código ou classificação que começa com ele, ou o nome. */
export function buscarNoPlano(contas: readonly ContaDoPlano[], q: string, soAnaliticas = false): ContaDoPlano[] {
  const t = texto(q);
  const base = soAnaliticas ? contas.filter(c => !c.sintetica) : contas;
  if (!t) return [...base];
  const n = nomeNorm(t);
  const peso = (c: ContaDoPlano) => (c.codigo === t ? 0 : c.codigo.startsWith(t) ? 1 : c.classificacao?.startsWith(t) ? 2 : 3);
  return base
    .filter(c => c.codigo.startsWith(t) || !!c.classificacao?.startsWith(t) || (!!n && nomeNorm(c.nome).includes(n)))
    .sort((a, b) => peso(a) - peso(b) || a.ordem - b.ordem);
}

export interface ResumoDoPlano { total: number; analiticas: number; grupos: { grupo: string; qtd: number }[] }

export function resumoDoPlano(contas: readonly ContaDoPlano[]): ResumoDoPlano {
  const grupos = new Map<string, number>();
  for (const c of contas) if (c.grupo) grupos.set(c.grupo, (grupos.get(c.grupo) || 0) + 1);
  return { total: contas.length, analiticas: contas.filter(c => !c.sintetica).length, grupos: [...grupos].map(([grupo, qtd]) => ({ grupo, qtd })) };
}

/** O que muda ao trocar o plano: contas novas, que saem e que mudam de nome; e as usadas no cadastro que somem. */
export interface MudancaDoPlano { novas: number; saem: number; renomeadas: number; usadasQueSaem: string[] }

export function compararPlanos(antes: PlanoDeContas | null, depois: readonly ContaDoPlano[], c: CadastroDaEmpresa): MudancaDoPlano {
  const velhas = new Map((antes?.contas || []).map(x => [x.codigo, x.nome]));
  const novas = new Set(depois.map(x => x.codigo));
  const usadas = [
    ...(c.bancos || []).filter(b => b.contaContabil).map(b => ({ codigo: b.contaContabil as string, onde: descreverConta(b) })),
    ...CONTAS_PADRAO_DO_PLANO.filter(k => c.contasPadrao?.contas[k]).map(k => ({ codigo: c.contasPadrao?.contas[k] as string, onde: ROTULO_CONTA_PADRAO[k] })),
  ];
  return {
    novas: depois.filter(x => !velhas.has(x.codigo)).length,
    saem: [...velhas.keys()].filter(k => !novas.has(k)).length,
    renomeadas: depois.filter(x => velhas.has(x.codigo) && nomeNorm(velhas.get(x.codigo)) !== nomeNorm(x.nome)).length,
    usadasQueSaem: usadas.filter(u => !novas.has(u.codigo)).map(u => u.codigo + ' (' + u.onde + ')'),
  };
}
