// A leitura dos arquivos fora da tela (10/12/2026, ticket #T59NLK: a planilha de 6 MB da 66 parava a página). Recebe o
// arquivo e devolve o mesmo que o cz.lerExtrato ou o cz.lerVendas (null = não deu para ler).
import { lerExtrato, lerVendas } from '@nads/core/conciliadorzinho';
import type { Pedido, Resposta } from './leitorForaDaTela';

const aqui = self as unknown as { onmessage: ((e: MessageEvent<Pedido>) => void) | null; postMessage: (r: Resposta) => void };

aqui.onmessage = e => {
  const { id, tipo, arquivo } = e.data;
  void arquivo.arrayBuffer().then(b => (tipo === 'vendas' ? lerVendas(b) : lerExtrato(b))).catch(() => null).then(lido => aqui.postMessage({ id, lido }));
};
