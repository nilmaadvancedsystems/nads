// O recorte do site da contabilidade para o catálogo (23/12/2026: "coloca um agente pra escrever os componentes do site"
// e "coloca na parte de componentes do nads"). Cada peça do catálogo diz QUAL pedaço do site ela mostra por um seletor
// (a parte inteira pelo id, a peça pequena pela classe); aqui o pedaço é recortado do index.html de verdade e montado num
// documento à parte, com o estilo.css de verdade. Nada é redesenhado com as classes do nads nem colado à mão.
// Só contas e texto: quem desenha o quadro é o QuadroDoSite.

/** As duas larguras em que uma parte do site pode ser vista. */
export type Largura = 'notebook' | 'celular';

// A janela que o site "enxerga" dentro do quadro. O site muda de desenho pela largura da janela (600, 640, 768, 900 e
// 1024 px) e usa a altura dela na primeira tela (100svh); por isso o quadro tem a largura de um notebook ou de um celular
// de verdade, e não a largura que sobrou no catálogo (o quadro encolhe inteiro para caber).
// O nome é JANELAS_DO_SITE, e não só JANELAS (revisão de 23/12/2026): o catálogo já tem uma lista JANELAS, a dos popups
// do sistema (catalogo/janelas.tsx), e dois nomes iguais para coisas diferentes confundem quem procura ou importa.
export const JANELAS_DO_SITE: Record<Largura, { largura: number; altura: number; rotulo: string }> = {
  notebook: { largura: 1280, altura: 800, rotulo: 'Notebook' },
  celular: { largura: 390, altura: 760, rotulo: 'Celular' },
};

/** O fundo do site sobre o qual a peça pequena aparece (um botão branco precisa do vinho para ser lido). */
export type Fundo = 'branco' | 'cinza' | 'rose' | 'vinho' | 'vinho-fundo' | 'carmim';
// pelo nome da variável do site; a cor escrita é só a reserva, se a variável mudar de nome lá
const FUNDOS: Record<Fundo, string> = {
  branco: '#FFFFFF', cinza: 'var(--cinza, #F5F5F7)', rose: 'var(--rose, #FBF0F1)',
  vinho: 'var(--vinho, #7A1620)', 'vinho-fundo': 'var(--vinho-fundo, #5C0F17)', carmim: 'var(--carmim, #B0262D)',
};
export const corDoFundo = (f: Fundo): string => FUNDOS[f];

/** Qual pedaço do site a peça mostra, e como ele se acomoda no quadro. */
export interface Recorte {
  /** o seletor no index.html do site: '#topo' (a parte inteira) ou '.bt.bt-branco' (vale o primeiro que casar) */
  seletor?: string;
  /** todos os que casam, lado a lado (as três formas dos números, as miniaturas) */
  todos?: boolean;
  /** no lugar do seletor, uma lista montada com o que o site tem: os ícones do svg.sprite ou os arquivos de logo da pasta */
  lista?: 'icones' | 'logos';
  /** secao: a parte inteira, de ponta a ponta; centro: peças pequenas no meio; bloco: uma peça com a largura que ela tem no site */
  arranjo: 'secao' | 'centro' | 'bloco';
  /** bloco: a largura da peça, em px (a que ela tem na página no notebook) */
  caixa?: number;
  /** centro: a largura de cada item, em px (para os desenhos, que tomam a largura de quem os segura) */
  item?: number;
  /**
   * centro: a largura, em px, de que a peça precisa para aparecer inteira, quando ela não quebra linha (a pílula do
   * WhatsApp e os links da primeira tela têm white-space: nowrap). Sem isto o quadro aceitava ficar com 300 px e, num
   * cartão estreito do catálogo, a peça saía cortada dos dois lados (revisão de 23/12/2026). Com isto o quadro não fica
   * menor que a peça: encolhe inteiro para caber, como as partes da página. É conta feita pelo CSS, com folga.
   */
  minimo?: number;
  /**
   * A classe de quem segura a peça no site, quando o estilo.css desenha a peça a partir dela (".trabalhe h2" dá o tamanho
   * do título da faixa do currículo) ou quando é dela que a peça herda a cor do texto (".passos" dá o branco dos títulos
   * da trilha). A peça vai dentro de uma caixa com essa classe e sem corpo (display: contents): as regras do site passam
   * a alcançá-la e o que se herda (a cor, a letra) chega até ela, e a caixa em si não desenha nada (nem fundo, nem margem).
   */
  dentro?: string;
  fundo?: Fundo;
  /** a cor da parte de cima da página, pintada na faixa em que esta parte sobe para cima da anterior (os números sobre o vinho) */
  emCima?: Fundo;
  /** a largura em que a peça é desenhada (sem isto, notebook) */
  janela?: Largura;
  /** oferece ver em Notebook e em Celular (as partes inteiras) */
  troca?: boolean;
}

export type Achado = { html: string } | { falta: 'pagina' | 'seletor'; seletor: string };

/** Lê o index.html do site sem rodar nada dele: o DOMParser não carrega script, estilo nem imagem. */
export function lerPagina(html: string): Document | null {
  if (!html || typeof DOMParser === 'undefined') return null;
  try { return new DOMParser().parseFromString(html, 'text/html'); } catch { return null; }
}

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const comoImagem = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const ehLink = (el: Element) => /^(a|area)$/i.test(el.tagName) && el.hasAttribute('href');

/**
 * A cópia do pedaço, pronta para o quadro. Três cuidados, e só eles:
 * - os links não levam ninguém para fora (WhatsApp, telefone, e-mail, mapa, Área do Cliente): o endereço sai do href e
 *   fica guardado em data-destino; a peça continua com a mesma cara, mas o clique não faz nada;
 * - a imagem que o site busca pelo nome do arquivo (a logo do rodapé) vai embutida, porque o quadro não tem pasta;
 * - a foto (a maquete do centro) vai pelo endereço dela no nads, sem os outros tamanhos nem o filme, que o quadro não busca.
 */
function copiar(el: Element, arquivo: (nome: string) => string, imagem: (nome: string) => string): string {
  const copia = el.cloneNode(true) as Element;
  for (const a of [copia, ...Array.from(copia.querySelectorAll('a[href], area[href]'))]) {
    if (!ehLink(a)) continue;
    a.setAttribute('data-destino', a.getAttribute('href') || '');
    a.removeAttribute('href');
    a.removeAttribute('target');
    a.setAttribute('role', 'link');
    a.setAttribute('tabindex', '0');
  }
  for (const img of [copia, ...Array.from(copia.querySelectorAll('img[src]'))]) {
    if (!/^img$/i.test(img.tagName)) continue;
    const nome = (img.getAttribute('src') || '').split(/[?#]/)[0].split('/').pop() || '';
    const texto = nome.endsWith('.svg') ? arquivo(nome) : '';
    if (texto) img.setAttribute('src', comoImagem(texto));
    const foto = texto ? '' : imagem(nome);
    if (!foto) continue;
    img.setAttribute('src', foto);
    img.removeAttribute('srcset');
    img.parentElement?.querySelectorAll('source').forEach(s => s.remove());
  }
  copia.querySelectorAll('video').forEach(v => v.remove());
  return copia.outerHTML;
}

/** Os ícones que o site tem hoje: um por <symbol> do svg.sprite, com o nome embaixo. */
function listaDeIcones(pagina: Document): string {
  return Array.from(pagina.querySelectorAll('svg.sprite symbol[id]')).map(s => {
    const id = escapar(s.id);
    return '<span class="cat-site-icone"><svg class="i" viewBox="' + escapar(s.getAttribute('viewBox') || '0 0 24 24') + '" aria-hidden="true" focusable="false"><use href="#' + id + '"/></svg><small>#' + id + '</small></span>';
  }).join('');
}

/** Os arquivos de logo da pasta do site, cada um sobre o fundo em que ele é lido (a branca, sobre o vinho do rodapé). */
function listaDeLogos(svgs: string[], arquivo: (nome: string) => string): string {
  return svgs.filter(n => arquivo(n)).map(n => {
    const clara = /branc/i.test(n);
    return '<figure class="cat-site-logo' + (clara ? ' clara' : '') + '"><img src="' + comoImagem(arquivo(n)) + '" alt=""><figcaption>' + escapar(n) + '</figcaption></figure>';
  }).join('');
}

/**
 * Recorta do site o que a peça mostra. Se o seletor não achar nada (o site mudou), devolve a falta, com o seletor: o
 * catálogo mostra um aviso curto no lugar do desenho. Nunca um quadro em branco, nunca um erro que derrube a tela.
 */
export function recortar(pagina: Document | null, r: Recorte, arquivos: { svgs: string[]; texto: (nome: string) => string; imagem?: (nome: string) => string }): Achado {
  if (r.lista === 'logos') {
    const html = listaDeLogos(arquivos.svgs, arquivos.texto);
    return html ? { html } : { falta: 'pagina', seletor: '*.svg' };
  }
  if (!pagina) return { falta: 'pagina', seletor: r.seletor || '' };
  if (r.lista === 'icones') {
    const html = listaDeIcones(pagina);
    return html ? { html } : { falta: 'seletor', seletor: 'svg.sprite symbol[id]' };
  }
  const seletor = r.seletor || '';
  let achados: Element[];
  // seletor mal escrito também é "não achei", não um erro
  try { achados = Array.from(pagina.querySelectorAll(seletor)).slice(0, r.todos ? undefined : 1); } catch { achados = []; }
  if (!achados.length) return { falta: 'seletor', seletor };
  const largura = r.arranjo === 'bloco' ? r.caixa : r.item;
  const dentro = (r.dentro || '').replace(/[^\w -]/g, '').trim();
  return { html: achados.map(el => copiar(el, arquivos.texto, arquivos.imagem || (() => '')))
    .map(h => dentro ? '<div class="' + dentro + '" style="display:contents">' + h + '</div>' : h)
    .map(h => largura ? '<div class="cat-site-item" style="width:' + largura + 'px">' + h + '</div>' : h).join('') };
}

/** O depósito de desenhos do site (os ícones e as duas metades do N): vai junto em todo quadro, senão o <use> fica vazio. */
export function depositoDeDesenhos(pagina: Document | null): string {
  return pagina?.querySelector('svg.sprite')?.outerHTML || '';
}

/** As imagens que o estilo chama pelo nome (o recorte dos telhados do mapa), com o endereço que elas têm no sistema. */
export function comImagensDoSite(css: string, imagem: (nome: string) => string): string {
  return css.replace(/url\(([\w-]+\.webp)\)/g, (tudo, nome: string) => { const endereco = imagem(nome); return endereco ? `url("${endereco}")` : tudo; });
}

/**
 * A altura da janela dentro do CSS do site. O quadro cresce até a altura do conteúdo; se o "100svh" da primeira tela
 * valesse a altura do quadro, ela cresceria junto e nunca pararia. Por isso as medidas pela altura da janela (svh, dvh,
 * lvh, vh) viram px de uma janela de altura fixa: a do notebook ou a do celular.
 */
export function comAlturaFixa(css: string, altura: number): string {
  return css.replace(/(\d*\.?\d+)(?:svh|dvh|lvh|vh)\b/g, (_tudo, n: string) => +(Number(n) * altura / 100).toFixed(3) + 'px');
}

// O respiro em volta da peça pequena, dentro do quadro.
const RESPIRO = 24;

// O pouco que o catálogo acrescenta DENTRO do quadro, depois do estilo do site: o palco que segura a peça e os dois
// desenhos das listas (ícones e logos). Tudo com o prefixo cat-site-, para não esbarrar em classe nenhuma do site.
const AJUSTES = [
  // o quadro cresce até o conteúdo: sem barra de rolagem dentro (ela mudaria a largura da janela e, com ela, o desenho)
  'html{overflow:hidden;scroll-behavior:auto;}',
  '.cat-site-palco{display:flow-root;box-sizing:border-box;}',
  '.cat-site-palco.centro{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:20px 24px;padding:28px ' + RESPIRO + 'px;}',
  '.cat-site-palco.bloco{padding:28px ' + RESPIRO + 'px;}',
  '.cat-site-item{flex:none;min-width:0;max-width:100%;}',
  '.cat-site-palco.bloco>.cat-site-item{margin-inline:auto;}',
  '.cat-site-item>svg{width:100%;height:auto;}',
  // o link sem endereço continua com a mãozinha
  '[data-destino]{cursor:pointer;}',
  // ...e com o sublinhado. Quem sublinha um link é o navegador, e só quando ele tem endereço; sem o href, os links que o
  // site deixa por conta do navegador (".resp a", ".area-nota a" e ".passos-fone a" não falam de text-decoration) ficavam
  // sem o risco, diferente do site (revisão de 23/12/2026). O :where deixa a regra sem peso nenhum, como a do navegador:
  // quem o site manda ficar sem sublinhado (.bt, .fala, .dado, .conversa-num) continua como está.
  ':where(a[data-destino]){text-decoration-line:underline;}',
  '.cat-site-icone{display:grid;justify-items:center;gap:8px;width:104px;font-size:13px;line-height:1.2;color:var(--apoio,#56545C);}',
  '.cat-site-icone .i{width:28px;height:28px;color:var(--vinho,#7A1620);}',
  '.cat-site-logo{display:grid;justify-items:center;gap:12px;margin:0;padding:22px 26px;border-radius:24px;background:#FFFFFF;box-shadow:var(--sombra,0 2px 4px rgb(0 0 0 / 8%));font-size:13px;color:var(--apoio,#56545C);}',
  '.cat-site-logo.clara{background:var(--vinho-fundo,#5C0F17);color:#FFFFFF;}',
  '.cat-site-logo img{width:auto;height:64px;}',
].join('');

/** O documento inteiro do quadro: o estilo.css do site, os ajustes do catálogo, o depósito de desenhos e o pedaço recortado. */
export function documentoDoQuadro(o: { css: string; deposito: string; miolo: string; arranjo: Recorte['arranjo']; fundo?: Fundo; alturaDaJanela: number }): string {
  // um "</style" perdido no CSS fecharia a folha antes da hora
  const css = comAlturaFixa(o.css, o.alturaDaJanela).replace(/<\/style/gi, '<\\/style');
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Peça do site</title><style>' + css + '</style><style>' + AJUSTES
    + (o.fundo ? 'html,body{background:' + corDoFundo(o.fundo) + ';}' : '') + '</style></head><body>' + o.deposito
    + '<div class="cat-site-palco ' + o.arranjo + '">' + o.miolo + '</div></body></html>';
}

/** A menor largura em que a peça ainda aparece inteira: a parte inteira pede a janela toda; a peça pequena, a largura dela. */
export function minimoDoQuadro(r: Recorte, janela: number): number {
  if (r.arranjo === 'secao') return janela;
  if (r.arranjo === 'bloco') return Math.min(janela, (r.caixa || 0) + 2 * RESPIRO);
  // a peça que não quebra linha diz de quanto precisa (minimo); as outras se acomodam em 300 px
  return Math.min(janela, r.minimo ? r.minimo + 2 * RESPIRO : 300);
}

/**
 * As medidas do quadro para o espaço que sobrou no catálogo: quanto da janela aparece (visto) e quanto o quadro encolhe
 * (escala). Com espaço de sobra a peça pequena fica no tamanho real, no meio; sem espaço, o quadro encolhe inteiro e as
 * regras de largura do site continuam valendo pela janela, não pelo catálogo.
 */
export function medidasDoQuadro(disponivel: number, minimo: number, janela: number): { visto: number; escala: number } {
  const d = Math.max(1, Math.floor(disponivel));
  const visto = Math.min(janela, Math.max(d, Math.min(minimo, janela)));
  return { visto, escala: Math.min(1, d / visto) };
}

export interface VariavelDoSite { nome: string; valor: string; cor: boolean }

/** As variáveis do começo do estilo.css (o primeiro :root): as cores, a letra, as margens e as sombras do site. */
export function variaveisDoSite(css: string): VariavelDoSite[] {
  const bloco = /:root\s*\{([^}]*)\}/.exec(css)?.[1] || '';
  return bloco.replace(/\/\*[\s\S]*?\*\//g, '').split(';').map(l => /^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(l)).filter((m): m is RegExpExecArray => !!m)
    .map(m => ({ nome: m[1], valor: m[2].replace(/\s+/g, ' '), cor: /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([^()]*\))$/i.test(m[2].trim()) }));
}
