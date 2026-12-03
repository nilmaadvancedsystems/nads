// O Baixar do balancete e do razão guardados do Alterdata (03/12/2026), no formato dos arquivos que a página antiga
// entrega (os que o robô gera no Contábil), para entrarem nos mesmos importadores:
//   - balancete .xlsx (o "XLS Dados"): C = descrição com o recuo do nível e [código], E = saldo anterior com D/C,
//     F = débitos, G = créditos, H = saldo atual com D/C. A classificação vai na B, que no arquivo do programa é vazia;
//   - razão .csv (ISO-8859-1, ';'): as mesmas 12 colunas, o saldo com o sinal do Alterdata (devedor negativo).
// O texto do histórico não existe nos dados guardados (pode ter nome de pessoa, LGPD): a coluna Historico leva só o
// código do histórico, quando houver. Sem complemento.
import * as XLSX from 'xlsx';
import { razaoDaConta, temValor, type ContaDoBalancete, type DadosDoBalancete, type LancamentoDoRazao } from './alterdataBalancete';

const valor = (n: number) => Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** o saldo com a letra: negativo é devedor, positivo é credor; zero sem letra */
const comLado = (n: number) => valor(n) + (n < 0 ? 'D' : n > 0 ? 'C' : '');
/** o código como o Alterdata mostra: cinco dígitos a partir de 100 ([1], [00101], [10101]); sem código (negativo), vazio */
export const codigoNoArquivo = (reduzida: number) => (reduzida < 0 ? '' : reduzida < 100 ? String(reduzida) : String(reduzida).padStart(5, '0'));

const quando = (d: Pick<DadosDoBalancete, 'competencia' | 'desde'>) => (d.desde ? d.desde + ' a ' : '') + d.competencia;
export const nomeDoBalancete = (d: Pick<DadosDoBalancete, 'codigo' | 'competencia' | 'desde'>) => 'Balancete ' + d.codigo + ' ' + quando(d) + '.xlsx';
export const nomeDoRazao = (d: Pick<DadosDoBalancete, 'codigo' | 'competencia' | 'desde'>, conta?: Pick<ContaDoBalancete, 'reduzida'> | null) =>
  'Razao ' + d.codigo + ' ' + quando(d) + (conta && conta.reduzida >= 0 ? ' conta ' + codigoNoArquivo(conta.reduzida) : '') + '.csv';

/** As linhas do balancete: o título e as contas com saldo ou movimento, na ordem do plano. */
export function linhasDoBalancete(contas: readonly ContaDoBalancete[]): string[][] {
  return [
    ['', 'Classificação', 'Descrição', '', 'Saldo anterior', 'Débito', 'Crédito', 'Saldo atual'],
    ...contas.filter(temValor).map(c => {
      const codigo = codigoNoArquivo(c.reduzida);
      return [
        '', c.classificador, ' '.repeat(1 + 2 * Math.max(1, c.nivel)) + c.descricao + (codigo ? ' - [' + codigo + ']' : ''), '',
        comLado(c.saldoAnterior), valor(c.debito), valor(c.credito), comLado(c.saldoAtual),
      ];
    }),
  ];
}

export function planilhaDoBalancete(contas: readonly ContaDoBalancete[]): Uint8Array {
  const folha = XLSX.utils.aoa_to_sheet(linhasDoBalancete(contas));
  folha['!cols'] = [{ wch: 2 }, { wch: 18 }, { wch: 60 }, { wch: 2 }, { wch: 18 }, { wch: 16 }, { wch: 16 }, { wch: 18 }];
  const livro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(livro, folha, 'Balancete');
  return new Uint8Array(XLSX.write(livro, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

const CABECALHO = 'ContaCurto;ContaNome;ContaCompleto;Data;Historico;ContraPartida;Documento;Lote;Debito;Credito;SaldoAnterior;Saldo';
const entreAspas = (t: string) => '"' + t.replace(/[\r\n]+/g, ' ').replace(/"/g, '""') + '"';
const solto = (t: string) => (/[;"\r\n]/.test(t) ? entreAspas(t) : t);
const numero = (n: number) => (n || 0).toFixed(2).replace('.', ',');
const dia = (iso: string) => iso.split('-').reverse().join('/');

/** O razão em texto: de uma conta ou, sem ela, de todas as analíticas com movimento (por nome e código, como no programa). */
export function textoDoRazao(d: Pick<DadosDoBalancete, 'contas' | 'lancamentos'>, so?: ContaDoBalancete | null): string {
  // os lançamentos separados por conta de uma vez (o plano grande tem milhares de contas)
  const porConta = new Map<number, LancamentoDoRazao[]>();
  const guardar = (reduzida: number, l: LancamentoDoRazao) => { const x = porConta.get(reduzida); if (x) x.push(l); else porConta.set(reduzida, [l]); };
  for (const l of d.lancamentos) {
    if (l.debito) guardar(l.debito.reduzida, l);
    if (l.credito && l.credito.reduzida !== l.debito?.reduzida) guardar(l.credito.reduzida, l);
  }
  const contas = so ? [so] : d.contas.filter(c => c.tipo === 1 && porConta.has(c.reduzida))
    .sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR') || a.reduzida - b.reduzida);
  const linhas = [CABECALHO];
  for (const c of contas) {
    for (const { l, ehDebito, contrapartida, saldo } of razaoDaConta(c, porConta.get(c.reduzida) || [])) {
      linhas.push([
        codigoNoArquivo(c.reduzida), entreAspas(c.descricao), solto(c.classificador.replace(/\./g, '')), dia(l.data),
        entreAspas(l.historico ? String(l.historico) : ''), contrapartida ? codigoNoArquivo(contrapartida.reduzida) : '',
        entreAspas(l.documento), solto(l.lote), numero(ehDebito ? l.valor : 0), numero(ehDebito ? 0 : l.valor),
        numero(c.saldoAnterior), numero(saldo),
      ].join(';') + ';');
    }
  }
  return linhas.join('\r\n') + '\r\n';
}

/** ISO-8859-1, como o programa grava; o que não cabe nele vira o parecido ou "?". */
export function emLatin1(texto: string): Uint8Array {
  const s = texto.replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').normalize('NFC');
  return Uint8Array.from(s, ch => { const n = ch.codePointAt(0)!; return n < 256 ? n : 63; });
}
