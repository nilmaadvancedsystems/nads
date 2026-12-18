// O Lançatudo no banco: o que vem do documento é conferido campo a campo (um documento velho ou mexido à mão não quebra
// a tela), e o que vai é só JSON simples (sem undefined, que o Firestore recusa).
//   extrator/{slug}/lancatudo/config  → { regras, lembradas }
//   extrator/{slug}/lancatudo/{aaaa-mm} → { competencia, decisoes, exportacoes }
import type { ComprovanteDoLancatudo } from './comprovantes';
import type { ConfigDoLancatudo, ContaLembrada, DecisaoDaLinha, ExportacaoFeita, LevadoDoMes, LimpezaDasRegras, MesDoLancatudo, NotaAssociada, ResumoDaLimpeza, TipoDaLimpeza, PartidaDaLinha, SaldoCertoDoMes, RegraDoLancatudo, SentidoDaRegra, TipoDaPartida, TipoDaRegra } from '../tipos';
import { configVazia, mesVazio } from './mudancas';
import { TIPOS_DE_PARTIDA } from './partidas';

const ehObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const txt = (x: unknown) => (typeof x === 'string' ? x : '');
const SENTIDOS: readonly SentidoDaRegra[] = ['entrada', 'saida', 'ambos'];
const TIPOS: readonly TipoDaRegra[] = ['historico', 'favorecido'];
const DESTINOS: readonly ExportacaoFeita['destino'][] = ['arquivo', 'alterdata', 'conferencia', 'sci', 'lancamentos'];

function regraDoDocumento(x: unknown): RegraDoLancatudo | null {
  if (!ehObj(x) || !txt(x.id) || !txt(x.expressao) || !txt(x.conta)) return null;
  return {
    id: txt(x.id), tipo: TIPOS.includes(x.tipo as TipoDaRegra) ? (x.tipo as TipoDaRegra) : 'historico', expressao: txt(x.expressao),
    sentido: SENTIDOS.includes(x.sentido as SentidoDaRegra) ? (x.sentido as SentidoDaRegra) : 'ambos', conta: txt(x.conta),
    comHistoricoDoExtrato: x.comHistoricoDoExtrato === true, criadaEm: txt(x.criadaEm), por: txt(x.por),
    ...(txt(x.descricao) ? { descricao: txt(x.descricao) } : {}),
    ...(txt(x.banco) ? { banco: txt(x.banco) } : {}),
    ...(txt(x.historico) ? { historico: txt(x.historico) } : {}),
    ...(txt(x.codHistorico) ? { codHistorico: txt(x.codHistorico) } : {}),
    // 18/12/2026: a alteração volta do banco (sumia ao recarregar; o Desfazer do juntar compara a regra de hoje com a gravada)
    ...(txt(x.alteradaEm) ? { alteradaEm: txt(x.alteradaEm), alteradaPor: txt(x.alteradaPor) } : {}),
  };
}

/** O resumo da última limpeza das regras (18/12/2026); sem o id e o quando, não vale. */
function resumoDaLimpezaDoDocumento(x: unknown): ResumoDaLimpeza | null {
  if (!ehObj(x) || !txt(x.id) || !txt(x.em)) return null;
  return { id: txt(x.id), em: txt(x.em), por: txt(x.por), texto: txt(x.texto), quantas: typeof x.quantas === 'number' && Number.isFinite(x.quantas) ? x.quantas : 0 };
}

const TIPOS_DE_LIMPEZA: readonly TipoDaLimpeza[] = ['repetidas', 'juntar', 'nao-se-repete', 'manual'];
const regrasDoDocumento = (x: unknown) => (Array.isArray(x) ? x.map(regraDoDocumento).filter((r): r is RegraDoLancatudo => !!r) : []);

/** As limpezas guardadas (extrator/{slug}/lancatudo/limpezas, 18/12/2026), a mais nova primeiro; o lote sem regra nenhuma sai. */
export function limpezasDoDocumento(d: unknown): LimpezaDasRegras[] {
  if (!ehObj(d) || !Array.isArray(d.lotes)) return [];
  const lotes: LimpezaDasRegras[] = [];
  for (const x of d.lotes) {
    if (!ehObj(x) || !txt(x.id) || !txt(x.em)) continue;
    const apagadas = regrasDoDocumento(x.apagadas);
    const alteradas = (Array.isArray(x.alteradas) ? x.alteradas : []).filter(ehObj)
      .map(a => ({ antes: regraDoDocumento(a.antes), depois: regraDoDocumento(a.depois) }))
      .filter((a): a is { antes: RegraDoLancatudo; depois: RegraDoLancatudo } => !!a.antes && !!a.depois && a.antes.id === a.depois.id);
    if (!apagadas.length && !alteradas.length) continue;
    lotes.push({
      id: txt(x.id), em: txt(x.em), por: txt(x.por), texto: txt(x.texto),
      tipo: TIPOS_DE_LIMPEZA.includes(x.tipo as TipoDaLimpeza) ? (x.tipo as TipoDaLimpeza) : 'manual',
      apagadas, ...(alteradas.length ? { alteradas } : {}),
    });
  }
  return lotes;
}

export function configDoDocumento(d: unknown): ConfigDoLancatudo {
  if (!ehObj(d)) return configVazia();
  const regras = Array.isArray(d.regras) ? d.regras.map(regraDoDocumento).filter((r): r is RegraDoLancatudo => !!r) : [];
  const lembradas: Record<string, ContaLembrada> = {};
  if (ehObj(d.lembradas)) {
    for (const [k, v] of Object.entries(d.lembradas)) {
      // 18/12/2026: o "Não oferecer de novo" volta do banco (sem ele, a oferta da regra reaparecia no próximo snapshot)
      if (ehObj(v) && txt(v.conta)) lembradas[k] = { conta: txt(v.conta), exemplo: txt(v.exemplo), em: txt(v.em), por: txt(v.por), ...(v.semRegra === true ? { semRegra: true } : {}) };
    }
  }
  const contasDosBancos: Record<string, string> = {};
  if (ehObj(d.contasDosBancos)) for (const [k, v] of Object.entries(d.contasDosBancos)) if (txt(v)) contasDosBancos[k] = txt(v);
  // PC-2 (17/12/2026): os códigos do plano do SCI, à parte dos do Alterdata
  const contasDosBancosSci: Record<string, string> = {};
  if (ehObj(d.contasDosBancosSci)) for (const [k, v] of Object.entries(d.contasDosBancosSci)) if (txt(v)) contasDosBancosSci[k] = txt(v);
  const c: ConfigDoLancatudo = { regras, lembradas };
  if (Object.keys(contasDosBancos).length) c.contasDosBancos = contasDosBancos;
  if (Object.keys(contasDosBancosSci).length) c.contasDosBancosSci = contasDosBancosSci;
  if (typeof d.folgaDaNota === 'number' && d.folgaDaNota >= 0 && d.folgaDaNota <= 50) c.folgaDaNota = d.folgaDaNota;
  const ultima = resumoDaLimpezaDoDocumento(d.ultimaLimpeza);
  if (ultima) c.ultimaLimpeza = ultima;
  return c;
}

/** Uma partida do documento: tipo conhecido, conta em texto e valor em número; o resto fica de fora. */
function partidaDoDocumento(x: unknown): PartidaDaLinha | null {
  if (!ehObj(x) || !TIPOS_DE_PARTIDA.includes(x.tipo as TipoDaPartida) || typeof x.conta !== 'string' || typeof x.valor !== 'number' || !Number.isFinite(x.valor)) return null;
  return { tipo: x.tipo as TipoDaPartida, conta: x.conta, valor: x.valor };
}

function decisaoDoDocumento(v: unknown): DecisaoDaLinha | null {
  if (!ehObj(v)) return null;
  const d: DecisaoDaLinha = { em: txt(v.em), por: txt(v.por) };
  if (typeof v.conta === 'string') d.conta = v.conta;
  if (txt(v.historico)) d.historico = txt(v.historico);
  if (typeof v.codHistorico === 'string') d.codHistorico = v.codHistorico;
  if (txt(v.documento)) d.documento = txt(v.documento);
  if (v.ignorar === true) d.ignorar = true;
  // 17/12/2026: as partidas voltam do banco; sem isto o mês relido exportava um lançamento só, do valor cheio do banco,
  // e a decisão que só tinha partidas sumia.
  const partidas = Array.isArray(v.partidas) ? v.partidas.map(partidaDoDocumento).filter((p): p is PartidaDaLinha => !!p) : [];
  if (partidas.length) d.partidas = partidas;
  return d.conta !== undefined || d.historico || d.codHistorico !== undefined || d.documento || d.ignorar || d.partidas ? d : null;
}

export function mesDoDocumento(d: unknown, competencia: string): MesDoLancatudo {
  if (!ehObj(d)) return mesVazio(competencia);
  const decisoes: MesDoLancatudo['decisoes'] = {};
  if (ehObj(d.decisoes)) {
    for (const [banco, linhas] of Object.entries(d.decisoes)) {
      if (!ehObj(linhas)) continue;
      const doBanco: Record<string, DecisaoDaLinha> = {};
      for (const [chave, v] of Object.entries(linhas)) { const x = decisaoDoDocumento(v); if (x) doBanco[chave] = x; }
      decisoes[banco] = doBanco;
    }
  }
  const exportacoes = Array.isArray(d.exportacoes) ? d.exportacoes.filter(ehObj).map((e): ExportacaoFeita => ({
    em: txt(e.em), por: txt(e.por), banco: txt(e.banco), quantidade: typeof e.quantidade === 'number' ? e.quantidade : 0,
    destino: DESTINOS.includes(e.destino as ExportacaoFeita['destino']) ? (e.destino as ExportacaoFeita['destino']) : 'arquivo',
    // as chaves das linhas que saíram (17/12/2026): sem lê-las, a próxima exportação mandava de novo o que já foi
    ...(Array.isArray(e.chaves) ? { chaves: e.chaves.filter((k): k is string => typeof k === 'string' && !!k) } : {}),
  })) : [];
  const comprovantes: Record<string, ComprovanteDoLancatudo[]> = {};
  if (ehObj(d.comprovantes)) {
    for (const [banco, lista] of Object.entries(d.comprovantes)) {
      if (!Array.isArray(lista)) continue;
      const doBanco = lista.map(comprovanteDoDocumento).filter((c): c is ComprovanteDoLancatudo => !!c);
      if (doBanco.length) comprovantes[banco] = doBanco;
    }
  }
  const notas: Record<string, Record<string, NotaAssociada>> = {};
  if (ehObj(d.notas)) {
    for (const [banco, linhas] of Object.entries(d.notas)) {
      if (!ehObj(linhas)) continue;
      const doBanco: Record<string, NotaAssociada> = {};
      for (const [chave, v] of Object.entries(linhas)) { const n = notaDoDocumento(v); if (n) doBanco[chave] = n; }
      if (Object.keys(doBanco).length) notas[banco] = doBanco;
    }
  }
  const m: MesDoLancatudo = { competencia, decisoes, exportacoes };
  if (Object.keys(comprovantes).length) m.comprovantes = comprovantes;
  if (Object.keys(notas).length) m.notas = notas;
  // 18/12/2026: o "Está certo" do saldo entre os meses, por conta bancária
  if (ehObj(d.saldosCertos)) {
    const certos: Record<string, SaldoCertoDoMes> = {};
    for (const [banco, v] of Object.entries(d.saldosCertos)) {
      if (ehObj(v) && typeof v.diferenca === 'number' && Number.isFinite(v.diferenca)) certos[banco] = { diferenca: v.diferenca, comeco: txt(v.comeco), em: txt(v.em), por: txt(v.por) };
    }
    if (Object.keys(certos).length) m.saldosCertos = certos;
  }
  // 18/12/2026: os comprovantes levados daqui para outro mês ou banco
  if (ehObj(d.levados)) {
    const levados: Record<string, LevadoDoMes[]> = {};
    for (const [banco, lista] of Object.entries(d.levados)) {
      if (!Array.isArray(lista)) continue;
      const doBanco = lista.map(levadoDoDocumento).filter((x): x is LevadoDoMes => !!x);
      if (doBanco.length) levados[banco] = doBanco;
    }
    if (Object.keys(levados).length) m.levados = levados;
  }
  return m;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/** A nota associada guardada (17/12/2026); sem a chave ou o número, não vale. */
function notaDoDocumento(v: unknown): NotaAssociada | null {
  if (!ehObj(v) || !txt(v.chave) || !txt(v.numero)) return null;
  const n: NotaAssociada = {
    chave: txt(v.chave), numero: txt(v.numero), modelo: txt(v.modelo), empresa: txt(v.empresa), cnpj: txt(v.cnpj), tipo: txt(v.tipo),
    parcela: num(v.parcela) || 1, parcelas: num(v.parcelas) || 1, valor: num(v.valor), vencimento: txt(v.vencimento), em: txt(v.em), por: txt(v.por),
  };
  if (Array.isArray(v.retencoes)) {
    const r = v.retencoes.filter(ehObj).map(x => ({ imposto: txt(x.imposto), valor: num(x.valor) })).filter(x => x.imposto && x.valor);
    if (r.length) n.retencoes = r;
  }
  return n;
}

const TIPOS_DE_COMPROVANTE: readonly ComprovanteDoLancatudo['tipo'][] = ['pix', 'transferencia', 'boleto', 'guia', 'outro'];
function comprovanteDoDocumento(v: unknown): ComprovanteDoLancatudo | null {
  if (!ehObj(v) || !txt(v.id) || !txt(v.nome)) return null;
  const c: ComprovanteDoLancatudo = {
    id: txt(v.id), nome: txt(v.nome), data: txt(v.data), valor: typeof v.valor === 'number' ? v.valor : 0, favorecido: txt(v.favorecido),
    documento: txt(v.documento), tipo: TIPOS_DE_COMPROVANTE.includes(v.tipo as ComprovanteDoLancatudo['tipo']) ? (v.tipo as ComprovanteDoLancatudo['tipo']) : 'outro', em: txt(v.em), por: txt(v.por),
  };
  if (txt(v.driveId)) c.driveId = txt(v.driveId);
  if (v.recebido === true) c.recebido = true;
  if (txt(v.linha)) c.linha = txt(v.linha);
  // as linhas recusadas (17/12/2026, tirar do lote)
  if (Array.isArray(v.recusadas)) { const r = v.recusadas.map(txt).filter(Boolean); if (r.length) c.recusadas = r; }
  // a página do PDF com vários comprovantes e os juros, a multa e o desconto lidos (16/12/2026): ficavam de fora ao ler do banco
  if (num(v.pagina)) c.pagina = num(v.pagina);
  // 17/12/2026: a parte (o comprovante da página que traz mais de um; 0 vale) e o identificador (os repetidos perdiam depois de recarregar)
  if (typeof v.parte === 'number' && Number.isFinite(v.parte) && v.parte >= 0) c.parte = v.parte;
  if (txt(v.identificador)) c.identificador = txt(v.identificador);
  for (const k of ['juros', 'multa', 'desconto'] as const) if (num(v[k])) c[k] = num(v[k]);
  // 18/12/2026: a conta de origem e a de destino; sem elas a tela nunca recusava o comprovante de outra conta
  if (txt(v.conta)) c.conta = txt(v.conta);
  if (txt(v.contaDestino)) c.contaDestino = txt(v.contaDestino);
  // 18/12/2026: de onde a pessoa o levou (sem isto o "devolver" sumia ao recarregar)
  const veio = v.veioDe;
  if (ehObj(veio) && /^\d{4}-\d{2}$/.test(txt(veio.competencia)) && txt(veio.banco)) c.veioDe = { competencia: txt(veio.competencia), banco: txt(veio.banco), em: txt(veio.em), por: txt(veio.por) };
  return c;
}

/** O comprovante levado para outro mês ou banco (18/12/2026): o comprovante inteiro mais para onde foi. */
function levadoDoDocumento(v: unknown): LevadoDoMes | null {
  const c = comprovanteDoDocumento(v);
  if (!c || !ehObj(v) || !ehObj(v.para) || !/^\d{4}-\d{2}$/.test(txt(v.para.competencia)) || !txt(v.para.banco)) return null;
  return { ...c, para: { competencia: txt(v.para.competencia), banco: txt(v.para.banco) }, jaEstava: v.jaEstava === true, levadoEm: txt(v.levadoEm), levadoPor: txt(v.levadoPor) };
}

/** Só JSON (sem undefined). */
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export const documentoDaConfig = (c: ConfigDoLancatudo) => json({ regras: c.regras, lembradas: c.lembradas, contasDosBancos: c.contasDosBancos || {}, ...(c.contasDosBancosSci && Object.keys(c.contasDosBancosSci).length ? { contasDosBancosSci: c.contasDosBancosSci } : {}), ...(c.folgaDaNota !== undefined ? { folgaDaNota: c.folgaDaNota } : {}), ...(c.ultimaLimpeza ? { ultimaLimpeza: c.ultimaLimpeza } : {}) });
/** O documento das limpezas das regras (18/12/2026): { lotes }, o mais novo primeiro. */
export const documentoDasLimpezas = (lotes: readonly LimpezaDasRegras[]) => json({ lotes });
export const documentoDoMes = (m: MesDoLancatudo) => json({ competencia: m.competencia, decisoes: m.decisoes, exportacoes: m.exportacoes, comprovantes: m.comprovantes || {}, notas: m.notas || {}, saldosCertos: m.saldosCertos || {}, levados: m.levados || {} });

/**
 * O id da chave da linha no documento: o Firestore não aceita "." nem "/" no nome de um campo de mapa sem escapar, e a
 * chave tem o histórico; o resumo FNV-1a (dois de 32 bits) é curto e sem símbolo.
 */
export function idDaChave(chave: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < chave.length; i++) {
    const c = chave.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822519);
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}
