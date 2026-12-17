// O Lançatudo no banco: o que vem do documento é conferido campo a campo (um documento velho ou mexido à mão não quebra
// a tela), e o que vai é só JSON simples (sem undefined, que o Firestore recusa).
//   extrator/{slug}/lancatudo/config  → { regras, lembradas }
//   extrator/{slug}/lancatudo/{aaaa-mm} → { competencia, decisoes, exportacoes }
import type { ComprovanteDoLancatudo } from './comprovantes';
import type { ConfigDoLancatudo, ContaLembrada, DecisaoDaLinha, ExportacaoFeita, MesDoLancatudo, PartidaDaLinha, RegraDoLancatudo, SentidoDaRegra, TipoDaPartida, TipoDaRegra } from '../tipos';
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
  };
}

export function configDoDocumento(d: unknown): ConfigDoLancatudo {
  if (!ehObj(d)) return configVazia();
  const regras = Array.isArray(d.regras) ? d.regras.map(regraDoDocumento).filter((r): r is RegraDoLancatudo => !!r) : [];
  const lembradas: Record<string, ContaLembrada> = {};
  if (ehObj(d.lembradas)) {
    for (const [k, v] of Object.entries(d.lembradas)) {
      if (ehObj(v) && txt(v.conta)) lembradas[k] = { conta: txt(v.conta), exemplo: txt(v.exemplo), em: txt(v.em), por: txt(v.por) };
    }
  }
  const contasDosBancos: Record<string, string> = {};
  if (ehObj(d.contasDosBancos)) for (const [k, v] of Object.entries(d.contasDosBancos)) if (txt(v)) contasDosBancos[k] = txt(v);
  return Object.keys(contasDosBancos).length ? { regras, lembradas, contasDosBancos } : { regras, lembradas };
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
  })) : [];
  const comprovantes: Record<string, ComprovanteDoLancatudo[]> = {};
  if (ehObj(d.comprovantes)) {
    for (const [banco, lista] of Object.entries(d.comprovantes)) {
      if (!Array.isArray(lista)) continue;
      const doBanco = lista.map(comprovanteDoDocumento).filter((c): c is ComprovanteDoLancatudo => !!c);
      if (doBanco.length) comprovantes[banco] = doBanco;
    }
  }
  return Object.keys(comprovantes).length ? { competencia, decisoes, exportacoes, comprovantes } : { competencia, decisoes, exportacoes };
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
  return c;
}

/** Só JSON (sem undefined). */
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export const documentoDaConfig = (c: ConfigDoLancatudo) => json({ regras: c.regras, lembradas: c.lembradas, contasDosBancos: c.contasDosBancos || {} });
export const documentoDoMes = (m: MesDoLancatudo) => json({ competencia: m.competencia, decisoes: m.decisoes, exportacoes: m.exportacoes, comprovantes: m.comprovantes || {} });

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
