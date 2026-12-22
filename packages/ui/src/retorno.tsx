// Retorno ao usuário: toast (fica 4 s) e modal (pergunta com botões, devolve a escolha).
// Os avisos (01/10/2026, no estilo do Sonner): empilham no canto — o mais novo na frente, os de trás menores e um pouco
// acima (até 3 à vista); com o mouse em cima, a pilha abre em leque e o tempo para; com a aba escondida também para.
// Origem: conferencia.html toast/modal (~L1425-1448). O ViewModel pede com useRetorno();
// quem desenha é daqui.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { animar, apagarFundo, ENTRAR, origemDe, paramsDaPilha, paramsDoAvisoQueChega, sairComo, semMovimento, voltarParaOrigem } from './animacao';
import { Icone, type NomeIcone } from './icones';
import { BotaoFechar } from './componentes';
import { useJanela } from './janela';

export interface BotaoModal<T> {
  rotulo: string; valor: T; variante?: 'btn-primary' | 'btn-outline' | 'btn-danger';
  /** uma classe a mais no botão (12/11/2026: o "Pedir desligamento" da Área do Cliente, em vermelho sem o fundo) */
  classe?: string;
  /** roda no próprio clique, antes de fechar (ex.: abrir uma aba nova, que o navegador só deixa no clique) */
  aoClicar?: () => void;
}

export interface OpcoesModal<T> {
  icone?: NomeIcone;
  titulo: string;
  /** texto simples */
  texto?: string;
  /** texto com <b>/<br> montado pelo próprio sistema (nunca com dado de fora sem escapar) */
  html?: string;
  botoes: BotaoModal<T>[];
  /** fundo embaçado e não fecha fora (pergunta obrigatória) */
  obrigatoria?: boolean;
  /** modal de sucesso (check verde grande) */
  tom?: 'ok';
  /** fecha sozinho depois de X ms devolvendo este valor (com a barrinha verde) */
  fecharEm?: { ms: number; valor: T };
  /** conteúdo livre (ex.: seletor de tema) */
  corpo?: ReactNode;
}

/**
 * Toda janela no desenho do "Tudo certo!" (Vitor, 02/10/2026: "redesenhe todas no mesmo padrão do JN-01"): o ícone numa
 * bolinha, o título, o texto e os botões no centro. A cor da bolinha diz o tom: verde (deu certo), laranja (aviso, ⚠),
 * cinza (as outras).
 */
export function classeDaJanela(o: { tom?: 'ok'; icone?: NomeIcone }): string {
  return 'modal modal-centro' + (o.tom === 'ok' ? ' modal-ok' : o.icone === 'alert' ? ' modal-aviso' : '');
}

/**
 * A ordem dos botões na janela (Vitor, 02/10/2026: "cancelar sempre na direita"): primeiro as ações, por último o de
 * desistir (o de borda, sem cor: Cancelar, Agora não, Não). Quem chama pode mandar em qualquer ordem.
 */
export function ordemDosBotoes<T extends { variante?: string }>(botoes: readonly T[]): T[] {
  const desiste = (b: T) => !b.variante || b.variante === 'btn-outline';
  return [...botoes.filter(b => !desiste(b)), ...botoes.filter(desiste)];
}

/** o botão de desistir: com um botão só, é ele; com vários, o contornado (nem o principal nem o de apagar) */
const botaoDeDesistir = <T,>(botoes: readonly BotaoModal<T>[]) => (botoes.length === 1 ? botoes[0] : botoes.find(b => (b.variante || 'btn-outline') === 'btn-outline'));
/** o Cancelar (ou Voltar), que não aparece: o × no canto faz o papel dele */
const botaoCancelar = <T,>(botoes: readonly BotaoModal<T>[]) => botoes.find(b => /^(Cancelar|Voltar)$/.test(b.rotulo));

/** O botão que o × representa: o valor dele é a resposta de quem desiste. Sem ele (ou obrigatória), só saindo por um botão. */
export function saidaDaJanela<T>(o: Pick<OpcoesModal<T>, 'botoes' | 'obrigatoria'>): BotaoModal<T> | undefined {
  return o.obrigatoria ? undefined : botaoCancelar(o.botoes) || botaoDeDesistir(o.botoes);
}

/**
 * Um aviso (Vitor, 02/10/2026: "são apenas avisos, onde o usuário não precisa ter uma ação"): a barrinha no topo da tela
 * (o desenho dos avisos, AV-04) com o ícone, o título em negrito, o texto ao lado e o ×. O de "deu certo" some em 3,7 s;
 * os outros, em 8 s (ou no ×).
 */
export interface OpcoesAviso { titulo: string; texto?: string; tom?: 'ok' | 'erro' | 'info'; icone?: NomeIcone }

export interface Retorno {
  toast(mensagem: string): void;
  modal<T>(o: OpcoesModal<T>): Promise<T>;
  aviso(o: OpcoesAviso): void;
}

const Ctx = createContext<Retorno | null>(null);

export function useRetorno(): Retorno {
  const r = useContext(Ctx);
  if (!r) throw new Error('useRetorno fora do RetornoProvider');
  return r;
}

interface ModalAberto { id: number; o: OpcoesModal<unknown>; resolver: (v: unknown) => void }
let proximaJanela = 0;

export function RetornoProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; texto: string }[]>([]);
  const [aberto, setAberto] = useState<ModalAberto | null>(null);
  const seq = useRef(0);

  // o tempo de cada aviso: quanto falta e desde quando está correndo (pausa com o mouse em cima e com a aba escondida)
  const relogios = useRef(new Map<number, { falta: number; desde: number; t: ReturnType<typeof setTimeout> | null }>());
  const pausado = useRef(false);
  const [leque, setLeque] = useState(false);
  const regiao = useRef<HTMLDivElement>(null);

  const tirar = useCallback((id: number) => {
    relogios.current.delete(id);
    // sai por onde entrou (desce e apaga); só então sai da lista
    const el = regiao.current?.querySelector<HTMLElement>('[data-toast="' + id + '"]');
    if (el) el.setAttribute('data-saindo', '');
    setToasts(t => t.slice());   // a pilha se rearruma sem ele já agora
    const fora = () => setToasts(t => t.filter(x => x.id !== id));
    if (!el) { fora(); return; }
    animar(el, { opacity: 0, translateY: el.offsetHeight + 24, scale: 0.95, duration: 320, ease: ENTRAR, composition: 'replace', onComplete: fora });
  }, []);
  const correr = useCallback((id: number) => {
    const r = relogios.current.get(id);
    if (!r || pausado.current) return;
    r.desde = Date.now();
    r.t = setTimeout(() => tirar(id), r.falta);
  }, [tirar]);
  const pausar = useCallback((sim: boolean) => {
    if (pausado.current === sim) return;
    pausado.current = sim;
    for (const [id, r] of relogios.current) {
      if (sim) { if (r.t) clearTimeout(r.t); r.t = null; r.falta = Math.max(800, r.falta - (Date.now() - r.desde)); }
      else correr(id);
    }
  }, [correr]);
  useEffect(() => {
    const ver = () => pausar(document.hidden);
    document.addEventListener('visibilitychange', ver);
    return () => document.removeEventListener('visibilitychange', ver);
  }, [pausar]);

  const toast = useCallback((texto: string) => {
    const id = ++seq.current;
    setToasts(t => t.concat({ id, texto }));
    relogios.current.set(id, { falta: 4000, desde: Date.now(), t: null });
    correr(id);
  }, [correr]);

  // a pilha: o mais novo na frente (embaixo); os de trás 12 px acima e 5% menores, até 3 à vista; no leque, um acima do
  // outro com 8 px entre eles. O que acabou de chegar sobe de baixo.
  const vistos = useRef(new Set<number>());
  useLayoutEffect(() => {
    const reg = regiao.current;
    if (!reg) return;
    const els = Array.from(reg.querySelectorAll<HTMLElement>('.toast:not([data-saindo])')).reverse();
    let acima = 0;
    els.forEach((el, i) => {
      const id = Number(el.dataset.toast);
      const lugar = { translateY: leque ? -acima : -i * 12, scale: leque ? 1 : Math.max(0.85, 1 - i * 0.05), opacity: i < 3 ? 1 : 0 };
      acima += el.offsetHeight + 8;
      el.style.zIndex = String(100 - i);
      if (!vistos.current.has(id)) {
        vistos.current.add(id);
        animar(el, paramsDoAvisoQueChega(el.offsetHeight));
      } else if (semMovimento()) {
        animar(el, { opacity: lugar.opacity });
        el.style.transform = 'translateY(' + lugar.translateY + 'px) scale(' + lugar.scale + ')';
      } else {
        animar(el, { ...lugar, ...paramsDaPilha(), composition: 'replace' });
      }
    });
    // a região tem a altura do que está à vista (o mouse continua "em cima" enquanto o leque está aberto)
    reg.style.height = (leque ? Math.max(0, acima - 8) : els[0]?.offsetHeight || 0) + 'px';
  }, [toasts, leque]);

  // toda pergunta termina (22/12/2026): a janela que chega com outra na tela toma o lugar dela, e a de antes responde o que
  // a pessoa já clicou (a janela ainda saindo) ou, sem clique, como desistiu (o ×). A que não dá para dispensar fica, e a
  // nova espera na fila até ela fechar.
  const atual = useRef<ModalAberto | null>(null);
  const escolha = useRef<{ valor: unknown } | null>(null);
  const fila = useRef<ModalAberto[]>([]);
  const mostrar = useCallback((a: ModalAberto | null) => { atual.current = a; escolha.current = null; setAberto(a); }, []);
  const modal = useCallback(<T,>(o: OpcoesModal<T>) => new Promise<T>(res => {
    const nova: ModalAberto = { id: ++proximaJanela, o: o as OpcoesModal<unknown>, resolver: v => res(v as T) };
    const antes = atual.current;
    const resposta = antes && (escolha.current || saidaDaJanela(antes.o));
    if (antes && !resposta) { fila.current.push(nova); return; }
    mostrar(nova);
    if (antes && resposta) antes.resolver(resposta.valor);
  }), [mostrar]);
  const escolher = useCallback((a: ModalAberto, valor: unknown) => { if (atual.current === a) escolha.current = { valor }; }, []);
  const fechar = useCallback((a: ModalAberto, v: unknown) => {
    if (atual.current !== a) return;   // já deu lugar a outra (e já respondeu)
    mostrar(fila.current.shift() || null);
    a.resolver(v);
  }, [mostrar]);

  const [avisoAtual, setAviso] = useState<(OpcoesAviso & { id: number }) | null>(null);
  const aviso = useCallback((o: OpcoesAviso) => setAviso({ ...o, id: ++seq.current }), []);
  useEffect(() => {
    if (!avisoAtual) return;
    const t = setTimeout(() => setAviso(a => (a === avisoAtual ? null : a)), avisoAtual.tom === 'ok' ? 3700 : 8000);
    return () => clearTimeout(t);
  }, [avisoAtual]);

  const valor = useMemo<Retorno>(() => ({ toast, modal, aviso }), [toast, modal, aviso]);

  return (
    <Ctx.Provider value={valor}>
      {children}
      {avisoAtual && (
        <div className="imp-aviso aviso-regiao">
          <div className={'imp-aviso-barra aviso-barra ' + (avisoAtual.tom || 'info')} role="status">
            <Icone nome={avisoAtual.icone || (avisoAtual.tom === 'ok' ? 'checkCircle' : avisoAtual.tom === 'erro' ? 'alert' : 'ajuda')} />
            <span><b>{avisoAtual.titulo}</b>{avisoAtual.texto && <span className="hint"> · {avisoAtual.texto}</span>}</span>
            <button type="button" aria-label="Fechar" title="Fechar" onClick={() => setAviso(null)}>×</button>
          </div>
        </div>
      )}
      {aberto && <Modal key={aberto.id} aberto={aberto} escolher={escolher} fechar={fechar} />}
      <div ref={regiao} className="toast-region" aria-live="polite"
        onMouseEnter={() => { setLeque(true); pausar(true); }} onMouseLeave={() => { setLeque(false); pausar(document.hidden); }}>
        {toasts.map(t => <div key={t.id} className="toast" data-toast={t.id}>{t.texto}</div>)}
      </div>
    </Ctx.Provider>
  );
}

function Modal({ aberto, escolher, fechar }: {
  aberto: ModalAberto;
  /** a resposta no próprio clique, antes da saída animada: outra janela que chegue nesse meio-tempo não a troca */
  escolher: (a: ModalAberto, v: unknown) => void;
  fechar: (a: ModalAberto, v: unknown) => void;
}) {
  const { o } = aberto;
  const primeiro = useRef<HTMLButtonElement>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const saindo = useRef(false);
  // a saída (animejs, 01/10/2026): o fundo apaga e a janela sai pelo caminho da entrada, do jeito do app; só então ela fecha
  const fecharAnimado = useCallback((v: unknown) => {
    if (saindo.current) return;
    saindo.current = true;
    escolher(aberto, v);
    const el = raiz.current;
    if (!el) { fechar(aberto, v); return; }
    const janela = el.querySelector<HTMLElement>('.modal');
    // volta para o botão que a abriu (se ele ainda estiver na tela); senão, sai do jeito do app
    const volta = janela ? voltarParaOrigem(janela, origemDe(el)) : null;
    void (volta ? Promise.all([apagarFundo(el), volta]) : Promise.all([sairComo('fundo', el), janela ? sairComo('janela', janela) : null])).then(() => fechar(aberto, v));
  }, [aberto, escolher, fechar]);
  // clicar fora fecha (e a janela volta para o botão) quando dá para saber o que isso quer dizer: com um botão só, é ele;
  // com vários, é o de desistir (o contornado, nem o principal nem o de apagar). Janela obrigatória não fecha por fora.
  const desistir = botaoDeDesistir(o.botoes);
  // sem o botão Cancelar (Vitor, 02/10/2026): o × no canto de cima faz o papel dele; a janela obrigatória não tem ×
  const cancelar = botaoCancelar(o.botoes);
  const botoes = cancelar ? o.botoes.filter(b => b !== cancelar) : o.botoes;
  const saida = saidaDaJanela(o);
  const comX = !!saida;
  const valorDoX = saida?.valor;
  const xRef = useRef<HTMLButtonElement>(null);
  const foraFecha = !o.obrigatoria && !!desistir;
  const valorDeFora = desistir?.valor;
  // o foco: no × quando a ação é de apagar (Enter sem querer não apaga); senão, na primeira ação
  // revisão da UI, 16/10/2026: Esc, foco preso e o foco de volta pela peça useJanela (antes, um Esc à mão por janela); a obrigatória não fecha no Esc
  useJanela(raiz, comX ? () => fecharAnimado(valorDoX) : null);
  useEffect(() => { (botoes.some(b => b.variante === 'btn-danger') && xRef.current ? xRef.current : primeiro.current)?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!o.fecharEm) return;
    const t = setTimeout(() => fecharAnimado(o.fecharEm?.valor), o.fecharEm.ms);
    return () => clearTimeout(t);
  }, [o, fecharAnimado]);
  return (
    <div ref={raiz} data-saida-propria data-fecha-fora={foraFecha ? '' : undefined} className={'modal-overlay' + (o.obrigatoria ? ' modal-blur' : '')}
      onMouseDown={ev => { if (ev.target === ev.currentTarget && foraFecha) fecharAnimado(valorDeFora); }}>
      <div className={classeDaJanela(o)} role="dialog" aria-modal="true" aria-labelledby="modalTitle">
        {comX && <BotaoFechar ref={xRef} canto onClick={() => fecharAnimado(valorDoX)} />}
        <h3 id="modalTitle">{o.titulo}</h3>
        {o.html ? <p dangerouslySetInnerHTML={{ __html: o.html }} /> : o.texto ? <p>{o.texto}</p> : null}
        {o.corpo}
        <div className="modal-actions">
          {ordemDosBotoes(botoes).map((b, i) => (
            <button key={b.rotulo} ref={i === 0 ? primeiro : undefined} type="button" className={'btn ' + (b.variante || 'btn-outline') + (b.classe ? ' ' + b.classe : '')} onClick={() => { if (!saindo.current) escolher(aberto, b.valor); b.aoClicar?.(); fecharAnimado(b.valor); }}>{b.rotulo}</button>
          ))}
        </div>
        {o.fecharEm && <div className="modal-ok-barra" />}
      </div>
    </div>
  );
}
