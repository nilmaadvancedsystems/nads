// A leitura dos extratos das bandeiras (o .csv/.xls/.xlsx e o PDF): a mesma para a tela de cada bandeira e para a grade dos meses.
import { conciliadorzinho as cz } from '@nads/core';
import workerPdf from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { lerExtratoForaDaTela } from './leitorForaDaTela';
import type { Acompanhamento, ArquivoExtrato } from './sessao';

export interface FalhaArquivo { nome: string; motivo: string }

let proximoId = 1;

/** As extensões que a tela aceita (com o PDF quando a leitura dele está ligada). */
export const aceitarExtrato = (comPdf: boolean) => [...cz.EXTENSOES_EXTRATO, ...(comPdf ? ['.pdf'] : [])].join(',');

/** Lê os arquivos; o andamento mostra cada um (e cada página do PDF). */
export async function lerExtratos(arquivos: File[], comPdf: boolean, andamento: Acompanhamento, mes?: string): Promise<{ lidos: ArquivoExtrato[]; erros: FalhaArquivo[] }> {
  const lidos: ArquivoExtrato[] = [];
  const erros: FalhaArquivo[] = [];
  const total = arquivos.length;
  for (const [n, f] of arquivos.entries()) {
    andamento.passo((total > 1 ? (n + 1) + ' de ' + total + ' · ' : '') + f.name, 5 + Math.round((n / total) * 90));
    if (comPdf && cz.extensaoValida(f.name, ['.pdf'])) {
      try {
        const lido = cz.montarExtrato(await cz.lerGetnetPdf(await f.arrayBuffer(), workerPdf, (p, de) => {
          if (p % 50 === 0 || p === de) andamento.passo(f.name + ' · página ' + p + ' de ' + de, 5 + Math.round(((n + p / de) / total) * 90));
        }));
        if (!lido) throw new Error('nenhuma venda aprovada no arquivo.');
        lidos.push({ id: proximoId++, nome: f.name, tamanho: f.size, transacoes: lido.transacoes, ...(mes ? { mes } : {}) });
      } catch (e) { erros.push({ nome: f.name, motivo: e instanceof Error ? e.message : String(e) }); }
      continue;
    }
    if (!cz.extensaoValida(f.name, cz.EXTENSOES_EXTRATO)) { erros.push({ nome: f.name, motivo: 'formato não suportado.' }); continue; }
    const r = await lerExtratoForaDaTela(f);
    if (!r) { erros.push({ nome: f.name, motivo: 'não consegui ler as vendas deste extrato.' }); continue; }
    lidos.push({ id: proximoId++, nome: f.name, tamanho: f.size, transacoes: r.transacoes, ...(mes ? { mes } : {}) });
  }
  return { lidos, erros };
}

/** 'AAAA-MM' da transação (chaveData = 'dd/mm/aaaa'). */
export const mesDaTransacao = (t: cz.Transacao) => t.chaveData.slice(6, 10) + '-' + t.chaveData.slice(3, 5);

const ROTULO_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** 'AAAA-MM' → 'jan/26' */
export const rotuloDoMes = (m: string) => ROTULO_MES[Number(m.slice(5, 7)) - 1] + '/' + m.slice(2, 4);
/** O mês 'AAAA-MM' de uma chave 'dd/mm/aaaa'. */
export const mesDaChave = (chaveData: string) => chaveData.slice(6, 10) + '-' + chaveData.slice(3, 5);
