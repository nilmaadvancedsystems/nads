// As Anotações (21/12/2026, o rascunho estilo Notion): as páginas de cada pessoa. Interface + a versão de exemplo (na
// memória); a do banco é anotacoes.firestore.ts (usuarios/{uid}/rascunhos/{id}: só a dona lê e grava, como as Anotações do
// Entregas). Se um dia forem compartilhadas com o escritório, muda só a coleção aqui e na regra; a tela não sabe de quem é.
import { anotacoes as an } from '@nads/core';

export interface ListaDeRascunhos {
  carregadas: boolean;
  lista: an.PaginaDeRascunho[];
  erro: string;
}

export interface RepoAnotacoes {
  exemplos: boolean;
  /** as páginas da pessoa, a mexida por último primeiro */
  paginas(): ListaDeRascunhos;
  /** grava a página inteira (cria se não existir) */
  salvar(p: an.PaginaDeRascunho): Promise<void>;
  apagar(id: string): Promise<void>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

export function criarAnotacoesMemoria(): RepoAnotacoes {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const haHoras = (h: number) => new Date(Date.now() - h * 60 * 60 * 1000).toISOString();
  const b = an.novoBloco;
  const feita = (texto: string): an.Bloco => ({ ...b('tarefa', texto), feito: true });
  let lista: an.PaginaDeRascunho[] = [
    { id: 'r1', icone: 'calendar', titulo: 'Fechamento de dezembro', criadoEm: haHoras(30), atualizadoEm: haHoras(1), blocos: [
      b('texto', 'O que falta antes do recesso.'),
      b('titulo2', 'Fiscal'),
      feita('PGDAS-D das empresas do Simples'),
      b('tarefa', 'Conferir a DCTFWeb da 615'),
      b('tarefa', 'Mandar as guias de ICMS da FITO'),
      b('titulo2', 'Contábil'),
      b('lista', 'Extrato do Sicoob de novembro (FITO)'),
      b('lista', 'Balancete da 40 para o banco'),
      { ...b('lista', 'Pedir o extrato de dezembro junto'), nivel: 1 },
      { ...b('alternar', 'Contatos do banco da 40'), aberto: false },
      { ...b('texto', 'Gerente: Marcos, ramal 214'), nivel: 1 },
      { ...b('texto', 'Pede o balancete assinado e o DRE'), nivel: 1 },
      { ...b('destaque', 'O sistema da Receita fica fora do ar no dia 31 à noite.'), cor: 'fundo-amarelo' },
      b('divisor'),
      b('citacao', 'Recesso de 24/12 a 01/01; plantão no dia 29.'),
    ] },
    { id: 'r2', titulo: '', criadoEm: haHoras(50), atualizadoEm: haHoras(48), blocos: [
      b('texto', 'Ligar para a contadora anterior da 572 sobre o saldo de abertura'),
      b('numerada', 'Pedir o balanço de 2025'),
      b('numerada', 'Pedir o razão do caixa'),
    ] },
  ];
  return {
    exemplos: true,
    paginas: () => ({ carregadas: true, lista: an.ordenarPaginas(lista), erro: '' }),
    async salvar(p) { lista = lista.some(x => x.id === p.id) ? lista.map(x => (x.id === p.id ? p : x)) : [...lista, p]; mudou(); },
    async apagar(id) { lista = lista.filter(x => x.id !== id); mudou(); },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
