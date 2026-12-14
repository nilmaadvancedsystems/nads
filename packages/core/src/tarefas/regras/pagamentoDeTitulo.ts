// O histórico do pagamento a um fornecedor (14/12/2026, o Vitor): "Pagamento de título nº [NF]/[DUP] - [NOME]", por exemplo
// "Pagamento de título nº 354/1 - SERRARIA EUROSUL LTDA", e o F7 zerando a conta do fornecedor (a compra com o pagamento). Só para
// pagamentos; o recebimento (14/12/2026) é "Recebimento de clientes [NF]/[DUP] - [NOME]", com F7 zerando o cliente. A NF (e a duplicata, quando vem) sai do histórico da compra
// no razão do fornecedor. Tudo no navegador.
import type { LancamentoDoRazao, RazaoDaConta } from './razao';

/** A NF e a duplicata ('' quando o histórico não traz) de uma compra. */
export interface TituloDaCompra { nf: string; dup: string }

/** O que o robô aceita no histórico (robo/alterdata-fila.js, o editarDebito). */
const FORA_DO_HISTORICO = /[^A-Za-zÀ-ú0-9 .,<>/()º°-]/g;

/** O nome do fornecedor para o histórico: em maiúsculas, sem símbolo que o robô recusa ("&" vira "E"). */
export function nomeDoFornecedor(nome: string): string {
  return nome.replace(/&/g, ' E ').replace(FORA_DO_HISTORICO, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
}

// "NF 354", "NF-e 354", "N.F. 354", "NFE Nº 354/1", "NOTA FISCAL 354", "NOTA 354-2", "DANFE 354"; depois a duplicata separada
// ("DUP 2", "DUPLICATA 2", "PARC 2", "PARCELA 2/3") ou a barra/hífen junto do número ("354/1")
const COM_NOTA = /\b(?:N\.?\s?F\.?(?:\s?-?\s?E)?|NOTA(?:\s+FISCAL)?(?:\s+ELETR[OÔ]NICA)?|DANFE)\b\.?\s*(?:N[º°O.]?\s*)?:?\s*(\d{1,9})(?:\s*[/-]\s*(\d{1,3})\b)?/i;
const SO_NUMERO = /\bN[º°]\s*(\d{1,9})(?:\s*[/-]\s*(\d{1,3})\b)?/i;
const DUPLICATA = /\b(?:DUP(?:LICATA)?|PARC(?:ELA)?)\b\.?\s*(?:N[º°O.]?\s*)?:?\s*(\d{1,3})\b/i;

/** A NF e a duplicata do histórico de uma compra (null se não houver um número de nota). */
export function tituloNoHistorico(historico: string): TituloDaCompra | null {
  const h = historico || '';
  const m = COM_NOTA.exec(h) || SO_NUMERO.exec(h);
  if (!m) return null;
  const nf = String(Number(m[1]));
  const dup = m[2] ? String(Number(m[2])) : (DUPLICATA.exec(h.slice((m.index || 0) + m[0].length)) || DUPLICATA.exec(h))?.[1] || '';
  return { nf, dup: dup ? String(Number(dup)) : '' };
}

/** "Pagamento de título nº 354/1 - SERRARIA EUROSUL LTDA"; sem a duplicata, "354/?" (o "?" o robô recusa: alguém tem de pôr). */
export function historicoDePagamentoDeTitulo(nf: string, dup: string, nome: string): string {
  return ('Pagamento de título nº ' + (nf.trim() || '?') + '/' + (dup.trim() || '?') + ' - ' + (nomeDoFornecedor(nome) || '?')).slice(0, 200);
}

/** "Recebimento de clientes 812/2 - COMERCIAL TESTE LTDA" (14/12/2026, o Vitor: o modelo do recebimento, com F7 zerando o cliente). */
export function historicoDeRecebimentoDeCliente(nf: string, dup: string, nome: string): string {
  return ('Recebimento de clientes ' + (nf.trim() || '?') + '/' + (dup.trim() || '?') + ' - ' + (nomeDoFornecedor(nome) || '?')).slice(0, 200);
}

/** Qual modelo pelo lado do banco no lançamento: banco a crédito (com o fornecedor a débito) é pagamento; banco a débito (com o
 *  cliente a crédito) é recebimento. */
export type ModeloDoTitulo = 'pagamento' | 'recebimento';
export const modeloPeloLadoDoBanco = (bancoNoCredito: boolean): ModeloDoTitulo => (bancoNoCredito ? 'pagamento' : 'recebimento');

/** O histórico do modelo (pagamento a fornecedor ou recebimento de cliente). */
export const historicoDoTitulo = (modelo: ModeloDoTitulo, nf: string, dup: string, nome: string) =>
  modelo === 'pagamento' ? historicoDePagamentoDeTitulo(nf, dup, nome) : historicoDeRecebimentoDeCliente(nf, dup, nome);

const cent = (v: number) => Math.round(v * 100);

/** Uma compra do razão do fornecedor (a linha a crédito com a NF no histórico) e o título dela. */
export interface CompraDoFornecedor { linha: LancamentoDoRazao; titulo: TituloDaCompra }

/**
 * A compra que o pagamento paga, no razão do fornecedor: as linhas a crédito (no Alterdata, valor positivo) com uma NF no
 * histórico, até a data do pagamento. Primeiro a de valor igual ao pagamento; se não houver, a única compra que ainda comporta o
 * pagamento (valor maior, por exemplo uma das duplicatas). Mais de uma possível: null (a pessoa escolhe a NF).
 * valor: o pagamento em reais; data: AAAA-MM-DD ('' = qualquer data).
 */
export function compraDoPagamento(razao: RazaoDaConta, valor: number, data = ''): CompraDoFornecedor | null {
  return tituloDoBanco(razao, valor, data, 'pagamento');
}

/** O mesmo no razão do cliente, para o recebimento: as vendas são as linhas a débito (valor negativo) com a NF no histórico. */
export function vendaDoRecebimento(razao: RazaoDaConta, valor: number, data = ''): CompraDoFornecedor | null {
  return tituloDoBanco(razao, valor, data, 'recebimento');
}

function tituloDoBanco(razao: RazaoDaConta, valor: number, data: string, modelo: ModeloDoTitulo): CompraDoFornecedor | null {
  const lado = modelo === 'pagamento' ? 1 : -1;
  const compras = razao.lancamentos
    .filter(l => l.valor * lado > 0 && (!data || l.data <= data))
    .map(l => ({ linha: l, titulo: tituloNoHistorico(l.historico) }))
    .filter((c): c is CompraDoFornecedor => !!c.titulo);
  const alvo = cent(Math.abs(valor));
  const iguais = compras.filter(c => cent(Math.abs(c.linha.valor)) === alvo);
  if (iguais.length) return new Set(iguais.map(c => c.titulo.nf)).size === 1 ? iguais[iguais.length - 1] : null;
  const maiores = compras.filter(c => cent(Math.abs(c.linha.valor)) > alvo);
  return new Set(maiores.map(c => c.titulo.nf)).size === 1 ? maiores[maiores.length - 1] : null;
}

/** 'dd/mm/aaaa' → 'aaaa-mm-dd' ('' se não for uma data) */
export function dataIsoDoBR(d: string): string {
  const m = /^([0-3][0-9])\/([01][0-9])\/(20[0-9]{2})$/.exec(d.trim());
  return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
}
