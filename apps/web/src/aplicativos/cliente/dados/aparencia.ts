// O modo OLED da Área do Cliente (13/11/2026: "quero que faça um modo para tela OLED"): o tema escuro com o preto puro no
// fundo e nos cartões (as telas OLED apagam o pixel preto: economiza bateria e o contraste fica máximo). Fica só no
// navegador (localStorage), como o tema claro/escuro do nads; o <html> ganha data-oled e o tema fica escuro.
import { usarNivelDeAnimacaoNestaVisita } from '@nads/ui';
import { natalLigado, natalNaTela } from '../../../comum/natal';

const CHAVE = 'nads-area-cliente|oled';

export function lerOled(): boolean {
  try { return localStorage.getItem(CHAVE) === '1'; } catch { return false; }
}

export function guardarOled(ligado: boolean): void {
  try { if (ligado) localStorage.setItem(CHAVE, '1'); else localStorage.removeItem(CHAVE); } catch { /* sem armazenamento: vale só agora */ }
}

/** liga ou desliga o preto puro na página (o atributo no <html>, para valer também nas janelas e nos menus) */
export function aplicarOled(ligado: boolean): void {
  if (typeof document === 'undefined') return;
  if (ligado) document.documentElement.setAttribute('data-oled', '');
  else document.documentElement.removeAttribute('data-oled');
}

/**
 * A Área do Cliente é toda no visual Cristal (01/12/2026: "aplica isso na área do cliente", "Visual único"): o vidro do nads
 * (estilo/nads.css, "O visual Cristal") e o da Área (cliente.css, no fim). Vale ao abrir, sem escolha do cliente.
 */
export function ligarCristal(): void {
  if (typeof document !== 'undefined') document.documentElement.setAttribute('data-visual', 'cristal');
}
ligarCristal();

/**
 * As animações no computador (01/12/2026: "a área do cliente tá sem animação nenhuma, quero que se a pessoa tá no PC tenha
 * algumas animações"): na tela grande, com mouse, a Área usa o nível Parciais do nads (as janelas, os menus e os avisos
 * abrindo e fechando, as transições ao passar o mouse) e os cartões entram em sequência (cliente.css). No celular e com
 * "reduzir movimento" no sistema, parada como antes.
 */
export function ligarAnimacoesNoComputador(): void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  if (!window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  usarNivelDeAnimacaoNestaVisita('parciais');
}
ligarAnimacoesNoComputador();

/**
 * O modo de Natal (02/12/2026: "aplica o modo de Natal na área do cliente"): a mesma classe natal do nads no <html>, no mesmo
 * período (comum/natal.ts, de 01/12 ao Dia de Reis): o verde e o vermelho, o fundo off-white e a neve leve (nads.css, "O
 * tema de Natal"; a neve é a NeveDeNatal da AreaDoCliente). No dia seguinte ao de Reis, a Área volta sozinha ao de sempre.
 */
// a chave do tema de Natal em Aparência (02/12/2026, como o "Show Seasonal Theme" do Discord): quem preferir, desliga
const CHAVE_SEM_NATAL = 'nads-area-cliente|sem-natal';
export function natalDesligadoPeloCliente(): boolean {
  try { return localStorage.getItem(CHAVE_SEM_NATAL) === '1'; } catch { return false; }
}
/** O tema de Natal está no período (a chave só aparece nele) */
export const periodoDeNatal = (): boolean => natalLigado();
/** Liga ou desliga o tema de Natal neste navegador (vale na hora) */
export function definirNatal(ligado: boolean): void {
  try { if (ligado) localStorage.removeItem(CHAVE_SEM_NATAL); else localStorage.setItem(CHAVE_SEM_NATAL, '1'); } catch { /* vale só agora */ }
  ligarNatal();
}

export function ligarNatal(): void {
  if (typeof document === 'undefined') return;
  // natalNaTela: o código da Área também carrega dentro do nads da equipe; lá vale a chave de Minha conta (comum/natal.ts)
  document.documentElement.classList.toggle('natal', natalNaTela() && !natalDesligadoPeloCliente());
  // a fonte natalina do título do Feliz Natal (a mesma do nads): só baixa com o tema ligado
  if (natalLigado() && !document.getElementById('fonte-natalina')) {
    document.head.append(Object.assign(document.createElement('link'), {
      id: 'fonte-natalina', rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Mountains+of+Christmas:wght@400;700&display=swap',
    }));
  }
}

/**
 * O Feliz Natal da Área (02/12/2026: "com uma mensagem no início tipo do Tarefas"): uma vez por ano em cada navegador, só no
 * período do tema. Guardado aqui (localStorage), como o OLED.
 */
const chaveDoNatal = () => 'nads-area-cliente|feliz-natal-' + new Date().getFullYear();
export function mostrarFelizNatal(): boolean {
  if (!natalLigado() || natalDesligadoPeloCliente()) return false;
  try { return !localStorage.getItem(chaveDoNatal()); } catch { return false; }
}
export function felizNatalVisto(): void {
  try { localStorage.setItem(chaveDoNatal(), '1'); } catch { /* sem armazenamento: aparece de novo na próxima */ }
}
/** O recado da carta para o cliente (no lugar do da equipe) */
export const RECADO_DE_NATAL = 'Obrigada por mais um ano de parceria com a Nilma Contabilidade. Que 2027 venha com muita saúde e bons negócios!';
ligarNatal();

