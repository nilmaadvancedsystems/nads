// O "lido" do sino da Área do Cliente que não volta a cada visita (plano do Acessórias, 17/11/2026, ficha
// aviso-de-resposta, parte A; frase do dono: "Seguir para a 2" / "pode ir fazendo"). Antes o "Marcar como lidas" valia só
// na página: recarregou, voltava tudo. Agora os avisos lidos ficam guardados neste aparelho (localStorage), por empresa
// (o token do link), como o tutorial (tutorialVisto.ts). Sem acesso ao armazenamento (janela anônima, bloqueio), a tela
// funciona igual, só não lembra.
// O aviso de resposta já leva o número de mensagens no id ('c-<chamado>-<n>'): uma resposta nova do escritório no mesmo
// pedido muda o id e o aviso aparece de novo. Não é chat (R4): o aviso só aponta para a solicitação.
import type { areaCliente as ac } from '@nads/core';

const CHAVE = 'nads-area-cliente|sino';
/** quantos avisos lidos por empresa e quantas empresas guardar */
export const MAXIMO_DE_LIDAS = 200;
export const MAXIMO_DE_EMPRESAS = 30;

type Guardado = [token: string, lidas: string[]][];

function ler(): Guardado {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(CHAVE) || '[]');
    if (!Array.isArray(x)) return [];
    return x.filter((p): p is [string, string[]] => Array.isArray(p) && typeof p[0] === 'string' && Array.isArray(p[1]))
      .map(([t, ids]) => [t, ids.filter((i): i is string => typeof i === 'string')]);
  } catch {
    return [];
  }
}

/** Os avisos que esta empresa já leu neste aparelho. */
export function lidasDoSino(token: string): Set<string> {
  return new Set(ler().find(([t]) => t === token)?.[1] ?? []);
}

/** Guarda os lidos desta empresa (os mais novos primeiro; no máximo 200 por empresa e as 30 últimas empresas). */
export function guardarLidas(token: string, ids: readonly string[]): void {
  try {
    const unicos = [...new Set(ids)].slice(-MAXIMO_DE_LIDAS);
    const outras = ler().filter(([t]) => t !== token);
    localStorage.setItem(CHAVE, JSON.stringify([[token, unicos], ...outras].slice(0, MAXIMO_DE_EMPRESAS)));
  } catch { /* sem armazenamento: não lembra */ }
}

/**
 * Os avisos que pedem uma ação do cliente (confirmar a entrega, o que falta mandar, o documento recusado, o pedido do
 * escritório) continuam em destaque até a ação ser concluída; abrir ou "Marcar como lidas" não bastam (22/12/2026:
 * "Só ao concluir").
 */
export const pedeAcao = (id: string): boolean => /^(ent|p|rec|t)-/.test(id);

/**
 * O aviso está lido? O que falta mandar e o pedido do escritório somem sozinhos quando atendidos, então nunca (nem com o
 * que ficou guardado antes). A entrega é guardada só quando confirmada. O recusado continua no sino por 30 dias: fica lido
 * quando chegou outro envio do mesmo tipo depois da recusa. O dos documentos novos ('docs-<id>.<id>…', que muda quando um
 * deles é baixado) está lido se cada documento dele já foi visto ('dv-<id>').
 */
export function avisoLido(id: string, lidas: ReadonlySet<string>, envios: readonly Pick<ac.ReciboDeEnvio, 'id' | 'tipo' | 'recebidoEm' | 'recusa'>[]): boolean {
  if (id.startsWith('rec-')) {
    const recusado = envios.find(e => 'rec-' + e.id === id);
    if (!recusado?.recusa) return false;
    const quando = Date.parse(recusado.recusa.em || recusado.recebidoEm);
    return envios.some(e => e.tipo === recusado.tipo && !e.recusa && Date.parse(e.recebidoEm) > quando);
  }
  if (id.startsWith('p-') || id.startsWith('t-')) return false;
  if (id.startsWith('docs-') && id.slice(5).split('.').every(d => lidas.has('dv-' + d))) return true;
  return lidas.has(id);
}

/** Dos lidos, só os que ainda aparecem no sino (o resto é aviso que já sumiu e não precisa ficar guardado). */
export function soAsQueAindaExistem(lidas: ReadonlySet<string>, avisos: readonly { id: string }[]): string[] {
  return avisos.map(a => a.id).filter(id => lidas.has(id));
}
