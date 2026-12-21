// Os dados de teste do Vendas no cartão (o ⚡ do modo desenvolvedor; Vitor, 21/12/2026: "coloca opcao de dados teste em todas as
// etapas de vendas no cartao para eu ver como posso melhorar"): extratos, notas e contas fictícios, só na tela (nada vai para o
// banco). Os números saem de uma semente fixa: o mesmo teste dá sempre o mesmo resultado.
import { conciliadorzinho as cz } from '@nads/core';
import { conciliarTudo, type ArquivoExtrato, type ArquivoVendas, type ContasTela, type Estado } from './sessao';
import { contasCompletas } from './useConcluirConciliacao';

let proximoId = 900000;

function sorteio(semente: number) {
  let x = semente || 1;
  return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');
const chaveDaData = (d: Date) => doisDigitos(d.getDate()) + '/' + doisDigitos(d.getMonth() + 1) + '/' + d.getFullYear();

/** Os meses do teste: os da tarefa ('aaaa-mm'), no máximo os 3 últimos; sem nenhum, os 3 meses antes de hoje. */
export function mesesDoTeste(meses: readonly string[]): string[] {
  if (meses.length) return [...meses].sort().slice(-3);
  const hoje = new Date();
  return [3, 2, 1].map(n => { const d = new Date(hoje.getFullYear(), hoje.getMonth() - n, 1); return d.getFullYear() + '-' + doisDigitos(d.getMonth() + 1); });
}

/** Um extrato de teste da bandeira: uns 20 lançamentos por mês, taxa de 1,5% a 3%. */
export function extratoDeTeste(b: cz.IdBandeira, meses: readonly string[]): ArquivoExtrato {
  const r = sorteio(cz.BANDEIRAS.findIndex(x => x.id === b) * 7919 + 17);
  const transacoes: cz.Transacao[] = [];
  for (const m of mesesDoTeste(meses)) {
    const [a, mm] = m.split('-').map(Number);
    const dias = new Date(a, mm, 0).getDate();
    for (let i = 0; i < 18 + Math.floor(r() * 6); i++) {
      const data = new Date(a, mm - 1, 1 + Math.floor(r() * dias));
      const bruto = Math.round((40 + r() * 960) * 100) / 100;
      transacoes.push({ data, chaveData: chaveDaData(data), bruto, taxa: Math.round(bruto * (0.015 + r() * 0.015) * 100) / 100 });
    }
  }
  transacoes.sort((x, y) => x.data.getTime() - y.data.getTime());
  return { id: proximoId++, nome: 'extrato-' + b + '-de-teste.xlsx', tamanho: transacoes.length * 40, transacoes };
}

/**
 * As notas de teste do cartão do estado: uma nota por venda do cartão (mesma data e valor) e algumas à vista. Com sobras: umas
 * vendas do cartão ficam sem nota (para ver o que a conferência mostra).
 */
export function notasDeTeste(e: Estado, comSobras: boolean): ArquivoVendas {
  const r = sorteio(comSobras ? 4242 : 2424);
  const vendas: cz.Venda[] = [];
  let nf = 200100;
  const nota = (data: Date, bruto: number, cliente: string): cz.Venda => {
    nf++;
    const historico = nf + '-0-' + cliente;
    return { data, chaveData: chaveDaData(data), bruto, nf: String(nf), historico, contrapartida: '10101', codigoHistorico: '00194' };
  };
  const doCartao = e.bandeiras.flatMap(b => (e.dados[b]?.arquivos || []).flatMap(a => a.transacoes));
  for (const t of doCartao) {
    if (comSobras && r() < 0.06) continue;
    vendas.push(nota(t.data, t.bruto, 'CONSUMIDOR FINAL'));
  }
  // à vista (não casam com o cartão)
  for (const t of doCartao.filter(() => r() < 0.08)) vendas.push(nota(t.data, Math.round((20 + r() * 200) * 100) / 100, 'CLIENTE A VISTA'));
  vendas.sort((x, y) => x.data.getTime() - y.data.getTime());
  return { nome: comSobras ? 'notas-de-teste-com-sobras.xlsx' : 'notas-de-teste.xlsx', tamanho: vendas.length * 60, vendas, meses: cz.contarMeses(vendas) };
}

/** As contas de teste (vendas, taxas e o Caixa 10101). */
export const CONTAS_DE_TESTE: ContasTela = { vendas: '40101', taxas: '33505', caixaPadrao: true, caixa: '10101' };

/** As bandeiras de teste, quando o Cadastro ainda não tem nenhuma. */
export const BANDEIRAS_DE_TESTE: cz.IdBandeira[] = ['cielo', 'getnet'];

/** O estado com o extrato de teste em todas as bandeiras (a conta que faltar vem de teste também). */
export function comExtratosDeTeste(e: Estado, meses: readonly string[]): Estado {
  const dados = { ...e.dados };
  e.bandeiras.forEach((b, i) => { dados[b] = { arquivos: [extratoDeTeste(b, meses)], conta: dados[b]?.conta || String(11301 + i) }; });
  return { ...e, dados };
}

/** Tudo de teste: os extratos, as notas (com sobras), as contas e a conciliação feita. */
export function tudoDeTeste(e: Estado, meses: readonly string[]): Estado {
  const comExtratos = comExtratosDeTeste(e, meses);
  const vendas = notasDeTeste(comExtratos, true);
  const pronto: Estado = { ...comExtratos, vendas, mesesPermitidos: null, excluidos: [], contas: contasCompletas(e.contas) ? e.contas : CONTAS_DE_TESTE };
  return { ...pronto, resultado: conciliarTudo(pronto) };
}
