// O "Extrato de Vendas - Detalhado" da Getnet em PDF, como o portal entrega (16/12/2026, o Vitor: "so consegui esse arquivo do
// getnet, consegue deixar para ele ler tb?"). A tabela vem deitada: cada venda dos cartões é uma faixa (quatro por página), com o
// nome do campo e o valor ao lado; o Pix vem numa seção à parte, uma coluna por venda. As posições são as do próprio texto do PDF
// (x, y), sem girar a página. Só entra a venda que valeu (cartão Aprovada; Pix Paga, sem taxa). Venda com campo faltando, ou em
// que o bruto menos a taxa não dá o líquido, recusa o arquivo inteiro: nada some calado.
import { chaveDaData, lerDataFlexivel, lerNumeroFlexivel } from '../regras/formatos';
import type { Transacao } from '../tipos';

/** Um texto do PDF na sua posição (os itens do getTextContent do pdf.js: str, transform[4], transform[5]). */
export interface ItemDaGetnet { s: string; x: number; y: number }

export const NAO_E_DA_GETNET = 'não é o Extrato de Vendas - Detalhado da Getnet.';

const DATA_E_HORA = /^(\d{2}\/\d{2}\/\d{4}) \d{2}:\d{2}/;
const SO_A_DATA = /^\d{2}\/\d{2}\/\d{4}$/;
const DINHEIRO = /^-?\s*R\$/;
const centavos = (s: string) => Math.round((lerNumeroFlexivel(s) ?? 0) * 100);
const perto = (a: number, b: number, folga = 3) => Math.abs(a - b) <= folga;

function lancamento(data: string, bruto: number, taxa: number, onde: string): Transacao {
  const d = lerDataFlexivel(data);
  if (!d) throw new Error('não entendi a data de uma venda (' + onde + ').');
  return { data: d, chaveData: chaveDaData(d), bruto: bruto / 100, taxa: taxa / 100 };
}

/** As vendas dos cartões de uma página. */
function dosCartoes(pagina: readonly ItemDaGetnet[], numero: number): Transacao[] {
  const saida: Transacao[] = [];
  for (const ancora of pagina.filter(i => i.s.startsWith('Data/Hora da'))) {
    const faixa = pagina.filter(i => i.x >= ancora.x - 3 && i.x < ancora.x + 105);
    // o valor do campo: a uma distância fixa do nome dele, na mesma altura
    const campo = (nome: string, dx: number, serve: (s: string) => boolean = () => true) => {
      const rotulo = faixa.find(i => i.s === nome);
      const achados = rotulo ? faixa.filter(i => perto(i.x - rotulo.x, dx) && perto(i.y, rotulo.y, 45) && serve(i.s)) : [];
      if (achados.length !== 1) throw new Error('não li o campo "' + nome + '" de uma venda (página ' + numero + ').');
      return achados[0].s;
    };
    if (campo('Status da', 19) !== 'Aprovada') continue;
    const bruto = centavos(campo('Valor Bruto', 15, s => DINHEIRO.test(s)));
    const taxa = Math.abs(centavos(campo('Valor Taxa', 15, s => DINHEIRO.test(s))));
    const liquido = centavos(campo('Valor Líquido', 15, s => DINHEIRO.test(s)));
    if (bruto - taxa !== liquido) throw new Error('o bruto menos a taxa não dá o líquido numa venda (página ' + numero + ').');
    const quando = faixa.find(i => perto(i.x - ancora.x, 19) && DATA_E_HORA.test(i.s));
    if (!quando) throw new Error('não li a data de uma venda (página ' + numero + ').');
    saida.push(lancamento(quando.s.slice(0, 10), bruto, taxa, 'página ' + numero));
  }
  return saida;
}

/** As vendas do Pix de uma página: uma coluna por venda. */
function doPix(pagina: readonly ItemDaGetnet[], numero: number): Transacao[] {
  const status = pagina.find(i => i.s === 'Status');
  const valor = pagina.find(i => i.s === 'Valor Venda');
  const data = pagina.find(i => i.s === 'Data da');
  // a seção sem venda no período ("Não foram encontrados dados")
  if (!status || !valor || !data) return [];
  return pagina.filter(i => SO_A_DATA.test(i.s) && perto(i.y, data.y, 45) && i.x > data.x + 10).flatMap(quando => {
    const naColuna = (y: number) => pagina.filter(i => perto(i.x, quando.x) && perto(i.y, y, 75));
    const situacao = naColuna(status.y).find(i => i.s === 'Paga' || i.s.startsWith('Qr Code'))?.s;
    const quanto = naColuna(valor.y).find(i => DINHEIRO.test(i.s))?.s;
    if (!situacao || !quanto) throw new Error('não li uma venda do Pix (página ' + numero + ').');
    return situacao === 'Paga' ? [lancamento(quando.s, centavos(quanto), 0, 'página ' + numero)] : [];
  });
}

/** Os lançamentos do relatório, na ordem das páginas. Erra quando o PDF não é o relatório ou uma venda não dá para ler. */
export function transacoesDaGetnet(paginas: readonly (readonly ItemDaGetnet[])[]): Transacao[] {
  if (!paginas.some(p => p.some(i => /^Extrato de Vendas .*- Detalhado$/.test(i.s)))) throw new Error(NAO_E_DA_GETNET);
  const saida: Transacao[] = [];
  paginas.forEach((pagina, n) => {
    const ehPix = pagina.some(i => i.s === 'Extrato de Vendas Pix - Detalhado');
    for (const t of ehPix ? doPix(pagina, n + 1) : dosCartoes(pagina, n + 1)) saida.push(t);
  });
  return saida;
}

/** Lê o PDF (pdf.js; o app passa o endereço do worker do bundle) e devolve os lançamentos; `andar` conta as páginas lidas. */
export async function lerGetnetPdf(buf: ArrayBuffer, worker: string, andar?: (pagina: number, total: number) => void): Promise<Transacao[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (worker) pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(buf), disableFontFace: true });
  try {
    const doc = await tarefa.promise;
    const paginas: ItemDaGetnet[][] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pagina = await doc.getPage(n);
      const conteudo = await pagina.getTextContent();
      const itens: ItemDaGetnet[] = [];
      for (const it of conteudo.items) {
        if ('str' in it && it.str.trim()) itens.push({ s: it.str.trim(), x: it.transform[4], y: it.transform[5] });
      }
      paginas.push(itens);
      pagina.cleanup();
      // o arquivo de outra coisa não precisa ser lido até o fim
      if (n === 1 && !itens.some(i => /^Extrato de Vendas /.test(i.s))) throw new Error(NAO_E_DA_GETNET);
      andar?.(n, doc.numPages);
    }
    return transacoesDaGetnet(paginas);
  } finally {
    void tarefa.destroy();
  }
}
