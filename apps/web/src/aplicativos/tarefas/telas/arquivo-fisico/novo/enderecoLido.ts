// O que um QR do arquivo físico abre (23/12/2026: ler em sequência, sem recarregar a página). Do endereço só saem os
// parâmetros deste módulo: o site do QR não importa, porque nada navega até ele.
import { arquivoFisico as af } from '@nads/core';

export type EnderecoLido =
  | { tipo: 'envelope'; codigo: string }
  | { tipo: 'caixa'; id: string; envelope: string }
  | { tipo: 'lugar'; lugar: af.Lugar };

/** O QR lido ('https://…/tarefas/arquivo-fisico/caixas?envelope-lido=…'); null quando não é deste módulo. */
export function lerEnderecoDoArquivo(texto: string): EnderecoLido | null {
  let url: URL;
  try { url = new URL(texto.trim()); } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || !/^\/tarefas\/arquivo-fisico(\/|$)/.test(url.pathname)) return null;
  const p = url.searchParams;
  const envelope = p.get('envelope-lido');
  if (envelope) return af.lerCodigoDoEnvelope(envelope) ? { tipo: 'envelope', codigo: envelope } : null;
  const caixa = p.get('caixa');
  if (caixa) return { tipo: 'caixa', id: caixa, envelope: p.get('envelope') || '' };
  const lugar = af.lerLugar(p.get('local') || '');
  return lugar ? { tipo: 'lugar', lugar } : null;
}
