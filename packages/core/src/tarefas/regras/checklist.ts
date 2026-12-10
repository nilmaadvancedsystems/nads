// O checklist nos Detalhes da tarefa (Vitor, 02/12/2026: "Na descrição da tarefa, coloque a opção check list"). Os itens
// ficam no próprio texto da descrição, uma linha cada, no jeito do Markdown ("- [ ] fazer" e "- [x] feito"): o banco, as
// regras do Firestore, o histórico e o limite de tamanho não mudam, e quem lê o texto puro (o aviso, a lista dos
// colaboradores) ainda entende. Aqui só separar o texto dos itens e juntar de volta; a tela é que desenha as caixinhas.
import { DUAS_CASAS } from '../../formatos';

export interface ItemDoChecklist {
  feito: boolean; texto: string;
  /** quem responde por este item, na tarefa em conjunto (o uid; Vitor, 10/12/2026: "no checklist o criador da tarefa deve colocar
   *  quem e o responsavel em cada linha"); gravado no fim da linha como " @{uid}" */
  quem?: string;
}

/** o responsável no fim da linha do item: " @{uid}" */
const QUEM = /^(.*?) ?@\{([A-Za-z0-9_-]{1,128})\}$/;
export interface DescricaoComChecklist { texto: string; itens: ItemDoChecklist[] }

/** "- [ ] texto", "* [x] texto" ou "[ ] texto" (com ou sem o traço; o x maiúsculo ou minúsculo) */
const LINHA = /^\s*(?:[-*]\s*)?\[( |x|X)\]\s?(.*)$/;

/** a descrição → o texto livre (as outras linhas, na ordem) e os itens do checklist (na ordem em que aparecem) */
export function separar(descricao: string): DescricaoComChecklist {
  const texto: string[] = [];
  const itens: ItemDoChecklist[] = [];
  for (const linha of (descricao || '').split('\n')) {
    const m = LINHA.exec(linha);
    // o fim do item fica como está: cortar ali comia o espaço de quem está digitando (03/12/2026)
    if (m) {
      const q = QUEM.exec(m[2]);
      itens.push(q ? { feito: m[1] !== ' ', texto: q[1], quem: q[2] } : { feito: m[1] !== ' ', texto: m[2] });
    }
    else texto.push(linha);
  }
  // a linha em branco que separa o texto dos itens é do juntar, não do texto
  if (itens.length && texto.length && texto[texto.length - 1] === '' && texto.length > 1) texto.pop();
  return { texto: itens.length ? texto.join('\n') : descricao || '', itens };
}

/** o texto livre e os itens → a descrição gravada (o texto primeiro, depois os itens, cada um na sua linha) */
export function juntar(texto: string, itens: readonly ItemDoChecklist[]): string {
  if (!itens.length) return texto;
  const linhas = itens.map(i => '- [' + (i.feito ? 'x' : ' ') + '] ' + i.texto.replace(/\s*\n\s*/g, ' ') + (i.quem ? ' @{' + i.quem + '}' : ''));
  return (texto ? texto + '\n\n' : '') + linhas.join('\n');
}

/** quantos itens feitos de quantos (o "2/5" ao lado do rótulo) */
export function progresso(itens: readonly ItemDoChecklist[]): { feitos: number; total: number } {
  return { feitos: itens.filter(i => i.feito).length, total: itens.length };
}

/** o maior item que a tela deixa escrever */
export const MAIOR_ITEM = 300;

/**
 * A conta do balancete que quem recebe a tarefa vai revisar, como item do checklist (Vitor, 03/12/2026: o Contábil importa o
 * balancete ao delegar, marca as contas e escreve a observação de cada uma): "Revisar 21303 Rescisões a pagar (483,29 D): não
 * zera, conferir o TRCT". Sem observação, só a conta e o saldo; o que passar do tamanho do item é cortado no fim.
 */
export function itemDaConta(conta: { codigo: string; nome: string; valor: number; dc: 'D' | 'C' }, observacao = ''): string {
  const saldo = DUAS_CASAS.format(Math.abs(conta.valor)) + (Math.abs(conta.valor) >= 0.005 ? ' ' + conta.dc : '');
  const nome = conta.nome.replace(/\s+/g, ' ').trim();
  const obs = observacao.replace(/\s+/g, ' ').trim();
  const texto = 'Revisar ' + conta.codigo + (nome && nome !== conta.codigo ? ' ' + nome : '') + ' (' + saldo + ')' + (obs ? ': ' + obs : '');
  return texto.slice(0, MAIOR_ITEM);
}

/** O item de conta do balancete, separado (a tela desenha o código, a conta, o saldo e a observação cada um no seu lugar). */
export interface ContaDoItem { codigo: string; nome: string; saldo: string; dc: '' | 'D' | 'C'; observacao: string }

const ITEM_DA_CONTA = /^Revisar (\d[\d.]*)(?: (.+?))? \((\d{1,3}(?:\.\d{3})*,\d{2})(?: ([DC]))?\)(?:: ?(.*))?$/;

/**
 * O item "Revisar 21303 Rescisões a pagar (483,29 D): não zera" separado (Vitor, 04/12/2026: "quando for balancete, tem como
 * fazer algo mais bonito? … conta (tem que ter algo para copiar), conta, saldo e observação mais separados"). O texto gravado
 * continua o mesmo; null quando o item não é de conta.
 */
export function contaDoItem(texto: string): ContaDoItem | null {
  const m = ITEM_DA_CONTA.exec(texto || '');
  if (!m) return null;
  return { codigo: m[1], nome: (m[2] || '').trim(), saldo: m[3], dc: (m[4] as 'D' | 'C') || '', observacao: (m[5] || '').trim() };
}

/** O item de conta de volta para o texto, com a observação nova (a conta e o saldo ficam como estavam). */
export function itemComObservacao(conta: ContaDoItem, observacao: string): string {
  const obs = observacao.replace(/\s*\n\s*/g, ' ');
  const texto = 'Revisar ' + conta.codigo + (conta.nome ? ' ' + conta.nome : '') + ' (' + conta.saldo + (conta.dc ? ' ' + conta.dc : '') + ')' + (obs.trim() ? ': ' + obs : '');
  return texto.slice(0, MAIOR_ITEM);
}
