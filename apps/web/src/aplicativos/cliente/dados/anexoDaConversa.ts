// O arquivo que o escritório anexou numa resposta (30/12/2026): a mensagem só guarda o nome, e duas pastas do escritório (ou
// duas empresas do mesmo link) podem ter arquivos com o mesmo nome. Aqui se escolhe qual documento é o da mensagem.
// A guia (DAS, DARF, DAE, DAM) não é documento: o robô a põe só em Minhas guias.
import { areaCliente as ac } from '@nads/core';
import type { DocumentoDoCliente } from './areaCliente';

/** o robô publica o anexo logo antes de a resposta ser gravada: nesta folga, o documento é o daquela resposta */
const JUNTO_DA_RESPOSTA = 60 * 60 * 1000;

const distancia = (d: Pick<DocumentoDoCliente, 'enviadoEm'>, em: string) => {
  const ms = Math.abs(Date.parse(d.enviadoEm) - Date.parse(em));
  return Number.isNaN(ms) ? Infinity : ms;
};

/** A área onde o anexo costuma cair (a mesma conta da equipe, areaDoAnexo): só desempata, porque quem responde pode trocar. */
function areaProvavel(c: Pick<ac.ChamadoDoCliente, 'tipo' | 'titulo'>): DocumentoDoCliente['area'] {
  if (c.tipo === 'admissao' || c.tipo === 'ferias' || c.tipo === 'demissao') return 'dp';
  return ac.ehRecalculo(c) ? 'fiscal' : 'societario';
}

/** O nome do arquivo (ou o pedido) é de guia: "DAS 11-2026.pdf", "darf.pdf", o pedido "Guia nova (segunda via)". */
function pareceGuia(c: Pick<ac.ChamadoDoCliente, 'titulo'>, nome: string): boolean {
  const n = nome.replace(/[_-]+/g, ' ');
  // "das" minúsculo no meio é palavra comum ("Relação das notas"): só no começo
  return /\b(DAS|DAE|DAM)\b/.test(n) || /^(das|dae|dam)\b/i.test(n) || /\b(guias?|darf)\b/i.test(n + ' ' + c.titulo);
}

/**
 * O documento do anexo: entre os do escritório com aquele nome, o publicado junto da resposta; sem nenhum (o arquivo já estava no
 * Drive, ou o robô republicou), menos os da pasta de um ano depois da resposta, o da área do pedido e, por fim, o de data mais perto. null = não está em Documentos.
 * `conferir`: parece guia e o documento não é da hora da resposta; pode ser outro, antigo, com o mesmo nome.
 */
export function documentoDoAnexo<D extends DocumentoDoCliente>(documentos: readonly D[], c: Pick<ac.ChamadoDoCliente, 'tipo' | 'titulo'>, nome: string, em: string): { doc: D; conferir: boolean } | null {
  // o que o próprio cliente mandou não é resposta do escritório
  let quais = documentos.filter(d => d.nome === nome && d.pasta !== 'enviados');
  const ficar = (f: (d: D) => boolean) => { const l = quais.filter(f); if (l.length) quais = l; return l.length > 0; };
  ficar(d => d.id.startsWith('esc-'));
  const junto = ficar(d => distancia(d, em) <= JUNTO_DA_RESPOSTA);
  if (!junto) {
    // o arquivo de 2027 com o nome de um de 2026 é outro documento, com o ano no id (30/12/2026): não é o de uma resposta de 2026
    ficar(d => !((/^esc-\d+-(20\d\d)-/.exec(d.id)?.[1] ?? '') > em.slice(0, 4)));
    ficar(d => d.area === areaProvavel(c));
  }
  if (!quais.length) return null;
  const doc = quais.reduce((a, b) => (distancia(b, em) < distancia(a, em) ? b : a));
  return { doc, conferir: !junto && pareceGuia(c, nome) };
}
