// As notas de multa e juros (22/12/2026: "quero que o sieg (robo) identifique e separe elas e coloque uma coluna nova"): na
// reforma tributária, a multa e os juros do atraso vêm numa NF-e própria, que aponta para a nota de origem. O robô marca
// (robo/sieg-xmls.js, multaJurosDaNota); aqui, o que as telas precisam: se é, e quanto de multa e juros cada nota teve.
// Não é venda nem compra: fica fora do faturamento, da receita do Simples e do Lucro, dos créditos e da antecipação.
import { ehChave } from '../../formatos/documento';
import type { NotaDoSieg, NotasSieg } from './index';

export const ehMultaJuros = (n: Pick<NotaDoSieg, 'multaJuros'>): boolean => !!n.multaJuros;

/**
 * A multa e os juros de cada nota, pela chave da nota de origem (sem as canceladas). A nota de crédito é a que o comprador
 * emite quando o fornecedor não emitiu a de débito: com as duas, vale a de débito, para não contar duas vezes. A que aponta
 * para mais de uma origem fica de fora: não dá para saber quanto é de cada uma.
 */
export function multaPorNota(x: Pick<NotasSieg, 'emitidas' | 'recebidas'>): Map<string, number> {
  const soma = { debito: new Map<string, number>(), credito: new Map<string, number>() };
  const vistas = new Set<string>();
  for (const n of [...x.emitidas, ...x.recebidas]) {
    if (!n.multaJuros || n.cancelada || n.origem?.length !== 1 || vistas.has(n.chave)) continue;
    vistas.add(n.chave);
    const m = soma[n.multaJuros];
    m.set(n.origem[0], (m.get(n.origem[0]) || 0) + Math.round((Number(n.valor) || 0) * 100));
  }
  return new Map([...soma.credito, ...soma.debito].map(([chave, v]) => [chave, v / 100]));
}

/** A nota de origem para ler: o número e o mês, que estão na chave ("1234 de 10/2026"). */
export function origemPelaChave(chave: string): string {
  return ehChave(chave) ? Number(chave.slice(25, 34)) + ' de ' + chave.slice(4, 6) + '/20' + chave.slice(2, 4) : chave;
}
