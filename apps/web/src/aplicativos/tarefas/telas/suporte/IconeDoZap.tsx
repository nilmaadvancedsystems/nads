// Os ícones da conversa do WhatsApp no nads (08/12/2026), desenhados aqui no traço fino de lá (24×24, linha de 1,8).
const TRACOS = {
  novaConversa: 'M4 5h16v11H11l-4 4v-4H4zM12 8v5M9.500 10.500h5',
  pontos: 'M12 5.500v.01M12 12v.01M12 18.500v.01',
  lupa: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.300 15.300 20 20',
  voltar: 'M20 12H5M11 6l-6 6 6 6',
  fechar: 'M6 6l12 12M18 6 6 18', reiniciar: 'M19 12a7 7 0 1 1-2.100-5M19 4v4h-4',
  arquivar: 'M4 4h16v4H4zM5.500 8v12h13V8M12 11v5M9.500 13.500 12 16l2.500-2.500',
  fixar: 'M9 4h6M10 4v6l-2.500 3h9L14 10V4M12 13v7',
  info: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 11v5M12 8v.01',
  selecionar: 'M4.500 4.500h15v15h-15zM8 12l3 3 5-6',
  sino: 'M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15zM10.500 21h3',
  mudo: 'M6 17V11a6 6 0 0 1 1-3.300M10 5.300A6 6 0 0 1 18 11v3.500M15.500 18.500h-11L6 17M10.500 21h3M4 4l16 16',
  coracao: 'M12 20s-7.500-4.700-7.500-10A4.300 4.300 0 0 1 12 7.300 4.300 4.300 0 0 1 19.500 10C19.500 15.300 12 20 12 20z',
  estrela: 'M12 4l2.400 5.100 5.600.7-4.100 3.900 1 5.600L12 16.600l-4.900 2.700 1-5.600L4 9.800l5.600-.7z',
  baixar: 'M12 4v11M7.500 10.500 12 15l4.500-4.500M5 16v4h14v-4',
  sair: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM9 9l6 6M15 9l-6 6',
  lixeira: 'M5 7h14M9 7V4.500h6V7M7 7v13h10V7M10.500 10.500v6M13.500 10.500v6',
  responder: 'M9 6 4 11l5 5M4 11h9a6 6 0 0 1 6 6v1.500',
  encaminhar: 'M15 6l5 5-5 5M20 11h-9a6 6 0 0 0-6 6v1.500',
  copiar: 'M9 4h10v13H9zM15 17v3H5V7h4',
  lapis: 'M4 20l1-4.500L16 4.500 19.500 8 8.500 19zM14 6.500l3.500 3.500',
  sorriso: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM9 10v.01M15 10v.01M8 13.500a4.500 4.500 0 0 0 8 0z',
  clipe: 'M17 8v8.500a5 5 0 0 1-10 0V7a3.300 3.300 0 0 1 6.600 0v9a1.600 1.600 0 0 1-3.200 0V8.500',
  microfone: 'M12 3.500a2.800 2.800 0 0 0-2.800 2.800v5.400a2.800 2.800 0 0 0 5.600 0V6.300A2.800 2.800 0 0 0 12 3.500zM6 11.500a6 6 0 0 0 12 0M12 17.500V21',
  enviar: 'M4 12 20 4.500 15 20l-3.500-6.500zM11.500 13.500 20 4.500',
  documento: 'M6 3.500h8l4 4v13H6zM14 3.500v4h4M9 12h6M9 15.500h6',
  midia: 'M7 4h13v13H7zM4 7v13h13M9 14l3-3.500 2 2 2-2.500 3 4',
  pessoa: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.500 20c.5-4 3.500-6 7.500-6s7 2 7.500 6z',
  grupo: 'M9 5a3.300 3.300 0 1 0 0 6.600A3.300 3.300 0 0 0 9 5zM2.500 19c.4-3.400 2.900-5 6.500-5s6.100 1.600 6.500 5zM16 5.500a3 3 0 0 1 0 5.800M17.500 14.300c2.400.5 3.800 2.100 4 4.700',
  novoContato: 'M10 4.500a3.700 3.700 0 1 0 0 7.400 3.700 3.700 0 0 0 0-7.400zM3 19.500c.4-3.700 3.200-5.500 7-5.500s6.600 1.800 7 5.500zM19 8v6M16 11h6',
  empresa: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  seta: 'M6 9.500l6 6 6-6',
  tique: 'M5 12.500l4.500 4.500L19 7.500',
  relogio: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 1.500',
  camera: 'M4 7.5h4l1.5-2.5h5L16 7.5h4V19H4zM12 10a3.200 3.200 0 1 0 0 6.400 3.200 3.200 0 0 0 0-6.400z',
  fone: 'M4 18v-5a8 8 0 0 1 16 0v5M4 14h3v6H4zM17 14h3v6h-3z',
  enquete: 'M4 6h9M4 12h16M4 18h6',
  pix: 'M12 2.200l4 4-4 4-4-4zM12 13.800l4 4-4 4-4-4zM6.200 8l4 4-4 4-4-4zM17.800 8l4 4-4 4-4-4z',
  calendario: 'M4 6h16v14H4zM4 10h16M8 3.500V7M16 3.500V7M8 14h.01M12 14h.01M16 14h.01',
  naoLida: 'M15 5H4v12h4v3.500L11.500 17H20v-6M19 4.500v.01M8 9.500h6M8 13h8',
  tocar: 'M8 5v14l11-7z',
  pausar: 'M8.500 5v14M15.500 5v14',
  mais: 'M12 5v14M5 12h14',
  pincel: 'M14 4l6 6-7 7-6-6zM7 11c-3 1-2.500 4.500-4 8.500 4-1 8 0 10-2.500M17 7l-5 5',
  avancar: 'M9.500 6l6 6-6 6',
  engrenagem: 'M10.4 5.6L10.6 3.1L13.4 3.1L13.6 5.6L15.4 6.3L17.3 4.7L19.3 6.7L17.7 8.6L18.4 10.4L20.9 10.6L20.9 13.4L18.4 13.6L17.7 15.4L19.3 17.3L17.3 19.3L15.4 17.7L13.6 18.4L13.4 20.9L10.6 20.9L10.4 18.4L8.6 17.7L6.7 19.3L4.7 17.3L6.3 15.4L5.6 13.6L3.1 13.4L3.1 10.6L5.6 10.4L6.3 8.6L4.7 6.7L6.7 4.7L8.6 6.3zM12 9.1a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z',
  conversa: 'M4 5h16v12H8l-4 3.500zM8 9.500h8M8 13h5',
  dinheiro: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM14.500 9.500c-.5-1-1.400-1.500-2.500-1.500-1.400 0-2.500.8-2.500 2s1.100 1.700 2.500 2 2.500.8 2.500 2-1.100 2-2.500 2c-1.100 0-2-.5-2.500-1.500M12 6.500V8M12 16v1.500',
  teclado: 'M3 6.500h18v11H3zM7 10h.01M10.300 10h.01M13.700 10h.01M17 10h.01M8 14h8',
  ajuda: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM9.500 9.800c.2-1.300 1.200-2.100 2.500-2.100 1.400 0 2.500.9 2.500 2.200 0 1.700-2.500 1.900-2.500 3.600M12 16.500v.01',
  lupaMais: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.300 15.300 20 20M10.500 8v5M8 10.500h5',
  lupaMenos: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.300 15.300 20 20M8 10.500h5',
  ia: 'M12 4l1.800 5.200L19 11l-5.200 1.800L12 18l-1.800-5.200L5 11l5.200-1.800zM18.500 16v4M16.500 18h4',
} as const;
export type NomeDoIconeDoZap = keyof typeof TRACOS;

export function IconeDoZap({ nome, cheio }: { nome: NomeDoIconeDoZap; cheio?: boolean }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill={cheio ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={nome === 'pontos' ? 3.6 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRACOS[nome]} /></svg>;
}

/** os tiques: um enviado, dois entregue (azuis = lida) */
export function Tiques({ tique }: { tique: string }) {
  return (
    <svg className={'zap-tiques' + (tique === 'lida' ? ' lida' : '')} viewBox="0 0 20 12" width="18" height="11" fill="none" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={tique ? 'M1 6.500 4.500 10 12 2M8.500 10 16 2' : 'M4 6.500 7.500 10 15 2'} />
    </svg>
  );
}
