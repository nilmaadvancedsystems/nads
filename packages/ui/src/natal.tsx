// O tema de Natal (Vitor, 01/12/2026: "algumas partes do NADS com efeitos de natal, juntamente com alguma neve, pisca
// pisca, as cores do botão verde natal… as cores e coisas que você iria usar na versão final"). A classe natal no <html>
// liga para todos de 01/12 ao Dia de Reis (apps/web comum/natal.ts; "pode colocar na versão final").
// As peças estão sempre na casca, mas o CSS só as mostra com :root.natal (nads.css, "O tema de Natal").
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';

// um sorteio fixo (sempre os mesmos flocos e lâmpadas): nada muda de uma renderização para outra
function sorteio(semente: number) {
  let s = semente;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// os flocos: onde caem, o tamanho, o tempo da queda e do balanço e o quanto aparecem
interface Neve { tamanho: readonly [number, number]; queda: readonly [number, number]; opacidade: readonly [number, number] }
function useFlocos(quantos: number, semente: number, { tamanho, queda, opacidade }: Neve) {
  return useMemo(() => {
    const r = sorteio(semente);
    return Array.from({ length: quantos }, () => ({
      '--x': `${(r() * 100).toFixed(2)}vw`,
      '--tam': `${(tamanho[0] + r() * tamanho[1]).toFixed(1)}px`,
      '--dur': `${(queda[0] + r() * queda[1]).toFixed(1)}s`,
      '--atraso': `${(-r() * (queda[0] + queda[1])).toFixed(1)}s`,
      '--balanco': `${(4 + r() * 4).toFixed(1)}s`,
      '--op': (opacidade[0] + r() * opacidade[1]).toFixed(2),
    }) as CSSProperties);
  }, [quantos, semente, tamanho, queda, opacidade]);
}
const NEVE_LEVE: Neve = { tamanho: [2, 2], queda: [20, 14], opacidade: [0.3, 0.35] };
const NEVE_DA_ABERTURA: Neve = { tamanho: [2, 3.5], queda: [12, 10], opacidade: [0.35, 0.5] };

/** A neve leve (Vitor: "sistema com uma leve neve"): poucos flocos pequenos, devagar, por cima da tela e sem pegar os cliques (some com "reduzir movimento"). */
export function NeveDeNatal() {
  const flocos = useFlocos(24, 1225, NEVE_LEVE);
  return (
    <div className="natal-neve" aria-hidden="true">
      {flocos.map((s, i) => <i key={i} style={s} />)}
    </div>
  );
}

/**
 * A tela do "Feliz NADStal" (Vitor, 01/12/2026: "Uma tela inicial, quando o usuário entra no sistema pela primeira vez depois
 * do tema publicado: Feliz NADStal [Apelido da pessoa]. Coloca isso no dados teste"). Por ora só abre pelo ⚡ Dados de teste do
 * Início, para ele ver e aprovar; o "uma vez por pessoa" entra quando o tema valer para todos. O texto grande na frente; atrás,
 * a neve caindo, o trenó atravessando o céu de vez em quando e a floresta de pinheiros nevada no pé da tela. O Vamos lá (ou o
 * clique fora, ou o Esc) abre a carta da equipe; aberta, ela fica até um clique ou uma tecla (nada fecha por tempo), sobe e some,
 * e no lugar dela sobe do chão da floresta a árvore de Natal com o "Boas festas!"; a árvore também fica até um clique ou uma
 * tecla, e aí tudo some junto, suave (nunca some seco).
 */
/**
 * titulo e recado (02/12/2026, a Área do Cliente: "deixa mais natalino e com uma mensagem no início tipo do Tarefas"): o mesmo
 * Feliz NADStal com outro título ("Feliz Natal") e o recado da carta no lugar do da equipe.
 */
export function FelizNadstal({ apelido, sexo, onFechar, titulo = 'Feliz NADStal', recado }: { apelido?: string; sexo?: 'masculino' | 'feminino' | null; onFechar: () => void; titulo?: string; recado?: string }) {
  const flocos = useFlocos(46, 2512, NEVE_DA_ABERTURA);
  const botao = useRef<HTMLButtonElement>(null);
  const tela = useRef<HTMLDivElement>(null);
  // as fases (Vitor: "faz uma animação de out, com uma carta abrindo"): as boas-vindas; a carta (o envelope entra, a aba abre,
  // a carta sobe e fica sozinha, ~2 s); a saída (a tela some em 0,5 s e a pessoa cai no nads)
  // (Vitor: "sempre uma animação de out"): qualquer jeito de fechar passa pela carta, e a carta só sai depois de aberta (os
  // ~2 s da abertura), sempre subindo e sumindo; com "reduzir movimento", fades curtos
  // (Vitor: "saindo a cartinha, sobe um pinheiro com a árvore de Natal e escrito 'Boas festas!'"): depois da carta, a árvore
  // sobe do chão da floresta; cada fase fica até a pessoa interagir, e só aceita a interação depois de montada (pronta)
  const [fase, setFase] = useState<'boas-vindas' | 'carta' | 'arvore' | 'saindo'>('boas-vindas');
  const pronta = useRef(false);
  const faseAtual = useRef(fase);
  faseAtual.current = fase;
  // a decisão fica fora do setFase: no modo de desenvolvimento o React roda a função do setFase duas vezes, e a segunda
  // pulava um passo (o clique que só devia terminar a animação já avançava)
  const avancar = useCallback(() => {
    const f = faseAtual.current;
    if (f === 'boas-vindas') { setFase('carta'); return; }
    if (!pronta.current) {
      // no meio da animação (a carta abrindo, a árvore subindo), o clique só a termina na hora; o próximo clique avança
      // (Vitor: "clicar no meio de uma animação só termina ela na hora, para não pular dois passos de uma vez")
      tela.current?.getAnimations({ subtree: true }).forEach(x => { if (x.effect?.getComputedTiming().iterations !== Infinity) x.finish(); });
      pronta.current = true;
      return;
    }
    if (f === 'carta') { pronta.current = false; setFase('arvore'); }
    else if (f === 'arvore') { pronta.current = false; setFase('saindo'); }
  }, []);
  // a tela cobre o que se vê (o visualViewport), não a página: no celular, se a página passa da largura, o "fixo de ponta a
  // ponta" seguiria a página larga e o texto ficaria fora da tela
  useLayoutEffect(() => {
    const vv = window.visualViewport, el = tela.current;
    if (!vv || !el) return;
    const ajustar = () => Object.assign(el.style, { left: vv.offsetLeft + 'px', top: vv.offsetTop + 'px', width: vv.width + 'px', height: vv.height + 'px' });
    ajustar();
    vv.addEventListener('resize', ajustar); vv.addEventListener('scroll', ajustar);
    return () => { vv.removeEventListener('resize', ajustar); vv.removeEventListener('scroll', ajustar); };
  }, []);
  // nada fecha por tempo (Vitor: "a tela do NADStal, ela fica permanente até alguma interação"). Nas boas-vindas, o Esc faz o
  // mesmo que o Vamos lá (abre a carta); com a carta aberta, qualquer tecla a fecha (com a saída suave)
  useEffect(() => {
    botao.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape' || faseAtual.current === 'carta' || faseAtual.current === 'arvore') avancar();
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [avancar]);
  // a carta leva ~2 s para abrir (até lá, cliques e teclas esperam) e fica aberta até a pessoa clicar ou apertar uma tecla;
  // a saída termina e a tela fecha
  useEffect(() => {
    const calma = prefereMenosMovimento();
    if (fase === 'carta' || fase === 'arvore') {
      tela.current?.focus();
      pronta.current = false;
      // a carta leva ~2 s para abrir; a árvore, ~2,4 s para subir e o "Boas festas!" aparecer
      const t = window.setTimeout(() => { pronta.current = true; }, calma ? 300 : fase === 'carta' ? 2000 : 2400);
      return () => window.clearTimeout(t);
    }
    if (fase === 'saindo') { const t = window.setTimeout(onFechar, calma ? 240 : 620); return () => window.clearTimeout(t); }
  }, [fase, avancar, onFechar]);
  const clique = (e: MouseEvent) => {
    if (fase === 'carta' || fase === 'arvore' || e.target === e.currentTarget) avancar();
  };
  return (
    <div ref={tela} tabIndex={-1} className={'feliz-nadstal fase-' + fase} role="dialog" aria-modal="true" aria-labelledby="feliz-nadstal-titulo" onClick={clique}>
      <div className="feliz-nadstal-neve" aria-hidden="true">{flocos.map((s, i) => <i key={i} style={s} />)}</div>
      {/* o Papai Noel atravessando o céu, atrás do texto, e a floresta nevada no pé da tela (Vitor: "um fundo de pinheiros,
          floresta nevada e o papai noel passando de trenó atrás") */}
      <div className="feliz-nadstal-ceu" aria-hidden="true"><DesenhoDoTreno /></div>
      {/* a árvore de Natal sobe por trás da floresta (parece sair do chão) */}
      {(fase === 'arvore' || fase === 'saindo') && <ArvoreDeNatal />}
      <FlorestaNevada />
      <div className="feliz-nadstal-miolo" aria-hidden={fase !== 'boas-vindas'}>
        <span className="feliz-nadstal-estrela" aria-hidden="true" />
        <h1 id="feliz-nadstal-titulo">{titulo}{apelido ? ',' : '!'}{apelido && <><br /><em>{apelido}!</em></>}</h1>
        <p>Que seu fim de ano seja leve, com a casa cheia e repleta de bênçãos</p>
        <button ref={botao} type="button" className="btn btn-primary feliz-nadstal-botao" tabIndex={fase === 'boas-vindas' ? 0 : -1}
          onClick={e => { e.stopPropagation(); avancar(); }}>Vamos lá</button>
      </div>
      {fase !== 'boas-vindas' && <CartaDoPapaiNoel apelido={apelido} sexo={sexo} recado={recado} />}
      {(fase === 'arvore' || fase === 'saindo') && <p className="feliz-boas-festas" role="status">Boas festas!</p>}
    </div>
  );
}

/**
 * A carta da saída do Feliz NADStal: o envelope vermelho com o selo dourado entra, a aba abre, a carta sobe de dentro com o
 * recado da equipe e fica sozinha no meio, legível. O envelope é feito de peças (o fundo, a carta, o bolso da frente e a aba),
 * na ordem em que se empilham; o CSS (nads.css, "a carta") dá o tempo de cada uma. Sem movimento, a carta já aparece aberta.
 */
/** O recado da carta (Vitor: "o um/uma vai do sexo da pessoa… se for homem, um, se for mulher, uma"): com o sexo do cadastro,
 *  "um"/"uma"; sem ele, uma frase que não precisa do artigo (nunca o "um(a)", nunca adivinhando pelo nome). */
function recadoDaCarta(apelido?: string, sexo?: 'masculino' | 'feminino' | null): string {
  const fim = ' na nossa equipe, obrigado por mais um Natal conosco!';
  if (!apelido) return 'Pedi ao Papai Noel que eu tivesse você' + fim;
  if (sexo === 'masculino') return 'Pedi ao Papai Noel que tivesse um ' + apelido + fim;
  if (sexo === 'feminino') return 'Pedi ao Papai Noel que tivesse uma ' + apelido + fim;
  return 'Pedi ao Papai Noel que tivesse você, ' + apelido + ',' + fim;
}

function CartaDoPapaiNoel({ apelido, sexo, recado }: { apelido?: string; sexo?: 'masculino' | 'feminino' | null; recado?: string }) {
  return (
    <div className="carta-lugar">
      <div className="carta">
        <div className="carta-fundo" aria-hidden="true" />
        <div className="carta-papel" role="status">
          <span className="carta-enfeite" aria-hidden="true" />
          <p>{recado || recadoDaCarta(apelido, sexo)}</p>
        </div>
        <div className="carta-bolso" aria-hidden="true" />
        <div className="carta-aba" aria-hidden="true" />
        {/* o selo fora da aba (a aba é recortada em triângulo e cortaria o selo); some quando a aba começa a abrir */}
        <span className="carta-selo" aria-hidden="true">N</span>
      </div>
    </div>
  );
}

const prefereMenosMovimento = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * O pisca-pisca colorido (02/12/2026, a Área do Cliente: "tá cortado, quero que trabalhe para ficar melhor do que o do
 * Tarefas"; "quero que fique melhor em todos os aspectos"): as luzes de Natal de verdade, penduradas na barra de cima. Um fio
 * verde-escuro caindo em curvas regulares; em cada curva, três lâmpadas em gota com o soquete, alternando vermelho, dourado,
 * verde e branco quente; cada uma acende e brilha no seu tempo, com o halo da própria cor. A faixa tem a altura das lâmpadas
 * com o brilho (nada corta). Só aparece com a classe natal no <html>; com "reduzir movimento", acesas e paradas.
 */
/**
 * A rajada de neve (02/12/2026, a Área do Cliente: a surpresa ao tocar na faixa de Natal, como os pequenos toques dos apps
 * com tema sazonal): uns 40 flocos (pontos e ❄) caem de uma vez pela tela toda e somem. Pelo animate do navegador (não pelo
 * CSS, que o nível de animação pode desligar); com "reduzir movimento", não acontece.
 */
export function rajadaDeNeve(): void {
  if (typeof document === 'undefined' || prefereMenosMovimento()) return;
  const caixa = Object.assign(document.createElement('div'), { className: 'natal-rajada' });
  caixa.setAttribute('aria-hidden', 'true');
  document.body.append(caixa);
  const r = sorteio(Date.now() % 2147483646 || 1);
  let restam = 0;
  for (let i = 0; i < 42; i++) {
    const floco = document.createElement('span');
    const estrela = r() < 0.35;
    // o ❄ como texto (o ︎): sem ele, o Windows desenha o emoji azul
    floco.textContent = estrela ? '❄︎' : '';
    floco.className = estrela ? 'natal-rajada-estrela' : 'natal-rajada-ponto';
    const tam = estrela ? 10 + r() * 10 : 3 + r() * 4;
    Object.assign(floco.style, { left: (r() * 100).toFixed(2) + 'vw', fontSize: tam.toFixed(1) + 'px', width: estrela ? '' : tam + 'px', height: estrela ? '' : tam + 'px' });
    caixa.append(floco);
    const lado = (r() - 0.5) * 140;
    const a = floco.animate([
      { transform: 'translate(0,-24px) rotate(0deg)', opacity: 0 },
      { opacity: 1, offset: 0.1 },
      { transform: `translate(${lado.toFixed(0)}px, 105vh) rotate(${(r() * 360).toFixed(0)}deg)`, opacity: 0.9 },
    ], { duration: 2600 + r() * 2200, delay: r() * 700, easing: 'cubic-bezier(.3,.1,.5,1)', fill: 'both' });
    restam++;
    a.onfinish = () => { if (--restam === 0) caixa.remove(); };
  }
}

const CORES_DAS_LAMPADAS = ['#E5484D', '#F5C451', '#3FB868', '#FFF1CC'] as const;
export function PiscaPiscaColorido({ curvas = 24 }: { curvas?: number }) {
  // cada curva: 96 px de largura, o fio caindo 9 px no meio, com três lâmpadas penduradas nele
  const pontos = [0.2, 0.5, 0.8].map(t => ({ x: 96 * t, y: (1 - t) * (1 - t) * 3 + 2 * (1 - t) * t * 18 + t * t * 3 }));
  const tempos = useMemo(() => {
    const r = sorteio(2412);
    return Array.from({ length: curvas * 3 }, (_, i) => ({
      '--d': (1.8 + r() * 2.4).toFixed(2) + 's', '--a': (-r() * 4).toFixed(2) + 's', color: CORES_DAS_LAMPADAS[i % CORES_DAS_LAMPADAS.length],
    }) as CSSProperties);
  }, [curvas]);
  return (
    <div className="natal-guirlanda" aria-hidden="true">
      {Array.from({ length: curvas }, (_, k) => (
        <svg key={k} className="natal-guirlanda-curva" width="96" height="34" viewBox="0 0 96 34">
          <path d="M0 3Q48 18 96 3" className="natal-guirlanda-fio" />
          {pontos.map((pt, i) => (
            <g key={i} className="natal-lampada" style={tempos[k * 3 + i]} transform={`translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`}>
              <rect x="-1.9" y="0" width="3.8" height="3.6" rx="0.8" className="natal-lampada-soquete" />
              <path d="M0 3.2C3.6 5.4 3.9 10.2 0 14.2C-3.9 10.2 -3.6 5.4 0 3.2Z" className="natal-lampada-vidro" />
              <ellipse cx="-1.05" cy="7.4" rx="0.75" ry="1.9" className="natal-lampada-reflexo" />
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}

/**
 * O pisca-pisca do topo (Vitor: "troca esse pisca-pisca do cabeçalho para outro"): um fio fino caído em curvas, pendurado de
 * ponto em ponto pela largura toda, com lampadinhas pequenas e redondas de luz branca quente (fairy lights), acendendo e
 * apagando bem devagar, cada uma no seu tempo. Embaixo do cabeçalho e, mais curto, no alto da gaveta (className="na-gaveta").
 */
/*
 * (10/12/2026, o nads travando em todos os PCs) As lâmpadas moram em 8 camadas, e quem pisca é a camada: o <svg> inteiro a
 * placa de vídeo anima sozinha; o <g> de dentro, não. Com uma animação por lâmpada (120), o navegador refazia o estilo e o
 * desenho a cada quadro, o dia todo, com a tela parada.
 */
const CAMADAS_DE_LUZ = 8;
export function PiscaPisca({ className = '', quantas = 30 }: { className?: string; quantas?: number }) {
  // cada trecho do fio: a curva de 0 a 120 px caindo 12 px no meio, com quatro lâmpadas sobre ela
  const camadas = useMemo(() => {
    const r = sorteio(1225);
    const c = Array.from({ length: CAMADAS_DE_LUZ }, () => ({
      estilo: { '--d': (2.6 + r() * 2.2).toFixed(2) + 's', '--a': (-r() * 4.8).toFixed(2) + 's' } as CSSProperties, luzes: [] as { x: number; y: number }[],
    }));
    for (let k = 0; k < quantas; k++) {
      for (const t of [0.16, 0.38, 0.62, 0.84]) c[Math.floor(r() * CAMADAS_DE_LUZ)].luzes.push({ x: 120 * (k + t), y: 3.2 + 2 * (1 - t) * t * 24 });
    }
    return c;
  }, [quantas]);
  const caixa = { viewBox: `0 0 ${120 * quantas} 16`, style: { '--trechos': quantas } as CSSProperties };
  return (
    <div className={'natal-pisca' + (className ? ' ' + className : '')} aria-hidden="true">
      <svg className="natal-fio" {...caixa}>
        <path d={Array.from({ length: quantas }, (_, k) => `M${120 * k} 1q60 24 120 0`).join('')} className="natal-fio-linha" />
      </svg>
      {camadas.map((c, i) => (
        <svg key={i} className="natal-fio natal-luz" viewBox={caixa.viewBox} style={{ ...caixa.style, ...c.estilo }}>
          {c.luzes.map((l, j) => (
            <g key={j}>
              <circle cx={l.x.toFixed(1)} cy={l.y.toFixed(1)} r="4.6" className="natal-luz-brilho" />
              <circle cx={l.x.toFixed(1)} cy={l.y.toFixed(1)} r="1.9" className="natal-luz-nucleo" />
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}

/**
 * O Papai Noel (Vitor, 01/12/2026: "Papai noel, cadê?"): o trenó com as duas renas passando devagar pelo alto da tela de
 * vez em quando, pequeno e em silhueta (só o Papai Noel de vermelho e o nariz da rena da frente). Não pega o clique; com
 * "reduzir movimento" ele fica parado no canto de baixo.
 */
export function TrenoDoPapaiNoel() {
  return (
    // quem anda e quem balança são caixas, não o <svg>: assim a placa de vídeo anima sozinha (10/12/2026)
    <div className="natal-treno" aria-hidden="true"><div className="natal-treno-anda"><div className="natal-treno-balanca"><DesenhoDoTreno /></div></div></div>
  );
}

/** O trenó com as duas renas, em silhueta (a cor do texto), com o Papai Noel de vermelho e o nariz da rena da frente. */
function DesenhoDoTreno() {
  const rena = (x: number, nariz?: boolean) => (
    <g transform={`translate(${x} 0)`}>
      <ellipse cx="10" cy="18" rx="8" ry="3.6" />
      <path d="M15 16.5 19.5 10l3.6.5-2 2.8-3.4 5.2Z" />
      <path d="M20 10.2 18.8 5.6M20 10.2l1.6-4.6M19.3 7.6l-1.9-1M20.9 7.8l1.9-1.1M2.4 18l-1.6-1" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      <path d="M4.5 20.5 1.8 24.5M7 21.2l-.8 4.8M13.5 21.2l2.6 4M16 20.3l4 2.6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      {nariz && <circle cx="23.3" cy="10.9" r="1.1" fill="#E0313F" />}
    </g>
  );
  return (
    <svg viewBox="0 0 120 32" fill="currentColor">
      {/* as rédeas, do trenó às renas */}
      <path d="M43 17.5C56 19 68 18 82 16.6M82 16.6c4 .3 8 .2 12-.6" fill="none" stroke="currentColor" strokeWidth=".7" />
      {rena(70)}
      {rena(94, true)}
      {/* o Papai Noel: o gorro, o rosto e o casaco vermelhos; o saco de presentes atrás */}
      <circle cx="13.5" cy="12" r="4.4" />
      <path d="M18 17.5c.6-6 2.6-8.6 5.4-8.6s4.8 2.6 5.4 8.6Z" fill="#C8303D" />
      <circle cx="23.4" cy="6.6" r="2.4" />
      <path d="M20.6 5.6 26.4 5c-.6-2.6-2.4-4-4.4-4.2l-1.6 1.4Z" fill="#C8303D" />
      <circle cx="21.6" cy="1.2" r="1" />
      {/* o trenó e o patim */}
      <path d="M5 22h29.5c4.6 0 7-2.4 8.4-6.4l1.8-5.2h-3.4l-1.4 4c-.8 2.2-2.2 3.2-4.6 3.2H11.6L9.8 12.6H5.4Z" />
      <path d="M2.5 27.5h37c3.2 0 5.2-1.6 6-4.4M10 22v5.5M33 22v5.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/**
 * O pisca-pisca da tela de carregamento (Vitor, 01/12/2026: "na tela de loading, coloca pisca pisca"): um fio caído em arco
 * por cima da logo, com as lâmpadas acendendo e apagando devagar, cada uma no seu tempo (o mesmo fade do topo). Só aparece
 * com a classe natal no <html>; sem ela, a abertura fica como sempre.
 */
export function ArcoDeLuzes() {
  const lampadas = useMemo(() => {
    const cores = ['#FF5A64', '#FFC83D', '#3CD46A', '#4EA8FF'];
    const duracoes = [2.4, 2.9, 3.3], atrasos = [0, -1.7, -0.8, -2.5, -1.2];
    return Array.from({ length: 13 }, (_, i) => {
      // o ponto no fio (a curva de 6,6 a 434,6 caindo até 38 no meio)
      const t = 0.06 + (i / 12) * 0.88, u = 1 - t;
      const x = u * u * 6 + 2 * u * t * 220 + t * t * 434, y = u * u * 6 + 2 * u * t * 70 + t * t * 6;
      return { x, y, cor: cores[i % 4], estilo: { '--d': duracoes[i % 3] + 's', '--a': atrasos[i % 5] + 's' } as CSSProperties };
    });
  }, []);
  return (
    <svg className="natal-arco" viewBox="0 0 440 60" aria-hidden="true">
      <path d="M6 6Q220 70 434 6" fill="none" className="natal-arco-fio" />
      {lampadas.map((l, i) => (
        <g key={i} className="natal-arco-lampada" style={l.estilo}>
          <ellipse cx={l.x} cy={l.y + 6.5} rx="8" ry="9" fill={l.cor} opacity=".22" />
          <rect x={l.x - 2.2} y={l.y - .5} width="4.4" height="3" rx=".8" className="natal-arco-soquete" />
          <ellipse cx={l.x} cy={l.y + 6.5} rx="3.4" ry="4.6" fill={l.cor} />
        </g>
      ))}
    </svg>
  );
}

/**
 * A floresta nevada do pé da tela do Feliz NADStal: três fileiras de pinheiros em silhueta (a do fundo azul-noite, as da
 * frente verde-escuro), cada pinheiro com a ponta nevada, e entre elas os montes de neve, o da frente mais branco.
 */
function FlorestaNevada() {
  const fileiras = useMemo(() => {
    const r = sorteio(1712);
    const pinheiro = (x: number, chao: number, a: number, l: number) => {
      const t = (k: number) => (chao - a * k).toFixed(1), m = (k: number) => (l * k).toFixed(1);
      const corpo = `M${x} ${t(1)}L${x + +m(0.3)} ${t(0.68)}H${x + +m(0.17)}L${x + +m(0.42)} ${t(0.36)}H${x + +m(0.27)}L${x + +m(0.5)} ${chao}H${x - +m(0.5)}`
        + `L${x - +m(0.27)} ${t(0.36)}H${x - +m(0.42)}L${x - +m(0.17)} ${t(0.68)}H${x - +m(0.3)}Z`;
      // a neve na ponta e nas beiradas dos dois andares
      const neve = `M${x} ${t(1)}L${x + +m(0.14)} ${t(0.85)}Q${x} ${t(0.89)} ${x - +m(0.14)} ${t(0.85)}Z`
        + `M${x + +m(0.3)} ${t(0.68)}l${-(l * 0.1).toFixed(1)} -2.2l-3 1.6Z M${x - +m(0.3)} ${t(0.68)}l${(l * 0.1).toFixed(1)} -2.2l3 1.6Z`
        + `M${x + +m(0.42)} ${t(0.36)}l${-(l * 0.12).toFixed(1)} -2.6l-3.4 2Z M${x - +m(0.42)} ${t(0.36)}l${(l * 0.12).toFixed(1)} -2.6l3.4 2Z`;
      return { corpo, neve };
    };
    const fileira = (quantos: number, chao: number, alt: [number, number], larg: number) => Array.from({ length: quantos }, (_, i) => {
      const x = Math.round((i + 0.2 + r() * 0.6) * (1200 / quantos));
      const a = alt[0] + r() * (alt[1] - alt[0]);
      return pinheiro(x, chao + r() * 6, a, a * larg);
    });
    return [fileira(22, 214, [56, 96], 0.5), fileira(15, 234, [84, 136], 0.48), fileira(9, 256, [118, 176], 0.46)];
  }, []);
  return (
    <svg className="feliz-nadstal-floresta" viewBox="0 0 1200 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g fill="#1A3450">{fileiras[0].map((p, i) => <path key={i} d={p.corpo} />)}</g>
      <g fill="#C9D7E4" opacity=".55">{fileiras[0].map((p, i) => <path key={i} d={p.neve} />)}</g>
      <path d="M0 216C160 206 300 214 460 210S760 202 900 212 1110 206 1200 210V260H0Z" fill="#B9C9D8" opacity=".45" />
      <g fill="#123222">{fileiras[1].map((p, i) => <path key={i} d={p.corpo} />)}</g>
      <g fill="#DDE7F0" opacity=".8">{fileiras[1].map((p, i) => <path key={i} d={p.neve} />)}</g>
      <path d="M0 236C140 228 320 236 520 231S860 226 1000 234 1140 230 1200 232V260H0Z" fill="#D5E1EC" opacity=".75" />
      <g fill="#0A2216">{fileiras[2].map((p, i) => <path key={i} d={p.corpo} />)}</g>
      <g fill="#F1F5F9">{fileiras[2].map((p, i) => <path key={i} d={p.neve} />)}</g>
      <path d="M0 250C180 244 380 252 600 247S960 243 1200 249V260H0Z" fill="#F1F5F9" />
    </svg>
  );
}

/**
 * A árvore de Natal do fim do Feliz NADStal: um pinheiro grande de quatro andares com neve nas pontas, a estrela dourada no
 * topo, bolinhas coloridas e um pisca-pisca suave (as lâmpadas no mesmo fade do topo, cada uma no seu tempo).
 */
function ArvoreDeNatal() {
  const enfeites = useMemo(() => {
    const cores = ['#FF5A64', '#FFC83D', '#3CD46A', '#4EA8FF', '#C38BFF'];
    // os dois fios de luz em diagonal, e as lâmpadas ao longo deles
    const fios = [[[84, 100], [158, 128]], [[70, 150], [172, 182]], [[56, 208], [188, 238]], [[44, 262], [200, 286]]];
    const luzes = fios.flatMap(([[x1, y1], [x2, y2]], f) => Array.from({ length: 5 + f }, (_, i) => {
      const t = (i + 0.5) / (5 + f), x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * 7;
      return { x, y, cor: cores[(i + f) % 4], estilo: { '--d': [2.4, 2.9, 3.3][(i + f) % 3] + 's', '--a': [0, -1.7, -0.8, -2.5, -1.2][(i * 2 + f) % 5] + 's' } as CSSProperties };
    }));
    const bolas = [[98, 92, 0], [138, 118, 1], [86, 150, 2], [150, 160, 4], [118, 186, 3], [72, 214, 1], [166, 222, 0], [104, 246, 4], [140, 262, 2], [60, 278, 3], [184, 276, 1]]
      .map(([x, y, c]) => ({ x, y, cor: cores[c] }));
    return { fios, luzes, bolas };
  }, []);
  const andar = (topo: number, base: number, meia: number) => `M120 ${topo}L${120 + meia} ${base}Q${120 + meia * 0.5} ${base - 7} 120 ${base - 2}Q${120 - meia * 0.5} ${base - 7} ${120 - meia} ${base}Z`;
  const neve = (base: number, meia: number) => `M${120 + meia} ${base}q-6-5-14-3.4q5 .6 14 3.4zM${120 - meia} ${base}q6-5 14-3.4q-5 .6-14 3.4z`;
  const andares: [number, number, number][] = [[40, 114, 42], [78, 172, 60], [128, 234, 78], [180, 296, 96]];
  return (
    <svg className="feliz-arvore" viewBox="0 0 240 330" aria-hidden="true">
      <defs>
        <linearGradient id="arvore-verde" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#2FA55C" /><stop offset=".55" stopColor="#1F7A40" /><stop offset="1" stopColor="#155E31" /></linearGradient>
      </defs>
      <rect x="107" y="290" width="26" height="34" rx="3" fill="#6B4423" />
      {[...andares].reverse().map(([t, b, m]) => <path key={t} d={andar(t, b, m)} fill="url(#arvore-verde)" />)}
      {andares.map(([, b, m]) => <path key={b} d={neve(b, m)} fill="#F1F5F9" />)}
      <g fill="none" stroke="#F5C04A" strokeOpacity=".45" strokeWidth="1.2">
        {enfeites.fios.map(([[x1, y1], [x2, y2]]) => <path key={x1} d={`M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + 14} ${x2} ${y2}`} />)}
      </g>
      {enfeites.bolas.map((b, i) => (
        <g key={i}><circle cx={b.x} cy={b.y} r="5.6" fill={b.cor} /><circle cx={b.x - 1.8} cy={b.y - 1.8} r="1.6" fill="#fff" fillOpacity=".55" /></g>
      ))}
      {enfeites.luzes.map((l, i) => (
        <g key={i} className="natal-arco-lampada" style={l.estilo}>
          <circle cx={l.x} cy={l.y} r="6" fill={l.cor} opacity=".25" /><circle cx={l.x} cy={l.y} r="2.6" fill={l.cor} />
        </g>
      ))}
      <path className="feliz-arvore-estrela" fill="#FFCF3F" stroke="#C8902A" strokeWidth="1.2" strokeLinejoin="round"
        d="M120 14l5.6 11.4 12.6 1.8-9.1 8.9 2.2 12.5L120 42.7l-11.3 5.9 2.2-12.5-9.1-8.9 12.6-1.8z" />
    </svg>
  );
}

/**
 * A neve que se solta do alto da gaveta (Vitor: "como se estivesse neve acumulada"; 1 em 10 aberturas, natalGaveta.ts): a
 * faixa de neve da beira de cima escorrega um pouco e some, e um punhado de flocos cai dela; ~2 s, sem pegar o clique.
 */
export function NeveDaGaveta({ onFim }: { onFim: () => void }) {
  const flocos = useMemo(() => {
    const r = sorteio(Math.floor(Math.random() * 100000) + 1);
    return Array.from({ length: 30 }, () => ({
      '--x': `${(4 + r() * 92).toFixed(1)}%`,
      '--tam': `${(2.5 + r() * 3.5).toFixed(1)}px`,
      '--dur': `${(1.1 + r() * 0.7).toFixed(2)}s`,
      '--atraso': `${(r() * 0.35).toFixed(2)}s`,
      '--queda': `${Math.round(90 + r() * 260)}px`,
      '--deriva': `${Math.round(-18 + r() * 36)}px`,
    }) as CSSProperties);
  }, []);
  useEffect(() => { const t = window.setTimeout(onFim, 2200); return () => window.clearTimeout(t); }, [onFim]);
  return (
    <div className="natal-neve-gaveta" aria-hidden="true">
      {flocos.map((s, i) => <i key={i} style={s} />)}
    </div>
  );
}
