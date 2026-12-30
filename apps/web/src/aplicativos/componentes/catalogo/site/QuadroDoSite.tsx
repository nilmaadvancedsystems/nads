// O desenho ao vivo de uma peça do site da contabilidade, dentro do catálogo (23/12/2026: "coloca na parte de componentes
// do nads"). A peça vai num quadro à parte (iframe), com o documento montado na hora (srcDoc): o index.html e o estilo.css
// são os do site, lidos dos arquivos, e só o pedaço que a peça pede é mostrado.
// Por que um quadro, e não as classes direto na página do catálogo:
// - o CSS do site não vaza para o catálogo, nem o do nads para dentro da peça (o site tem classes de nome curto, como
//   .i, .cor, .tela e .num, e regras soltas para h2, p, details e summary);
// - as regras de largura do site valem pela largura do quadro, e não pela da janela do nads: dá para ver o notebook e o
//   celular lado a lado com o sistema aberto.
// O site.js NÃO roda aqui (o quadro não deixa rodar script nenhum, e ele depende da biblioteca de animação que só o
// servidor do site entrega): a peça aparece parada, no estado final, como a página fica sem JavaScript. O que é só HTML
// e CSS continua funcionando: as perguntas abrem e a maquete da Área do Cliente troca de parte.
import { Segmentado, Vazio } from '@nads/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PASTA_DO_SITE, SVGS_DO_SITE, arquivoDoSite, imagemDoSite } from './arquivosDoSite';
import { JANELAS_DO_SITE, comImagensDoSite, corDoFundo, depositoDeDesenhos, documentoDoQuadro, lerPagina, medidasDoQuadro, minimoDoQuadro, recortar, type Largura, type Recorte } from './recorte';
import '../../siteDaContabilidade.css';

// o index.html do site, lido uma vez só, na primeira peça que aparecer (e não ao carregar o catálogo)
let pagina: Document | null | undefined;
const paginaDoSite = () => (pagina === undefined ? (pagina = lerPagina(arquivoDoSite('index.html'))) : pagina);
const ARQUIVOS = { svgs: SVGS_DO_SITE, texto: arquivoDoSite, imagem: imagemDoSite };
const LARGURAS = (Object.keys(JANELAS_DO_SITE) as Largura[]).map(l => ({ valor: l, rotulo: JANELAS_DO_SITE[l].rotulo + ' · ' + JANELAS_DO_SITE[l].largura + ' px' }));

// O que cada peça já mostrou (revisão de 23/12/2026). O ▶ do catálogo remonta a peça inteira (a chave do desenho muda):
// sem esta lembrança, quem tinha escolhido Celular voltava para Notebook, e o cartão caía para a altura inicial até o
// quadro ser montado de novo, o que fazia a página pular. Fica fora do componente, pelo objeto do recorte (um por peça,
// o mesmo enquanto o catálogo está aberto). É só memória da página: recarregou, esqueceu.
// O quadro em si continua sendo montado só quando a peça chega perto da tela, também depois do ▶: a altura lembrada já
// segura o lugar dele, e assim voltar a uma aba já vista não abre as doze partes do site de uma vez (pouca memória).
interface Medidas { visto: number; escala: number; altura: number }
interface Lembranca { largura?: Largura; medidas: Partial<Record<Largura, Medidas>> }
const LEMBRANCAS = new WeakMap<Recorte, Lembranca>();
function lembrancaDe(r: Recorte): Lembranca {
  let l = LEMBRANCAS.get(r);
  if (!l) LEMBRANCAS.set(r, (l = { medidas: {} }));
  return l;
}

/**
 * O aviso no lugar do desenho, quando o site mudou e a peça não foi achada (nunca um quadro em branco).
 * onde: o arquivo do catálogo em que o seletor está escrito. Quase todos estão na lista das peças; o dos ícones e o das
 * cores estão nas contas do recorte, e o aviso mandava procurar no arquivo errado (revisão de 23/12/2026).
 */
export function FaltaNoSite({ falta, seletor, arquivo = 'index.html', onde = 'catalogo/siteContabilidade.tsx' }: { falta: 'pagina' | 'seletor'; seletor: string; arquivo?: string; onde?: string }) {
  if (falta === 'pagina') {
    return <Vazio compacto icone="alert" titulo="Não achei os arquivos do site"
      texto={<>O catálogo procura o index.html, o estilo.css e as logos em {PASTA_DO_SITE || 'apps/web/sites/contabilidade'}. A pasta mudou? O endereço fica em catalogo/site/arquivosDoSite.ts.</>} />;
  }
  return <Vazio compacto icone="alert" titulo="Não achei esta peça no site"
    texto={<>O seletor <code>{seletor}</code> não casa com nada no {arquivo} de {PASTA_DO_SITE}. O site mudou: troque o seletor em {onde}.</>} />;
}

/** A peça do site, lida do site: o aviso se ela sumiu de lá, a escolha da largura (nas partes inteiras) e o quadro. */
export function QuadroDoSite({ titulo, recorte: r }: { titulo: string; recorte: Recorte }) {
  const [largura, setLargura] = useState<Largura>(() => LEMBRANCAS.get(r)?.largura || r.janela || 'notebook');
  const janela = JANELAS_DO_SITE[largura];
  const css = comImagensDoSite(arquivoDoSite('estilo.css'), imagemDoSite);
  const achado = useMemo(() => recortar(paginaDoSite(), r, ARQUIVOS), [r]);
  const documento = useMemo(() => ('html' in achado
    ? documentoDoQuadro({ css, deposito: depositoDeDesenhos(paginaDoSite()), miolo: achado.html, arranjo: r.arranjo, fundo: r.fundo, alturaDaJanela: janela.altura })
    : ''), [achado, css, r, janela]);
  const escolher = useCallback((l: Largura) => { lembrancaDe(r).largura = l; setLargura(l); }, [r]);
  const guardar = useCallback((m: Medidas) => { lembrancaDe(r).medidas[largura] = m; }, [r, largura]);
  // as listas (os ícones) não têm seletor na peça: o delas está nas contas do recorte
  if (!('html' in achado)) return <FaltaNoSite falta={achado.falta} seletor={achado.seletor} onde={r.lista ? 'catalogo/site/recorte.ts' : undefined} />;
  // sem o estilo.css a peça sairia sem desenho nenhum: melhor o aviso do que um HTML cru
  if (!css) return <FaltaNoSite falta="pagina" seletor="estilo.css" />;
  return (
    <div className="cat-site">
      {r.troca && <Segmentado valor={largura} opcoes={LARGURAS} onMudar={escolher} />}
      {/* trocar a largura refaz o quadro: a janela do site é outra */}
      <Quadro key={largura} titulo={titulo} documento={documento} janela={janela.largura} minimo={minimoDoQuadro(r, janela.largura)}
        secao={r.arranjo === 'secao'} corDeCima={r.emCima ? corDoFundo(r.emCima) : ''} inicial={LEMBRANCAS.get(r)?.medidas[largura]} aoMedir={guardar} />
    </div>
  );
}

const palcoDe = (f: HTMLIFrameElement | null) => f?.contentDocument?.querySelector<HTMLElement>('.cat-site-palco') || null;

function Quadro({ titulo, documento, janela, minimo, secao, corDeCima, inicial, aoMedir }: {
  titulo: string; documento: string; janela: number; minimo: number; secao: boolean; corDeCima: string;
  /** as medidas da última vez que esta peça foi desenhada nesta largura: o cartão já começa do tamanho certo */
  inicial?: Medidas; aoMedir: (m: Medidas) => void;
}) {
  const fora = useRef<HTMLDivElement>(null);
  const quadro = useRef<HTMLIFrameElement>(null);
  const observador = useRef<ResizeObserver | null>(null);
  const voltas = useRef({ visto: 0, desde: 0, n: 0, altura: 0 });
  const [m, setM] = useState<Medidas>(() => inicial || { visto: janela, escala: 1, altura: 160 });
  // O quadro só é montado quando a peça chega perto da tela: a aba das Seções tem doze partes inteiras do site, e o
  // computador do escritório tem pouca memória para abrir todas de uma vez.
  const [perto, setPerto] = useState(() => typeof IntersectionObserver === 'undefined');

  /** O quadro do tamanho do conteúdo: a largura pelo espaço que sobrou no catálogo, a altura pelo que a peça ocupa. */
  const ajustar = useCallback(() => {
    const caixa = fora.current;
    if (!caixa) return;
    const { visto, escala } = medidasDoQuadro(caixa.clientWidth - 2, minimo, janela);
    const v = voltas.current;
    const agora = Date.now();
    if (v.visto !== visto || agora - v.desde > 1000) { v.visto = visto; v.desde = agora; v.n = 0; }
    const f = quadro.current;
    const palco = palcoDe(f);
    let altura = 0;
    if (f && palco) {
      palco.style.width = visto + 'px';
      if (secao) {
        // A parte que, na página, sobe para cima da anterior (margem negativa: os números, o rodapé) ganha esse espaço
        // em cima, para não ficar cortada no alto do quadro; quem pede, tem ali a cor da parte anterior.
        palco.style.paddingTop = '';
        const primeiro = palco.firstElementChild;
        const sobe = primeiro && f.contentWindow ? -parseFloat(f.contentWindow.getComputedStyle(primeiro).marginTop) : 0;
        palco.style.paddingTop = sobe > 0 ? sobe + 'px' : '';
        palco.style.background = sobe > 0 && corDeCima ? 'linear-gradient(' + corDeCima + ' 0 ' + sobe + 'px, transparent ' + sobe + 'px)' : '';
      }
      altura = Math.ceil(palco.getBoundingClientRect().height);
      // Trava: se a altura do quadro mudar o desenho e o desenho mudar a altura (o site tem regras pela altura da
      // janela), depois de algumas voltas na mesma largura a altura fica onde está, em vez de o quadro ficar piscando.
      if (altura !== v.altura) { if (++v.n > 12) altura = v.altura; else v.altura = altura; }
      // só o que foi medido de verdade é lembrado (antes de o quadro carregar não há altura)
      if (altura) aoMedir({ visto, escala, altura });
    }
    setM(a => {
      const h = altura || a.altura;
      return a.visto === visto && a.escala === escala && a.altura === h ? a : { visto, escala, altura: h };
    });
  }, [janela, minimo, secao, corDeCima, aoMedir]);

  // Reforço do observador de tamanho: clicar numa pergunta (ou trocar a parte da maquete) confere a altura de novo no
  // quadro seguinte. Os ouvintes são postos daqui de fora; dentro do quadro não roda script nenhum.
  const depoisDoClique = useCallback(() => { requestAnimationFrame(() => ajustar()); }, [ajustar]);

  /** O documento do quadro chegou: passa a acompanhar o tamanho da peça (a pergunta que abre muda a altura). */
  const aoCarregar = useCallback(() => {
    const palco = palcoDe(quadro.current);
    if (palco && observador.current) observador.current.observe(palco);
    if (palco) for (const evento of ['click', 'toggle', 'change']) palco.ownerDocument.addEventListener(evento, depoisDoClique, true);
    ajustar();
  }, [ajustar, depoisDoClique]);

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') { aoCarregar(); return; }
    const o = new ResizeObserver(() => ajustar());
    observador.current = o;
    if (fora.current) o.observe(fora.current);
    aoCarregar();   // o quadro pode ter carregado antes deste efeito
    return () => { o.disconnect(); observador.current = null; };
  }, [ajustar, aoCarregar]);

  useEffect(() => {
    const caixa = fora.current;
    if (perto || !caixa) return;
    const o = new IntersectionObserver(vistos => { if (vistos.some(v => v.isIntersecting)) setPerto(true); }, { rootMargin: '600px 0px' });
    o.observe(caixa);
    return () => o.disconnect();
  }, [perto]);

  const reduzido = m.escala < 1;
  return (
    <div ref={fora} className="cat-site-fora">
      <div className="cat-site-janela" style={{ width: Math.round(m.visto * m.escala), height: Math.max(1, Math.round(m.altura * m.escala)) }}>
        {/* sandbox sem permissão de script, de janela nova nem de sair do quadro: nada do site roda e nenhum link leva para fora */}
        {perto && <iframe ref={quadro} title={'Desenho ao vivo: ' + titulo} srcDoc={documento} sandbox="allow-same-origin" scrolling="no" onLoad={aoCarregar}
          style={{ width: janela, height: m.altura, transform: reduzido ? 'scale(' + m.escala + ')' : undefined }} />}
      </div>
      {reduzido && <p className="hint cat-site-nota">Reduzido a {Math.round(m.escala * 100)}% para caber: a janela do site aqui tem {janela} px de largura.</p>}
    </div>
  );
}
