// Ícones do nads (traço 1,75). Mapa copiado de conferencia.html ICONS (~L1335, L1673-1677).
import { createContext, useContext, type ReactNode, type SVGProps } from 'react';

const ICONS = {
  relatorio: '<path d="M14.5 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7.5Z"/><path d="M14.5 2.5v5h5"/><path d="M8.5 18v-2"/><path d="M12 18v-5"/><path d="M15.5 18v-3.5"/>',
  checklist: '<path d="m3.5 6.5 1.5 1.5 3-3"/><path d="m3.5 12.5 1.5 1.5 3-3"/><path d="m3.5 18.5 1.5 1.5 3-3"/><path d="M11.5 7h9"/><path d="M11.5 13h9"/><path d="M11.5 19h9"/>',
  briefcase: '<rect x="2.5" y="7" width="19" height="13" rx="2"/><path d="M8.5 7V5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2"/><path d="M2.5 12.5h19"/>',
  fileDown: '<path d="M14.5 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7.5Z"/><path d="M14.5 2.5v5h5"/><path d="M12 11v6"/><path d="m9.5 14.5 2.5 2.5 2.5-2.5"/>',
  fileUp: '<path d="M14.5 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7.5Z"/><path d="M14.5 2.5v5h5"/><path d="M12 17v-6"/><path d="m9.5 13.5 2.5-2.5 2.5 2.5"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  // o Pix e o código de barras, no copiar das guias (29/12/2026: "tem o icone do pix e do codigo de barra")
  pix: '<path d="M10.6 3.3a2 2 0 0 1 2.8 0l7.3 7.3a2 2 0 0 1 0 2.8l-7.3 7.3a2 2 0 0 1-2.8 0l-7.3-7.3a2 2 0 0 1 0-2.8Z"/><path d="M6.5 6.8c2 0 2.4.7 4.1 2.4a2 2 0 0 0 2.8 0c1.7-1.7 2.1-2.4 4.1-2.4"/><path d="M6.5 17.2c2 0 2.4-.7 4.1-2.4a2 2 0 0 1 2.8 0c1.7 1.7 2.1 2.4 4.1 2.4"/>',
  barras: '<path d="M3 5v14"/><path d="M6.5 5v14"/><path d="M10 5v14" stroke-width="2.8"/><path d="M14 5v14"/><path d="M17.5 5v14" stroke-width="2.8"/><path d="M21 5v14"/>',
  pasta: '<path d="M3 6.5a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  envelope: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
  arquivo: '<path d="M14.5 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7.5Z"/><path d="M14.5 2.5v5h5"/>',
  robo: '<rect x="4" y="8" width="16" height="11" rx="2.5"/><path d="M12 8V4.5"/><circle cx="12" cy="3.5" r="1"/><path d="M9 13h.01"/><path d="M15 13h.01"/><path d="M9.5 16.5h5"/>',
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-6h4v6"/>',
  landmark: '<path d="M3 21h18"/><path d="M5 21v-8.5"/><path d="M19 21v-8.5"/><path d="M9.5 21v-8.5"/><path d="M14.5 21v-8.5"/><path d="M2.5 9 12 3l9.5 6Z"/>',
  link: '<path d="M9.5 14.5 14.5 9.5"/><path d="M11 6.5 12.8 4.7a4.3 4.3 0 0 1 6.1 6.1L17 12.6"/><path d="M13 17.5l-1.8 1.8a4.3 4.3 0 0 1-6.1-6.1L7 11.4"/>',
  arrowDown: '<path d="M12 4v13"/><path d="m6 12 6 6 6-6"/>',
  arrowUp: '<path d="M12 20V7"/><path d="m6 12 6-6 6 6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.3 12.3 2.6 2.6 5-5.2"/>',
  scale: '<path d="M12 3v18"/><path d="M7 21h10"/><path d="m4 8 4-4 4 4"/><path d="M2.5 13a3.5 3.5 0 0 0 7 0L6 7Z"/><path d="M14.5 13a3.5 3.5 0 0 0 7 0L18 7Z"/>',
  alert: '<path d="M10.6 3.8a1.6 1.6 0 0 1 2.8 0l8.4 14.6a1.6 1.6 0 0 1-1.4 2.4H3.6a1.6 1.6 0 0 1-1.4-2.4L10.6 3.8Z"/><path d="M12 9.5v4.2"/><path d="M12 17.2h.01"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
  unlock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 7.5-2"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5"/><path d="M12 19.5V22"/><path d="M4.9 4.9l1.8 1.8"/><path d="M17.3 17.3l1.8 1.8"/><path d="M2 12h2.5"/><path d="M19.5 12H22"/><path d="M4.9 19.1l1.8-1.8"/><path d="M17.3 6.7l1.8-1.8"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"/>',
  monitor: '<rect x="3" y="4.5" width="18" height="12" rx="1.8"/><path d="M8 20.5h8"/><path d="M12 16.5v4"/>',
  usuario: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  caixaEntrada: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z"/>',
  upload: '<path d="M12 15V4"/><path d="m7 9 5-5 5 5"/><path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/>',
  sino: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  ajuda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6"/><path d="M12 17h.01"/>',
  olho: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  printer: '<path d="M7 8V3.5h10V8"/><rect x="4" y="8" width="16" height="9" rx="2"/><path d="M7 14h10v6.5H7Z"/>',
  fileText: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  chevronsLeft: '<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  logOut: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  barChart: '<path d="M3 3v18h18"/><rect x="7" y="13" width="3" height="5"/><rect x="12" y="9" width="3" height="9"/><rect x="17" y="5" width="3" height="13"/>',
  // o triângulo do GitHub (octicon triangle-down), o mesmo da seta dos <select> no nads.css
  caretDown: '<path transform="scale(1.5)" fill="currentColor" stroke="none" d="m4.427 7.427 3.396 3.396a.25.25 0 0 0 .354 0l3.396-3.396A.25.25 0 0 0 11.396 7H4.604a.25.25 0 0 0-.177.427Z"/>',
  play: '<path d="M7 4.5v15l12-7.5Z"/>',
  // o pausar das delegadas por mim (03/12/2026), par do play
  pause: '<rect x="6" y="4.5" width="4" height="15" rx="1"/><rect x="14" y="4.5" width="4" height="15" rx="1"/>',
  filtro: '<path d="M3 5.5h18"/><path d="M6.5 12h11"/><path d="M10 18.5h4"/>',
  // o funil (Vitor, 28/10/2026: "coloca outro ícone de filtro", nos filtros avançados do DP)
  funil: '<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>',
  ordenar: '<path d="m3 8 4-4 4 4"/><path d="M7 4v16"/><path d="m21 16-4 4-4-4"/><path d="M17 20V4"/>',
  copiar: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  // o infinito (16/12/2026, o Infinitus: "pega um ícone")
  infinito: '<path d="M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4Zm0 0c2 2.67 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.33-6 4Z"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9.5h18"/><path d="M8 2.5v4"/><path d="M16 2.5v4"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  menos: '<path d="M5 12h14"/>',
  fileSearch: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4"/><path d="M14 3v5h5"/><path d="M19 8v2.5"/><circle cx="16" cy="16" r="3"/><path d="m21 21-2.8-2.8"/>',
  hash: '<path d="M4 9h16"/><path d="M4 15h16"/><path d="M10 3 8 21"/><path d="M16 3l-2 18"/>',
  list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3.5 6h.01"/><path d="M3.5 12h.01"/><path d="M3.5 18h.01"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  /** a pasta aberta (a da árvore, quando ela está expandida): a do GitHub (Octicons file-directory-open-fill, MIT), cheia */
  pastaAberta: '<path transform="scale(1.5)" fill="currentColor" stroke="none" d="M.513 1.513A1.75 1.75 0 0 1 1.75 1h3.5c.55 0 1.07.26 1.4.7l.9 1.2a.25.25 0 0 0 .2.1H13a1 1 0 0 1 1 1v.5H2.75a.75.75 0 0 0 0 1.5h11.978a1 1 0 0 1 .994 1.117L15 13.25A1.75 1.75 0 0 1 13.25 15H1.75A1.75 1.75 0 0 1 0 13.25V2.75c0-.464.184-.91.513-1.237Z"/>',
  /** os três pontinhos (mais ações), como o do GitHub */
  mais: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  // duas setas em círculo, uma atrás da outra (o "atualizando" que gira)
  girar: '<path d="M3 12a9 9 0 0 1 15.4-6.4L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.4 6.4L3 16"/><path d="M3 21v-5h5"/>',
  maximizar: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/>',
  minimizar: '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="m14 10 7-7"/><path d="m3 21 7-7"/>',
  painel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="m16 10-2 2 2 2"/>',
  // do Conciliadorzinho (mesmo traço 1,75)
  cartao: '<path d="M2 6.5A2.5 2.5 0 0 1 4.5 4h15A2.5 2.5 0 0 1 22 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 17.5v-11Z"/><path d="M2 9.5h20"/><path d="M6 14.5h4"/>',
  download: '<path d="M12 3.5v11.8"/><path d="m7 10.8 5 5 5-5"/><path d="M5 20.5h14"/>',
  grade: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  recibo: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
  mensagem: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  lapis: '<path d="M17 3a2.85 2.85 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  imagem: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  impressora: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  // a cédula: o Caixa da tarefa (Vitor, 14/10/2026: "troca o ícone do caixa", era a maleta das empresas)
  // o cifrão sozinho (Vitor, 21/12/2026: "coloca um cifao", as vendas sem cartão nos Arquivos do Vendas no cartão)
  cifrao: '<path d="M12 2.5v19"/><path d="M16.5 6H10a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H7"/>',
  dinheiro: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01"/><path d="M18 12h.01"/>',
  // a pilha de moedas com o cifrão (Vitor, 19/11/2026: o ícone do app Ihul!), no traço dos outros ícones
  // o comprovante (19/11/2026: os comprovantes de pagamento e das comissões no Ihul!): o recibo com o picote embaixo e o visto
  comprovante: '<path d="M6 2.5h12a1 1 0 0 1 1 1v17.5l-2.33-1.4-2.34 1.4-2.33-1.4-2.33 1.4-2.34-1.4L5 21V3.5a1 1 0 0 1 1-1Z"/><path d="m9 11.5 2.2 2.2 4.3-4.4"/><path d="M9 6.5h6"/>',
  moedas: '<ellipse cx="12" cy="5.5" rx="7.5" ry="3"/><path d="M4.5 5.5v4.5c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V5.5"/><path d="M4.5 10v4.5c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V10"/><path d="M4.5 14.5V19c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-4.5"/><path d="M13.6 4.5c-.4-.3-1-.45-1.6-.45-.9 0-1.6.4-1.6.95 0 1.15 3.2.65 3.2 1.8 0 .55-.7.95-1.6.95-.65 0-1.25-.2-1.65-.5"/><path d="M12 3.3v.75"/><path d="M12 7.55v.7"/>',
  // da Área do Cliente (Vitor, 16/10/2026): a empresa, o escudo, a seta de "ver todas" e o aviãozinho de enviar (o telefone é o das Entregas)
  predio: '<rect x="4.5" y="3" width="15" height="18" rx="1.5"/><path d="M9 7.5h.01"/><path d="M15 7.5h.01"/><path d="M9 11.5h.01"/><path d="M15 11.5h.01"/><path d="M10 21v-4h4v4"/>',
  escudo: '<path d="M12 3 4.5 6v5.5c0 4.4 3 8 7.5 9.5 4.5-1.5 7.5-5.1 7.5-9.5V6Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  seta: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  // as setas de trocar, uma para cada lado (o trocar a empresa do minimum, 24/11/2026: "coloca um botao de setas para mudar")
  trocar: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
  // o clipe de anexar (Área do Cliente, 16/10/2026)
  clipe: '<path d="m20.5 11.5-8.4 8.4a5.3 5.3 0 0 1-7.5-7.5l8.4-8.4a3.5 3.5 0 0 1 5 5l-8.4 8.4a1.8 1.8 0 0 1-2.5-2.5l7.8-7.8"/>',
  aviao: '<path d="M21.5 2.5 14.8 21l-3.6-8.2L3 9.2Z"/><path d="m21.5 2.5-10.3 10.3"/>',
  // o caminhão: as Entregas (16/10/2026, a entrega de documentos aos clientes, trazida do Entregas)
  caminhao: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  // os ícones da entrega de documentos (16/10/2026, a cópia fiel do Entregas): arrastar a parada, tirar, o lugar, o QR e
  // o código de barras da guia, o telefone, o celular do cliente, o ranking, a meta e a dica
  arrastar: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  lixeira: '<path d="M3.5 6.5h17"/><path d="M8.5 6.5V4.5a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5v2"/><path d="M5.5 6.5 6.5 20a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5l1-13.5"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  mapaPin: '<path d="M12 21.5s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10.5" r="2.4"/>',
  // o alfinete de fixar (10/12/2026: o mapaPin "ta parecendo localizacao")
  alfinete: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  qrCode: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M20.5 14v.01"/><path d="M17 20.5h3.5V17"/><path d="M14 20.5v.01"/>',
  codigoBarras: '<path d="M3.5 5v14"/><path d="M7 5v14"/><path d="M10 5v14"/><path d="M14 5v14"/><path d="M17 5v14"/><path d="M20.5 5v14"/>',
  telefone: '<path d="M21 16.4v3a1.9 1.9 0 0 1-2.1 1.9A18.8 18.8 0 0 1 2.7 5.1 1.9 1.9 0 0 1 4.6 3h3a1.9 1.9 0 0 1 1.9 1.6c.1.9.4 1.8.7 2.7a1.9 1.9 0 0 1-.4 2L8.5 10.6a15.2 15.2 0 0 0 4.9 4.9l1.3-1.3a1.9 1.9 0 0 1 2-.4c.9.3 1.8.6 2.7.7a1.9 1.9 0 0 1 1.6 1.9Z"/>',
  celular: '<rect x="6.5" y="2.5" width="11" height="19" rx="2"/><path d="M11 18.5h2"/>',
  trofeu: '<path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.5 4"/><path d="M17 6h2.5a2.5 2.5 0 0 1-2.5 4"/><path d="M12 14v4"/><path d="M8.5 21h7"/><path d="M9.5 18h5v3h-5z"/>',
  alvo: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  lampada: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3Z"/>',
  // a chave inglesa (30/10/2026: o botão das Ferramentas, ao lado da engrenagem no pé da gaveta)
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  // as Ferramentas de documentos (12/11/2026): a tesoura do Separar e as folhas uma sobre a outra do Juntar
  tesoura: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88"/><path d="M14.47 14.48 20 20"/><path d="M8.12 8.12 12 12"/>',
  folhas: '<path d="M8 3h7l4 4v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M15 3v4h4"/><path d="M3 8v11a2 2 0 0 0 2 2h9"/>',
  // as pessoas (a equipe, mais de uma) e o fone de atendimento (15/11/2026: os ícones do menu da Área do Cliente)
  equipe: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
  // a corujinha do nads (Vitor, 10/12/2026: "troca o icone da lampada pela coruja")
  coruja: '<path d="M5 3.5c2 .2 3.6 1 4.6 2.2a9 9 0 0 1 4.8 0C15.4 4.5 17 3.7 19 3.5c.6 1.6.8 3.2.6 4.8.3.9.4 1.9.4 2.9 0 5.3-3.4 9.3-8 9.3s-8-4-8-9.3c0-1 .1-2 .4-2.9-.2-1.6 0-3.2.6-4.8Z"/><circle cx="8.8" cy="11" r="2.5"/><circle cx="15.2" cy="11" r="2.5"/><path d="m11 14.4 1 1.7 1-1.7"/>',
  // a mão levantada de quem pede a vez (10/12/2026: o Chamar na mesa, "coloca um ícone de mão")
  mao: '<path d="M18 11V6a2 2 0 0 0-4 0"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  atendimento: '<path d="M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z"/><path d="M21 16v2a4 4 0 0 1-4 4h-5"/>',
  // o mapa do Brasil cheio, em sombra (29/12/2026: "icone da sombra do brasil geograficamente", nas notas fiscais)
  brasil: '<path fill="currentColor" stroke="none" d="M13.6 1.5 L13.9 1.7 L14.5 2.9 L14.2 3.6 L14 3.9 L15 4.1 L15.8 4.3 L16.9 4.7 L17.5 5.3 L18.9 5.6 L19.8 5.5 L20.7 6 L21.4 6.7 L22.4 6.9 L22.8 8 L22.7 8.6 L22.2 9.5 L21.5 10.2 L20.8 11.3 L20.5 12.3 L20.5 13.2 L20.3 14 L20 15 L19.5 15.8 L19.4 16.4 L18.8 16.9 L17.8 16.9 L17.2 17.2 L16.4 17.5 L15.3 18.4 L15.2 19.6 L15.1 20.1 L14.4 20.9 L13.8 21.7 L13.2 22.3 L12.5 23 L12.5 22.4 L12.2 21.9 L11.4 21.4 L10.9 21.1 L10.2 21 L11.1 20.1 L11.6 19.7 L12.3 19.3 L12.4 18.8 L11.9 18.4 L12.1 17.6 L11.5 17.5 L11.3 16.7 L10.1 16.4 L10 15.4 L10.2 14.7 L10.2 14.1 L9.8 13.2 L8.8 13.2 L8.8 12.5 L8.7 11.7 L7.9 11.6 L7.2 11.3 L6.2 10.7 L6 10 L6 9.5 L5.3 9.5 L4.5 10 L4.1 10.2 L3.1 10.2 L3.1 9.3 L2.2 9.6 L2.1 9.3 L1.7 9.3 L1.8 9 L1.2 8.1 L1.7 7.2 L1.8 6.8 L3.4 6.4 L3.8 4.7 L3.4 4.1 L3.4 3.6 L3.9 3.5 L3.5 3.3 L3.5 3 L4.4 2.9 L4.9 2.7 L5.2 3.3 L5.9 3.5 L6.7 3 L7.1 2.7 L6.7 2.5 L6.4 1.6 L7.3 1.9 L7.4 1.7 L8.2 1.5 L8.5 1 L8.9 1 L9 1.4 L9.2 1.7 L8.9 2.4 L9.1 2.9 L9.8 3.2 L10.8 2.9 L11.2 2.5 L11.9 2.6 L12.8 2.7 L13.2 2.1Z"/>',
} as const;

export type NomeIcone = keyof typeof ICONS;

/**
 * Outros desenhos para alguns ícones, só dentro de um aplicativo (15/11/2026: a Área do Cliente com o jogo dela, por cima
 * deste): os nomes são os mesmos, e o que o jogo não traz fica com o desenho daqui.
 */
const OutrosDesenhos = createContext<Partial<Record<NomeIcone, string>> | null>(null);

export function JogoDeIcones({ desenhos, children }: { desenhos: Partial<Record<NomeIcone, string>>; children: ReactNode }) {
  return <OutrosDesenhos.Provider value={desenhos}>{children}</OutrosDesenhos.Provider>;
}

/** <Icone nome="upload" /> — SVG de traço, na cor do texto. */
// o data-icone diz qual é o desenho (o tema de Natal troca alguns pelo CSS, nads.css "O tema de Natal")
export function Icone({ nome, ...resto }: { nome: NomeIcone } & SVGProps<SVGSVGElement>) {
  const outros = useContext(OutrosDesenhos);
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" data-icone={nome} {...resto} dangerouslySetInnerHTML={{ __html: outros?.[nome] ?? ICONS[nome] }} />
  );
}

export const CAMINHO_N = 'M2,40 C2,0 18,5 40,30 L490,482 C508,498 515,505 515,522 L515,640 C515,662 510,668 490,648 L165,322 C140,295 120,270 118,292 L118,738 C118,758 122,764 140,780 L218,858 C228,868 230,872 230,890 L230,1010 C230,1032 222,1030 200,1008 L12,818 C4,810 2,806 2,792 Z';

/** Gradientes da marca (vão uma vez no topo da página). */
export function DefsMarca() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="nlRed" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8F2429" /><stop offset=".45" stopColor="#D8323A" /><stop offset="1" stopColor="#93262B" /></linearGradient>
        <linearGradient id="nlSilver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6E6E73" /><stop offset=".5" stopColor="#D4D4D8" /><stop offset="1" stopColor="#7A7A7F" /></linearGradient>
      </defs>
    </svg>
  );
}

/** O "N" da Nilma. */
export function MarcaN() {
  return (
    <svg viewBox="0 0 720 1176">
      <path fill="url(#nlRed)" d={CAMINHO_N} />
      <path fill="url(#nlSilver)" transform="rotate(180 360 588)" d={CAMINHO_N} />
    </svg>
  );
}
