// O checklist nos Detalhes da tarefa (Vitor, 02/12/2026: "Na descrição da tarefa, coloque a opção check list"). Os itens
// ficam no próprio texto da descrição, uma linha cada, no jeito do Markdown ("- [ ] fazer" e "- [x] feito"): o banco, as
// regras do Firestore, o histórico e o limite de tamanho não mudam, e quem lê o texto puro (o aviso, a lista dos
// colaboradores) ainda entende. Aqui só separar o texto dos itens e juntar de volta; a tela é que desenha as caixinhas.

export interface ItemDoChecklist { feito: boolean; texto: string }
export interface DescricaoComChecklist { texto: string; itens: ItemDoChecklist[] }

/** "- [ ] texto", "* [x] texto" ou "[ ] texto" (com ou sem o traço; o x maiúsculo ou minúsculo) */
const LINHA = /^\s*(?:[-*]\s*)?\[( |x|X)\]\s?(.*)$/;

/** a descrição → o texto livre (as outras linhas, na ordem) e os itens do checklist (na ordem em que aparecem) */
export function separar(descricao: string): DescricaoComChecklist {
  const texto: string[] = [];
  const itens: ItemDoChecklist[] = [];
  for (const linha of (descricao || '').split('\n')) {
    const m = LINHA.exec(linha);
    if (m) itens.push({ feito: m[1] !== ' ', texto: m[2].trimEnd() });
    else texto.push(linha);
  }
  // a linha em branco que separa o texto dos itens é do juntar, não do texto
  if (itens.length && texto.length && texto[texto.length - 1] === '' && texto.length > 1) texto.pop();
  return { texto: itens.length ? texto.join('\n') : descricao || '', itens };
}

/** o texto livre e os itens → a descrição gravada (o texto primeiro, depois os itens, cada um na sua linha) */
export function juntar(texto: string, itens: readonly ItemDoChecklist[]): string {
  if (!itens.length) return texto;
  const linhas = itens.map(i => '- [' + (i.feito ? 'x' : ' ') + '] ' + i.texto.replace(/\s*\n\s*/g, ' '));
  return (texto ? texto + '\n\n' : '') + linhas.join('\n');
}

/** quantos itens feitos de quantos (o "2/5" ao lado do rótulo) */
export function progresso(itens: readonly ItemDoChecklist[]): { feitos: number; total: number } {
  return { feitos: itens.filter(i => i.feito).length, total: itens.length };
}
