// Os arquivos do site da contabilidade, lidos como texto para o catálogo (23/12/2026: "coloca um agente pra escrever os
// componentes do site e explica como e montado" e, logo depois, "coloca na parte de componentes do nads").
// O catálogo NÃO copia o desenho do site: ele lê o index.html e o estilo.css de verdade, na hora de montar, e recorta as
// peças. O que mudar no site aparece aqui sem ninguém mexer no catálogo.
/// <reference types="vite/client" />

// A PASTA DO SITE: este é o ÚNICO lugar do catálogo que sabe onde o site mora. Desde 24/12/2026 (o site foi ao ar) é a
// raiz de sites/contabilidade, a mesma pasta que o `npm run sites` publica: o catálogo mostra o site que está no ar.
// Mudou a pasta? Troque só o caminho abaixo. O Vite exige o caminho escrito por extenso aqui (não aceita variável).
// Só entram a página, a folha de estilo e os .svg: o site.js fica de fora de propósito (ele não roda no catálogo), e a
// página de "não encontrada" (404.html) também, porque nenhuma peça sai dela.
// Se a pasta não existir, a lista vem vazia e cada peça mostra um aviso no lugar do desenho: o catálogo não quebra.
const ARQUIVOS = import.meta.glob<string>('../../../../../sites/contabilidade/{index.html,estilo.css,*.svg}', { eager: true, query: '?raw', import: 'default' });

// As fotos (a maquete do centro e o recorte dos telhados dela, 29/12/2026) entram só pelo endereço: o navegador busca a imagem quando a peça aparece.
const IMAGENS = import.meta.glob<string>('../../../../../sites/contabilidade/{mapa,mapa-telhados,mapa-telhados-celular}.webp', { eager: true, query: '?url', import: 'default' });

const textos: Record<string, string> = {};
let pasta = '';
for (const [caminho, texto] of Object.entries(ARQUIVOS)) {
  const corte = caminho.lastIndexOf('/');
  textos[caminho.slice(corte + 1)] = texto;
  // o caminho sai do próprio endereço acima, para o aviso dizer onde o catálogo procurou
  pasta = 'apps/web/' + caminho.slice(0, corte).replace(/^(\.\.\/)+/, '');
}

/** A pasta de onde o catálogo leu o site, para mostrar à pessoa ('' = não achou arquivo nenhum). */
export const PASTA_DO_SITE = pasta;

/** O texto de um arquivo do site pelo nome ('index.html', 'estilo.css', 'logo.svg'); '' = não existe. */
export const arquivoDoSite = (nome: string): string => textos[nome] || '';

/** O endereço de uma imagem do site pelo nome ('mapa.webp'); '' = não existe. */
export const imagemDoSite = (nome: string): string => Object.entries(IMAGENS).find(([caminho]) => caminho.endsWith('/' + nome))?.[1] || '';

/** Os desenhos soltos da pasta (as logos e o ícone da aba), pelo nome do arquivo. */
export const SVGS_DO_SITE: string[] = Object.keys(textos).filter(n => n.endsWith('.svg')).sort();
