// O Balancete e o Razão do Alterdata lidos do backup do banco (02/12/2026; SÓ no modo desenvolvedor, para testar antes de
// liberar). O "Balancete Dinâmico" do Alterdata é a soma do razão já gravado (wcont.mv<empresa>), sem recalcular nada: foi
// reproduzido na 292. A tela recebe as duas listas PRONTAS e só desenha; o contrato de exibição é o mesmo da página do SCI.
// A tela (o módulo Alterdata) lê o que o robô guardar no banco, por empresa e competência (o formato mais abaixo); enquanto
// ele não grava, dá para abrir o .json gerado nesta máquina (scripts/alterdata-balancete.mjs, só leitura no Postgres do
// backup restaurado). O razão NÃO traz o texto do histórico nem complemento: pode ter nome de pessoa (LGPD).
//
// Sinais (os do Alterdata): débito NEGATIVO, crédito POSITIVO, saldo atual = anterior + débito + crédito (devedor negativo).
// No lançamento, o valor é sempre positivo: o lado (débito ou crédito) dá o sinal.

export interface ContaDoBalancete {
  reduzida: number;
  classificador: string;
  descricao: string;
  /** 0 = sintética, 1 = analítica */
  tipo: number;
  nivel: number;
  /** 1 = o saldo aparece com o sinal trocado */
  inverteSinal: number;
  saldoAnterior: number;
  debito: number;
  credito: number;
  saldoAtual: number;
}

export interface LadoDoLancamento { reduzida: number; classificador: string; descricao: string }

export interface LancamentoDoRazao {
  chave: string;
  /** AAAA-MM-DD */
  data: string;
  debito: LadoDoLancamento | null;
  credito: LadoDoLancamento | null;
  valor: number;
  lote: string;
  documento: string;
  historico: number;
}

export interface DadosDoBalancete {
  codigo: number;
  empresa: string;
  /** AAAA-MM (um mês) ou AAAA (o ano inteiro) */
  competencia: string;
  geradoEm: string;
  /** de onde saiu (o nome do backup, ou "exemplo") */
  origem: string;
  contas: readonly ContaDoBalancete[];
  lancamentos: readonly LancamentoDoRazao[];
}

export const FORMATO_DO_BALANCETE = 'nads-balancete-alterdata';

const centavos = (n: number) => Math.round(n * 100) / 100;

/** O saldo como se mostra: o da conta que inverte sai com o sinal trocado. */
export const saldoNaTela = (c: Pick<ContaDoBalancete, 'inverteSinal'>, v: number) => (c.inverteSinal && v ? -v : v);

export const temValor = (c: ContaDoBalancete) => !!(c.saldoAnterior || c.debito || c.credito || c.saldoAtual);

/** Os totais do período, só das analíticas (a sintética já é a soma delas). Na partida dobrada, a diferença é zero. */
export function totaisDoBalancete(contas: readonly ContaDoBalancete[]) {
  let debito = 0, credito = 0;
  for (const c of contas) if (c.tipo === 1) { debito += c.debito; credito += c.credito; }
  return { debito: centavos(debito), credito: centavos(credito), diferenca: centavos(debito + credito) };
}

export function filtrarContas(contas: readonly ContaDoBalancete[], { todas, busca }: { todas: boolean; busca: string }) {
  const q = semAcento(busca.trim());
  return contas.filter(c => (todas || temValor(c)) && (!q || semAcento(c.classificador + ' ' + c.reduzida + ' ' + c.descricao).includes(q)));
}
const semAcento = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export interface LinhaDoRazao { l: LancamentoDoRazao; ehDebito: boolean; contrapartida: LadoDoLancamento | null; saldo: number }

/** O que identifica a conta na tela: há contas diferentes com a mesma classificação (o plano padrão tem milhares). */
export const chaveDaConta = (c: { classificador: string; reduzida: number }) => c.classificador + '#' + c.reduzida;

/** O razão de uma conta analítica, na ordem das datas, com o saldo acumulado a partir do saldo anterior dela. */
export function razaoDaConta(conta: ContaDoBalancete, lancamentos: readonly LancamentoDoRazao[]): LinhaDoRazao[] {
  let saldo = conta.saldoAnterior;
  const linhas: LinhaDoRazao[] = [];
  const emOrdem = lancamentos
    .filter(l => l.debito?.reduzida === conta.reduzida || l.credito?.reduzida === conta.reduzida)
    .sort((a, b) => a.data.localeCompare(b.data) || a.chave.localeCompare(b.chave));
  for (const l of emOrdem) {
    const ehDebito = l.debito?.reduzida === conta.reduzida;
    saldo = centavos(saldo + (ehDebito ? -l.valor : l.valor));
    linhas.push({ l, ehDebito, contrapartida: ehDebito ? l.credito : l.debito, saldo });
  }
  return linhas;
}

/** Os dados que valem para o mês escolhido: os daquele mês; sem eles, os do ano inteiro. */
export function dadosDaCompetencia(lista: readonly DadosDoBalancete[], competencia: string): DadosDoBalancete | null {
  return lista.find(d => d.competencia === competencia) || lista.find(d => d.competencia === competencia.slice(0, 4)) || null;
}

const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const texto = (v: unknown) => (v == null ? '' : String(v));
function numero(v: unknown, onde: string): number {
  const n = Number(v);
  if (v == null || v === '' || !Number.isFinite(n)) throw new Error('O arquivo tem um número inválido em ' + onde + '.');
  return n;
}

function lado(v: unknown): LadoDoLancamento | null {
  if (!objeto(v)) return null;
  return { reduzida: numero(v.reduzida, 'um lançamento'), classificador: texto(v.classificador), descricao: texto(v.descricao) };
}

/** Lê o .json gerado pelo scripts/alterdata-balancete.mjs. Só entram os campos do contrato (o resto fica de fora). */
export function lerArquivoDoBalancete(conteudo: string): DadosDoBalancete {
  let j: unknown;
  try { j = JSON.parse(conteudo.replace(/^\uFEFF/, '')); } catch { throw new Error('O arquivo não é um .json válido.'); }
  if (!objeto(j) || j.formato !== FORMATO_DO_BALANCETE || !Array.isArray(j.contas) || !Array.isArray(j.lancamentos)) {
    throw new Error('Esse arquivo não é um balancete do Alterdata gerado para o nads.');
  }
  const competencia = texto(j.competencia);
  if (!/^\d{4}(-(0[1-9]|1[0-2]))?$/.test(competencia)) throw new Error('O arquivo está sem a competência.');
  return {
    codigo: numero(j.codigo, 'código da empresa'), empresa: texto(j.empresa), competencia, geradoEm: texto(j.geradoEm), origem: texto(j.origem),
    contas: j.contas.map((v: unknown) => {
      if (!objeto(v)) throw new Error('O arquivo tem uma conta inválida.');
      const onde = 'conta ' + texto(v.classificador);
      return {
        reduzida: numero(v.reduzida, onde), classificador: texto(v.classificador), descricao: texto(v.descricao).trim(),
        tipo: v.tipo === 0 ? 0 : 1, nivel: numero(v.nivel, onde), inverteSinal: v.inverteSinal ? 1 : 0,
        saldoAnterior: numero(v.saldoAnterior, onde), debito: numero(v.debito, onde), credito: numero(v.credito, onde), saldoAtual: numero(v.saldoAtual, onde),
      };
    }),
    lancamentos: j.lancamentos.map((v: unknown) => {
      if (!objeto(v)) throw new Error('O arquivo tem um lançamento inválido.');
      return {
        chave: texto(v.chave), data: texto(v.data).slice(0, 10), debito: lado(v.debito), credito: lado(v.credito),
        valor: Math.abs(numero(v.valor, 'um lançamento')), lote: texto(v.lote), documento: texto(v.documento), historico: Number(v.historico) || 0,
      };
    }),
  };
}

/** O que o robô guarda no banco para a tela ler (balancetesAlterdata/{codigo}-{competencia} e os pedaços em
 *  .../partes/{nnn}): o documento diz quantos pedaços são; cada pedaço é {n (de 0 em diante), geradoEm, dados: base64 do
 *  UTF-8 do MESMO .json que o scripts/alterdata-balancete.mjs gera}. O robô grava os pedaços e, por último, o documento. */
export const COLECAO_DOS_BALANCETES = 'balancetesAlterdata';
export const idDoBalancete = (codigo: number, competencia: string) => codigo + '-' + competencia;

/** Junta os pedaços de uma geração (os de outra, que sobraram ou ainda estão subindo, ficam de fora) e lê o .json. */
export function balanceteDosPedacos(
  cabeca: { codigo: number; competencia: string; geradoEm: string; partes: number },
  pedacos: readonly { n: number; geradoEm: string; dados: string }[],
): DadosDoBalancete {
  const meus = pedacos.filter(p => p.geradoEm === cabeca.geradoEm && p.n >= 0 && p.n < cabeca.partes).sort((a, b) => a.n - b.n);
  if (!cabeca.partes || meus.length !== cabeca.partes || meus.some((p, i) => p.n !== i)) {
    throw new Error('faltam pedaços do balancete (' + meus.length + ' de ' + cabeca.partes + '); o robô pode estar gravando');
  }
  const bin = atob(meus.map(p => p.dados).join('').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const dados = lerArquivoDoBalancete(new TextDecoder().decode(bytes));
  if (dados.codigo !== cabeca.codigo || dados.competencia !== cabeca.competencia) throw new Error('o balancete guardado é de outra empresa ou competência');
  return dados;
}

/** Um balancete como está no banco: carregando, pronto (dados), sem nada (dados null) ou com erro. */
export interface BalanceteGuardado { carregado: boolean; dados: DadosDoBalancete | null; erro: string }

/** O balancete de exemplo (inventado), para ver a tela rodando local sem arquivo nenhum. */
export function balanceteDeExemplo(codigo: number): DadosDoBalancete {
  const conta = (reduzida: number, classificador: string, descricao: string, tipo: number, saldoAnterior: number, debito: number, credito: number): ContaDoBalancete => ({
    reduzida, classificador, descricao, tipo, nivel: classificador.split('.').length, inverteSinal: 0,
    saldoAnterior, debito, credito, saldoAtual: centavos(saldoAnterior + debito + credito),
  });
  const caixa = { reduzida: 10101, classificador: '1.1.1.01.001', descricao: 'Caixa Geral' };
  const banco = { reduzida: 10503, classificador: '1.1.1.02.001', descricao: 'Banco Exemplo' };
  const fornecedores = { reduzida: 40001, classificador: '2.1.1.01.001', descricao: 'Fornecedores Diversos' };
  const lanc = (chave: string, data: string, debito: LadoDoLancamento, credito: LadoDoLancamento, valor: number, documento: string): LancamentoDoRazao =>
    ({ chave, data, debito, credito, valor, lote: '00001', documento, historico: 0 });
  return {
    codigo, empresa: 'Empresa de exemplo', competencia: '2026-09', geradoEm: '2026-10-02T06:00:00.000Z', origem: 'exemplo',
    contas: [
      conta(1, '1', 'ATIVO', 0, -1500, -800, 650),
      conta(10, '1.1', 'CIRCULANTE', 0, -1500, -800, 650),
      conta(100, '1.1.1', 'DISPONIVEL', 0, -1500, -800, 650),
      conta(101, '1.1.1.01', 'CAIXA', 0, -1000, -500, 300),
      conta(caixa.reduzida, caixa.classificador, caixa.descricao, 1, -1000, -500, 300),
      conta(105, '1.1.1.02', 'BANCOS CONTA MOVIMENTO', 0, -500, -300, 350),
      conta(banco.reduzida, banco.classificador, banco.descricao, 1, -500, -300, 350),
      conta(2, '2', 'PASSIVO', 0, 1500, -350, 500),
      conta(20, '2.1', 'CIRCULANTE', 0, 1500, -350, 500),
      conta(200, '2.1.1', 'OBRIGACOES', 0, 1500, -350, 500),
      conta(400, '2.1.1.01', 'FORNECEDORES', 0, 1500, -350, 500),
      conta(fornecedores.reduzida, fornecedores.classificador, fornecedores.descricao, 1, 1500, -350, 500),
      conta(40002, '2.1.1.01.002', 'Fornecedor sem movimento', 1, 0, 0, 0),
    ],
    lancamentos: [
      lanc('ex1', '2026-09-03', caixa, fornecedores, 500, 'NF 101'),
      lanc('ex2', '2026-09-10', banco, caixa, 300, 'DEP 7'),
      lanc('ex3', '2026-09-20', fornecedores, banco, 350, 'NF 101'),
    ],
  };
}
