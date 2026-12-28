// O tutorial guiado da Área do Cliente (13/11/2026: "quero um tutorial tanto no modo pc e no modo celular bem guiado,
// explicando tudo passo a passo do jeito mais bonito possível"). A tela escurece e uma janela clara (o destaque) anda até
// a parte explicada, com um anel carmim; o balão ao lado diz o que é e o que dá para fazer, com o passo, a barra de
// progresso, o Voltar, o Próximo e o Pular. O primeiro e o último passo são o cartão no meio da tela. Cada passo abre a
// tela dele (o irPara). Teclado: → e Enter avançam, ← volta, Esc fecha. Os passos vêm de dados/tutorial.ts.
import { Icone, MarcaN, type NomeIcone } from '@nads/ui';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { abertura, entradaDoPasso, saidaDoCartao, saidaDoTutorial, temCinema } from './cinemaDoTutorial';
import { createPortal } from 'react-dom';
import { acharParte, capitulosDoTutorial, ICONE_DO_CAPITULO, type PassoDoTutorial } from '../dados/tutorial';

type Caixa = { x: number; y: number; w: number; h: number; /** de que passo é */ id?: string };
const FOLGA = 8;      // o destaque um pouco maior que a parte
const MARGEM = 12;    // o balão longe das bordas
const ESPACO = 14;    // entre o destaque e o balão

export function Tutorial({ passos, abaAtual, irPara, onFechar, telas = [], jaViu = false, abrirTela }: {
  passos: readonly PassoDoTutorial[]; abaAtual: string; irPara: (aba: string) => void;
  /** concluiu: chegou ao fim (e não pulou) */ onFechar: (concluiu: boolean) => void;
  /** as telas com tutorial: no fim (e no começo, para quem já viu) dá para ir direto a uma */
  telas?: readonly { id: string; rotulo: string; icone: NomeIcone }[]; jaViu?: boolean; abrirTela?: (id: string) => void;
}) {
  const [i, setI] = useState(0);
  const [alvo, setAlvo] = useState<Caixa | null>(null);
  const [procurando, setProcurando] = useState(false);
  // o passo cuja parte não foi achada (a busca desistiu): o cartão vai para o meio
  const [desistiu, setDesistiu] = useState('');
  const [tamanho, setTamanho] = useState({ w: 360, h: 220 });
  const balao = useRef<HTMLDivElement>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const moldura = useRef<SVGRectElement>(null);
  // o cinema do PC (24/11/2026: "caso a pessoa esteja num pc quero que seja bem cinematico"): decidido uma vez ao abrir
  const [cinema] = useState(temCinema);
  const [saindo, setSaindo] = useState(false);

  const principal = useRef<HTMLButtonElement>(null);
  const passo = passos[i];
  const ultimo = i === passos.length - 1;

  const ir = useCallback((k: number) => { if (k >= 0 && k < passos.length) setI(k); }, [passos.length]);
  // fechar no PC sem corte seco (24/11/2026): a tela do começo abre por baixo, ainda coberta, e o tutorial se dissolve
  const fechando = useRef(false);
  const fechar = useCallback((concluiu: boolean) => {
    if (!cinema || !raiz.current) { onFechar(concluiu); return; }
    if (fechando.current) return;
    fechando.current = true;
    const tudo = !passos[0]?.alvo;
    if (concluiu && tudo) irPara('inicio');
    // um quadro para a tela do começo desenhar antes de dissolver
    requestAnimationFrame(() => requestAnimationFrame(() => { if (raiz.current) saidaDoTutorial(raiz.current, () => onFechar(concluiu)); else onFechar(concluiu); }));
  }, [cinema, onFechar, irPara, passos]);
  const proximo = useCallback(() => { if (ultimo) fechar(true); else ir(i + 1); }, [ultimo, fechar, ir, i]);

  // abre a tela do passo (se precisar). No PC a troca de tela não tem efeito: quem faz a transição é o anel, que desliza
  // da parte antiga até a nova (24/11/2026, o dono escolheu "Só o anel viaja" depois de véu, deslize, fusão e fade)
  useEffect(() => { if (passo?.aba && passo.aba !== abaAtual) irPara(passo.aba); }, [passo, abaAtual, irPara]);

  // acha a parte (a tela nova pode demorar um pouco), rola até ela e acompanha onde está (a rolagem, a janela que muda)
  // (13/11/2026: "tá piscando, não vai fluido"): o destaque fica na parte de antes até achar a nova e desliza até ela;
  // só some quando o passo não tem parte (o cartão do meio). O deslizar vale só logo depois de trocar de passo: na rolagem,
  // o destaque acompanha a parte sem atraso.
  const [andando, setAndando] = useState(false);
  // o balão só aparece quando a parte nova parou no lugar (a tela trocou, a rolagem terminou): aparece já no lugar certo,
  // num fade curto, em vez de deslizar pela tela com o texto trocado (13/11/2026: "a animação do balão tá estranha")
  const [assentou, setAssentou] = useState(false);
  useEffect(() => {
    setAndando(true);
    setAssentou(false);
    // no PC o deslizar é mais lento (0,75 s): o "anda" dura um pouco mais
    const t = setTimeout(() => setAndando(false), cinema ? 950 : 700);
    return () => clearTimeout(t);
  }, [passo, cinema]);
  useEffect(() => {
    if (!passo?.alvo) { setAlvo(null); setProcurando(false); return; }
    setProcurando(true);
    let quadro = 0;
    const inicio = performance.now();
    let el: Element | null = null;
    let ultima = '';
    let quieto: ReturnType<typeof setTimeout> | undefined;
    // (15/11/2026) o passo de uma aba de dentro da tela (a Folha, as Férias do Registro): toca nela uma vez, assim que aparecer
    let clicou = !passo.clicar;
    const seguir = () => {
      if (!clicou) {
        const b = document.querySelector<HTMLElement>(passo.clicar!);
        if (b) { if (b.getAttribute('aria-selected') !== 'true') b.click(); clicou = true; }
        else if (performance.now() - inicio > 2500) clicou = true;
        quadro = requestAnimationFrame(seguir);
        return;
      }
      if (!el || !el.isConnected) {
        el = acharParte(passo.alvo!);
        // rola na hora e só se a parte não está inteira na tela (13/11/2026: "tá demorando para aparecer"): rolagem
        // suave fazia o balão esperar ela terminar
        if (el) {
          const r0 = el.getBoundingClientRect();
          const cabe = r0.height < window.innerHeight - 40;
          if (r0.top < 60 || (cabe ? r0.bottom > window.innerHeight - 20 : r0.top > window.innerHeight * 0.5)) {
            el.scrollIntoView({ block: cabe ? 'center' : 'start', inline: 'nearest', behavior: 'auto' });
            // (15/11/2026) a parte comprida rolada para o alto ficava embaixo do topo fixo: desce o que ele cobre
            const { cima } = faixaVisivel();
            const r1 = el.getBoundingClientRect();
            if (!el.closest('.cli-topo, .cli-abas-baixo, .cli-lateral') && r1.top < cima + 8) window.scrollBy({ top: r1.top - cima - 12, behavior: 'auto' });
          }
          // (28/12/2026) no celular o balão só cabe embaixo ou em cima: a parte vai para o alto da tela, para ele não tapar
          const r2 = el.getBoundingClientRect(), faixa = faixaVisivel();
          if (window.innerWidth < 768 && !el.closest('.cli-topo, .cli-abas-baixo, .cli-lateral') && r2.top - faixa.cima < 320 + ESPACO && window.innerHeight - r2.bottom < 320 + ESPACO) window.scrollBy({ top: r2.top - faixa.cima - 12, behavior: 'auto' });
        }
        else if (performance.now() - inicio > 2500) { setProcurando(false); setDesistiu(passo.id); return; }
      }
      if (el) {
        const r = el.getBoundingClientRect();
        // (15/11/2026) o que fica embaixo do topo ou da barra de baixo do celular não aparece: o destaque e as marcas param
        // neles (a não ser que a parte seja do próprio topo, da barra ou do menu)
        const { cima, baixo } = faixaVisivel();
        const preso = (e: Element) => !!e.closest('.cli-topo, .cli-abas-baixo, .cli-lateral');
        const de = preso(el) ? 4 : cima, ate = preso(el) ? window.innerHeight - 4 : baixo;
        // o que passa da tela fica dentro dela (a lateral inteira, uma lista comprida)
        const y = Math.max(r.top, de), b = Math.min(r.bottom, ate);
        const x = Math.max(r.left, 4), d = Math.min(r.right, window.innerWidth - 4);
        const c = { x: x - FOLGA, y: y - FOLGA, w: d - x + FOLGA * 2, h: Math.max(b - y, 0) + FOLGA * 2 };
        const chave = [c.x, c.y, c.w, c.h].map(Math.round).join(',');
        if (chave !== ultima) {
          ultima = chave; setAlvo({ ...c, id: passo.id }); setProcurando(false);
          // o balão aparece logo depois de a parte ser achada (uma vez por passo; a parte que se mexe não o segura)
          if (!quieto) quieto = setTimeout(() => setAssentou(true), 40);
        }
      }
      quadro = requestAnimationFrame(seguir);
    };
    quadro = requestAnimationFrame(seguir);
    return () => { cancelAnimationFrame(quadro); clearTimeout(quieto); };
  }, [passo]);

  // o tamanho do balão (para caber do lado certo) e o foco no botão principal
  useLayoutEffect(() => {
    const b = balao.current?.getBoundingClientRect();
    if (b && (Math.round(b.width) !== tamanho.w || Math.round(b.height) !== tamanho.h)) setTamanho({ w: Math.round(b.width), h: Math.round(b.height) });
  }, [passo, alvo, procurando, tamanho.w, tamanho.h]);
  const temAlvo = alvo !== null;
  useEffect(() => { principal.current?.focus({ preventScroll: true }); }, [i, temAlvo]);

  // a página atrás não rola com o tutorial aberto (24/11/2026: "quando eu estou com o tutorial aberto da para escrollar"):
  // a roda, o toque e as teclas de rolar param aqui; a rolagem do próprio tutorial (scrollIntoView) continua
  // e a barra de rolagem da página some enquanto o tutorial está aberto (24/11/2026: "scroll no tutorial")
  useEffect(() => {
    document.documentElement.classList.add('cli-tut-aberto');
    return () => document.documentElement.classList.remove('cli-tut-aberto');
  }, []);
  useEffect(() => {
    // (28/12/2026) menos dentro do cartão das telas, que numa tela baixa rola para mostrar os botões de baixo
    const noCartao = (e: Event) => !!balao.current && e.target instanceof Node && balao.current.contains(e.target) && balao.current.scrollHeight > balao.current.clientHeight + 1;
    const parar = (e: Event) => { if (!noCartao(e)) e.preventDefault(); };
    const teclas = (e: KeyboardEvent) => { if (!noCartao(e) && [' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key) && !(e.target instanceof HTMLButtonElement && e.key === ' ')) e.preventDefault(); };
    window.addEventListener('wheel', parar, { passive: false });
    window.addEventListener('touchmove', parar, { passive: false });
    window.addEventListener('keydown', teclas);
    return () => { window.removeEventListener('wheel', parar); window.removeEventListener('touchmove', parar); window.removeEventListener('keydown', teclas); };
  }, []);

  // o teclado
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); fechar(false); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); proximo(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); ir(i - 1); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [fechar, proximo, ir, i]);

  const pronto = !!alvo && !!passo && alvo.id === passo.id;
  // só os tópicos do que está na tela (28/12/2026: sem guia a pagar, o balão falava do botão de baixar)
  const topicos = pronto ? (passo?.marcas ?? []).filter(m => document.querySelector(m.alvo)) : passo?.marcas ?? [];
  // (24/11/2026, "Só o anel viaja") o anel fica na parte antiga enquanto a nova é procurada, e desliza até ela: antes, no
  // primeiro desenho do passo novo, ele sumia e nascia já no lugar novo (um pulo, sem viagem)
  const noMeio = !passo?.alvo || (!procurando && !pronto && (alvo == null || desistiu === passo.id));
  const escondido = !noMeio && (!pronto || !assentou);
  const lugar = alvo && !noMeio ? ondeFicaOBalao(alvo, tamanho) : null;
  const n = passos.length;
  // o cartão do começo e o do fim (o tutorial de uma tela só, pelo "?", não tem nenhum dos dois)
  const comCartoes = !passos[0]?.alvo;
  const primeiro = i === 0 && comCartoes;
  const fim = ultimo && !passo?.alvo;
  const totalDePassos = comCartoes ? n - 2 : n;
  const nDoPasso = comCartoes ? i : i + 1;
  // o cinema de cada passo (só no PC): a abertura no cartão do começo, a festa no do fim, a entrada nos passos
  const idDoPasso = passo?.id;
  useLayoutEffect(() => {
    if (!cinema || !idDoPasso || !raiz.current || !balao.current) return;
    if (primeiro && noMeio) { const a = abertura(raiz.current, balao.current); return () => { a.revert(); }; }
    // o "Tudo pronto!" entra igual ao começo (24/11/2026)
    if (fim) { const a = abertura(raiz.current, balao.current); return () => { a.revert(); }; }
    if (!noMeio && !escondido) { const a = entradaDoPasso(balao.current, moldura.current); return () => { a.revert(); }; }
  }, [cinema, idDoPasso, primeiro, fim, noMeio, escondido]);
  // Começar, no PC: o cartão sai para a frente e as faixas se recolhem antes do primeiro passo
  const comecar = () => {
    if (!cinema || !raiz.current || !balao.current || saindo) { proximo(); return; }
    setSaindo(true);
    saidaDoCartao(raiz.current, balao.current, () => { setSaindo(false); proximo(); });
  };
  // os capítulos: o roteiro do cartão do começo e o resumo do fim
  const capitulos = capitulosDoTutorial(passos);
  const comTelas = telas.length > 0 && !!abrirTela && (fim || jaViu);
  // a setinha do balão aponta para o meio da parte (no lado em que o balão está)
  const seta = lugar && alvo ? (lugar.lado === 'baixo' || lugar.lado === 'cima'
    ? Math.max(20, Math.min(alvo.x + alvo.w / 2 - lugar.x, tamanho.w - 20))
    : Math.max(20, Math.min(alvo.y + alvo.h / 2 - lugar.y, tamanho.h - 20))) : 0;

  if (!passo) return null;
  return createPortal(
    <div ref={raiz} className={'cli-app cli-tut' + (noMeio ? ' no-meio' : '') + (cinema ? ' cinema' : '')} data-sem-animacao="" role="dialog" aria-modal="true" aria-labelledby="cli-tut-titulo">
      {/* o fundo escuro com a janela clara no lugar da parte explicada */}
      {alvo && !noMeio
        ? <div className={'cli-tut-destaque' + (andando ? ' anda' : '')} style={{ transform: `translate(${alvo.x}px, ${alvo.y}px)`, width: alvo.w, height: alvo.h }} aria-hidden="true" />
        : <div className="cli-tut-fundo" aria-hidden="true" />}
      {/* o PC (24/11/2026): a grade de pontinhos na entrada e a linha que percorre a volta da parte em cada passo */}
      {/* a entrada do PC (24/11/2026, "Do N para o cartão"): o holofote fraco atrás (o N fica parado no cartão) */}
      {cinema && (primeiro || fim) && <div className="cli-tut-luz" aria-hidden="true" />}
      {cinema && alvo && !noMeio && (
        <svg key={'m-' + passo.id} className="cli-tut-moldura" style={{ transform: `translate(${alvo.x - 3}px, ${alvo.y - 3}px)` }} width={alvo.w + 6} height={alvo.h + 6} aria-hidden="true">
          <rect ref={moldura} x={1.5} y={1.5} width={alvo.w + 3} height={alvo.h + 3} rx={16} />
        </svg>
      )}
      <div className="cli-tut-trava" aria-hidden="true" />

      <div ref={balao} key={passo.id} className={'cli-tut-balao' + (noMeio ? ' cartao' : '') + (lugar ? ' lado-' + lugar.lado : '') + (escondido ? ' escondido' : '')}
        style={lugar ? { left: lugar.x, top: lugar.y, ['--seta' as string]: seta + 'px' } : undefined} aria-live="polite">
        {/* o passo anterior no canto superior esquerdo (Vitor, 13/11/2026: "Voltar sempre lado esquerdo superior, sempre! na aplicacao toda") */}
        {i > 0 && noMeio && <button type="button" className="cli-tut-voltar" onClick={() => ir(i - 1)}><Icone nome="chevronLeft" width={14} height={14} />Voltar</button>}
        {noMeio ? (
          <div className="cli-tut-heroi" aria-hidden="true">
            {primeiro ? <span className="cli-tut-marca"><MarcaN /></span> : <Icone nome={passo.icone} width={30} height={30} />}
          </div>
        ) : (
          <div className="cli-tut-topo">
            {i > 0 && <button type="button" className="cli-tut-voltar" onClick={() => ir(i - 1)} aria-label="Voltar ao passo anterior"><Icone nome="chevronLeft" width={14} height={14} />Voltar</button>}
            <span className="cli-tut-ico" aria-hidden="true"><Icone nome={passo.icone} width={16} height={16} /></span>
            <span className="cli-tut-conta"><b>{passo.capitulo}</b> · {nDoPasso} de {totalDePassos}</span>
            <button type="button" className="cli-tut-x" onClick={() => fechar(false)} aria-label="Fechar o tutorial" title="Fechar (Esc)"><Icone nome="x" width={14} height={14} /></button>
          </div>
        )}
        <h2 id="cli-tut-titulo">{passo.titulo}</h2>
        <p>{passo.marcas?.length && !topicos.length ? passo.semNada ?? passo.texto : passo.texto}</p>
        {!noMeio && topicos.length > 0 && (
          <ul className="cli-tut-topicos">
            {topicos.map(m => <li key={m.alvo}>{m.texto}</li>)}
          </ul>
        )}
        {/* o roteiro no começo e o resumo no fim: os capítulos com o ícone */}
        {noMeio && (primeiro || fim) && (comTelas ? (
          <div className="cli-tut-telas" role="group" aria-label="Ver uma tela">
            {primeiro && <p className="cli-tut-telas-rot">Ou vá direto a uma tela</p>}
            {telas.map(t => <button key={t.id} type="button" onClick={() => abrirTela?.(t.id)}><Icone nome={t.icone} width={16} height={16} />{t.rotulo}</button>)}
          </div>
        ) : (
          <ul className="cli-tut-roteiro" aria-label="O que vamos ver">
            {capitulos.map(c => (
              <li key={c}><span className="cli-tut-roteiro-ico"><Icone nome={ICONE_DO_CAPITULO[c] ?? 'checkCircle'} width={14} height={14} /></span>{c}</li>
            ))}
          </ul>
        ))}
        {primeiro && !comTelas && <p className="cli-tut-tempo"><Icone nome="clock" width={13} height={13} />Menos de 1 minuto · {totalDePassos} passos</p>}
        {!noMeio && (
          <div className="cli-tut-pontos" role="progressbar" aria-valuemin={1} aria-valuemax={totalDePassos} aria-valuenow={nDoPasso} aria-label={'Passo ' + nDoPasso + ' de ' + totalDePassos}>
            {Array.from({ length: totalDePassos }, (_, k) => <span key={k} className={k + 1 === nDoPasso ? 'atual' : k + 1 < nDoPasso ? 'feito' : ''} />)}
          </div>
        )}
        <div className="cli-tut-pe">
          {primeiro ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => fechar(false)}>Agora não</button>
              <button type="button" ref={principal} className="btn btn-primary" onClick={comecar} disabled={saindo}>Começar<Icone nome="chevronRight" width={16} height={16} /></button>
            </>
          ) : fim ? (
            <>
              <span />
              <button type="button" ref={principal} className="btn btn-primary" onClick={proximo}><Icone nome="check" width={16} height={16} />Concluir</button>
            </>
          ) : (
            <>
              <button type="button" className="cli-tut-pular" onClick={() => fechar(false)}>Pular</button>
              <span className="cli-tut-botoes">
                {ultimo
                  ? <button type="button" ref={principal} className="btn btn-sm btn-primary" onClick={proximo}><Icone nome="check" width={16} height={16} />Entendi</button>
                  : <button type="button" ref={principal} className="btn btn-sm btn-primary" onClick={proximo}>Próximo<Icone nome="chevronRight" width={16} height={16} /></button>}
              </span>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A faixa da tela que aparece: embaixo do topo fixo e acima da barra de baixo do celular. */
function faixaVisivel(): { cima: number; baixo: number } {
  const topo = document.querySelector('.cli-topo')?.getBoundingClientRect();
  const barra = document.querySelector('.cli-abas-baixo')?.getBoundingClientRect();
  return {
    cima: topo && topo.height ? Math.max(topo.bottom, 4) : 4,
    baixo: barra && barra.height && barra.top < window.innerHeight ? Math.min(barra.top, window.innerHeight - 4) : window.innerHeight - 4,
  };
}

/**
 * Onde o balão fica: do lado com mais espaço (embaixo, em cima, à direita, à esquerda, nessa preferência quando cabe),
 * alinhado com a parte e sem sair da tela. No celular (tela estreita) só embaixo ou em cima, na largura toda.
 */
function ondeFicaOBalao(a: Caixa, t: { w: number; h: number }): { x: number; y: number; lado: 'baixo' | 'cima' | 'direita' | 'esquerda' | 'sobre' } {
  const W = window.innerWidth, H = window.innerHeight;
  const cabe = {
    baixo: H - (a.y + a.h) - ESPACO >= t.h + MARGEM,
    cima: a.y - ESPACO >= t.h + MARGEM,
    direita: W - (a.x + a.w) - ESPACO >= t.w + MARGEM,
    esquerda: a.x - ESPACO >= t.w + MARGEM,
  };
  const prende = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));
  const centroX = prende(a.x + a.w / 2 - t.w / 2, MARGEM, W - t.w - MARGEM);
  const centroY = prende(a.y + a.h / 2 - t.h / 2, MARGEM, H - t.h - MARGEM);
  // a parte alta e estreita (a lateral) pede o balão ao lado
  // (a lateral, aberta ou recolhida: encostada na esquerda e estreita)
  const altaEEstreita = (a.h > H * 0.5 && a.w < W * 0.4) || (a.w < 140 && a.h > 160) || (a.x < 40 && a.w < W * 0.25 && a.h > 200);
  if (altaEEstreita && cabe.direita) return { x: a.x + a.w + ESPACO, y: centroY, lado: 'direita' };
  if (cabe.baixo) return { x: centroX, y: a.y + a.h + ESPACO, lado: 'baixo' };
  if (cabe.cima) return { x: centroX, y: a.y - ESPACO - t.h, lado: 'cima' };
  if (cabe.direita) return { x: a.x + a.w + ESPACO, y: centroY, lado: 'direita' };
  if (cabe.esquerda) return { x: a.x - ESPACO - t.w, y: centroY, lado: 'esquerda' };
  // não cabe em lado nenhum (a parte ocupa a tela): por cima dela, embaixo da tela
  return { x: centroX, y: H - t.h - MARGEM - (W < 768 ? 76 : 0), lado: 'sobre' };
}
