// O checklist nos Detalhes da tarefa (Vitor, 02/12/2026: "Na descrição da tarefa, coloque a opção check list"). Os itens
// moram no texto da descrição (tarefas.checklist: "- [ ] fazer" / "- [x] feito"); aqui a caixa do texto livre, o botão
// Checklist ao lado do rótulo e a lista com a caixinha, o texto e o × de cada item. Enter cria o próximo item, Backspace no
// item vazio o tira e volta para o de cima. Só para ler (a concluída, ou de quem não muda), as caixinhas desligadas.
import { tarefas } from '@nads/core';
import { BotaoIcone, Icone, MenuSuspenso, useRetorno } from '@nads/ui';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNovidade } from '../../../../../comum/novidades';
import { useQuemObserva } from './useQuemObserva';

const c = tarefas.checklist;
type Item = tarefas.checklist.ItemDoChecklist;
const MAIOR_ITEM = c.MAIOR_ITEM;
type QuandoComentou = (item: string, texto: string, autor: { uid: string; nome: string }) => string;
/** os nomes de quem escreveu esse comentário, pelo histórico (o mais recente primeiro) */
type QuemObservou = (item: string, texto: string) => string[];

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
function ItemDeConta({ conta, quandoComentou, quemObservou, autorPadrao, feito, onFeito, onObservacao, onMinhaObservacao, onTirar, campo, onEnter, quem, marcou }: {
  /** de quem é a observação que não diz quem escreveu */ autorPadrao?: string;
  /** a hora do comentário que não a traz */ quandoComentou?: QuandoComentou;
  /** quem escreveu o comentário, pelo histórico */ quemObservou?: QuemObservou;
  /** quem marcou e quando */ marcou?: { por: string; em: string };
  /** só para ler, mas quem recebe escreve a observação dele (grava ao sair do campo) */ onMinhaObservacao?: (obs: string) => void;
  conta: tarefas.checklist.ContaDoItem; feito: boolean; onFeito?: (v: boolean) => void; onObservacao?: (obs: string) => void; onTirar?: () => void;
  campo?: (el: HTMLTextAreaElement | null) => void; onEnter?: () => void; quem?: ReactNode;
}) {
  const { toast } = useRetorno();
  // a que já está separada aparece separada mesmo com a novidade desligada (senão o código da marca apareceria no texto)
  const separada = useQuemObserva().ligado || conta.observacao.includes('@obs{');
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
        {separada
          ? <ObservacoesPorPessoa conta={conta} quandoComentou={quandoComentou} quemObservou={quemObservou} autorPadrao={autorPadrao} marcou={feito ? marcou : undefined} onMudar={onObservacao} onMinha={onMinhaObservacao} />
          : onObservacao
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

/**
 * A observação de cada pessoa na conta (Vitor, 11/12/2026: "Tem observacoes que eu faco e que clara faz, tem como separar isso?"):
 * dentro de um dropdown no item ("deixe em dropdown no check"), com quem marcou; fechado, as fotos de quem escreveu. Cada um escreve só a sua; a dos outros é para ler. A de antes não diz de quem é:
 * fica com quem criou a tarefa.
 */
function ObservacoesPorPessoa({ conta, quandoComentou, quemObservou, marcou, autorPadrao, onMudar, onMinha }: {
  marcou?: { por: string; em: string };
  /** a hora do comentário que não a traz */ quandoComentou?: QuandoComentou;
  /** quem escreveu o comentário, pelo histórico */ quemObservou?: QuemObservou;
  /** de quem é a observação de antes, que não diz quem escreveu: quem criou a tarefa (Vitor, 11/12/2026: "ja coloca minha foto") */ autorPadrao?: string;
  conta: tarefas.checklist.ContaDoItem; onMudar?: (obs: string) => void; onMinha?: (obs: string) => void;
}) {
  const { eu, de, uidDe } = useQuemObserva();
  const { modal } = useRetorno();
  // todos à vista (Vitor, 17/12/2026: "abra com tudo aberto, os dropdowns, estou clicando manualmente")
  const [aberto, setAberto] = useState(true);
  // o comentário que se escreve agora: o número dele, ou o novo
  const [escrevendo, setEscrevendo] = useState<number | 'novo' | null>(null);
  const { semAutor } = c.observacoesDaConta(conta.observacao);
  const nomeDoItem = (conta.codigo + ' ' + conta.nome).trim();
  // de quem é o comentário: o do histórico ("Observou em …", de quem salvou); o gravado vale se a pessoa dele também o escreveu; sem
  // nada no histórico, o gravado e, no de antes das marcas, quem criou a tarefa
  const quemFoi = (texto: string, gravado?: string) => {
    const nomes = quemObservou?.(nomeDoItem, texto) ?? [];
    if (!nomes.length) return gravado || autorPadrao || eu?.uid || '';
    if (gravado && nomes.includes(de(gravado).nome)) return gravado;
    return uidDe(nomes[0]) || gravado || autorPadrao || eu?.uid || '';
  };
  const dono = semAutor ? quemFoi(semAutor) : '';
  const observacao = semAutor && dono ? c.comAutor(conta.observacao, dono) : conta.observacao;
  const todos = c.observacoesDaConta(observacao).porPessoa.map((x, n) => { const uid = quemFoi(x.texto, x.uid); return { ...x, uid, n,
    em: x.em || quandoComentou?.(nomeDoItem, x.texto, { uid, nome: de(uid).nome }) || '' }; });
  const escrever = onMudar ?? onMinha;
  if (!todos.length && !marcou && !(escrever && eu)) return null;
  const quandoFoi = (em: string, ano = false) => new Date(em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', ...(ano ? { year: 'numeric' as const } : {}), hour: '2-digit', minute: '2-digit' });
  const foto = (uid: string) => { const p = de(uid); return <span className="pessoa-foto tdl-obs-foto" title={p.nome} aria-hidden="true">{p.foto ? <img src={p.foto} alt="" /> : p.iniciais}</span>; };
  // a foto só mostra quem escreveu, sem trocar (Vitor, 11/12/2026: "essa clicada na foto, tira isso, deve ser so o usuario")
  const quem = (uid: string) => <span className="tdl-obs-quem" title={de(uid).nome}>{foto(uid)}<span className="sr-only">{de(uid).nome}</span></span>;
  // o último fica sempre à vista, com a foto e o comentário ("deixa a ultima sempre aparecendo"); os outros abrem no Ver mais
  const linhas = aberto ? todos : todos.slice(-1);
  const escondidos = todos.length - 1;
  const excluir = async (n: number) => {
    const ok = await modal<boolean>({ titulo: 'Excluir o comentário?', texto: todos[n].texto,
      botoes: [{ rotulo: 'Excluir', valor: true, variante: 'btn-danger' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }] });
    if (ok) escrever?.(c.comComentarioTrocado(observacao, n, ''));
  };
  // na mesma linha do último comentário (Vitor, 11/12/2026: "deixa o botao, ver mais, na mesma linha do ultimo comentario")
  const botoes = (
    <span className="tdl-obs-botoes">
      {marcou && <span className="tdl-obs-marcou" title={'Marcado por ' + marcou.por + ' em ' + quandoFoi(marcou.em, true)}><Icone nome="check" />{marcou.por.split(' ')[0]}</span>}
      {escondidos > 0 && (
        <button type="button" className={'tdl-obs-abrir' + (aberto ? ' aberto' : '')} aria-expanded={aberto} onClick={() => setAberto(v => !v)}>
          {aberto ? 'Ver menos' : 'Ver mais (' + escondidos + ')'}<Icone nome="caretDown" />
        </button>
      )}
      {escrever && eu && escrevendo !== 'novo' && (
        <button type="button" className="tdl-obs-abrir tdl-obs-comentar" onClick={() => setEscrevendo('novo')} title="Adicionar comentário" aria-label={'Adicionar comentário na conta ' + conta.codigo}><Icone nome="mensagem" /></button>
      )}
    </span>
  );
  return (
    // sem comentário nenhum, nem quem marcou: a lista não ocupa uma linha em branco, só o botão de comentar à direita (17/12/2026)
    <div className={'tdl-obs-lista' + (!linhas.length && !marcou && escrevendo !== 'novo' ? ' vazia' : '')}>
      {linhas.map((x, k) => (
        <div key={x.n} className="tdl-obs">
          {quem(x.uid)}
          {escrevendo === x.n
            ? <CaixaDoComentario valor={x.texto} conta={conta.codigo} onSair={t => { setEscrevendo(null); if (t !== null && t !== x.texto) escrever?.(c.comComentarioTrocado(observacao, x.n, t)); }} />
            : <>
              <p className="tdl-cc-obs">{x.texto}</p>
              {x.em && <time className="tdl-obs-quando num" dateTime={x.em} title={quandoFoi(x.em, true)}>{quandoFoi(x.em)}</time>}
              {/* só quem escreveu edita e exclui (Vitor, 11/12/2026) */}
              {escrever && eu?.uid === x.uid && (
                <span className="tdl-obs-acoes">
                  <BotaoIcone pequeno icone="lapis" titulo="Editar o comentário" onClick={() => setEscrevendo(x.n)} />
                  <BotaoIcone pequeno icone="lixeira" titulo="Excluir o comentário" onClick={() => void excluir(x.n)} />
                </span>
              )}
              {k === linhas.length - 1 && botoes}
            </>}
        </div>
      ))}
      {escrevendo === 'novo' && eu && (
        <div className="tdl-obs">
          <span className="tdl-obs-quem">{foto(eu.uid)}</span>
          <CaixaDoComentario valor="" conta={conta.codigo} onSair={t => { setEscrevendo(null); if (t) escrever?.(c.comComentario(observacao, eu.uid, t, c.horaDaObservacao())); }} />
        </div>
      )}
      {!linhas.length && botoes}
    </div>
  );
}

/** A caixa de escrever o comentário: Enter ou sair dela grava, Esc desiste (null); a vazia não muda nada. */
function CaixaDoComentario({ valor, conta, onSair }: { valor: string; conta: string; onSair: (texto: string | null) => void }) {
  const [texto, setTexto] = useState(valor);
  const caixa = useRef<HTMLTextAreaElement | null>(null);
  const saiu = useRef(false);
  useEffect(() => { const el = caixa.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, []);
  useEffect(() => { const el = caixa.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }, [texto]);
  // Esc = desistiu (null); vazio + OK/sair = '' (sem comentário: o que já existia sai, e o novo não nasce; Vitor, 17/12/2026)
  const sair = (t: string | null) => { if (saiu.current) return; saiu.current = true; onSair(t === null ? null : t.replace(/\s+/g, ' ').trim()); };
  return (
    <textarea ref={caixa} rows={1} className="tdl-cc-obs" value={texto} placeholder="Escreva o comentário e aperte Enter" maxLength={MAIOR_ITEM}
      aria-label={'Comentário da conta ' + conta} onChange={e => setTexto(e.target.value)} onBlur={() => sair(texto)}
      onKeyDown={e => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sair(texto); }
        // o Esc desiste só do comentário, sem fechar a tarefa
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); sair(null); }
      }} />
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

export function ChecklistDaTarefa({ descricao, onMudar, maior, pessoas = [], escolheQuem = false, podeMarcar, onMarcar, onObservar, quandoComentou, quemObservou, autorPadrao, quemMarcou, marcadoEm = () => '' }: { descricao: string; onMudar?: (descricao: string) => void; maior?: number;
  /** só para ler, mas quem recebe marca o check dos itens dele (10/12/2026) */
  podeMarcar?: (item: Item) => boolean; onMarcar?: (i: number, feito: boolean) => void;
  /** quem recebe escreve a observação dele na conta: o texto novo do item inteiro */
  onObservar?: (i: number, textoDoItem: string) => void;
  /** quem marcou cada conta e quando, pelo código */
  /** quem criou a tarefa: o dono das observações de antes, que não dizem quem escreveu */
  autorPadrao?: string;
  /** a hora do comentário que não a traz */
  quandoComentou?: QuandoComentou;
  /** quem escreveu cada comentário, pelo histórico */
  quemObservou?: QuemObservou;
  /** quando o item foi marcado ('' = não se sabe): o feito some 24 horas depois */
  marcadoEm?: (item: Item) => string;
  quemMarcou?: ReadonlyMap<string, { por: string; em: string }>;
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
  // os feitos apagados e embaixo; os de mais de 24 horas saem da vista (a novidade 'checklist-feitas-descem'; 11/12/2026)
  const descem = useNovidade('checklist-feitas-descem');
  const [verSumidos, setVerSumidos] = useState(false);
  if (!itens.length) return null;
  const ordem = c.emOrdem(itens, marcadoEm, Date.now());
  const naTela = descem ? [...ordem.pendentes, ...ordem.feitos, ...(verSumidos ? ordem.sumidos : [])] : itens.map((item, i) => ({ item, i }));
  const sumidos = descem && ordem.sumidos.length > 0 && (
    <button type="button" className="btn btn-ghost btn-sm tdl-check-sumidos" aria-expanded={verSumidos} onClick={() => setVerSumidos(v => !v)}>
      {verSumidos ? 'Esconder as feitas há mais de 24 horas' : ordem.sumidos.length === 1 ? 'Ver 1 feita há mais de 24 horas' : 'Ver ' + ordem.sumidos.length + ' feitas há mais de 24 horas'}
    </button>
  );
  // o título do grupo em cima do primeiro item dele: entre os pendentes e, de novo, entre os feitos
  const tituloEm = (n: number) => {
    const { item } = naTela[n], antes = naTela[n - 1]?.item;
    if (!item.grupo || (antes?.grupo === item.grupo && (!descem || antes.feito === item.feito))) return null;
    const doGrupo = itens.filter(x => x.grupo === item.grupo), feitos = doGrupo.filter(x => x.feito).length;
    const m = /^(\d[\d.]*) (.+)$/.exec(item.grupo);
    return (
      <li className={'tdl-check-grupo' + (descem && item.feito ? ' feitas' : '')}>
        <strong title={item.grupo}>{m ? m[2] : item.grupo}</strong>
        <span className="num">{feitos}/{doGrupo.length}</span>
      </li>
    );
  };
  const classe = 'tdl-checklist' + (descem ? ' feitas-descem' : '');

  if (!onMudar) return (
    <>
    <ul className={classe + ' so-ler'} aria-label="Checklist">
      {naTela.map(({ item: it, i }, n) => {
        const linha = (() => {
        const conta = c.contaDoItem(it.texto);
        const quem = pessoas.length ? <QuemDoItem pessoas={pessoas} quem={it.quem} /> : null;
        const marca = !!onMarcar && !!podeMarcar?.(it);
        if (conta) return <ItemDeConta key={i} conta={conta} quandoComentou={quandoComentou} quemObservou={quemObservou} autorPadrao={autorPadrao} marcou={quemMarcou?.get(c.nomeNoHistorico(it.texto))} feito={it.feito} quem={quem} onFeito={marca ? v => onMarcar(i, v) : undefined}
          onMinhaObservacao={marca && onObservar ? obs => onObservar(i, c.itemComObservacao(conta, obs)) : undefined} />;
        return (
          <li key={i} className={it.feito ? 'feito' : ''}>
            <input type="checkbox" checked={it.feito} disabled={!marca} onChange={marca ? e => onMarcar(i, e.target.checked) : undefined} aria-label={it.texto || 'Item ' + (i + 1)} />
            <span className="tdl-check-texto">{it.texto || <span className="fraco">(sem texto)</span>}</span>
            {quem}
          </li>
        );
        })();
        return <Fragment key={i}>{tituloEm(n)}{linha}</Fragment>;
      })}
    </ul>
    {sumidos}
    </>
  );

  const gravar = (novos: Item[]) => {
    const d = c.juntar(texto, novos);
    if (maior && d.length > maior && d.length > descricao.length) return;
    onMudar(d);
  };
  const trocar = (i: number, item: Partial<Item>) => gravar(itens.map((x, k) => (k === i ? { ...x, ...item } : x)));
  const inserir = (depoisDe: number, noGrupo = true) => {
    const grupo = noGrupo ? itens[depoisDe]?.grupo : undefined;
    gravar([...itens.slice(0, depoisDe + 1), { feito: false, texto: '', ...(grupo ? { grupo } : {}) }, ...itens.slice(depoisDe + 1)]);
    setFoco(depoisDe + 1);
  };
  const tirar = (i: number, focar = false) => {
    gravar(itens.filter((_, k) => k !== i));
    if (focar && i > 0) setFoco(i - 1);
  };

  return (
    <div className="tdl-checklist-caixa">
      <ul className={classe} aria-label="Checklist">
        {naTela.map(({ item: it, i }, n) => {
          const linha = (() => {
          const conta = c.contaDoItem(it.texto);
          const quem = pessoas.length ? <QuemDoItem pessoas={pessoas} quem={it.quem} onQuem={escolheQuem ? u => trocar(i, { quem: u }) : undefined} /> : null;
          if (conta) return (
            <ItemDeConta key={i} conta={conta} quandoComentou={quandoComentou} quemObservou={quemObservou} autorPadrao={autorPadrao} marcou={quemMarcou?.get(c.nomeNoHistorico(it.texto))} feito={it.feito} quem={quem} onFeito={v => trocar(i, { feito: v })}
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
          })();
          return <Fragment key={i}>{tituloEm(n)}{linha}</Fragment>;
        })}
      </ul>
      {sumidos}
      <button type="button" className="btn btn-ghost btn-sm tdl-check-mais" onClick={() => inserir(itens.length - 1, false)}>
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
