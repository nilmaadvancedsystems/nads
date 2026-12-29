// A casca de todos os aplicativos (nasceu na Conferência): cabeçalho (☰, logo, trilha "Sistema / Empresa", abas das páginas),
// barra lateral das seções (com "Ocultar barra lateral") — ou, com lateral="caixa", a caixa de seções ao lado da página —,
// gaveta ☰ com tema e a área da página (título + ações no canto direito). Marcação e classes iguais às do conferencia.html (~L973-1033).
import { InfinitoAnimado } from './infinito';
import { Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { cleanInlineStyles } from 'animejs';
import { animar, digitarTitulo, ENTRAR, entrar, revelarTitulo, sairComo, useIndicador } from './animacao';
import { AbasDaCasca, FaixaDasAbas } from './abasDaCasca';
import { noDesktop, useDesktopLargo, usePodeAvancar, usePodeVoltar, useTopoDoAplicativo } from './desktop';
import { useAbasParaAEtapa, useAlturaNaEtapa } from './etapa';
import { Icone, MarcaN, type NomeIcone } from './icones';
import { LogoDrive, LogoFgts, LogoGmail, LogoWhatsApp, LogoReceitaFederal, LogoSieg, LogoSimplesDaAba, LogoSped } from './logos';
import { SeletorTema } from './tema';
import { atualizarVersao, useVersaoNova } from './versaoNova';
import { useMotivoParaEsperar } from './carregamento';
import { BotaoFechar } from './componentes';
import { alternarFavorito, alternarGrupo, assinarGavetaComRecursos, CHAVE_DA_GAVETA, gavetaComRecursos, montarGaveta, moverFavorito, PREFS_VAZIAS, prefsDaGaveta, type PrefsDaGaveta } from './gaveta';
import { useJanela } from './janela';
import { NeveDaGaveta, NeveDeNatal, PiscaPisca, TrenoDoPapaiNoel } from './natal';
import { sortearNeveDaGaveta } from './natalGaveta';

/** a cabeça da corujinha do nads (o mascote da Sona), no menu (29/12/2026) */
function LogoCoruja() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18">
      <path d="M4 9 L5.5 2.5 L10 6 Z M20 9 L18.5 2.5 L14 6 Z" fill="#7E1B20" />
      <ellipse cx="12" cy="13" rx="9.5" ry="9" fill="#B0262D" />
      <circle cx="8.4" cy="11.4" r="3.6" fill="#E3E5E8" /><circle cx="15.6" cy="11.4" r="3.6" fill="#E3E5E8" />
      <circle cx="8.6" cy="11.6" r="1.9" fill="#2B2B2F" /><circle cx="15.4" cy="11.6" r="1.9" fill="#2B2B2F" />
      <path d="M10.6 14.6 h2.8 l-1.4 2.6 Z" fill="#E8A33D" />
    </svg>
  );
}

/** caixa: no lugar do ícone, uma caixinha de checklist (vazia, marcada ou parada) — as etapas de uma tarefa */
/** titulo: o nome do grupo, em cima da primeira seção dele (Ativo, Passivo…) */
/** foraDaEtapa: a seção some quando o aplicativo está inteiro dentro de uma etapa (ex.: a Importação da Conferência, que foi para a primeira etapa) */
export interface SecaoCasca { id: string; rotulo: string; icone: NomeIcone; grupo: number; ativa?: boolean; travada?: boolean; caixa?: 'vazia' | 'marcada' | 'parada' | 'laranja' | 'delegada'; titulo?: string; foraDaEtapa?: boolean; apagada?: boolean; /** a logo da marca no lugar do ícone (o FGTS Digital no DP) */ marca?: 'fgts' | 'coruja';
  /** o número ao lado do nome (as Tarefas do Início novo: quantas em cada lista; 13/11/2026) */ contador?: string }
/** contador: o número ao lado do nome, como o "Issues 12" do GitHub (ex.: "2/7") */
/** ponto: o pontinho vermelho de "falta configurar" ao lado do nome (Vitor, 08/10/2026); o texto vai na dica */
export interface PaginaCasca { id: string; rotulo: string; icone: NomeIcone; ativa?: boolean; travada?: boolean; oculta?: boolean; contador?: string; ponto?: string;
  /** a logo no lugar do ícone da aba (as do Fiscal; 09/11/2026) */
  marca?: 'simples' | 'receita' | 'sped' | 'sieg' }

/**
 * A tela está dentro de outra (um iframe, como quando a Tarefas abre uma ferramenta na etapa)? Aí
 * mostra só a página, sem cabeçalho nem barra lateral. Olha o próprio navegador, sem guardar nada:
 * assim não vaza para a tela de fora nem para uma visita normal depois.
 */
function embutida(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true; // outro endereço por fora: o navegador não deixa olhar, então está dentro de um iframe
  }
}

/**
 * Acoplada a outro sistema (o Entregas abre o Extratudo com ?acoplado=entregas, 2026-09-29): a barra de
 * cima (☰, logo, sistema) é a do sistema de fora, então aqui some só ela; ficam a empresa, as abas das
 * páginas e a barra lateral das ferramentas, como as outras telas do Entregas. Fica guardado na aba,
 * porque as rotas trocam o endereço e o ?acoplado some.
 */
// lido quando o app carrega: o primeiro redirecionamento das rotas já tira o ?acoplado do endereço
const ACOPLADO_NA_ENTRADA = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('acoplado');

function acoplada(): boolean {
  if (!embutida()) return false;
  if (ACOPLADO_NA_ENTRADA) return true;
  try {
    return sessionStorage.getItem('nads-acoplado') === '1';
  } catch {
    return false;
  }
}
try { if (ACOPLADO_NA_ENTRADA) sessionStorage.setItem('nads-acoplado', '1'); } catch { /* sem storage: vale o endereço */ }

const CHAVE_LATERAL = 'nads-barra-lateral-oculta';

function lerLateral(): boolean {
  try { return localStorage.getItem(CHAVE_LATERAL) === '1'; } catch { return false; }
}

export function Casca(p: {
  sistema: string;
  /**
   * a marca no centro do cabeçalho, no lugar do nome do sistema (o minimum, 25/11/2026: "Troca o nome tarefas, pela logo do
   * minimum, deixando ela centralizada no cabeçalho"); o clique faz o que ela pedir
   */
  marcaNoCentro?: { conteudo: ReactNode; titulo: string; onClick: () => void };
  /** a empresa aberta na trilha (null: nenhuma — a Tarefas fora de uma empresa) */
  empresa: { codigo: string; nome: string } | null;
  versao: string;
  secoes: SecaoCasca[];
  paginas: PaginaCasca[];
  titulo: string;
  /** a cápsula antes do título (o código da empresa no minimum, 24/11/2026: "Nao gosto desse pontinho, coloca outra coisa, usa capsula") */
  seloDoTitulo?: string;
  /** o botão de setas logo depois do título (o trocar a empresa do minimum, 24/11/2026: "um botao de setas para mudar do lado do nome da empresa") */
  trocarDoTitulo?: { titulo: string; onClick: () => void; menu?: { rotulo: string; icone?: NomeIcone; separado?: boolean; onClick: () => void }[] };
  /** o título é a saudação do Início novo (13/11/2026): maior, digitado letra a letra e na mesma linha da fileira de ações */
  saudacao?: boolean;
  /** uma linha embaixo do título (cinza) */
  descricao?: string;
  acoes?: ReactNode;
  /** o seletor de tema no pé da gaveta ☰ (false: o app tem a página do usuário e o tema fica lá — a Tarefas) */
  temaNaGaveta?: boolean;
  /** um item logo abaixo do Início na gaveta ☰ (a Tarefas: o Chamar na mesa do júnior, 10/12/2026); recebe o fechar da gaveta */
  noAltoDaGaveta?: (fechar: () => void) => ReactNode;
  /** itens no pé da gaveta ☰, logo acima da versão (a Tarefas: os Feedbacks); recebe o fechar da gaveta */
  peDaGaveta?: (fechar: () => void) => ReactNode;
  /** mais pedaços da trilha depois da empresa ("Sistema / Empresa / …") */
  trilha?: { rotulo: string; titulo?: string; onClick?: () => void }[];
  onSecao: (id: string) => void;
  onPagina: (id: string) => void;
  /** o mouse em cima do item, antes do clique: o app já vai baixando a tela (22/12/2026) */
  aoPassarNaSecao?: (id: string) => void;
  aoPassarNoAplicativo?: (id: string) => void;
  onInicio: () => void;
  /** Início do nads (tela de aplicativos), na gaveta ☰. Sem ele, a gaveta usa onInicio. */
  onAplicativos?: () => void;
  /** sem o Início na gaveta ☰ (a Tarefas, 06/11/2026: "Remove a tela de início para todos os usuários por enquanto") */
  semInicio?: boolean;
  /** o número ao lado do Início na gaveta (os avisos do mural ainda não lidos; 06/11/2026); com ele, o ponto no ☰ */
  contadorDoInicio?: string;
  onEmpresa: () => void;
  /** os aplicativos do nads, na gaveta ☰ (o atual marcado) */
  aplicativos?: {
    id: string; nome: string; icone: NomeIcone; ativo?: boolean; contador?: string;
    /** a logo da marca no lugar do ícone (14/10/2026: "no Drive, coloca a logo do Drive") */
    marca?: 'drive' | 'gmail' | 'minimum' | 'infinitus' | 'whatsapp';
    /** o nome do grupo na gaveta (Rotinas, Comunicação, Escritório), quando muda */
    grupo?: string;
  }[];
  onAplicativo?: (id: string) => void;
  /** um dos aplicativos também no alto da gaveta, ao lado do × (Vitor, 19/11/2026: "Deixa o icone do ihul aqui"); só se estiver na lista */
  atalhoNaGaveta?: string;
  /**
   * Como as seções aparecem à esquerda: "barra" (padrão; a barra lateral que oculta) ou "caixa"
   * (lista com borda ao lado da página, no estilo "Insights" do GitHub) ou "nenhuma" (a página na tela toda).
   */
  lateral?: 'barra' | 'caixa' | 'nenhuma';
  /** a página usa a largura toda da tela (ex.: a ferramenta de uma etapa) */
  larga?: boolean;
  /** os avisos da página acima do cabeçalho (Vitor, 07/10/2026: o "Modo desenvolvedor" e o "… já foi concluída" do executor) */
  acimaDoCabecalho?: ReactNode;
  /** o canto direito do cabeçalho, como os botões do GitHub (ex.: os grupos da rotina e o perfil, no executor) */
  topoDireita?: ReactNode;
  /** em cima das seções, na barra lateral */
  topoDaLateral?: ReactNode;
  /** no cabeçalho, logo depois do nome do sistema (a Tarefas: o cartão da empresa aberta, com o código e o CNPJ; 27/10/2026) */
  cartaoNoTopo?: ReactNode;
  /** logo depois do N do cabeçalho, na mesma linha (o minimum: a empresa aberta, 16/12/2026: "o número da empresa do lado do N") */
  aoLadoDoN?: ReactNode;
  /** outra marca no lugar do N do cabeçalho (o infinito do Infinitus; 16/12/2026) */
  marca?: ReactNode;
  /** nome da lista da esquerda, para leitor de tela (padrão "Seções") */
  rotuloLateral?: string;
  /**
   * Dentro de uma etapa da Tarefas, a página vem sem cabeçalho nem barra lateral. Com isto, o aplicativo vem
   * inteiro, exatamente como ele é (barra lateral, abas das páginas, a empresa), só sem a barra de cima (☰, logo,
   * sistema), que é a da Tarefas — como quando está acoplado a outro sistema. Ex.: a Conferência na Conferência fiscal.
   */
  inteiroNaEtapa?: boolean;
  /**
   * Com inteiroNaEtapa: no lugar da barra lateral e das abas da seção, todas as páginas numa linha de abas só (como
   * as de um repositório do GitHub), e a página na largura toda.
   */
  abasNaEtapa?: PaginaCasca[];
  onAbaNaEtapa?: (id: string) => void;
  children: ReactNode;
}) {
  const [oculta, setOculta] = useState(lerLateral);
  // a Minha página › Aparência e telas recolhe (ou abre) a barra lateral: vale já nesta tela
  useEffect(() => {
    const mudou = () => setOculta(lerLateral());
    window.addEventListener('nads-lateral', mudou);
    return () => window.removeEventListener('nads-lateral', mudou);
  }, []);
  const [gaveta, setGaveta] = useState(false);
  // os grupos que recolhem e os favoritos da gaveta (16/12/2026), guardados neste navegador (nunca derrubam a gaveta se faltar)
  const [prefsDaGaveta_, setPrefsDaGaveta] = useState<PrefsDaGaveta>(() => { try { return prefsDaGaveta(localStorage.getItem(CHAVE_DA_GAVETA)); } catch { return prefsDaGaveta(null); } });
  // a opção em Minha página › Preferências (desligada: a gaveta de sempre)
  const gavetaNova = useSyncExternalStore(assinarGavetaComRecursos, gavetaComRecursos, () => false);
  const mudarPrefsDaGaveta = (f: (p: PrefsDaGaveta) => PrefsDaGaveta) => setPrefsDaGaveta(antes => {
    const novo = f(antes);
    try { localStorage.setItem(CHAVE_DA_GAVETA, JSON.stringify(novo)); } catch { /* sem armazenamento: vale só nesta visita */ }
    return novo;
  });
  // a neve que se solta do alto da gaveta, 1 em 10 aberturas (o tema de Natal; natalGaveta.ts)
  const [neveNaGaveta, setNeveNaGaveta] = useState(false);
  // o menu do título (o minimum, 25/11/2026): abre no clique, fecha no clique fora e no Esc; sem menu, o clique troca direto
  const [menuDoTitulo, setMenuDoTitulo] = useState(false);
  const menuDoTituloRef = useRef<HTMLDivElement>(null);
  const cliqueNoTitulo = () => { if (p.trocarDoTitulo?.menu?.length) setMenuDoTitulo(a => !a); else p.trocarDoTitulo?.onClick(); };
  useEffect(() => {
    if (!menuDoTitulo) return;
    const fora = (e: MouseEvent) => { if (!menuDoTituloRef.current?.contains(e.target as Node)) setMenuDoTitulo(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuDoTitulo(false); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [menuDoTitulo]);
  // a gaveta sai por onde entrou (animejs, 01/10/2026): desliza para a esquerda e o fundo apaga; só então desmonta.
  // Pelo Esc (teclado) fecha na hora: atalho de teclado não anima.
  const gavetaEl = useRef<HTMLElement>(null);
  const fundoEl = useRef<HTMLDivElement>(null);
  const fecharGaveta = () => {
    if (!gavetaEl.current) { setGaveta(false); return; }
    if (fundoEl.current) void sairComo('fundo', fundoEl.current);
    void sairComo('gaveta', gavetaEl.current).then(() => setGaveta(false));
  };
  // a página que abriu entra do jeito do app; andando pela lateral (as etapas, as seções), ela vem do lado para onde
  // se andou: a seguinte chega da direita, a anterior da esquerda
  const conteudo = useRef<HTMLDivElement>(null);
  const secaoAtiva = p.secoes.findIndex(s => s.ativa);
  const secaoAntes = useRef(secaoAtiva);
  useLayoutEffect(() => {
    const el = conteudo.current;
    const antes = secaoAntes.current;
    secaoAntes.current = secaoAtiva;
    if (!el) return;
    const lado = antes >= 0 && secaoAtiva >= 0 && antes !== secaoAtiva ? Math.sign(secaoAtiva - antes) : 0;
    // com uma ferramenta dentro (o iframe da etapa no executor), a página não desliza: arrastar um iframe inteiro pesa
    // e a ferramenta já anima a própria página. Trocou de etapa: só acende; trocou só de aba da ferramenta: nada.
    if (el.querySelector('iframe')) {
      if (!lado) return;
      const a = animar(el, { opacity: [0, 1], duration: 420, ease: ENTRAR, onComplete: x => { cleanInlineStyles(x); } });
      return () => { a.revert(); };
    }
    const a = entrar('pagina', el, lado ? { mais: { translateX: [lado * 32, 0], translateY: [0, 0] } } : {});
    return () => { a?.revert(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.titulo, p.paginas?.find(x => x.ativa)?.id, p.secoes.find(s => s.ativa)?.id]);
  // os indicadores do ativo deslizam de um item ao outro (o sublinhado das abas e o fundo + barrinha da lateral)
  const abasInd = useIndicador<HTMLElement>('.menu-item.active', [p.paginas?.find(x => x.ativa)?.id, p.paginas?.length, useContext(AbasDaCasca)?.abas.length, useDesktopLargo()], 'sublinhado');
  const lateralInd = useIndicador<HTMLDivElement>('.subnav-item.active', [p.secoes.find(s => s.ativa)?.id, p.secoes.length, oculta], 'fundo');
  // o título da página se revela palavra por palavra (o h2 tem key={titulo}: o React cria um novo a cada título)
  const titulo = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = titulo.current;
    return el ? (p.saudacao ? digitarTitulo(el) : revelarTitulo(el)) ?? undefined : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.titulo]);
  // saiu versão nova do nads: um pontinho no ☰ e "Atualizar para …" ao lado da versão, no menu
  const versaoNova = useVersaoNova(p.versao || '');
  // algo carregando ou enviando: o Atualizar espera (Vitor, 12/11/2026: "para que não haja bugs")
  const espera = useMotivoParaEsperar();
  const cabecalho = useRef<HTMLElement>(null);
  // dentro de uma etapa da Tarefas: a página diz a altura dela (quem rola é a Tarefas, uma barra só)
  useAlturaNaEtapa(embutida() && !acoplada());
  // um aplicativo inteiro dentro da etapa, com as abas de todas as páginas: elas sobem para o cabeçalho da Tarefas
  const abasSobem = embutida() && !acoplada() && !!p.inteiroNaEtapa && !!p.abasNaEtapa;
  useAbasParaAEtapa(abasSobem ? p.abasNaEtapa || null : null, p.onAbaNaEtapa);

  const abasDaCasca = useContext(AbasDaCasca);
  const temAbasNoTopo = !!abasDaCasca?.noCabecalho && abasDaCasca.abas.length > 0;
  // no aplicativo do Windows, esta linha é a barra da janela (desktop.ts)
  const linhaDeCima = useRef<HTMLDivElement>(null);
  const desktop = noDesktop() && !embutida() && !acoplada();
  const largo = useDesktopLargo() && desktop;
  useTopoDoAplicativo(linhaDeCima, desktop);
  const podeVoltar = usePodeVoltar(), podeAvancar = usePodeAvancar();

  // a altura do cabeçalho (muda no celular): a barra lateral vai dele até o fim da tela
  useLayoutEffect(() => {
    // no #app desta tela, e só quando mudou: escrever no html refazia os estilos da página inteira a cada troca de aba (22/12/2026)
    const ajustar = () => {
      const el = cabecalho.current, h = el?.offsetHeight + 'px', dono = (el?.closest<HTMLElement>('#app') ?? document.documentElement).style;
      if (el?.offsetHeight && dono.getPropertyValue('--hdr-h') !== h) dono.setProperty('--hdr-h', h);
    };
    ajustar();
    // muda também quando chegam as abas de uma ferramenta (a Conferência dentro da etapa)
    const obs = typeof ResizeObserver !== 'undefined' && cabecalho.current ? new ResizeObserver(ajustar) : null;
    if (obs && cabecalho.current) obs.observe(cabecalho.current);
    window.addEventListener('resize', ajustar);
    return () => { obs?.disconnect(); window.removeEventListener('resize', ajustar); };
  }, []);
  // o Esc fecha na hora (atalho de teclado não anima), o foco fica na gaveta e volta ao ☰ (useJanela; revisão da UI, 16/10/2026)
  useJanela(gavetaEl, () => setGaveta(false), gaveta);

  const alternarLateral = () => {
    setOculta(o => {
      try { localStorage.setItem(CHAVE_LATERAL, o ? '0' : '1'); } catch { /* sem storage: vale só agora */ }
      return !o;
    });
  };

  const principal = (
    <main className="main">
      {/* sem título nem descrição, some — e, dentro de uma etapa, mesmo com o lugar das ações */}
      <header className={'topbar' + (p.saudacao ? ' topbar-saudacao' : '')} hidden={!p.titulo && !p.descricao && (!p.acoes || embutida())}>
        <div>
          {/* com o trocar, o selo, o título e as setas numa caixa só, que se clica inteira (o minimum, 25/11/2026: "Coloca isso em uma
              box, que de para entender que ao clicar, da pra trocar de empresa") */}
          {/* com o menu, o clique abre os itens embaixo do título no lugar de trocar direto (o minimum, 25/11/2026: os outros apps
              e o Trocar de empresa) */}
          {p.trocarDoTitulo
            ? <div className="page-title-menu-wrap" ref={menuDoTituloRef}>
                <div className={'page-title-linha page-title-caixa' + (menuDoTitulo ? ' aberto' : '')} role="button" tabIndex={0} title={p.trocarDoTitulo.titulo}
                  aria-label={p.trocarDoTitulo.titulo + ': ' + p.titulo} aria-haspopup={p.trocarDoTitulo.menu ? 'menu' : undefined} aria-expanded={p.trocarDoTitulo.menu ? menuDoTitulo : undefined}
                  onClick={cliqueNoTitulo} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cliqueNoTitulo(); } }}>
                  {p.seloDoTitulo && <span className="page-title-selo">{p.seloDoTitulo}</span>}
                  <h2 ref={titulo} key={p.titulo} className="page-title">{p.titulo}</h2>
                  <span className="page-title-trocar" aria-hidden="true"><Icone nome="chevronDown" /></span>
                </div>
                {menuDoTitulo && p.trocarDoTitulo.menu && (
                  <div className="popover menu-pop page-title-menu" role="menu" aria-label={p.trocarDoTitulo.titulo}>
                    {p.trocarDoTitulo.menu.map(i => (
                      <Fragment key={i.rotulo}>
                        {i.separado && <hr className="popover-sep" />}
                        <button type="button" className="popover-item" role="menuitem" onClick={() => { setMenuDoTitulo(false); i.onClick(); }}>
                          {i.icone && <Icone nome={i.icone} />}<span className="popover-texto">{i.rotulo}</span>
                        </button>
                      </Fragment>
                    ))}
                  </div>
                )}
              </div>
            : p.seloDoTitulo
            ? <div className="page-title-linha">
                <span className="page-title-selo">{p.seloDoTitulo}</span>
                <h2 ref={titulo} key={p.titulo} className="page-title">{p.titulo}</h2>
              </div>
            : <h2 ref={titulo} key={p.titulo} className="page-title">{p.titulo}</h2>}
          {p.descricao && <p className="page-desc">{p.descricao}</p>}
        </div>
        <div id="topbarActions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{p.acoes}</div>
      </header>
      <div ref={conteudo} className="content">{p.children}</div>
    </main>
  );

  // aberta dentro de outra tela (a etapa de uma tarefa): só a página, sem cabeçalho nem barra lateral
  // acoplado a outro sistema, ou um aplicativo inteiro dentro da etapa: tudo menos a barra de cima
  const noOutro = acoplada() || (embutida() && !!p.inteiroNaEtapa);
  // o aplicativo inteiro dentro da etapa: sem nem a linha da empresa (a empresa já está no cabeçalho da Tarefas)
  const naEtapa = embutida() && !!p.inteiroNaEtapa && !acoplada();
  // dentro da etapa, com as abas de todas as páginas: sem barra lateral
  const abasDaEtapa = naEtapa && p.abasNaEtapa ? p.abasNaEtapa : null;
  if (embutida() && !noOutro) return <div id="app" className="on embutida">{principal}</div>;

  // as abas abertas na linha do cabeçalho (11/12/2026): o N leva ao Início e o caminho da empresa desce para uma linha fina
  const abasNoTopo = !noOutro && !naEtapa && temAbasNoTopo;
  const caminho = (
          <nav className="gh-crumbs" aria-label="Local">
            {!noOutro && !p.marcaNoCentro && !abasNoTopo && (
              <>
                <button className="gh-crumb" type="button" title="Voltar para a tela inicial" onClick={p.onInicio}>{p.sistema}</button>
                {p.empresa && <span className="gh-sep">/</span>}
              </>
            )}
            {p.cartaoNoTopo && !noOutro && <span className="gh-cartao-topo">{p.cartaoNoTopo}</span>}
            {p.empresa && <button className="brand-tag" id="brandTagEmpresa" type="button" title={p.empresa.nome} onClick={p.onEmpresa}>{p.empresa.codigo}</button>}
            {p.trilha?.map((t, i) => (
              <span key={t.rotulo} style={{ display: 'contents' }}>
                {(i > 0 || p.empresa || !noOutro) && <span className="gh-sep">/</span>}
                {t.onClick ? <button className="gh-crumb" type="button" title={t.titulo} onClick={t.onClick}>{t.rotulo}</button>
                  : <span className="gh-crumb gh-crumb-fim" title={t.titulo}>{t.rotulo}</span>}
              </span>
            ))}
          </nav>
  );
  // as páginas da seção: no aplicativo do Windows, sem guias abertas, na linha de cima; com guias, na mesma linha do caminho
  const menu = (
        <nav ref={abasInd} className="menu com-indicador" id="menu" aria-label="Páginas da seção" hidden={!(abasDaEtapa || p.paginas).some(x => !x.oculta)}>
          {(abasDaEtapa || p.paginas).filter(x => !x.oculta).map(x => (
            <button key={x.id} type="button" className={'menu-item' + (x.ativa ? ' active' : '') + (x.travada ? ' is-locked' : '')}
              aria-current={x.ativa ? 'page' : undefined} aria-disabled={x.travada ? 'true' : undefined} onClick={() => (abasDaEtapa && p.onAbaNaEtapa ? p.onAbaNaEtapa : p.onPagina)(x.id)}>
              {'marca' in x && x.marca ? <span className="menu-item-marca" aria-hidden="true">{x.marca === 'simples' ? <LogoSimplesDaAba /> : x.marca === 'receita' ? <LogoReceitaFederal /> : x.marca === 'sped' ? <LogoSped /> : <LogoSieg />}</span> : <Icone nome={x.icone} />}<span>{x.rotulo}</span>{x.contador && <span className="menu-contador">{x.contador}</span>}
              {x.ponto && <span className="ponto-vermelho" title={x.ponto} aria-label={x.ponto} />}
            </button>
          ))}
        </nav>
  );
  const menuNoTopo = largo && !abasNoTopo && !p.marcaNoCentro && (abasDaEtapa || p.paginas).some(x => !x.oculta);
  const temCaminho = !!(p.cartaoNoTopo || p.empresa || p.trilha?.length);
  // no aplicativo do Windows vem depois do cabeçalho: o alto da janela é dos botões de minimizar e fechar
  const avisosDoAlto = <div className="acima-do-cabecalho">{p.acimaDoCabecalho}<div id="alertas-topo" className="alertas-topo" aria-live="polite" /></div>;
  let grupoAnt: number | null = null;
  return (
    <div id="app" className={'on' + (p.larga ? ' larga' : '') + (noOutro ? ' acoplada' : '')}>
      {/* a faixa acima do cabeçalho: os avisos da tela (acimaDoCabecalho) e o lugar dos Alerta (Vitor, 08/10/2026) */}
      {!desktop && avisosDoAlto}
      {/* o tema de Natal (01/12/2026): a neve, o trenó e os pisca-piscas, que o CSS só mostra com a classe natal no <html> (natal.tsx) */}
      <NeveDeNatal />
      <TrenoDoPapaiNoel />
      <header className={'gh-header' + (abasNoTopo ? ' com-abas-no-topo' : '') + (menuNoTopo ? ' com-menu-no-topo' : '')} ref={cabecalho} hidden={abasSobem}>
        <PiscaPisca />
        {!noOutro && !abasNoTopo && <FaixaDasAbas />}
        <div className="gh-header-top" ref={linhaDeCima} hidden={naEtapa}>
          {!noOutro && (
            <>
              <button className="gh-hamb" type="button" aria-label={'Abrir menu' + (versaoNova ? ' (versão nova)' : '') + (p.contadorDoInicio ? ' (aviso novo no Início)' : '')}
                title={versaoNova ? 'Menu · saiu a versão ' + versaoNova : p.contadorDoInicio ? 'Menu · aviso novo no Início' : 'Menu'} onClick={() => { setNeveNaGaveta(sortearNeveDaGaveta()); setGaveta(true); }}>
                {(versaoNova || p.contadorDoInicio) && <span className="gh-hamb-ponto" aria-hidden="true" />}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
              </button>
              {abasNoTopo || desktop
                ? <button type="button" className="brand-mark gh-marca-inicio" title="Início" aria-label="Início" onClick={p.onInicio}>{p.marca || <MarcaN />}</button>
                : <span className="brand-mark" aria-hidden="true">{p.marca || <MarcaN />}</span>}
            </>
          )}
          {desktop && (
            <span className="gh-historico">
              <button type="button" title="Voltar (Alt + ←)" aria-label="Voltar" disabled={!podeVoltar} onClick={() => window.history.back()}><Icone nome="chevronLeft" /></button>
              <button type="button" title="Avançar (Alt + →)" aria-label="Avançar" disabled={!podeAvancar} onClick={() => window.history.forward()}><Icone nome="chevronRight" /></button>
            </span>
          )}
          {p.aoLadoDoN && !noOutro && <span className="gh-ao-lado-do-n">{p.aoLadoDoN}</span>}
          {abasNoTopo ? <FaixaDasAbas /> : (!menuNoTopo || temCaminho) && caminho}
          {menuNoTopo && menu}
          {p.marcaNoCentro && !noOutro && (
            <button type="button" className="gh-marca-centro" title={p.marcaNoCentro.titulo} aria-label={p.marcaNoCentro.titulo} onClick={p.marcaNoCentro.onClick}>{p.marcaNoCentro.conteudo}</button>
          )}
          {p.topoDireita && <><span className="gh-header-spacer" /><div className="gh-topo-direita">{p.topoDireita}</div></>}
        </div>
        {largo && abasNoTopo
          ? <div className="gh-linha-de-baixo">{temCaminho && <div className="gh-header-caminho">{caminho}</div>}{menu}</div>
          : <>{abasNoTopo && temCaminho && <div className="gh-header-caminho">{caminho}</div>}{!menuNoTopo && menu}</>}
      </header>
      {desktop && avisosDoAlto}

      {gaveta && <div ref={fundoEl} className="drawer-overlay" onClick={fecharGaveta} />}
      {gaveta && (
        <aside ref={gavetaEl} className="drawer" role="dialog" aria-modal="true" aria-label="Menu">
          <PiscaPisca className="na-gaveta" quantas={3} />
          {neveNaGaveta && <NeveDaGaveta onFim={() => setNeveNaGaveta(false)} />}
          <div className="drawer-head">
            <span className="brand-mark" aria-hidden="true"><MarcaN /></span>
            {(() => {
              const a = p.atalhoNaGaveta ? p.aplicativos?.find(x => x.id === p.atalhoNaGaveta) : undefined;
              return a ? (
                <button type="button" className={'drawer-atalho' + (a.ativo ? ' active' : '')} title={a.nome} aria-label={a.nome} aria-current={a.ativo ? 'page' : undefined}
                  onClick={() => { fecharGaveta(); p.onAplicativo?.(a.id); }}><Icone nome={a.icone} /></button>
              ) : null;
            })()}
            <BotaoFechar rotulo="Fechar menu" onClick={fecharGaveta} />
          </div>
          {!p.semInicio && (
            <button className="drawer-item" type="button" onClick={() => { fecharGaveta(); (p.onAplicativos || p.onInicio)(); }}>
              <span className="drawer-app-icone" aria-hidden="true"><Icone nome="home" /></span>Início
              {p.contadorDoInicio && <span className="menu-contador drawer-contador" title="Avisos novos no mural">{p.contadorDoInicio}</span>}
            </button>
          )}
          {p.noAltoDaGaveta?.(fecharGaveta)}
          {p.aplicativos && p.aplicativos.length > 0 && (() => {
            // os grupos recolhem e os aplicativos fixados ficam em Favoritos, no alto (16/12/2026; gaveta.ts)
            const g = montarGaveta(p.aplicativos, gavetaNova ? prefsDaGaveta_ : PREFS_VAZIAS);
            const linha = (a: NonNullable<typeof p.aplicativos>[number], fixado: boolean, k: number, total: number) => (
              <div key={a.id} className={'drawer-linha' + (fixado ? ' fixado' : '')}>
                <button className={'drawer-item' + (a.ativo ? ' active' : '')} type="button" aria-current={a.ativo ? 'page' : undefined} data-app={a.id}
                    onPointerEnter={() => p.aoPassarNoAplicativo?.(a.id)} onClick={() => { fecharGaveta(); p.onAplicativo?.(a.id); }}>
                    {/* o minimum com o m da logo dele, na serifada pesada (25/11/2026: "Coloca o m de minimum, na logo do menu lateral") */}
                    <span className={'drawer-app-icone' + (a.marca === 'minimum' ? ' minimum' : a.marca ? ' marca' : '')} aria-hidden="true">
                      {a.marca === 'drive' ? <LogoDrive cor /> : a.marca === 'gmail' ? <LogoGmail /> : a.marca === 'whatsapp' ? <LogoWhatsApp /> : a.marca === 'minimum' ? <span className="logo-minimum drawer-app-m">m</span> : a.marca === 'infinitus' ? <InfinitoAnimado /> : <Icone nome={a.icone} />}
                    </span>
                    {a.marca === 'infinitus' ? <span className="logo-minimum nome-infinitus">{a.nome}</span> : a.nome}{a.contador && <span className="menu-contador drawer-contador">{a.contador}</span>}
                  </button>
                {gavetaNova && <span className="drawer-acoes">
                  {fixado && total > 1 && (
                    <>
                      <button type="button" className="drawer-mini" aria-label={'Subir ' + a.nome} title="Subir" disabled={k === 0} onClick={() => mudarPrefsDaGaveta(x => moverFavorito(x, a.id, -1))}><Icone nome="arrowUp" /></button>
                      <button type="button" className="drawer-mini" aria-label={'Descer ' + a.nome} title="Descer" disabled={k === total - 1} onClick={() => mudarPrefsDaGaveta(x => moverFavorito(x, a.id, 1))}><Icone nome="arrowDown" /></button>
                    </>
                  )}
                  <button type="button" className={'drawer-mini drawer-estrela' + (fixado ? ' ligada' : '')} aria-pressed={fixado} title={fixado ? 'Tirar dos favoritos' : 'Fixar nos favoritos'}
                    aria-label={fixado ? 'Tirar ' + a.nome + ' dos favoritos' : 'Fixar ' + a.nome + ' nos favoritos'} onClick={() => mudarPrefsDaGaveta(x => alternarFavorito(x, a.id))}><Icone nome="alfinete" /></button>
                </span>}
              </div>
            );
            const bloco = (gr: { nome: string; recolhido: boolean; apps: NonNullable<typeof p.aplicativos> }, fixado: boolean) => (
              <Fragment key={(fixado ? 'fav:' : 'grupo:') + gr.nome}>
                {gr.nome && !gavetaNova && <span className="drawer-label drawer-grupo">{gr.nome}</span>}
                {gr.nome && gavetaNova && (
                  <button type="button" className={'drawer-label drawer-grupo drawer-grupo-btn' + (gr.recolhido ? ' recolhido' : '')} aria-expanded={!gr.recolhido}
                    onClick={() => mudarPrefsDaGaveta(x => alternarGrupo(x, gr.nome))}>{gr.nome}<Icone nome="chevronDown" /></button>
                )}
                {gr.apps.map((a, k) => linha(a, fixado, k, gr.apps.length))}
              </Fragment>
            );
            return (
              <>
                {!p.semInicio && <hr className="drawer-sep" />}
                {g.favoritos && bloco(g.favoritos, true)}
                {g.grupos.map(gr => bloco(gr, false))}
              </>
            );
          })()}
          <div className="drawer-foot">
            {p.temaNaGaveta !== false && <SeletorTema />}
            {p.peDaGaveta?.(fecharGaveta)}
            <p>Versão do sistema: {p.versao}{versaoNova && <> · <button type="button" className="drawer-atualizar" disabled={!!espera} title={espera || undefined} onClick={atualizarVersao}>Atualizar para {versaoNova}</button></>}</p>
          </div>
        </aside>
      )}

      {p.lateral === 'nenhuma' || abasDaEtapa ? principal : p.lateral === 'caixa' ? (
        <div className="layout-caixa">
          <nav className="caixa-menu" aria-label={p.rotuloLateral || 'Seções'}>
            {p.secoes.map(s => (
              <button key={s.id} type="button" className={'caixa-item' + (s.ativa ? ' active' : '') + (s.travada ? ' is-locked' : '')}
                aria-current={s.ativa ? 'page' : undefined} aria-disabled={s.travada ? 'true' : undefined} onPointerEnter={() => p.aoPassarNaSecao?.(s.id)} onClick={() => p.onSecao(s.id)}>
                {s.caixa && <span className={'subnav-caixa ' + s.caixa} aria-hidden="true">{(s.caixa === 'marcada' || s.caixa === 'laranja') ? <Icone nome="check" /> : s.caixa === 'delegada' ? <Icone nome="aviao" /> : null}</span>}
                {s.rotulo}
              </button>
            ))}
          </nav>
          {principal}
        </div>
      ) : (
      <div className={'layout' + (oculta ? ' sidebar-oculta' : '')}>
        <nav className="subnav" id="subnav" aria-label={p.rotuloLateral || 'Seções'}>
          {p.topoDaLateral && <div className="subnav-topo">{p.topoDaLateral}</div>}
          <div ref={lateralInd} className="subnav-itens com-indicador">
            {p.secoes.filter(s => !(naEtapa && s.foraDaEtapa)).map(s => {
              const sep = grupoAnt !== null && s.grupo !== grupoAnt;
              const comeca = grupoAnt === null || s.grupo !== grupoAnt;
              grupoAnt = s.grupo;
              return (
                <span key={s.id} style={{ display: 'contents' }}>
                  {sep && !s.titulo && <hr className="subnav-sep" />}
                  {comeca && s.titulo && <p className={'subnav-titulo' + (sep ? ' depois' : '')}>{s.titulo}</p>}
                  <button type="button" className={'subnav-item' + (s.ativa ? ' active' : '') + (s.travada ? ' is-locked' : '') + (s.apagada ? ' apagada' : '')}
                    aria-current={s.ativa ? 'page' : undefined} aria-disabled={s.travada ? 'true' : undefined} title={s.rotulo} onPointerEnter={() => p.aoPassarNaSecao?.(s.id)} onClick={() => p.onSecao(s.id)}>
                    {s.caixa ? <span className={'subnav-caixa ' + s.caixa} aria-hidden="true">{(s.caixa === 'marcada' || s.caixa === 'laranja') ? <Icone nome="check" /> : s.caixa === 'delegada' ? <Icone nome="aviao" /> : null}</span> : s.marca === 'fgts' ? <span className="subnav-marca" aria-hidden="true"><LogoFgts cor /></span> : s.marca === 'coruja' ? <span className="subnav-marca" aria-hidden="true"><LogoCoruja /></span> : <Icone nome={s.icone} />}
                    <span>{s.rotulo}</span>
                    {s.contador && <span className="subnav-count">{s.contador}</span>}
                  </button>
                </span>
              );
            })}
          </div>
          <div className="subnav-foot">
            {/* saiu versão nova (Vitor, 02/10/2026: "não na tela toda, na barra lateral; deixe o usuário continuar usando") */}
            {versaoNova && !oculta && (
              <div className="versao-card" role="status">
                <b>Saiu a versão {versaoNova}</b>
                <span className="hint">{espera || 'Atualize quando quiser: nada do que você fez na tela se perde.'}</span>
                <button type="button" className="btn btn-primary" disabled={!!espera} title={espera || undefined} onClick={atualizarVersao}>Atualizar</button>
              </div>
            )}
            <button type="button" className="subnav-item subnav-colapsar" aria-expanded={!oculta} title={oculta ? 'Mostrar barra lateral' : 'Ocultar barra lateral'} onClick={alternarLateral}>
              <Icone nome="painel" /><span>{oculta ? 'Mostrar barra lateral' : 'Ocultar barra lateral'}</span>
            </button>
          </div>
        </nav>
        {principal}
      </div>
      )}
      {!noOutro && <Rodape />}
    </div>
  );
}

/**
 * O rodapé (como o do GitHub): no fim da página, na largura toda; só aparece quando a pessoa rola até o fim.
 * Por enquanto só o direito autoral (o tigre saiu: Vitor, 01/10/2026); os links (Termos, Privacidade…) vêm depois, com as páginas.
 */
function Rodape() {
  return (
    <footer className="rodape">
      <span>© {new Date().getFullYear()} Grupo G&amp;V by Gustavo Santos &amp; Vítor Dias, Inc.</span>
    </footer>
  );
}

/** Abre numa aba nova um arquivo gerado no navegador (o PDF da DANFE; 22/11/2026). O endereço vale enquanto a aba carrega. */
export function abrirBytesNaAba(bytes: Uint8Array, tipo: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: tipo }));
  a.target = '_blank';
  a.rel = 'noopener';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

/** Baixa um arquivo binário gerado no navegador (planilha .xlsx/.xls). */
export function baixarBytes(bytes: Uint8Array, nome: string, tipo: string) {
  const b = new Blob([bytes as BlobPart], { type: tipo });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Baixa um arquivo de texto gerado no navegador (CSV etc.). */
export function baixarArquivo(texto: string, nome: string, tipo = 'text/csv') {
  const b = new Blob([texto], { type: tipo + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
