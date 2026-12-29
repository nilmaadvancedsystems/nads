// Os ocultos (29/12/2026, o dono: "vamos dividir entre UI publicada e ocultos"): o que saiu da tela, mas fica guardado e pode voltar.
// Tirar um nome desta lista traz a parte de volta. Quem escolhe é a página de revisão (/cliente/revisao, só nos exemplos).
export interface Oculto { id: string; tela: string; nome: string; /** do menu ou do alto: aparece em todas as telas */ menu?: boolean }

export const OCULTOS: readonly Oculto[] = [
  { id: 'inicio.dp', tela: 'inicio', nome: 'Equipe' },
  { id: 'inicio.chamados', tela: 'inicio', nome: 'Solicitações' },
  { id: 'inicio.documentos', tela: 'inicio', nome: 'Documentos' },
  { id: 'inicio.acao-documento', tela: 'inicio', nome: 'Pedir documento' },
  { id: 'documentos.pastas', tela: 'documentos', nome: 'Pastas' },
  { id: 'topo.busca', tela: 'inicio', nome: 'Buscar', menu: true },
];

/** a revisão pede a tela com alguns ocultos à mostra (?mostrar=id,id); no site de verdade isso não existe */
const mostrar = (id: string) => import.meta.env.VITE_FONTE !== 'banco' && (new URLSearchParams(globalThis.location?.search ?? '').get('mostrar') ?? '').split(',').includes(id);

export const oculto = (id: string): boolean => OCULTOS.some(o => o.id === id) && !mostrar(id);
