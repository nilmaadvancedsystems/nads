// Tipos do Extrator (extrato bancário × lançamentos contábeis).
// Datas em 'aaaa-mm-dd' (ordenam como texto) e valores em centavos (inteiros, sem erro de soma):
// positivo = entrou no banco, negativo = saiu.

/** De onde veio o lançamento: o extrato do banco ou o razão da conta no sistema contábil. */
export type Lado = 'banco' | 'sistema';

export interface Lancamento {
  /** 'aaaa-mm-dd' */
  data: string;
  /** centavos; + entrada, − saída */
  valor: number;
  historico: string;
  /**
   * Só no razão do Alterdata (a planilha da conciliação): o código da contrapartida (a coluna Contrapartida) e o texto do
   * banco (a coluna Descrição histórico); o `historico` é o nome da conta. Servem de modelo para os lançamentos do que
   * falta no razão (regras/lancamentosParaOSistema.ts, Vitor, 13/10/2026).
   */
  conta?: string;
  complemento?: string;
  /**
   * Só no extrato do BB "Consultas": a Dt. balancete, quando o lançamento vai pela Dt. movimento e as duas são diferentes
   * (desde o leitor 25, no extrato do mês da Dt. balancete, a linha com a Dt. movimento no mês seguinte fica na Dt.
   * balancete, com o `movimento` no lugar deste campo; a do extrato do mês seguinte segue com ele, extrato.ts)
   * (Vitor, 27/10/2026: a "Devolução Juros-Lim Esp" de 30/04 com movimento em 04/05 "é do mês 04" — o extrato de abril já
   * traz ela em 30/04, e a de maio sai como repetida: importacao.ts, tirarSobreposicaoDosExtratos).
   */
  balancete?: string;
  /**
   * O contrário: a Dt. movimento (no mês seguinte), quando o lançamento ficou na Dt. balancete. A conferência usa a data que o
   * razão usou (regras/dataDoRazao.ts; chamado YKMHGN, 23/12/2026, na 174). Desde o leitor 32.
   */
  movimento?: string;
}

/** Um lançamento com endereço: qual arquivo e qual posição dentro dele. */
export interface LancamentoDoArquivo extends Lancamento {
  /** `${idArquivo}:${posição}` */
  id: string;
  idArquivo: string;
  lado: Lado;
}

export type ModoImportacao = 'novas' | 'sobrepor';

/** Um arquivo importado. O arquivo em si (PDF, planilha) nunca é guardado: só os lançamentos lidos. */
export interface ArquivoImportado {
  id: string;
  lado: Lado;
  nome: string;
  /** ISO */
  importadoEm: string;
  /** 'primeira' = não havia nada no período; senão o modo escolhido */
  modo: ModoImportacao | 'primeira';
  lancamentos: Lancamento[];
  /** de qual banco da empresa (id); sem = o primeiro banco dela (arquivos de antes de ter mais de um) */
  banco?: string;
  /** veio do Drive do escritório: o arquivo lá (para o "Visualizar" pedir um link temporário; nada é baixado para guardar) */
  drive?: { id: string; nome: string };
  /** o saldo antes do primeiro lançamento, como o extrato traz (centavos; + credor/positivo na conta) */
  saldoAnterior?: number;
  /** o saldo que o extrato imprime no fim de cada dia (centavos), quando ele traz: os dias negativos do Cheque especial */
  saldosDoDia?: { data: string; saldo: number }[];
  /** o extrato conferido pelo saldo impresso, quando ele tem (PDF com a coluna Saldo ou o SALDO DO DIA) */
  conferenciaPeloSaldo?: ConferenciaPeloSaldo;
  /** a versão do leitor que leu o arquivo (VERSAO_DO_LEITOR); sem = antes de 14/10/2026. O que veio do Drive é relido sozinho quando o leitor muda */
  leitor?: number;
  /**
   * O extrato do Bradesco com o Invest Fácil: 'consolidado' = traz as aplicações e os resgates (o saldo costuma ficar em 1,00);
   * 'simples' = o extrato normal, só com o rendimento. O mês só com o simples fica laranja na Importação (Vitor, 09/12/2026, na
   * 49: o junho veio no normal e as 39 pendências eram o Invest Fácil). Sem o Invest Fácil no extrato, fica sem
   */
  modeloDoBradesco?: 'consolidado' | 'simples';
  /**
   * O extrato mensal do BB, que soma "Conta corrente + Rende Fácil" num saldo só e não lista as aplicações nem os resgates
   * (28/12/2026, na 174: o outubro veio nele, e cada Rende Fácil do razão ficou "não aparece no extrato do banco")
   */
  semRendeFacil?: true;
}

/**
 * A conferência do extrato pelo saldo que o banco imprime (10/11/2026: "a correção de um bug tem de valer para todas as
 * empresas"): o saldo de antes mais cada lançamento tem de dar o saldo da linha e o saldo do dia. Vale para qualquer banco
 * com a coluna Saldo ou a linha SALDO DO DIA, sem regra própria: o que não fecha é leitura a conferir.
 */
export interface ConferenciaPeloSaldo {
  /** quantos saldos impressos foram conferidos */
  conferidos: number;
  /** quantos não fecharam */
  naoFecham: number;
  /** os primeiros que não fecharam (até 5): o dia, o saldo impresso e o que a soma dos lançamentos deu (centavos) */
  exemplos: { data: string; impresso: number; calculado: number }[];
}

/** Um banco que a pessoa adicionou à empresa, valendo da competência "desde" ('aaaa-mm') em diante. */
export interface BancoAdicionado { id: string; nome: string; desde: string; marca?: string; agencia?: string; conta?: string }

export interface RegistroAuditoria {
  /** ISO */
  ts: string;
  acao: string;
  detalhe: string;
  tom: 'ok' | 'bad' | 'neutral';
}

/** Tudo o que o Extrator guarda de uma empresa. */
export interface EmpresaExtrator {
  nome: string;
  arquivos: ArquivoImportado[];
  auditoria: RegistroAuditoria[];
  /** bancos adicionados pela tela (os cadastrados vêm de empresas/bancos.ts) */
  bancos?: BancoAdicionado[];
  /** os pedidos de documentos feitos ao cliente (o histórico do "Pedir extratos"), o mais novo primeiro */
  pedidos?: PedidoRegistrado[];
}

/** Um pedido de documentos ao cliente, como fica no histórico. */
export interface PedidoRegistrado {
  id: string;
  /** ISO */
  em: string;
  /** quem pediu */
  por: string;
  /** 'aaaa-mm' */
  competencias: string[];
  /** o nome de cada documento pedido */
  documentos: string[];
  /** 'dd/mm/aaaa' (vazio = sem prazo) */
  prazo: string;
  email?: { para: string[]; assunto: string; /** os pedidos na fila do robô do Entregas (para ver a situação) */ solicitacoes: string[] };
  /** solicitacao: o pedido na fila do robô quando foi pelo WhatsApp do robô (12/11/2026); sem = abriu o WhatsApp na tela */
  whatsapp?: { telefone: string; texto: string; solicitacao?: string };
}

/** Resultado da leitura de um arquivo (antes de importar). */
export interface ArquivoLido {
  nome: string;
  lancamentos: Lancamento[];
  /** o saldo antes do primeiro lançamento, quando o extrato traz (a linha "SALDO ANTERIOR" do PDF; no OFX, o saldo final menos o movimento) */
  saldoAnterior?: number;
  /** o saldo impresso no fim de cada dia (o PDF com a coluna Saldo ou a linha SALDO DO DIA) */
  saldosDoDia?: { data: string; saldo: number }[];
  /**
   * O extrato diz que não teve movimento ("Nenhuma movimentação encontrada"): os meses do período dele ('aaaa-mm').
   * A importação marca esses meses como sem movimento no banco (Vitor, 13/10/2026).
   */
  semMovimento?: string[];
  /** é a fatura do cartão guardada como extrato: não entra, e a que já entrou sai na releitura (Vitor, 09/11/2026) */
  faturaDeCartao?: boolean;
  /** a pré-verificação viu que é outro documento (aplicação, comprovante, boleto…): não entra, e o que já entrou sai na releitura (Vitor, 10/11/2026) */
  naoEExtrato?: boolean;
  /** de qual banco é o arquivo, pelo nome no cabeçalho (preVerificacao.bancoDoTexto); sem = não deu para dizer */
  bancoNoTexto?: string;
  /** as contas impressas no cabeçalho ('0551042-2'), para avisar quando o extrato é de outra conta (preVerificacao.contasDoTexto) */
  contasNoTexto?: string[];
  /** lido pelo OCR (o PDF escaneado ou a imagem): a tela avisa para conferir (Vitor, 13/10/2026) */
  ocr?: boolean;
  /** o extrato conferido pelo saldo impresso, quando ele tem: o que não fecha é leitura a conferir */
  conferenciaPeloSaldo?: ConferenciaPeloSaldo;
  /**
   * O extrato do Bradesco com o Invest Fácil: 'consolidado' = traz as aplicações e os resgates (o saldo costuma ficar em 1,00);
   * 'simples' = o extrato normal, só com o rendimento. O mês só com o simples fica laranja na Importação (Vitor, 09/12/2026, na
   * 49: o junho veio no normal e as 39 pendências eram o Invest Fácil). Sem o Invest Fácil no extrato, fica sem
   */
  modeloDoBradesco?: 'consolidado' | 'simples';
  /**
   * O extrato mensal do BB, que soma "Conta corrente + Rende Fácil" num saldo só e não lista as aplicações nem os resgates
   * (28/12/2026, na 174: o outubro veio nele, e cada Rende Fácil do razão ficou "não aparece no extrato do banco")
   */
  semRendeFacil?: true;
  /** preenchido quando não deu para aproveitar o arquivo */
  erro: string | null;
}

export type Situacao = 'ok' | 'faltando' | 'diferente' | 'amais' | 'duplicado';
export type TipoDiferenca = 'data' | 'sinal' | 'valor';

/** Uma linha da conferência: um par extrato × sistema, ou um lado sozinho. */
export interface LinhaConferencia {
  situacao: Situacao;
  extrato: LancamentoDoArquivo | null;
  sistema: LancamentoDoArquivo | null;
  /** o que houve, em português */
  motivo: string;
  tipoDiferenca?: TipoDiferenca;
  /** duplicado: em que lado está a cópia a mais */
  ladoDuplicado?: Lado;
  /** data usada para ordenar (a do extrato quando houver) */
  data: string;
}

export interface Conferencia {
  linhas: LinhaConferencia[];
  /** o sistema veio com os sinais trocados (débito como saída) e foi invertido para comparar */
  sistemaInvertido: boolean;
  contagem: Record<Situacao, number>;
}
