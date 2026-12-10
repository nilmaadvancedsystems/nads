// O checklist nos Detalhes da tarefa (Vitor, 02/12/2026: "Na descrição da tarefa, coloque a opção check list"). Os itens
// moram no texto da descrição (tarefas.checklist: "- [ ] fazer" / "- [x] feito"); aqui a caixa do texto livre, o botão
// Checklist ao lado do rótulo e a lista com a caixinha, o texto e o × de cada item. Enter cria o próximo item, Backspace no
// item vazio o tira e volta para o de cima. Só para ler (a concluída, ou de quem não muda), as caixinhas desligadas.
import { tarefas } from '@nads/core';
import { BotaoIcone, Icone, MenuSuspenso, useRetorno } from '@nads/ui';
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

/**
 * O item de conta do balancete em duas linhas (Vitor, 04/12/2026: "conta (tem que ter algo para copiar), conta, saldo e observação
 * mais separados"): em cima o código (clica e copia), o nome da conta e o saldo com o D/C; embaixo a observação inteira, que
 * quebra linha. Quem muda escreve só a observação; o texto gravado continua "Revisar 10101 Caixa (155.264,37 D): …".
 */
function ItemDeConta({ conta, feito, onFeito, onObservacao, onTirar, campo, onEnter, quem }: {
  conta: tarefas.checklist.ContaDoItem; feito: boolean; onFeito?: (v: boolean) => void; onObservacao?: (obs: string) => void; onTirar?: () => void;
  campo?: (el: HTMLTextAreaElement | null) => void; onEnter?: () => void; quem?: ReactNode;
}) {
  const { toast } = useRetorno();
  const copiar = () => {
    const ok = () => toast('Conta ' + conta.codigo + ' copiada.');
    // sem a permissão da área de transferência (a aba sem foco, o navegador de dentro de um app): o jeito antigo, por uma caixa escondida
    const peloJeitoAntigo = () => {
      const t = document.createElement('textarea');
      t.value = conta.codigo; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      let foi: boolean;
      try { foi = document.execCommand('copy'); } catch { foi = false; }
      t.remove();
      if (foi) ok(); else toast('Não consegui copiar; selecione o código.');
    };
    if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(conta.codigo).then(ok, peloJeitoAntigo);
    else peloJeitoAntigo();
  };
  const caixa = useRef<HTMLTextAreaElement | null>(null);
  // a caixa da observação cresce com o texto (sem barra de rolagem)
  useEffect(() => { const el = caixa.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }, [conta.observacao]);
  return (
    <li className={'tdl-check-conta' + (feito ? ' feito' : '')}>
      <input type="checkbox" checked={feito} disabled={!onFeito} onChange={e => onFeito?.(e.target.checked)}
        aria-label={(feito ? 'Desmarcar ' : 'Marcar ') + 'a conta ' + conta.codigo + ' ' + conta.nome} />
      <div className="tdl-cc">
        <div className="tdl-cc-topo">
          <button type="button" className="tdl-cc-codigo num" onClick={copiar} title={'Copiar o código ' + conta.codigo}>
            {conta.codigo}<Icone nome="copiar" />
          </button>
          <span className="tdl-cc-nome" title={conta.nome}>{conta.nome || '—'}</span>
          <span className={'tdl-cc-saldo num' + (conta.dc ? ' dc-' + conta.dc.toLowerCase() : '')}
            title={'Saldo no balancete' + (conta.dc === 'D' ? ' (devedor)' : conta.dc === 'C' ? ' (credor)' : '')}>
            R$ {conta.saldo}{conta.dc ? ' ' + conta.dc : ''}
          </span>
        </div>
        {onObservacao
          ? <textarea ref={el => { caixa.current = el; campo?.(el); }} rows={1} className="tdl-cc-obs" value={conta.observacao} placeholder="Observação"
              aria-label={'Observação da conta ' + conta.codigo} maxLength={MAIOR_ITEM}
              onChange={e => onObservacao(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onEnter?.(); } }} />
          : conta.observacao && <p className="tdl-cc-obs">{conta.observacao}</p>}
      </div>
      {quem}
      {onTirar && <BotaoIcone pequeno icone="x" titulo={'Tirar a conta ' + conta.codigo} onClick={onTirar} />}
    </li>
  );
}

// o item que acabou de nascer pelo botão Checklist pega o foco (o botão fica no rótulo, fora da lista)
let focoPedido: number | null = null;
const pedirFoco = (i: number) => { focoPedido = i; };

/** O botão Checklist dentro da caixa da descrição (Vitor, 10/12/2026: "coloca descricao normal, a pessoa escolhe dentro da box se vai
 *  ser checklist"): começa o checklist com o primeiro item em branco, o foco nele. */
export function BotaoChecklistNaCaixa({ descricao, onMudar }: { descricao: string; onMudar: (descricao: string) => void }) {
  const { texto, itens } = c.separar(descricao);
  if (itens.length) return null;
  return (
    <button type="button" className="btn btn-ghost btn-sm tdl-check-na-caixa" title="Pôr uma lista de itens para marcar"
      onClick={() => { pedirFoco(0); onMudar(c.juntar(texto, [{ feito: false, texto: '' }])); }}>
      <Icone nome="checklist" />Checklist
    </button>
  );
}

/** a lista dos itens: editável com onMudar; sem ele, só para ler */
/** quem pode responder por um item (as pessoas da tarefa em conjunto) */
export interface PessoaDoItem { uid: string; nome: string; foto: string | null; iniciais: string; voce?: boolean }

/**
 * O responsável do item na tarefa em conjunto (Vitor, 10/12/2026: "o criador da tarefa deve colocar quem e o responsavel em cada linha
 * do checklist, junto tbm essa funcao do balancete"): a foto de quem responde; quem cria escolhe no menu, os outros só veem.
 */
function QuemDoItem({ pessoas, quem, onQuem }: { pessoas: readonly PessoaDoItem[]; quem?: string; onQuem?: (uid: string | undefined) => void }) {
  const p = pessoas.find(x => x.uid === quem);
  const foto = p ? <span className="pessoa-foto tdl-check-quem-foto" aria-hidden="true">{p.foto ? <img src={p.foto} alt="" /> : p.iniciais}</span>
    : <span className="tdl-check-quem-vazio" aria-hidden="true"><Icone nome="usuario" /></span>;
  if (!onQuem) return p ? <span className="tdl-check-quem" title={'Responsável: ' + p.nome}>{foto}</span> : null;
  return (
    <MenuSuspenso rotulo={foto} className="btn btn-ghost btn-so-icone tdl-check-quem" titulo="Quem responde por este item" dica={p ? 'Responsável: ' + p.nome : 'Escolher o responsável'} flutuante direita largura={240}
      itens={[
        ...pessoas.map(x => ({ rotulo: x.nome + (x.voce ? ' (você)' : ''), marcado: x.uid === quem, onClick: () => onQuem(x.uid) })),
        ...(quem ? ['separador' as const, { rotulo: 'Sem responsável', icone: 'x' as const, onClick: () => onQuem(undefined) }] : []),
      ]} />
  );
}

export function ChecklistDaTarefa({ descricao, onMudar, maior, pessoas = [], escolheQuem = false, podeMarcar, onMarcar }: { descricao: string; onMudar?: (descricao: string) => void; maior?: number;
  /** só para ler, mas quem recebe marca o check dos itens dele (10/12/2026) */
  podeMarcar?: (item: Item) => boolean; onMarcar?: (i: number, feito: boolean) => void;
  /** a tarefa em conjunto: as pessoas que podem responder por cada item (vazio: sem o responsável); escolheQuem = quem criou, que escolhe */
  pessoas?: readonly PessoaDoItem[]; escolheQuem?: boolean }) {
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
      {itens.map((it, i) => {
        const conta = c.contaDoItem(it.texto);
        const quem = pessoas.length ? <QuemDoItem pessoas={pessoas} quem={it.quem} /> : null;
        const marca = !!onMarcar && !!podeMarcar?.(it);
        if (conta) return <ItemDeConta key={i} conta={conta} feito={it.feito} quem={quem} onFeito={marca ? v => onMarcar(i, v) : undefined} />;
        return (
          <li key={i} className={it.feito ? 'feito' : ''}>
            <input type="checkbox" checked={it.feito} disabled={!marca} onChange={marca ? e => onMarcar(i, e.target.checked) : undefined} aria-label={it.texto || 'Item ' + (i + 1)} />
            <span className="tdl-check-texto">{it.texto || <span className="fraco">(sem texto)</span>}</span>
            {quem}
          </li>
        );
      })}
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
        {itens.map((it, i) => {
          const conta = c.contaDoItem(it.texto);
          const quem = pessoas.length ? <QuemDoItem pessoas={pessoas} quem={it.quem} onQuem={escolheQuem ? u => trocar(i, { quem: u }) : undefined} /> : null;
          if (conta) return (
            <ItemDeConta key={i} conta={conta} feito={it.feito} quem={quem} onFeito={v => trocar(i, { feito: v })}
              onObservacao={obs => trocar(i, { texto: c.itemComObservacao(conta, obs) })} onTirar={() => tirar(i)} onEnter={() => inserir(i)}
              campo={el => { campos.current[i] = el as unknown as HTMLInputElement; }} />
          );
          return (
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
            {quem}
            <BotaoIcone pequeno icone="x" titulo={'Tirar ' + (it.texto ? '"' + it.texto + '"' : 'o item')} onClick={() => tirar(i)} />
          </li>
          );
        })}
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

/**
 * O atalho do checklist na caixa da descrição, como no Obsidian (Vitor, 10/12/2026: "tipo o obsidian... faz isso mais intuitivo"):
 * a linha que começa com "[] ", "[ ] " ou "- [ ] " vira item do checklist (o resto da linha é o texto do item), e o foco vai
 * para ele. Sem o atalho, null (o texto entra como sempre).
 */
export function comAtalhoDeChecklist(descricao: string, novoTexto: string): string | null {
  const linhas = novoTexto.split('\n');
  const atalho = /^\s*(?:-\s*)?\[\s?\]\s(.*)$/;
  const i = linhas.findIndex(l => atalho.test(l));
  if (i < 0) return null;
  const m = linhas[i].match(atalho)!;
  const item = (m[1] ?? '').trim();
  const resto = [...linhas.slice(0, i), ...linhas.slice(i + 1)].join('\n').replace(/\n+$/, '');
  const { itens } = c.separar(descricao);
  pedirFoco(itens.length);
  return c.juntar(resto, [...itens, { feito: false, texto: item }]);
}
