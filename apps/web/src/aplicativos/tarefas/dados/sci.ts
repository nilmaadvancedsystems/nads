// O balancete e o razão do SCI lidos do banco Firebird direto pelo robô do servidor (02/12/2026, Vitor: "ler o SCI direto do
// banco"; começa só no modo desenvolvedor, para testar com uma empresa de verdade antes de liberar — como o Lançatudo). Na
// página SCI da empresa aberta (só no modo dev), a pessoa pede um mês; o pedido vai para `pedidosSci` ({tipo:'mensal'}) e o
// robô do NILMA-SERVER lê o Firebird do SCI (só SELECT), resolve a empresa pelo CNPJ (TEMPRESAS → BDCODEMP) e monta o
// balancete (derivado dos lançamentos) e o razão do mês. O resultado volta em pedaços em pedidosSci/{id}/partes/{balancete|
// razao}-{nnn} ({dados}: JSON em texto) e a tela mostra as duas tabelas. O razão NÃO traz BDCOMPL (texto livre, pode ter nome
// de pessoa física — LGPD). Interface + a versão de exemplo; a do banco é sci.firestore.ts.

export type RelatorioDoSci = 'balancete' | 'razao';

/** Uma conta no balancete (derivado dos lançamentos; saldo = Σdébitos − Σcréditos). */
export interface ContaDoBalancete {
  /** o código reduzido da conta (BDCODTPLA) */
  reduzida: number;
  /** o classificador mascarado (BDCTALON, ex 01.1.1.01.001) */
  classificador: string;
  descricao: string;
  /** 0 = sintética, 1 = analítica (BDTIPCTA) */
  tipo: number;
  nivel: number;
  /** BDINVERTESINAL (0/1) — o efeito na exibição ainda está sendo conferido contra o balancete oficial */
  inverteSinal: number;
  saldoAnterior: number;
  debito: number;
  credito: number;
  saldoAtual: number;
}

/** Um dos lados de um lançamento (a conta de débito ou a de crédito). */
export interface LadoDoLancamento { reduzida: number; classificador: string; descricao: string }

/** Um lançamento do mês (SEM o complemento BDCOMPL, que pode ter nome de pessoa física). */
export interface LancamentoDoRazao {
  chave: string;
  data: string;
  debito: LadoDoLancamento | null;
  credito: LadoDoLancamento | null;
  valor: number;
  lote: string;
  documento: string;
  /** o código do histórico (BDCODHIST); o texto do histórico fica para uma próxima iteração */
  historico: number;
}

export interface ArquivoDoSci {
  status: 'pronto' | 'erro';
  /** quantos pedaços em partes/{relatorio}-{nnn} */
  partes: number;
  erro: string;
  /** quantas contas (balancete) */
  contas?: number;
  /** quantos lançamentos (razão) */
  lancamentos?: number;
}

export interface AndamentoDoSci { pct: number; etapa: string; em: string }

export interface PedidoDoSci {
  id: string;
  /** o código da empresa no nads (não é o BDCODEMP do SCI) */
  codigo: number;
  empresa: string;
  cnpj: string;
  competencia: string;
  status: string;
  erro: string;
  passos: { n: number; nome: string; quando: string }[];
  arquivos: Partial<Record<RelatorioDoSci, ArquivoDoSci>>;
  andamento: AndamentoDoSci | null;
  /** preenchidos pelo robô quando acha a empresa no SCI */
  bdcodemp: number;
  empresaSci: string;
  plano: number;
  criadoEm: string;
  criadoPor: string;
  fimEm: string;
}

/** O leitor do SCI em cada máquina do robô: o Firebird e o banco presentes. */
export interface RoboDoSci { carregado: boolean; maquinas: readonly { onde: string; firebird: string; banco: string; em: string }[] }

export interface RepoSci {
  exemplos: boolean;
  /** os pedidos da empresa (o mais novo primeiro) */
  pedidos(codigo: number): { carregados: boolean; lista: readonly PedidoDoSci[] };
  /** o leitor do SCI em cada máquina do robô (robo/sciBanco) */
  robo(): RoboDoSci;
  pedir(dados: { codigo: number; empresa: string; cnpj: string; competencia: string }): Promise<void>;
  cancelar(id: string): Promise<void>;
  /** o balancete montado dos pedaços */
  balancete(p: PedidoDoSci): Promise<readonly ContaDoBalancete[] | null>;
  /** o razão montado dos pedaços */
  razao(p: PedidoDoSci): Promise<readonly LancamentoDoRazao[] | null>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

/** O pedido do mês que ainda está andando (na fila ou com o robô): não se pede de novo. */
export const pedidoDoSciAndando = (lista: readonly PedidoDoSci[], competencia: string) =>
  lista.find(p => p.competencia === competencia && (p.status === 'pendente' || p.status === 'trabalhando')) || null;

/** Nos exemplos: um pedido anda sozinho (na fila → com o robô → pronto) em poucos segundos. */
export function criarSciMemoria(): RepoSci {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const agora = () => new Date().toISOString();
  const contasEx: ContaDoBalancete[] = [
    { reduzida: 101, classificador: '01.1.1.01.001', descricao: 'CAIXA', tipo: 1, nivel: 5, inverteSinal: 0, saldoAnterior: 1000, debito: 500, credito: 200, saldoAtual: 1300 },
    { reduzida: 201, classificador: '02.1.1.01.001', descricao: 'FORNECEDORES', tipo: 1, nivel: 5, inverteSinal: 1, saldoAnterior: -800, debito: 200, credito: 500, saldoAtual: -1100 },
  ];
  const lancEx: LancamentoDoRazao[] = [
    { chave: 'M66001', data: '2026-09-05', debito: { reduzida: 101, classificador: '01.1.1.01.001', descricao: 'CAIXA' }, credito: { reduzida: 201, classificador: '02.1.1.01.001', descricao: 'FORNECEDORES' }, valor: 300, lote: 'M66ABC', documento: 'NF123', historico: 5 },
  ];
  const todos: PedidoDoSci[] = [{
    id: 'ex-1', codigo: 0, empresa: '', cnpj: '', competencia: '2026-09', status: 'pronto', erro: '',
    passos: [{ n: 1, nome: 'pronto', quando: agora() }], andamento: { pct: 100, etapa: 'pronto', em: agora() },
    arquivos: { balancete: { status: 'pronto', partes: 1, contas: 2, erro: '' }, razao: { status: 'pronto', partes: 1, lancamentos: 1, erro: '' } },
    bdcodemp: 66, empresaSci: 'EMPRESA EXEMPLO LTDA', plano: 90113, criadoEm: agora(), criadoPor: 'exemplo', fimEm: agora(),
  }];
  return {
    exemplos: true,
    pedidos: codigo => ({ carregados: true, lista: todos.filter(p => p.codigo === codigo || p.id === 'ex-1').map(p => (p.id === 'ex-1' ? { ...p, codigo } : p)).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)) }),
    robo: () => ({ carregado: true, maquinas: [{ onde: 'servidor', firebird: 'ok', banco: 'ok', em: agora() }] }),
    async pedir({ codigo, empresa, cnpj, competencia }) {
      if (pedidoDoSciAndando(todos.filter(p => p.codigo === codigo), competencia)) return;
      const id = 'ex-' + codigo + '-' + Date.now();
      todos.push({ id, codigo, empresa, cnpj, competencia, status: 'pendente', erro: '', passos: [], arquivos: {}, andamento: null, bdcodemp: 0, empresaSci: '', plano: 0, criadoEm: agora(), criadoPor: 'exemplo', fimEm: '' });
      mudou();
      const por = (m: Partial<PedidoDoSci>) => { const i = todos.findIndex(p => p.id === id); if (i >= 0 && todos[i].status !== 'cancelado') { todos[i] = { ...todos[i], ...m }; mudou(); } };
      const roteiro = ['encontrando a empresa no SCI', 'lendo o balancete do SCI', 'lendo o razão do SCI', 'subindo para o nads'];
      setTimeout(() => por({ status: 'trabalhando', andamento: { pct: 5, etapa: 'começando', em: agora() } }), 600);
      roteiro.forEach((nome, i) => setTimeout(() => por({ andamento: { pct: Math.round((i + 1) / roteiro.length * 90), etapa: nome, em: agora() } }), 1200 + i * 900));
      setTimeout(() => por({ status: 'pronto', fimEm: agora(), bdcodemp: 66, empresaSci: empresa || 'EMPRESA EXEMPLO LTDA', plano: 90113, andamento: { pct: 100, etapa: 'pronto', em: agora() }, arquivos: { balancete: { status: 'pronto', partes: 1, contas: contasEx.length, erro: '' }, razao: { status: 'pronto', partes: 1, lancamentos: lancEx.length, erro: '' } } }), 1200 + roteiro.length * 900 + 600);
    },
    async cancelar(id) { const i = todos.findIndex(p => p.id === id); if (i >= 0) { todos[i] = { ...todos[i], status: 'cancelado', fimEm: agora() }; mudou(); } },
    async balancete(p) { return p.arquivos.balancete?.status === 'pronto' ? contasEx : null; },
    async razao(p) { return p.arquivos.razao?.status === 'pronto' ? lancEx : null; },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
