// O infinito animado do Infinitus: no lugar do N do cabeçalho e no ícone da aba e do menu (16/12/2026).
// o infinito do cabeçalho: a lemniscata de verdade (simétrica, as voltas redondas e o cruzamento suave no meio), 16/12/2026: "dá uma
// melhorada nesse símbolo do infinito"
const VOLTA = 'M112.0 30.0L111.7 34.6L110.7 38.9L109.1 42.9L107.1 46.4L104.6 49.4L101.9 51.6L99.0 53.3L96.0 54.3L93.0 54.8L90.1 54.7L87.2 54.3L84.5 53.4L81.9 52.2L79.4 50.8L77.1 49.2L74.9 47.4L72.7 45.4L70.7 43.4L68.8 41.3L67.0 39.1L65.2 36.8L63.4 34.6L61.7 32.3L60.0 30.0L58.3 27.7L56.6 25.4L54.8 23.2L53.0 20.9L51.2 18.7L49.3 16.6L47.3 14.6L45.1 12.6L42.9 10.8L40.6 9.2L38.1 7.8L35.5 6.6L32.8 5.7L29.9 5.3L27.0 5.2L24.0 5.7L21.0 6.7L18.1 8.4L15.4 10.6L12.9 13.6L10.9 17.1L9.3 21.1L8.3 25.4L8.0 30.0L8.3 34.6L9.3 38.9L10.9 42.9L12.9 46.4L15.4 49.4L18.1 51.6L21.0 53.3L24.0 54.3L27.0 54.8L29.9 54.7L32.8 54.3L35.5 53.4L38.1 52.2L40.6 50.8L42.9 49.2L45.1 47.4L47.3 45.4L49.3 43.4L51.2 41.3L53.0 39.1L54.8 36.8L56.6 34.6L58.3 32.3L60.0 30.0L61.7 27.7L63.4 25.4L65.2 23.2L67.0 20.9L68.8 18.7L70.7 16.6L72.7 14.6L74.9 12.6L77.1 10.8L79.4 9.2L81.9 7.8L84.5 6.6L87.2 5.7L90.1 5.3L93.0 5.2L96.0 5.7L99.0 6.7L101.9 8.4L104.6 10.6L107.1 13.6L109.1 17.1L110.7 21.1L111.7 25.4Z';
// as duas voltas crescem e encolhem devagar, alternando (16/12/2026: "variando como se estivesse instável")
const FORMAS = [VOLTA, 'M107.8 31.5L107.5 36.2L106.6 40.6L105.2 44.6L103.3 48.2L101.1 51.1L98.6 53.3L95.9 54.9L93.1 55.9L90.4 56.3L87.7 56.2L85.1 55.6L82.6 54.6L80.2 53.4L77.9 51.8L75.7 50.1L73.7 48.2L71.7 46.1L69.9 44.0L68.1 41.8L66.4 39.5L64.8 37.1L63.1 34.8L61.6 32.4L60.0 30.0L58.2 27.2L56.4 24.5L54.5 21.8L52.6 19.1L50.7 16.5L48.6 13.9L46.5 11.5L44.3 9.1L41.9 6.9L39.4 4.9L36.8 3.2L34.0 1.7L31.1 0.6L28.1 -0.0L25.0 -0.1L21.8 0.3L18.7 1.4L15.6 3.3L12.7 5.9L10.1 9.3L7.9 13.3L6.3 18.0L5.2 23.1L4.9 28.5L5.2 33.9L6.3 39.1L7.9 43.8L10.1 48.0L12.7 51.5L15.6 54.3L18.7 56.3L21.8 57.6L25.0 58.2L28.1 58.3L31.1 57.8L34.0 56.9L36.8 55.6L39.4 53.9L41.9 52.1L44.3 50.0L46.5 47.8L48.6 45.5L50.7 43.0L52.6 40.5L54.5 37.9L56.4 35.3L58.2 32.7L60.0 30.0L61.6 27.7L63.1 25.4L64.8 23.2L66.4 20.9L68.1 18.7L69.9 16.6L71.7 14.6L73.7 12.7L75.7 10.9L77.9 9.3L80.2 7.9L82.6 6.8L85.1 6.0L87.7 5.6L90.4 5.6L93.1 6.2L95.9 7.3L98.6 9.1L101.1 11.5L103.3 14.5L105.2 18.2L106.6 22.3L107.5 26.8Z', VOLTA, 'M114.6 28.5L114.3 32.8L113.2 37.0L111.6 40.9L109.4 44.2L106.9 47.1L104.0 49.3L101.0 51.0L97.8 52.0L94.7 52.6L91.6 52.6L88.6 52.2L85.7 51.5L83.0 50.5L80.4 49.2L77.9 47.7L75.6 46.1L73.4 44.3L71.3 42.4L69.3 40.4L67.3 38.4L65.4 36.3L63.6 34.2L61.8 32.1L60.0 30.0L58.4 28.1L56.8 26.2L55.2 24.4L53.5 22.6L51.8 20.8L50.0 19.1L48.1 17.4L46.2 15.8L44.1 14.4L41.9 13.1L39.6 11.9L37.2 11.0L34.7 10.4L32.0 10.1L29.3 10.1L26.5 10.6L23.7 11.6L21.0 13.0L18.5 15.0L16.2 17.5L14.3 20.5L12.9 24.0L11.9 27.7L11.6 31.5L11.9 35.3L12.9 39.0L14.3 42.3L16.2 45.2L18.5 47.6L21.0 49.4L23.7 50.7L26.5 51.5L29.3 51.8L32.0 51.7L34.7 51.2L37.2 50.4L39.6 49.3L41.9 48.0L44.1 46.6L46.2 45.0L48.1 43.3L50.0 41.6L51.8 39.7L53.5 37.8L55.2 35.9L56.8 33.9L58.4 32.0L60.0 30.0L61.8 27.8L63.6 25.6L65.4 23.4L67.3 21.2L69.3 19.1L71.3 17.0L73.4 15.0L75.6 13.1L77.9 11.3L80.4 9.7L83.0 8.3L85.7 7.1L88.6 6.2L91.6 5.7L94.7 5.5L97.8 5.9L101.0 6.8L104.0 8.2L106.9 10.3L109.4 13.0L111.6 16.3L113.2 20.1L114.3 24.2Z', VOLTA].join(';');

/**
 * A marca do Infinitus no lugar do N (16/12/2026: "coloca no lugar no N um simbolo do infinito animado, bem premium"): o
 * traço apagado do infinito e uma luz correndo por ele, com a cauda, na cor do texto (preto e branco, como a marca). Quem pede
 * menos movimento no computador vê o infinito inteiro, parado.
 */
export function InfinitoAnimado() {
  // quem pede menos movimento (o computador ou a Preferência Nenhuma) vê o desenho parado
  const parado = typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.animacoes === 'nenhuma');
  return (
    <svg className="infinito-animado" viewBox="0 0 120 60" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path className="ia-trilho" d={VOLTA}>{!parado && <animate attributeName="d" values={FORMAS} dur="6s" repeatCount="indefinite" calcMode="spline" keySplines="0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1" />}</path>
      {/* a luz: quatro pedaços que somem aos poucos (a cauda) e a ponta, que brilha */}
      <path className="ia-luz ia-c1" d={VOLTA} pathLength={100}>{!parado && <animate attributeName="d" values={FORMAS} dur="6s" repeatCount="indefinite" calcMode="spline" keySplines="0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1" />}</path>
      <path className="ia-luz ia-c2" d={VOLTA} pathLength={100}>{!parado && <animate attributeName="d" values={FORMAS} dur="6s" repeatCount="indefinite" calcMode="spline" keySplines="0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1" />}</path>
      <path className="ia-luz ia-c3" d={VOLTA} pathLength={100}>{!parado && <animate attributeName="d" values={FORMAS} dur="6s" repeatCount="indefinite" calcMode="spline" keySplines="0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1" />}</path>
      <path className="ia-luz ia-ponta" d={VOLTA} pathLength={100}>{!parado && <animate attributeName="d" values={FORMAS} dur="6s" repeatCount="indefinite" calcMode="spline" keySplines="0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1" />}</path>
    </svg>
  );
}

// o "m" do minimum no mesmo estilo do infinito (16/12/2026: "faz algo pro minimum no mesmo estilo"; o m desenhado num traço
// "ficou ruim"): a letra de sempre, na serifada pesada, com a mesma luz passando por ela devagar
/**
 * A marca do minimum com a luz: no lugar do N do cabeçalho, na aba e no menu de apps. Com a luminária (o cabeçalho, 16/12/2026:
 * "tem como fazer uma corda segurando uma luz passando?"): uma lâmpada pendurada numa corda balança sobre o m, e o foco de luz na
 * letra vai e volta junto com ela (o mesmo tempo e a mesma curva).
 */
export function MinimumAnimado({ comLuminaria = false }: { comLuminaria?: boolean }) {
  if (!comLuminaria) return <span className="logo-minimum minimum-animado" aria-hidden="true">m</span>;
  return (
    <span className="minimum-com-luminaria" aria-hidden="true">
      {/* a poça de luz no que está em volta (16/12/2026: "quero que reaja com as coisas do lado"): clareia o botão do menu, a
          divisória e o nome ao lado, indo e voltando com a lâmpada */}
      <span className="minimum-poca" />
      <svg className="minimum-luminaria" viewBox="0 0 40 64" fill="none">
        {/* o pendente de teto ("tá parecendo uma lanterna"): a cúpula larga e preta, e a luz aberta e difusa que sai dela */}
        <defs>
          <radialGradient id="minimum-feixe" cx="20" cy="23" r="42" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" stopOpacity=".42" />
            <stop offset=".35" stopColor="#fff" stopOpacity=".14" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path className="minimum-feixe" d="M12 23.5 L28 23.5 L45 64 L-5 64 Z" fill="url(#minimum-feixe)" />
        <line x1="20" y1="0" x2="20" y2="15" stroke="currentColor" strokeWidth=".8" />
        <path d="M9 23.5 C9 17 13.5 14.5 20 14.5 C26.5 14.5 31 17 31 23.5 Z" fill="#000" stroke="color-mix(in srgb,currentColor 40%,transparent)" strokeWidth=".5" />
        <ellipse cx="20" cy="23.6" rx="6" ry="1" fill="#fff" opacity=".7" />
      </svg>
      {/* o m apagado e, por cima, o m aceso só onde o feixe bate (16/12/2026: "não faz sentido o brilho da lâmpada em comparação com
          o brilho do m"): a mancha de luz anda com a lâmpada, no mesmo tempo e no mesmo ângulo */}
      <span className="logo-minimum minimum-m-apagado">m<span className="minimum-m-aceso">m</span></span>
    </span>
  );
}
