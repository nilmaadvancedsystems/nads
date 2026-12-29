// @vitest-environment jsdom
// O recorte do site para o catálogo (23/12/2026). A página daqui é inventada, de propósito: os arquivos do site de
// verdade mudam (e a pasta pode mudar de nome), e este teste não pode quebrar por causa disso.
import { describe, expect, it } from 'vitest';
import { comAlturaFixa, comImagensDoSite, depositoDeDesenhos, documentoDoQuadro, lerPagina, medidasDoQuadro, minimoDoQuadro, recortar, variaveisDoSite } from './recorte';

const PAGINA = `<!doctype html><html><head><script>window.rodou = true</script></head><body>
<svg class="sprite"><symbol id="i-whats" viewBox="0 0 24 24"><path d="M1 1"/></symbol><symbol id="i-seta" viewBox="0 0 24 24"><path d="M2 2"/></symbol></svg>
<main>
<section class="hero" id="topo"><a class="bt bt-branco" href="https://wa.me/5500000000000" target="_blank" rel="noopener">Falar no WhatsApp</a><a class="bt bt-branco" href="#contato">Outro</a></section>
<section id="numeros"><span class="num f-petala"><b>300</b></span><span class="num f-disco"><b>600</b></span></section>
</main>
<footer class="rodape"><a href="#topo"><img src="logo-branca.svg" alt=""></a><a href="tel:+550000000000">Ligar</a></footer>
</body></html>`;

const arquivos = { svgs: ['icone.svg', 'logo-branca.svg'], texto: (nome: string) => (nome.endsWith('.svg') ? '<svg xmlns="http://www.w3.org/2000/svg"><!-- ' + nome + ' --></svg>' : '') };
const pagina = lerPagina(PAGINA);
const html = (a: ReturnType<typeof recortar>) => ('html' in a ? a.html : '');

describe('recortar', () => {
  it('acha a parte inteira pelo id e a peça pequena pela classe (o primeiro que casa)', () => {
    expect(html(recortar(pagina, { seletor: '#numeros', arranjo: 'secao' }, arquivos))).toContain('<section id="numeros">');
    const botao = html(recortar(pagina, { seletor: '.bt.bt-branco', arranjo: 'centro' }, arquivos));
    expect(botao).toContain('Falar no WhatsApp');
    expect(botao).not.toContain('Outro');
  });

  it('com "todos", traz todos os que casam, cada um na largura pedida', () => {
    const formas = html(recortar(pagina, { seletor: '#numeros .num', todos: true, arranjo: 'centro', item: 120 }, arquivos));
    expect(formas.match(/class="cat-site-item" style="width:120px"/g)).toHaveLength(2);
    expect(formas).toContain('f-petala');
    expect(formas).toContain('f-disco');
  });

  it('a peça que o site desenha a partir de quem a segura vai dentro de uma caixa sem corpo com a classe dele', () => {
    const forma = html(recortar(pagina, { seletor: '.num', arranjo: 'bloco', caixa: 200, dentro: 'nums-lista' }, arquivos));
    expect(forma).toBe('<div class="cat-site-item" style="width:200px"><div class="nums-lista" style="display:contents"><span class="num f-petala"><b>300</b></span></div></div>');
    // a classe é só classe: nada que feche o atributo passa
    expect(html(recortar(pagina, { seletor: '.num', arranjo: 'centro', dentro: 'a"><script>' }, arquivos))).toContain('<div class="ascript" style="display:contents">');
  });

  it('o site mudou: seletor que não acha nada (ou mal escrito) vira a falta, com o seletor, e não um erro', () => {
    expect(recortar(pagina, { seletor: '.sumiu', arranjo: 'centro' }, arquivos)).toEqual({ falta: 'seletor', seletor: '.sumiu' });
    expect(recortar(pagina, { seletor: '..[', arranjo: 'centro' }, arquivos)).toEqual({ falta: 'seletor', seletor: '..[' });
    expect(recortar(null, { seletor: '#topo', arranjo: 'secao' }, arquivos)).toEqual({ falta: 'pagina', seletor: '#topo' });
    expect(lerPagina('')).toBeNull();
  });

  it('nenhum link leva para fora: o endereço sai do href e fica guardado', () => {
    const topo = html(recortar(pagina, { seletor: '#topo', arranjo: 'secao' }, arquivos));
    expect(topo).not.toMatch(/\shref=/);
    expect(topo).not.toContain('target=');
    expect(topo).toContain('data-destino="https://wa.me/5500000000000"');
    // o próprio pedaço recortado também pode ser o link
    expect(html(recortar(pagina, { seletor: '.rodape a[href^="tel:"]', arranjo: 'centro' }, arquivos))).toContain('data-destino="tel:+550000000000"');
  });

  it('a imagem que o site busca pelo nome do arquivo vai embutida no quadro', () => {
    const rodape = html(recortar(pagina, { seletor: 'footer.rodape', arranjo: 'secao' }, arquivos));
    expect(rodape).toContain('src="data:image/svg+xml;charset=utf-8,');
    expect(rodape).not.toContain('src="logo-branca.svg"');
  });

  it('a foto vai pelo endereço dela, sem os outros tamanhos nem o filme', () => {
    const comFoto = lerPagina('<div class="mapa"><picture><source srcset="mapa-celular.webp"><img src="mapa.webp" srcset="mapa-media.webp 1440w" alt="Maquete"></picture><video data-larga="mapa.mp4"></video><b>Nilma</b></div>');
    const imagem = (nome: string) => (nome === 'mapa.webp' ? '/assets/mapa-1.webp' : '');
    const mapa = html(recortar(comFoto, { seletor: '.mapa', arranjo: 'bloco' }, { ...arquivos, imagem }));
    expect(mapa).toContain('src="/assets/mapa-1.webp"');
    expect(mapa).not.toMatch(/<source|<video|srcset/);
    expect(mapa).toContain('<b>Nilma</b>');
  });

  it('a imagem que o estilo chama pelo nome ganha o endereço dela; a que falta fica como está', () => {
    const css = comImagensDoSite('.a{mask:url(telhados.webp) 0 0}.b{background:url(falta.webp)}', nome => (nome === 'telhados.webp' ? '/assets/t-1.webp' : ''));
    expect(css).toBe('.a{mask:url("/assets/t-1.webp") 0 0}.b{background:url(falta.webp)}');
  });

  it('monta as listas com o que o site tem: os ícones do depósito e os arquivos de logo', () => {
    const icones = html(recortar(pagina, { lista: 'icones', arranjo: 'centro' }, arquivos));
    expect(icones).toContain('<use href="#i-whats"/>');
    expect(icones).toContain('#i-seta');
    const logos = html(recortar(pagina, { lista: 'logos', arranjo: 'centro' }, arquivos));
    expect(logos.match(/<figure/g)).toHaveLength(2);
    expect(logos).toContain('class="cat-site-logo clara"');
    expect(recortar(pagina, { lista: 'logos', arranjo: 'centro' }, { svgs: [], texto: () => '' })).toEqual({ falta: 'pagina', seletor: '*.svg' });
    expect(recortar(lerPagina('<p>sem depósito</p>'), { lista: 'icones', arranjo: 'centro' }, arquivos)).toEqual({ falta: 'seletor', seletor: 'svg.sprite symbol[id]' });
  });
});

describe('o documento do quadro', () => {
  it('leva o estilo do site, o depósito de desenhos e o pedaço, e nenhum script', () => {
    const doc = documentoDoQuadro({ css: '.bt{color:red}', deposito: depositoDeDesenhos(pagina), miolo: '<a class="bt">x</a>', arranjo: 'centro', fundo: 'vinho', alturaDaJanela: 800 });
    expect(doc).toContain('.bt{color:red}');
    expect(doc).toContain('<symbol id="i-whats"');
    expect(doc).toContain('<div class="cat-site-palco centro"><a class="bt">x</a></div>');
    expect(doc).toContain('html,body{background:var(--vinho, #7A1620);}');
    expect(doc).not.toContain('<script');
  });

  it('o link sem endereço continua sublinhado, com uma regra sem peso (o que o site manda ficar sem risco, fica)', () => {
    const doc = documentoDoQuadro({ css: '.bt{text-decoration:none}', deposito: '', miolo: '<a data-destino="tel:1">x</a>', arranjo: 'centro', alturaDaJanela: 800 });
    expect(doc).toContain(':where(a[data-destino]){text-decoration-line:underline;}');
    // vem depois do estilo do site, mas sem peso: a regra de uma classe do site ganha dela
    expect(doc.indexOf(':where(a[data-destino])')).toBeGreaterThan(doc.indexOf('.bt{text-decoration:none}'));
  });

  it('um "</style" perdido no CSS não fecha a folha antes da hora', () => {
    const doc = documentoDoQuadro({ css: 'a{}</style><b>fora</b>', deposito: '', miolo: '', arranjo: 'secao', alturaDaJanela: 800 });
    expect(doc.match(/<\/style>/g)).toHaveLength(2);
  });

  it('a altura da janela vira px fixos, para a primeira tela não crescer junto com o quadro', () => {
    expect(comAlturaFixa('min-height: calc(100svh + 76px); font-size: clamp(2rem, min(5vw, 10.6svh), 5rem); top: 50vh', 800))
      .toBe('min-height: calc(800px + 76px); font-size: clamp(2rem, min(5vw, 84.8px), 5rem); top: 400px');
    expect(comAlturaFixa('width: 92vw; height: 2.5dvh', 760)).toBe('width: 92vw; height: 19px');
  });
});

describe('as medidas do quadro', () => {
  it('a parte inteira pede a janela toda e encolhe para caber', () => {
    expect(minimoDoQuadro({ seletor: '#topo', arranjo: 'secao' }, 1280)).toBe(1280);
    expect(medidasDoQuadro(960, 1280, 1280)).toEqual({ visto: 1280, escala: 0.75 });
    expect(medidasDoQuadro(1600, 1280, 1280)).toEqual({ visto: 1280, escala: 1 });
  });

  it('a peça pequena fica no tamanho real quando cabe, no meio do espaço que houver', () => {
    expect(minimoDoQuadro({ seletor: '.bt', arranjo: 'centro' }, 1280)).toBe(300);
    expect(medidasDoQuadro(388, 300, 1280)).toEqual({ visto: 388, escala: 1 });
    expect(minimoDoQuadro({ seletor: '.dep', arranjo: 'bloco', caixa: 576 }, 1280)).toBe(624);
    expect(medidasDoQuadro(312, 624, 1280)).toEqual({ visto: 624, escala: 0.5 });
    // no celular a peça larga se dobra na largura dele
    expect(minimoDoQuadro({ seletor: '.trilha', arranjo: 'bloco', caixa: 1200 }, 390)).toBe(390);
  });

  it('a peça pequena que não quebra linha pede a largura dela: o quadro encolhe inteiro em vez de cortá-la', () => {
    const pilula = { seletor: '.flu-nilma', arranjo: 'centro' as const, minimo: 720 };
    expect(minimoDoQuadro(pilula, 1280)).toBe(768);
    expect(medidasDoQuadro(384, 768, 1280)).toEqual({ visto: 768, escala: 0.5 });
    // com espaço de sobra, tamanho real
    expect(medidasDoQuadro(900, 768, 1280)).toEqual({ visto: 900, escala: 1 });
    // no celular, a janela inteira dele
    expect(minimoDoQuadro(pilula, 390)).toBe(390);
  });
});

describe('as variáveis do site', () => {
  it('lê as cores e as medidas do primeiro :root, sem os comentários', () => {
    const css = '/* topo */\n:root {\n  --vinho: #7A1620;\n  --rubor: #FFC4C7;      /* o destaque */\n  --m: 20px;\n  --sombra: 0 2px 4px rgb(66 10 18 / 4%), 0 18px 40px -18px rgb(66 10 18 / 20%);\n  color-scheme: light;\n}\n@media (min-width: 768px) { :root { --m: 40px; } }';
    expect(variaveisDoSite(css)).toEqual([
      { nome: '--vinho', valor: '#7A1620', cor: true },
      { nome: '--rubor', valor: '#FFC4C7', cor: true },
      { nome: '--m', valor: '20px', cor: false },
      { nome: '--sombra', valor: '0 2px 4px rgb(66 10 18 / 4%), 0 18px 40px -18px rgb(66 10 18 / 20%)', cor: false },
    ]);
    expect(variaveisDoSite('body{margin:0}')).toEqual([]);
  });
});
