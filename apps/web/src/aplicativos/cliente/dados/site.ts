// O site da contabilidade visto de dentro da Área do Cliente (24/12/2026; o dono: "a area do cliente podia ficar no mesmo site
// tipo nilmacontabilidade.com/cliente [...] pra n ficar sambando de um site pro outro"). Quando a Área sai junto do site, a
// página dela leva a marca <meta name="nilma-site" content="/"> (quem põe é o scripts/site-contabilidade.mjs, ao juntar os
// dois): aí o "Voltar ao site" fica no mesmo endereço. Sem a marca (o endereço só da Área, cliente.nilmacontabilidade.com;
// o app do Android; o npm run dev só da Área), vai para o endereço do site no ar.
export const SITE_NO_AR = 'https://nilmacontabilidade.com/';

/** O endereço do site a partir do que a marca da página diz: só "/" vale; qualquer outra coisa é o site no ar. */
export function enderecoDoSite(marca: string | null | undefined): string {
  return marca === '/' ? '/' : SITE_NO_AR;
}

/** O endereço do site para esta página. */
export function enderecoDoSiteDaqui(): string {
  return enderecoDoSite(document.querySelector('meta[name="nilma-site"]')?.getAttribute('content'));
}
