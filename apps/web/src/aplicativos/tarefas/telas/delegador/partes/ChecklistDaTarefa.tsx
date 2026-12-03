// O checklist nos Detalhes da tarefa (Vitor, 02/12/2026: "Na descrição da tarefa, coloque a opção check list"). Os itens
// moram no texto da descrição (tarefas.checklist: "- [ ] fazer" / "- [x] feito"); aqui a caixa do texto livre, o botão
// Checklist ao lado do rótulo e a lista com a caixinha, o texto e o × de cada item. Enter cria o próximo item, Backspace no
// item vazio o tira e volta para o de cima. Só para ler (a concluída, ou de quem não muda), as caixinhas desligadas.
import { tarefas } from '@nads/core';
import { BotaoIcone, Icone } from '@nads/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';

const c = tarefas.checklist;
type Item = tarefas.checklist.ItemDoChecklist;
const MAIOR_ITEM = c.MAIOR_ITEM;

/** o rótulo dos Detalhes com o progresso (2/5) e, para quem muda, o botão Checklist à direita (acoes: outros botões antes dele) */
export function RotuloComChecklist({ rotulo, htmlFor, descricao, onMudar, acoes, novoItem }: { rotulo: ReactNode; htmlFor?: string; descricao: string; onMudar?: (descricao: string) => void; acoes?: ReactNode;
  /** o texto do botão que começa o checklist, com o +, quando o rótulo já é o checklist (sem ele: o botão Checklist) */ novoItem?: string }) {
  const { texto, itens } = c.separar(descricao);
  const { feitos, total } = c.progresso(itens);
  return (
    <div className="tdl-detalhe-rotulo">
      {htmlFor ? <label htmlFor={htmlFor}>{rotulo}</label> : <span className="field-rotulo">{rotulo}</span>}
      {total > 0 && <span className={'tdl-check-progresso num' + (feitos === total ? ' completo' : '')} title={feitos + ' de ' + total + ' feitos'}>{feitos}/{total}</span>}
      {acoes}
      {onMudar && total === 0 && (
        <button type="button" className="btn btn-ghost btn-sm tdl-check-novo" title={novoItem ? 'Escrever um item do checklist' : 'Pôr uma lista de itens para marcar'}
          onClick={() => { pedirFoco(0); onMudar(c.juntar(texto, [{ feito: false, texto: '' }])); }}>
          <Icone nome={novoItem ? 'plus' : 'checklist'} />{novoItem || 'Checklist'}
        </button>
      )}
    </div>
  );
}

// o item que acabou de nascer pelo botão Checklist pega o foco (o botão fica no rótulo, fora da lista)
let focoPedido: number | null = null;
const pedirFoco = (i: number) => { focoPedido = i; };

/** a lista dos itens: editável com onMudar; sem ele, só para ler */
export function ChecklistDaTarefa({ descricao, onMudar, maior }: { descricao: string; onMudar?: (descricao: string) => void; maior?: number }) {
  const { texto, itens } = c.separar(descricao);
  const campos = useRef<(HTMLInputElement | null)[]>([]);
  const [foco, setFoco] = useState<number | null>(null);
  useEffect(() => {
    const alvo = foco ?? focoPedido;
    if (alvo === null) return;
    focoPedido = null;
    const el = campos.current[alvo];
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    setFoco(null);
  }, [foco, itens.length]);
  if (!itens.length) return null;

  if (!onMudar) return (
    <ul className="tdl-checklist so-ler" aria-label="Checklist">
      {itens.map((it, i) => (
        <li key={i} className={it.feito ? 'feito' : ''}>
          <input type="checkbox" checked={it.feito} disabled aria-label={it.texto || 'Item ' + (i + 1)} />
          <span className="tdl-check-texto">{it.texto || <span className="fraco">(sem texto)</span>}</span>
        </li>
      ))}
    </ul>
  );

  const gravar = (novos: Item[]) => {
    const d = c.juntar(texto, novos);
    if (maior && d.length > maior && d.length > descricao.length) return;
    onMudar(d);
  };
  const trocar = (i: number, item: Partial<Item>) => gravar(itens.map((x, k) => (k === i ? { ...x, ...item } : x)));
  const inserir = (depoisDe: number) => {
    gravar([...itens.slice(0, depoisDe + 1), { feito: false, texto: '' }, ...itens.slice(depoisDe + 1)]);
    setFoco(depoisDe + 1);
  };
  const tirar = (i: number, focar = false) => {
    gravar(itens.filter((_, k) => k !== i));
    if (focar && i > 0) setFoco(i - 1);
  };

  return (
    <div className="tdl-checklist-caixa">
      <ul className="tdl-checklist" aria-label="Checklist">
        {itens.map((it, i) => (
          <li key={i} className={it.feito ? 'feito' : ''}>
            <input type="checkbox" checked={it.feito} onChange={e => trocar(i, { feito: e.target.checked })}
              aria-label={(it.feito ? 'Desmarcar ' : 'Marcar ') + (it.texto || 'o item ' + (i + 1))} />
            <input ref={el => { campos.current[i] = el; }} type="text" className="tdl-check-texto" value={it.texto} maxLength={MAIOR_ITEM}
              placeholder="Item" aria-label={'Item ' + (i + 1)}
              onChange={e => trocar(i, { texto: e.target.value })}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); inserir(i); }
                else if (e.key === 'Backspace' && !it.texto) { e.preventDefault(); tirar(i, true); }
              }} />
            <BotaoIcone pequeno icone="x" titulo={'Tirar ' + (it.texto ? '"' + it.texto + '"' : 'o item')} onClick={() => tirar(i)} />
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-ghost btn-sm tdl-check-mais" onClick={() => inserir(itens.length - 1)}>
        <Icone nome="plus" />Adicionar item
      </button>
    </div>
  );
}

/** o texto livre da descrição (sem as linhas do checklist), para a caixa e para o texto só de ler */
export const textoSemChecklist = (descricao: string) => c.separar(descricao).texto;
/** o texto livre trocado, com os itens do checklist mantidos */
export const comTextoNovo = (descricao: string, texto: string) => c.juntar(texto, c.separar(descricao).itens);
