// O que perguntar ao cliente no mês: o que a pessoa marcou no "+" de Clientes e de Fornecedores, os dois lados juntos (Vitor,
// 16/10/2026). O envio pelo Mandei (o ticket do mês) saiu em 30/12/2026, até existir a tela que mostra a resposta e o erro.
import { clientesDoDinamico, conferidosQuePassam, razaoComPendencia, type BalanceteDinamico, type DocClientes, type MarcaDoCliente } from './index';
import { itensEscolhidos, rotuloDoItem, type LadoDaConta } from './razao';

/** Um lado do mês: as marcas deste mês e as do anterior (os conferidos que passam). */
export interface LadoDoMes {
  lado: LadoDaConta; doc: DocClientes; anterior: DocClientes | null;
  /** as contas zeradas no dinâmico do mês (zeradasNoDinamico): o conferido do mês anterior delas não vai (28/12/2026) */
  zeradas?: readonly string[];
}

/** As contas que o dinâmico mostra com saldo 0 no mês; sem o dinâmico, ou sem o mês nele, nenhuma. */
export function zeradasNoDinamico(d: BalanceteDinamico | null | undefined, mes: string, lado: LadoDaConta): string[] {
  if (!d?.meses.includes(mes)) return [];
  return clientesDoDinamico(d, mes, lado).filter(c => Math.abs(c.saldo) < 0.005).map(c => c.codigo);
}

/** Uma conta que vai ser questionada: conferida pelo razão, com pendência e com linha marcada no "+". */
export interface QuestaoDoMes { lado: LadoDaConta; codigo: string; marca: MarcaDoCliente }

/** O que vai ser questionado de um lado: as contas conferidas (as deste mês e as que passaram do anterior) com linha no "+". */
export function questoesDoLado(l: LadoDoMes): QuestaoDoMes[] {
  const passam = conferidosQuePassam(l.anterior, l.doc);
  // quem zerou no mês não é cobrado de novo (28/12/2026)
  for (const codigo of l.zeradas || []) delete passam[codigo];
  const contas = { ...passam, ...l.doc.contas };
  return Object.entries(contas)
    .filter(([, m]) => !!m.razao && razaoComPendencia(m.razao, m.baixas) && itensEscolhidos(m.razao, m.perguntar).length > 0)
    .map(([codigo, marca]) => ({ lado: l.lado, codigo, marca }));
}

/** As contas que vão ser questionadas no mês, dos dois lados. */
export const questoesDoMes = (lados: readonly LadoDoMes[]): QuestaoDoMes[] => lados.flatMap(questoesDoLado);

/** O nome curto do que vai ser perguntado numa conta: "NF 9971 · Pagamento 20/08/2026". */
export const perguntasDaQuestao = (q: QuestaoDoMes) => itensEscolhidos(q.marca.razao, q.marca.perguntar).map(rotuloDoItem).join(' · ');
