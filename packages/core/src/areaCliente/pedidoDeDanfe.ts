// A DANFE pelo relatório do dia da Área do Cliente (12/11/2026: "quero poder clicar e ver a danfe da nota"). O cliente
// não tem login: o pedido vai pela caixa que ele já usa (areaClienteChamados), como um pedido de documento marcado
// (o título "DANFE" e o texto "danfe:<chave>"), sem regra nova no banco. O robô da Área do Cliente reconhece a marca e,
// em vez de abrir um chamado, confere que a chave é de uma empresa do link (o CNPJ do emitente dentro da chave), pega o
// XML da nota no Drive, desenha a DANFE (o mesmo desenho do nads) e grava o PDF em pedaços no espelho
// (documentos/danfe-<chave>), como os documentos do DP. Robô antigo: o pedido vira um chamado "DANFE" para a equipe.

import { ehChave, limparChave } from '../formatos/documento';

export const TITULO_DO_PEDIDO_DE_DANFE = 'DANFE';
const PREFIXO = 'danfe:';

/** A chave de acesso da NF-e (55) ou da NFC-e (65): 44 posições. */
export function chaveDeNota(chave: unknown): string {
  const c = limparChave(chave);
  return ehChave(c) && (c.slice(20, 22) === '55' || c.slice(20, 22) === '65') ? c : '';
}

/**
 * A nota de serviço (30/11/2026: "cade a opcao de ver danfe aqui no faturamento"): a NFS-e não tem a chave de 44 posições;
 * o pedido leva a empresa, o mês e o número ('NFSE-<código>-<AAAA-MM>-<número>'), e o robô acha o XML na pasta do mês e
 * desenha a DANFSe (só a NFS-e nacional; a da prefeitura no padrão antigo não tem o desenho).
 */
export function chaveDaNfse(codigo: number | null | undefined, competencia: string, numero: string): string {
  const n = String(numero ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return codigo != null && codigo > 0 && /^\d{4}-(0[1-9]|1[0-2])$/.test(competencia) && n && n.length <= 15 ? 'NFSE-' + codigo + '-' + competencia + '-' + n : '';
}

/** A empresa, o mês e o número de uma chave de NFS-e; null quando não é. */
export function nfseDaChave(chave: unknown): { codigo: number; competencia: string; numero: string } | null {
  const m = /^NFSE-(\d{1,6})-(\d{4}-(?:0[1-9]|1[0-2]))-(\d{1,15})$/.exec(String(chave ?? '').trim());
  return m ? { codigo: Number(m[1]), competencia: m[2], numero: m[3] } : null;
}

/** A chave que serve para pedir o desenho: a da NF-e/NFC-e (44 posições) ou a da NFS-e; '' quando não serve. */
export function chaveDoDocumentoFiscal(chave: unknown): string {
  return chaveDeNota(chave) || (nfseDaChave(chave) ? String(chave).trim() : '');
}

/** O pedido que o site manda (sem o token e a hora). */
export function pedidoDeDanfe(chave: string): { tipo: 'documento'; titulo: string; texto: string } | null {
  const c = chaveDoDocumentoFiscal(chave);
  return c ? { tipo: 'documento', titulo: TITULO_DO_PEDIDO_DE_DANFE, texto: PREFIXO + c } : null;
}

/** A chave do pedido de DANFE que chegou na caixa; '' quando é um chamado comum. */
export function chaveDoPedidoDeDanfe(p: { tipo?: unknown; titulo?: unknown; texto?: unknown } | null | undefined): string {
  if (!p || p.tipo !== 'documento' || p.titulo !== TITULO_DO_PEDIDO_DE_DANFE || typeof p.texto !== 'string') return '';
  const t = p.texto.trim();
  return t.startsWith(PREFIXO) ? chaveDoDocumentoFiscal(t.slice(PREFIXO.length)) : '';
}

/** O id do documento da DANFE no espelho (documentos/{id}; os pedaços em {id}~{n}). */
export const idDaDanfe = (chave: string) => 'danfe-' + chave;

/** O CNPJ do emitente (posições 7 a 20 da chave) e o mês da nota (AAMM, posições 3 a 6). */
export function partesDaChave(chave: string): { cnpj: string; competencia: string; modelo: string; numero: string } {
  return { cnpj: chave.slice(6, 20), competencia: '20' + chave.slice(2, 4) + '-' + chave.slice(4, 6), modelo: chave.slice(20, 22), numero: String(Number(chave.slice(25, 34))) };
}
