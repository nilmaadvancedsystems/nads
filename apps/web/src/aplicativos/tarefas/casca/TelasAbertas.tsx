// As telas das abas do nads (Vitor, 08/12/2026). A da aba aberta é a da rota; as outras ficam montadas e escondidas no Activity
// do React: o que a pessoa digitou, filtrou e abriu continua lá, mas os efeitos desligam (as escutas do banco, os atalhos de
// teclado, os relógios) e voltam no clique. O que o robô trouxe enquanto a Importação estava escondida entra quando a pessoa
// volta, uma vez só (useNotasDoRobo e os outros já sabem o que importaram).
// A faixa das abas é da Casca (@nads/ui), que a recebe pelo AbasDaCasca; com uma aba só, ela não aparece.
import { AbasDaCasca, atalhoDasAbas, noDesktop, useJanelasEscondidas, type AbaDaCasca, type GrupoDaCasca } from '@nads/ui';
import { Activity, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ContextType, type ReactNode } from 'react';
import { UNSAFE_LocationContext as LocalCtx, useLocation, useNavigate, useNavigationType, useOutlet } from 'react-router';
import { useNovidade } from '../../../comum/novidades';
import { alternarGrupo, comNome, ehInicio, fixarAba, grupoDaTela, guardarAbas, guardarFixa, lerAbas, moverAba, moverGrupo, navegou, semAAba, vizinha, type Aba, type Navegacao } from './abas';
import { AbasCtx, NomearCtx, type EstadoDaNavegacao } from './abasAbertas';
import { aplicacao, aplicacoesDe, BASE, semMinhasEmpresas } from './navegacao';
import { useOperador, type Operador } from './operador';

/** A tela de uma aba. Escondida, não recebe nada de novo: fica com a rota e o endereço que tinha. */
const TelaDaAba = memo(function TelaDaAba({ id, rota, local, nomear }: { id: number; ativa: boolean; rota: ReactNode; local: ContextType<typeof LocalCtx>; nomear: (id: number, nome: string, dica: string) => void }) {
  const nomearEsta = useCallback((nome: string, dica: string) => nomear(id, nome, dica), [nomear, id]);
  return <LocalCtx.Provider value={local}><NomearCtx.Provider value={nomearEsta}>{rota}</NomearCtx.Provider></LocalCtx.Provider>;
}, (_antes, agora) => !agora.ativa);

/** A aba na faixa; null = a pessoa não tem (mais) o aplicativo. */
function naFaixa(a: Aba, ativa: boolean, apps: ReturnType<typeof aplicacoesDe>): AbaDaCasca | null {
  // o Início não tem guia (14/12/2026): o logo leva para ele
  if (ehInicio(a.tela)) return null;
  const app = apps.find(x => x.id === grupoDaTela(a.tela));
  if (!app) return null;
  const nome = a.nome || app.nome;
  return { id: a.id, nome, dica: a.dica || nome, icone: app.icone, marca: app.marca, ativa, grupo: a.fixa ? undefined : app.id, fixa: !!a.fixa };
}

/** a cor do grupo de cada app (09/12/2026), pela ordem dele no menu: sempre a mesma para o mesmo app */
const CORES_DOS_GRUPOS = ['var(--info)', 'var(--success)', 'var(--roxo)', 'var(--warn)', 'var(--ciano)', 'var(--danger)', 'var(--tab-active)'];

const NENHUM: readonly string[] = [];

/** Os grupos da faixa: os apps com duas abas ou mais. */
function gruposDaFaixa(abas: readonly AbaDaCasca[], apps: ReturnType<typeof aplicacoesDe>, recolhidos: readonly string[]): GrupoDaCasca[] {
  const quantas = new Map<string, number>();
  for (const a of abas) if (a.grupo) quantas.set(a.grupo, (quantas.get(a.grupo) ?? 0) + 1);
  return [...quantas].filter(([, n]) => n > 1).map(([id]) => {
    const i = apps.findIndex(x => x.id === id);
    return { id, nome: apps[i].nome, cor: CORES_DOS_GRUPOS[i % CORES_DOS_GRUPOS.length], recolhido: recolhidos.includes(id) };
  });
}

/**
 * No aplicativo do Windows, a tela escondida fica montada pelo navegador, só sem aparecer (.aba-guardada, no nads.css). O Activity
 * a esconde com display:none, que joga fora os estilos e as medidas dela: voltar ao DP refazia 206 linhas e travava uns 0,3 s
 * (22/12/2026, o dono: "melhora o que tiver de travamento"). Por isso a raiz da tela não aceita esse display:none; o resto do
 * Activity (os efeitos desligados) continua, e as janelas soltas no body continuam escondidas por ele.
 */
const raizes = new WeakMap<HTMLElement, CSSStyleDeclaration>();
function guardarATela(el: HTMLElement | null): void {
  if (!el || raizes.has(el)) return;
  const estilo = el.style, por = estilo.setProperty.bind(estilo);
  estilo.setProperty = (nome, valor, prioridade) => { if (nome !== 'display' || valor !== 'none') por(nome, valor, prioridade); };
  raizes.set(el, estilo);
}

function Telas({ quem }: { quem: string }) {
  const local = useLocation();
  const localDaRota = useContext(LocalCtx);
  const acao = useNavigationType();
  const rota = useOutlet();
  const navegar = useNavigate();
  const op = useOperador().operador as Operador;

  const agora: Navegacao = { local: local.key, url: local.pathname + local.search + local.hash, acao, pelasAbas: !!(local.state as EstadoDaNavegacao | null)?.pelasAbas };
  const [guardado, setEstado] = useState(() => navegou(lerAbas(quem), agora));
  let estado = guardado;
  if (estado.local !== agora.local) { estado = navegou(estado, agora); setEstado(estado); }
  const { abas, ativa } = estado;
  const recolhidos = estado.recolhidos ?? NENHUM;
  useEffect(() => { guardarAbas(quem, estado); }, [quem, estado]);
  const nomear = useCallback((id: number, nome: string, dica: string) => setEstado(e => comNome(e, id, nome, dica)), []);

  // a rolagem é da página inteira: cada aba volta à dela
  const rolagens = useRef(new Map<number, number>());
  const naTela = useRef(ativa);
  useEffect(() => {
    const rolou = () => { rolagens.current.set(naTela.current, window.scrollY); };
    window.addEventListener('scroll', rolou, { passive: true });
    return () => window.removeEventListener('scroll', rolou);
  }, []);
  useLayoutEffect(() => {
    if (naTela.current === ativa) return;
    naTela.current = ativa;
    window.scrollTo(0, rolagens.current.get(ativa) ?? 0);
  }, [ativa]);

  useJanelasEscondidas(ativa);
  const [guarda] = useState(noDesktop);

  const noCabecalho = useNovidade('abas-no-cabecalho');
  const ctx = useMemo(() => ({ abas, ativa }), [abas, ativa]);
  const faixa = useMemo(() => {
    // o Fiscal não vê Minhas empresas (30/12/2026), mas a guia de uma empresa aberta continua na faixa
    const dasEmpresas = semMinhasEmpresas(op) ? aplicacao('minhas-empresas') : undefined;
    const apps = dasEmpresas ? [...aplicacoesDe(op), { ...dasEmpresas, nome: 'Empresas' }] : aplicacoesDe(op);
    const visiveis = abas.map(a => naFaixa(a, a.id === ativa, apps)).filter((a): a is AbaDaCasca => !!a);
    const irPara = (a: Aba, replace: boolean) => { void navegar(a.url, { replace, state: { pelasAbas: true, pronta: a.montada } satisfies EstadoDaNavegacao }); };
    return {
      noCabecalho,
      voltaAoInicio: true,
      abas: visiveis,
      grupos: gruposDaFaixa(visiveis, apps, recolhidos),
      mover: (id: number, antesDe: number | null) => setEstado(e => moverAba(e, id, antesDe)),
      moverGrupo: (grupo: string, antesDe: number | null) => setEstado(e => moverGrupo(e, grupo, antesDe)),
      alternarGrupo: (grupo: string) => setEstado(e => alternarGrupo(e, grupo)),
      abrir: (id: number) => { const a = abas.find(x => x.id === id); if (a && id !== ativa) irPara(a, false); },
      fixar: (id: number) => {
        const a = abas.find(x => x.id === id);
        if (!a) return;
        guardarFixa(quem, a, !a.fixa);
        setEstado(e => fixarAba(e, id));
      },
      fechar: (id: number) => {
        if (abas.find(x => x.id === id)?.fixa) return;
        if (id !== ativa) { setEstado(e => semAAba(e, id)); return; }
        const v = vizinha(abas.filter(a => visiveis.some(x => x.id === a.id)), id);
        // o replace para a vizinha tira esta (abas.ts, navegou); a última guia volta para o Início
        const inicio = abas.find(a => ehInicio(a.tela));
        if (v) irPara(v, true);
        else if (inicio) irPara(inicio, true);
        else void navegar(BASE + '/inicio', { replace: true, state: { pelasAbas: true } satisfies EstadoDaNavegacao });
      },
    };
  }, [abas, ativa, recolhidos, op, navegar, noCabecalho, quem]);

  // no aplicativo do Windows, as teclas do navegador valem nas abas daqui (com uma janela aberta, não)
  const faixaAgora = useRef(faixa);
  useEffect(() => { faixaAgora.current = faixa; }, [faixa]);
  useEffect(() => {
    if (!noDesktop()) return;
    const teclou = (e: KeyboardEvent) => {
      const f = faixaAgora.current;
      const a = atalhoDasAbas(e, f.abas.map(x => x.id), f.abas.find(x => x.ativa)?.id ?? -1);
      if (!a || document.querySelector('.modal-overlay:not([data-janela-escondida])')) return;
      e.preventDefault();
      if (a.acao === 'abrir') f.abrir(a.id); else f.fechar(a.id);
    };
    window.addEventListener('keydown', teclou);
    return () => window.removeEventListener('keydown', teclou);
  }, []);

  const telaDa = (a: Aba) => <TelaDaAba id={a.id} ativa={a.id === ativa} rota={rota} local={localDaRota} nomear={nomear} />;
  return (
    <AbasCtx.Provider value={ctx}>
      <AbasDaCasca.Provider value={faixa}>
        {abas.filter(a => a.montada).map(a => (
          <div key={a.id} data-aba-escondida={a.id === ativa ? undefined : ''} className={guarda ? 'aba-guardada' : undefined} style={guarda ? undefined : { display: 'contents' }}>
            <Activity mode={a.id === ativa ? 'visible' : 'hidden'}>
              {guarda ? <div ref={guardarATela}>{telaDa(a)}</div> : telaDa(a)}
            </Activity>
          </div>
        ))}
      </AbasDaCasca.Provider>
    </AbasCtx.Provider>
  );
}

/** No lugar do <Outlet>: outra pessoa (entrou com outra conta, ou imitando alguém) começa com as abas dela. */
export function TelasAbertas() {
  const { operador } = useOperador();
  const quem = operador?.email || operador?.nome || '';
  return <Telas key={quem} quem={quem} />;
}
