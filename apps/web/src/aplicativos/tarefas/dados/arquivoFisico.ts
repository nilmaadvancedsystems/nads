// O arquivo físico do escritório (19/11/2026): as caixas, com os envelopes dentro (core arquivoFisico). Interface + a versão
// de exemplo (na memória, com caixas de empresas de mentira); a do banco é arquivoFisico.firestore.ts.
import { arquivoFisico as af, formatos } from '@nads/core';

export interface CaixasCarregadas {
  carregada: boolean;
  /** a leitura falhou (sem permissão, sem rede): a tela avisa */
  erro: string;
  lista: readonly af.Caixa[];
  /** o banco está sendo lido agora (a primeira vez ou de novo): a tela desliga o botão de ler de novo */
  lendo: boolean;
}

export interface ImpressosCarregados { carregada: boolean; erro: string; lista: readonly af.EnvelopeImpresso[]; lendo: boolean }

/** A mudança numa caixa: recebe a caixa como está no banco e devolve a nova (ou o problema, e nada é gravado). */
export type MudancaNaCaixa = (atual: af.Caixa) => { caixa: af.Caixa; problema: string };

export interface RepoArquivoFisico {
  readonly exemplos: boolean;
  /** só nos exemplos e nos testes: a lista de empresas no lugar da do escritório; no banco não vem */
  readonly empresasDeExemplo?: readonly af.EmpresaDoArquivo[];
  /** as caixas: pedir a primeira vez lê do banco (uma vez; não fica ouvindo) */
  caixas(): CaixasCarregadas;
  /**
   * as caixas já lidas, para quem precisa da resposta e não da tela (as Etiquetas do mês, 23/12/2026): espera a leitura em
   * andamento, devolve o que já carregou ou, se nunca leu ou a última falhou, lê. A falha vem no erro, não como exceção
   */
  carregar(): Promise<CaixasCarregadas>;
  /** lê de novo (o botão de atualizar): as caixas e, se já foram pedidos nesta sessão, os impressos */
  recarregar(): void;
  /** cria a caixa; devolve o problema ('' quando deu certo; uma caixa com o mesmo id já existe, por exemplo) */
  criar(c: af.Caixa): Promise<string>;
  /** muda a caixa a partir do que está no banco agora (dois mexendo juntos não se apagam); devolve o problema ou '' */
  mudar(id: string, mudanca: MudancaNaCaixa): Promise<string>;
  /** apaga a caixa vazia (a criada por engano); devolve o problema ou '' */
  excluir(id: string): Promise<string>;
  /**
   * os envelopes impressos que aguardam arquivamento (19/11/2026: "o responsável imprime, coloca o envelope, e outra pessoa
   * arquiva"): pedir a primeira vez lê do banco só os que ainda não foram arquivados
   */
  impressos(): ImpressosCarregados;
  /** registra as etiquetas impressas (o mesmo envelope impresso de novo só atualiza quem e quando); devolve o problema ou '' */
  registrarImpressos(lista: readonly af.EnvelopeImpresso[]): Promise<string>;
  /** a confirmação: o envelope impresso foi guardado nesta caixa, por quem e quando */
  confirmarArquivamento(id: string, caixa: string, quem: string, agora: string): Promise<string>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

/** A parte comum das duas versões: a lista na memória, os ouvintes e as contas sobre ela. */
export function listaDeCaixas() {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  let estado: CaixasCarregadas = { carregada: false, erro: '', lista: [], lendo: false };
  let impressos: ImpressosCarregados = { carregada: false, erro: '', lista: [], lendo: false };
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  return {
    estado: () => estado,
    impressos: () => impressos,
    /** a leitura começou; avisar = false quando quem pediu foi o próprio desenho da tela (avisar no meio dele é erro no React) */
    comecouALer(avisar: boolean) { estado = { ...estado, lendo: true }; if (avisar) mudou(); },
    comecouALerImpressos(avisar: boolean) { impressos = { ...impressos, lendo: true }; if (avisar) mudou(); },
    definirImpressos(i: ImpressosCarregados) { impressos = i; mudou(); },
    /** põe (ou troca) os impressos na lista; os já arquivados saem dela */
    porImpressos(xs: readonly af.EnvelopeImpresso[]) {
      const ids = new Set(xs.map(x => x.id));
      impressos = { ...impressos, lista: [...impressos.lista.filter(x => !ids.has(x.id)), ...xs.filter(x => !x.arquivadoEm)] };
      mudou();
    },
    achaImpresso: (id: string) => impressos.lista.find(x => x.id === id) || null,
    definir(e: CaixasCarregadas) { estado = e; mudou(); },
    /** põe (ou troca) a caixa na lista */
    por(c: af.Caixa) { estado = { ...estado, lista: [...estado.lista.filter(x => x.id !== c.id), c] }; mudou(); },
    tirar(id: string) { estado = { ...estado, lista: estado.lista.filter(x => x.id !== id) }; mudou(); },
    achar: (id: string) => estado.lista.find(x => x.id === id) || null,
    assinar(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}

/** A caixa vazia pode ser apagada; a com envelope, não (tira os envelopes antes). */
export const problemaParaExcluir = (c: af.Caixa | null) => (!c ? 'A caixa não existe mais.' : c.envelopes.length ? 'A caixa tem envelopes: tire os envelopes antes de excluir.' : af.retiradaAberta(c.retiradas) ? 'A caixa está retirada.' : '');

// ---------------------------------------------------------------------------------------------------------------------
// os exemplos
// ---------------------------------------------------------------------------------------------------------------------
// Empresas de mentira: as quatro de sempre, as de exemplo do Extrator (901 a 903), a de teste (9999) e as das tarefas
// delegadas (14 a 41). O regime diz se a etiqueta é PF ou PJ.
const EMPRESAS_DE_SEMPRE: readonly [number, string, string][] = [
  [565, 'COMÉRCIO EXEMPLO LTDA', 'Presumido'], [292, 'INDÚSTRIA EXEMPLO S/A', 'Real'], [62, 'FAZENDA EXEMPLO', 'Física'], [141, 'TRANSPORTES EXEMPLO LTDA', 'Real'],
  [901, 'EXEMPLO COMERCIO DE ALIMENTOS LTDA', 'Simples'], [902, 'EXEMPLO SERVICOS MEDICOS LTDA', 'Presumido'], [903, 'EXEMPLO EMPRESA NOVA LTDA', 'Simples'], [9999, 'PERSONALY COMPANY', 'Simples'],
  [14, 'ALFA COMERCIO LTDA', 'Simples'], [27, 'BETA SERVICOS LTDA', 'Simples'], [33, 'GAMA TRANSPORTES LTDA', 'Presumido'], [41, 'DELTA AGROPECUARIA LTDA', 'Real'],
];

// O resto, para os exemplos terem o tamanho da sala de verdade: um ramo para cada empresa, sempre com "EXEMPLO" no nome.
const RAMOS = [
  'ACOUGUE', 'ACADEMIA', 'AGROPECUARIA', 'ALFAIATARIA', 'ARMARINHO', 'AUTOPECAS', 'AVIARIO', 'BARBEARIA', 'BAZAR', 'BICICLETARIA',
  'BORRACHARIA', 'BUFFET', 'CAFETERIA', 'CALCADOS', 'CERAMICA', 'CHAVEIRO', 'CHURRASCARIA', 'CLINICA', 'CONFECCOES', 'CONFEITARIA',
  'CONSTRUTORA', 'CURTUME', 'DEPOSITO', 'DISTRIBUIDORA', 'DROGARIA', 'ELETRICA', 'ESCOLA', 'ESTOFARIA', 'FAZENDA', 'FLORICULTURA',
  'FUNILARIA', 'GRAFICA', 'HOTEL', 'IMOBILIARIA', 'INFORMATICA', 'JOALHERIA', 'LANCHONETE', 'LATICINIOS', 'LAVANDERIA', 'LIVRARIA',
  'MADEIREIRA', 'MARCENARIA', 'MERCEARIA', 'METALURGICA', 'MOVEIS', 'OFICINA', 'OTICA', 'PAPELARIA', 'PEIXARIA', 'PIZZARIA',
  'POUSADA', 'RELOJOARIA', 'SERRALHERIA', 'SITIO', 'SORVETERIA', 'TAPECARIA', 'VIDRACARIA', 'VIVEIRO',
];

/** Códigos de dois e três dígitos, de 11 em 11, pulando os de cima (e o 800, que os testes usam como empresa nova). */
function empresasInventadas(): [number, string, string][] {
  const usados = new Set([800, ...EMPRESAS_DE_SEMPRE.map(e => e[0])]);
  let codigo = 4;
  return RAMOS.map((ramo, i) => {
    do { codigo += 11; } while (usados.has(codigo));
    const rural = ramo === 'FAZENDA' || ramo === 'SITIO';
    const nome = ramo + ' EXEMPLO ' + (rural ? 'DOIS' : i % 4 === 3 ? 'ME' : 'LTDA');
    return [codigo, nome, rural ? 'Física' : i % 5 === 2 ? 'Presumido' : i % 9 === 4 ? 'Real' : 'Simples'];
  });
}

const EMPRESAS_DAS_CAIXAS: readonly [number, string, string][] = [...EMPRESAS_DE_SEMPRE, ...empresasInventadas()];

/** A lista de empresas do modo de exemplos, no lugar da do escritório (para nenhum cliente de verdade aparecer ao lado de
 *  "Dados de exemplo"): as das caixas e mais duas sem caixa nenhuma, para cadastrar e buscar. */
export const EMPRESAS_DE_EXEMPLO: af.EmpresaDoArquivo[] = [
  ...EMPRESAS_DAS_CAIXAS, [9001, 'PADARIA EXEMPLO LTDA', 'Simples'] as const, [9002, 'PRODUTOR RURAL EXEMPLO', 'Física'] as const,
].map(([codigo, nome, regime]) => ({ codigo, nome, regime }));

const DEPARTAMENTO_DA_LETRA = { F: 'Fiscal', C: 'Contábil', P: 'Pessoal' } as const;
type Letra = keyof typeof DEPARTAMENTO_DA_LETRA;

/**
 * As caixas escolhidas a dedo, que dão os casos da tela: a prateleira, a fileira, quantos anos atrás, o departamento e as
 * empresas. As do ano passado (Prateleira 2) e as antigas (3, 6 e uma da 5) são só estas.
 */
const ESCOLHIDAS: readonly [number, number, number, Letra, readonly number[]][] = [
  [1, 1, 0, 'F', [565, 292, 62, 141]], [1, 1, 0, 'C', [565]], [1, 1, 0, 'P', [565]],
  [2, 1, 1, 'F', [565, 141, 62]], [2, 2, 1, 'C', [292]], [2, 2, 1, 'P', [27]], [2, 3, 1, 'F', [901, 901, 33]],
  [3, 2, 5, 'F', [565, 292]], [3, 2, 4, 'F', [33]],
  [4, 1, 3, 'F', [565, 292]], [5, 1, 2, 'F', [141]],
  [5, 5, 4, 'F', [902]],
  [6, 1, 4, 'F', [565, 14]], [6, 1, 4, 'C', [565]], [6, 1, 4, 'P', [565]],
];

/** Quantas caixas daquele ano cada fileira tem ao todo (o que passa das escolhidas é preenchido em rodízio): a distribuição
 *  é parecida com a da sala, com uma fileira apertada (a 2 da Prateleira 4). */
const TAMANHOS: readonly [number, number, number, number][] = [
  ...[8, 7, 7, 8, 7, 7].map((n, i): [number, number, number, number] => [1, i + 1, 0, n]),
  ...[9, 19, 9, 9, 10, 9].map((n, i): [number, number, number, number] => [4, i + 1, 3, n]),
  ...[8, 9, 8, 8, 5].map((n, i): [number, number, number, number] => [5, i + 1, 2, n]),
];

/** As caixas fora das prateleiras: o lugar escrito à mão e as sem lugar. */
const FORA_DAS_PRATELEIRAS: readonly [number, Letra, number, string][] = [
  [0, 'C', 902, 'Sala da diretoria'], [1, 'P', 903, 'Armário do DP'], [1, 'C', 14, ''], [2, 'P', 33, ''],
];

const haDias = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** O ano em curso dos exemplos é o do mês passado (em janeiro, o ano que acabou de fechar, inteiro). */
function mesPassado(): { ano: number; mes: number } {
  const [ano, mes] = formatos.diaEmBrasilia(new Date()).split('-').map(Number);
  return mes === 1 ? { ano: ano - 1, mes: 12 } : { ano, mes: mes - 1 };
}

/** Os meses que a caixa tem (primeiro e último); o que falta é o que dá para imprimir e arquivar. */
function mesesDoExemplo(codigo: number, letra: Letra, atras: number, numero: number): [number, number] {
  if (atras === 0) return [1, mesPassado().mes];
  if (atras !== 1) return [1, 12];
  if (codigo === 901) return numero === 1 ? [1, 6] : [7, 10];
  const incompletas = ['565F', '141F', '62F', '292C', '27P'];
  return incompletas.includes(codigo + letra) ? [1, 9] : [1, 12];
}

const OBSERVACOES_DAS_CAIXAS: Record<string, string> = { '565-F-3': 'Contém o livro caixa', '27-P-1': 'Rescisões em pasta à parte', '565-F-5': 'Tampa solta' };

/** Quem arquivou os exemplos: com nome de pessoa, senão a tela diria "Arquivado por exemplo". */
const QUEM_ARQUIVOU = 'Bianca (exemplo)';

function exemplos(): af.Caixa[] {
  const atual = mesPassado();
  const caixas: af.Caixa[] = [];
  const guardar = (atras: number, letra: Letra, codigo: number, local: string) => {
    const [, nome, regime] = EMPRESAS_DAS_CAIXAS.find(e => e[0] === codigo)!;
    const pessoa = regime === 'Física' ? 'PF' : 'PJ';
    const ano = atual.ano - atras;
    const departamento = DEPARTAMENTO_DA_LETRA[letra];
    const numero = af.proximoNumero(caixas, codigo, ano, departamento);
    const arquivadaEm = atras === 0 ? ano + '-' + doisDigitos(atual.mes) + '-19' : ano + '-12-20';
    const agora = arquivadaEm + 'T12:00:00.000Z';
    const base = af.montarCaixa({
      codigo, nome, tipo: pessoa + '-' + letra, departamento, ano, numero, arquivadaEm, local,
      observacoes: OBSERVACOES_DAS_CAIXAS[codigo + '-' + letra + '-' + atras] || '',
    }, QUEM_ARQUIVOU, agora);
    const [de, ate] = mesesDoExemplo(codigo, letra, atras, numero);
    const meses = Array.from({ length: ate - de + 1 }, (_, i) => ano + '-' + doisDigitos(de + i));
    caixas.push(af.adicionarEnvelopes(base, meses, departamento, '', QUEM_ARQUIVOU, agora).caixa);
  };
  const usadas = new Set<string>();
  const naFileira = (prateleira: number, fileira: number) => af.rotuloDoLugar({ prateleira, fileira });
  for (const [prateleira, fileira, atras, letra, codigos] of ESCOLHIDAS) {
    for (const codigo of codigos) { usadas.add(codigo + '-' + letra + '-' + atras); guardar(atras, letra, codigo, naFileira(prateleira, fileira)); }
  }
  for (const [atras, letra, codigo, local] of FORA_DAS_PRATELEIRAS) { usadas.add(codigo + '-' + letra + '-' + atras); guardar(atras, letra, codigo, local); }
  // o rodízio passa por todas as empresas, começando pelas inventadas; a maioria das caixas é do Fiscal
  let vez = EMPRESAS_DE_SEMPRE.length;
  let n = 0;
  for (const [prateleira, fileira, atras, quantas] of TAMANHOS) {
    const local = naFileira(prateleira, fileira);
    let tem = caixas.filter(c => c.local === local && c.ano === atual.ano - atras).length;
    for (; tem < quantas; tem++, n++) {
      const letra: Letra = n % 7 === 3 ? 'C' : n % 11 === 5 ? 'P' : 'F';
      let codigo: number;
      do { codigo = EMPRESAS_DAS_CAIXAS[vez++ % EMPRESAS_DAS_CAIXAS.length][0]; } while (usadas.has(codigo + '-' + letra + '-' + atras));
      usadas.add(codigo + '-' + letra + '-' + atras);
      guardar(atras, letra, codigo, local);
    }
  }
  // as duas que já saíram do escritório ficam com o lugar onde estavam
  for (const codigo of [141, 62]) guardar(5, 'F', codigo, naFileira(6, 2));

  // o que já aconteceu com algumas delas
  const mudar = (codigo: number, letra: Letra, atras: number, mudanca: (c: af.Caixa) => af.Caixa) => {
    const id = af.idDaCaixa({ codigo, ano: atual.ano - atras, departamento: DEPARTAMENTO_DA_LETRA[letra], numero: 1 });
    const i = caixas.findIndex(c => c.id === id);
    caixas[i] = mudanca(caixas[i]);
  };
  // `mes`: a posição do envelope na caixa (null, a caixa inteira)
  const alvo = (c: af.Caixa, mes: number | null): af.Alvo => ({ envelope: mes == null ? null : c.envelopes[mes].id });
  const levar = (mes: number | null, quem: string, motivo: string, dias: number) => (c: af.Caixa) => af.retirar(c, alvo(c, mes), quem, motivo, haDias(dias)).caixa;
  const jaVoltou = (mes: number | null, quem: string, motivo: string, saiu: number, voltou: number) => (c: af.Caixa) =>
    af.devolver(levar(mes, quem, motivo, saiu)(c), alvo(c, mes), QUEM_ARQUIVOU, haDias(voltou)).caixa;

  // três coisas retiradas: dois envelopes com a mesma pessoa, em fileiras diferentes, e uma caixa inteira atrasada
  mudar(565, 'F', 0, levar(0, 'Clara (exemplo)', 'Tirar cópia', 2));
  mudar(565, 'C', 4, levar(2, 'Clara (exemplo)', 'Conferir notas', 4));
  mudar(902, 'F', 4, levar(null, 'Vitor (exemplo)', 'Fiscalização', 9));

  mudar(141, 'F', 2, jaVoltou(null, 'Marina (exemplo)', 'Auditoria', 80, 71));
  mudar(14, 'F', 4, jaVoltou(null, 'Felipe (exemplo)', 'Fiscalização', 200, 186));
  mudar(292, 'F', 3, jaVoltou(5, 'Vitor (exemplo)', 'Segunda via de guia', 45, 43));

  // um ano antigo que já foi entregue ao cliente, e um descartado (de antes da entrega existir)
  mudar(141, 'F', 5, c => af.devolverAoCliente(c, QUEM_ARQUIVOU, 'Sócio da transportadora (exemplo)', formatos.diaEmBrasilia(haDias(60)), haDias(60)).caixa);
  mudar(62, 'F', 5, c => ({ ...c, descartadaEm: formatos.diaEmBrasilia(haDias(25)), descartadaPor: QUEM_ARQUIVOU, atualizadaEm: haDias(25) }));

  // observações nos envelopes (o avulso de notas é um segundo envelope do mesmo mês)
  const notas = atual.ano + '-' + doisDigitos(Math.min(3, atual.mes));
  mudar(565, 'F', 0, c => af.adicionarEnvelopes(c, [notas], 'Fiscal', 'Notas de entrada', QUEM_ARQUIVOU, c.atualizadaEm).caixa);
  mudar(141, 'F', 2, c => af.mudarEnvelope(c, c.envelopes[2].id, { observacao: 'Faltam duas notas' }, QUEM_ARQUIVOU, c.atualizadaEm));
  mudar(292, 'C', 1, c => af.mudarEnvelope(c, c.envelopes[0].id, { observacao: 'Extratos grampeados à parte' }, QUEM_ARQUIVOU, c.atualizadaEm));
  return caixas;
}

/** Os envelopes impressos esperando quem arquive: meses que as caixas do ano passado ainda não têm. */
function impressosDeExemplo(caixas: readonly af.Caixa[]): af.EnvelopeImpresso[] {
  const ano = mesPassado().ano - 1;
  const lote = (dias: number, envelopes: readonly [number, Letra, number][]) => af.novosImpressos(envelopes.map(([codigo, letra, mes]) => ({
    ref: { codigo, departamento: DEPARTAMENTO_DA_LETRA[letra], competencia: ano + '-' + doisDigitos(mes) },
    nome: EMPRESAS_DAS_CAIXAS.find(e => e[0] === codigo)![1],
  })), caixas, 'Clara (exemplo)', haDias(dias));
  return [
    ...lote(8, [[9999, 'F', 12], [27, 'P', 10]]),
    ...lote(3, [[292, 'C', 10], [901, 'F', 11]]),
    ...lote(1, [[565, 'F', 10], [141, 'F', 10]]),
  ];
}

/** `iniciais` (os testes): o repositório nasce com essas caixas, impressos e empresas, no lugar dos exemplos; o que não vier
 *  fica vazio. */
export function criarArquivoFisicoMemoria(quem: () => string, iniciais?: { caixas?: readonly af.Caixa[]; impressos?: readonly af.EnvelopeImpresso[]; empresas?: readonly af.EmpresaDoArquivo[] }): RepoArquivoFisico {
  const l = listaDeCaixas();
  const garantir = () => { if (!l.estado().carregada) l.definir({ carregada: true, erro: '', lista: iniciais ? [...(iniciais.caixas || [])] : exemplos(), lendo: false }); };
  // quem grava também carrega antes: senão a primeira leitura passaria por cima do que foi gravado
  const garantirImpressos = () => {
    garantir();
    if (l.impressos().carregada) return;
    // como no banco, só os que ainda não foram arquivados
    const lista = iniciais ? (iniciais.impressos || []).filter(x => !x.arquivadoEm) : impressosDeExemplo(l.estado().lista);
    l.definirImpressos({ carregada: true, erro: '', lendo: false, lista });
  };
  return {
    exemplos: true,
    empresasDeExemplo: iniciais ? iniciais.empresas || [] : EMPRESAS_DE_EXEMPLO,
    caixas() { garantir(); return l.estado(); },
    async carregar() { garantir(); return l.estado(); },
    recarregar() { /* nos exemplos, nada muda por fora */ },
    async criar(c) {
      garantir();
      if (l.achar(c.id)) return 'Essa caixa já existe.';
      l.por({ ...c, atualizadaPor: c.atualizadaPor || quem() });
      return '';
    },
    async mudar(id, mudanca) {
      garantir();
      const atual = l.achar(id);
      if (!atual) return 'A caixa não existe mais.';
      const r = mudanca(atual);
      if (r.problema) return r.problema;
      l.por(r.caixa);
      return '';
    },
    async excluir(id) {
      garantir();
      const p = problemaParaExcluir(l.achar(id));
      if (p) return p;
      l.tirar(id);
      return '';
    },
    impressos() { garantirImpressos(); return l.impressos(); },
    async registrarImpressos(lista) { garantirImpressos(); l.porImpressos(lista); return ''; },
    async confirmarArquivamento(id, caixa, quem, agora) {
      garantirImpressos();
      const x = l.achaImpresso(id);
      if (x) l.porImpressos([af.arquivarImpresso(x, caixa, quem, agora)]);
      return '';
    },
    assinar: l.assinar,
    versao: l.versao,
  };
}
