// Os PDFs do .zip do SIEG, feitos aqui na tela (28/12/2026: "as cte não vem pdf"). O robô fazia: numa empresa de mil CT-e por mês
// eram 80 segundos de espera, e o .zip feito antes de ele saber desenhar o DACTE vinha sem. A tela completa o que o .zip não
// traz, do XML que já veio nele: a DANFE, o DACTE e a DANFSe do padrão nacional. NFS-e municipal e CF-e não têm desenho no nads.
import { nfse, tarefas as t } from '@nads/core';
import { comArquivos, notasSemPdf, PASTA_PDF } from '../../../dados/siegZip';

const limpo = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trim();

/** O PDF de um XML, com o nome que o robô e o arquivador usam; null = este tipo não tem desenho. */
async function pdfDoXml(nome: string, xml: string): Promise<{ nome: string; dados: Uint8Array } | null> {
  if (/-nfe\.xml$/i.test(nome)) {
    const d = t.sieg.danfeDoXml(xml);
    if (!d?.chave) return null;
    const { desenharDanfe } = await import('../partes/danfePdf');
    return { nome: d.chave + (limpo(d.emitente.nome) ? ' - ' + limpo(d.emitente.nome) : '') + '.pdf', dados: await desenharDanfe(xml) };
  }
  if (/-cte\.xml$/i.test(nome)) {
    const { desenharDacte } = await import('../partes/dactePdf');
    return { nome: nome.replace(/-cte\.xml$/i, '.pdf'), dados: await desenharDacte(xml) };
  }
  if (/^nfse-/i.test(nome) && /<(?:\w+:)?infNFSe[\s>]/.test(xml)) {
    const { desenharDanfse } = await import('../../financeiro/danfsePdf');
    return { nome: nome.replace(/\.xml$/i, '.pdf'), dados: await desenharDanfse(nfse.dadosDaDanfse(xml)) };
  }
  return null;
}

/**
 * O .zip com o PDF de toda nota que ainda não tem. aceita: só destas (as do período). aoAndar(feitos, total): de tempos em tempos,
 * quando a tela também respira. falhas: quantas notas não deram o PDF (o XML delas segue no .zip).
 */
export async function comPdfs(bytes: Uint8Array, aoAndar: (feitos: number, total: number) => void, aceita: (xml: string) => boolean = () => true): Promise<{ bytes: Uint8Array; falhas: number }> {
  const faltam = (await notasSemPdf(bytes)).filter(n => aceita(n.xml));
  const feitos: { nome: string; dados: Uint8Array }[] = [];
  let falhas = 0;
  let respirou = performance.now();
  for (const [i, n] of faltam.entries()) {
    try {
      const p = await pdfDoXml(n.nome, n.xml);
      if (p) feitos.push({ nome: PASTA_PDF + p.nome, dados: p.dados });
    } catch (err) { falhas++; console.warn('SIEG: sem o PDF de', n.nome, err); }
    if (performance.now() - respirou > 100) {
      aoAndar(i + 1, faltam.length);
      await new Promise(r => setTimeout(r));
      respirou = performance.now();
    }
  }
  return { bytes: comArquivos(bytes, feitos), falhas };
}

/** O aviso de quando algum PDF não saiu ('' = saíram todos). */
export const avisoDasFalhas = (n: number) => (!n ? '' : n === 1 ? 'Uma nota ficou sem o PDF: só o XML dela veio.' : n + ' notas ficaram sem o PDF: só o XML delas veio.');
