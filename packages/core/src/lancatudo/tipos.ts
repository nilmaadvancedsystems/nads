// Tipos do Lançatudo (17/11/2026: "desenvolver um Mister dentro do nads"): cada linha do extrato que o Extrator já leu
// vira um lançamento contábil pronto para importar no Alterdata — a conta do banco de um lado e a contrapartida do outro.
// A contrapartida vem, nesta ordem: o que a pessoa escolheu na linha, uma regra da empresa, a conta que o nads aprendeu
// para aquele favorecido, ou a sugestão pelo razão já importado (só sugestão: a pessoa confirma).
// Datas em 'aaaa-mm-dd' e valores em centavos (+ entrou no banco, − saiu), como no Extrator.

/** Em que sentido a regra vale: o que entrou no banco, o que saiu, ou os dois. */
import type { ComprovanteDoLancatudo } from './regras/comprovantes';

export type SentidoDaRegra = 'entrada' | 'saida' | 'ambos';

/**
 * Como a regra procura no histórico do banco: 'historico' = o texto da expressão ("TARIFA COBRANCA", com * para
 * qualquer coisa no meio); 'favorecido' = o nome ou o CPF/CNPJ de quem pagou ou recebeu (o histórico tem de ter todas
 * as palavras do nome, em qualquer ordem, ou os dígitos do documento).
 */
export type TipoDaRegra = 'historico' | 'favorecido';

export interface RegraDoLancatudo {
  id: string;
  /** o nome que aparece na lista ("Tarifas do Sicoob"); sem = a expressão */
  descricao?: string;
  tipo: TipoDaRegra;
  expressao: string;
  sentido: SentidoDaRegra;
  /** o código reduzido da contrapartida no plano */
  conta: string;
  /** só nesta conta bancária (o id do Cadastro); sem = em todas */
  banco?: string;
  /** o texto do histórico do lançamento (vazio = só o do extrato) */
  historico?: string;
  /** junta o histórico do extrato depois do texto (sem texto, vai sempre o do extrato) */
  comHistoricoDoExtrato: boolean;
  /** o código do histórico no Alterdata (só dígitos) */
  codHistorico?: string;
  /** ISO */
  criadaEm: string;
  /** quem criou (fica mesmo depois de alterada) */
  por: string;
  /** a última alteração (ISO e quem) */
  alteradaEm?: string;
  alteradaPor?: string;
}

/** A conta que o nads aprendeu para um favorecido (quando a pessoa escolheu a conta numa linha). */
export interface ContaLembrada {
  conta: string; /** o texto de onde saiu a chave, para mostrar */ exemplo: string; em: string; por: string;
  /** a pessoa pediu para não oferecer a regra deste favorecido (18/12/2026, o "Não oferecer de novo"); cai ao trocar a conta */
  semRegra?: boolean;
}

/** O que é da empresa e vale em todo mês: as regras e o que foi aprendido. */
export interface ConfigDoLancatudo {
  regras: RegraDoLancatudo[];
  /** chave do favorecido com o sentido ('e:' entrada / 's:' saída) → a conta */
  lembradas: Record<string, ContaLembrada>;
  /**
   * o código contábil de cada conta bancária (o id do Cadastro → o código), escolhido no próprio Lançatudo (18/11/2026: "tem
   * que ter como configurar por aqui as contas"); vale quando o Cadastro não tem
   */
  contasDosBancos?: Record<string, string>;
  /**
   * PC-2 (17/12/2026): o código de cada conta bancária no plano do SCI (o Extratudo dentro do minimum). Fica à parte do
   * Cadastro e do contasDosBancos, que são do Alterdata: antes, trocar o código no minimum gravava o do SCI no Cadastro
   */
  contasDosBancosSci?: Record<string, string>;
  /**
   * os ajustes da conciliação (17/12/2026, como o Questor): a folga, em %, para a nota casar com um pagamento maior (os juros);
   * sem, 5%
   */
  folgaDaNota?: number;
  /**
   * o resumo da última limpeza das regras (18/12/2026), para a dica com o Desfazer; as regras guardadas ficam no documento
   * à parte (limpezas), lido só ao desfazer: o config, ouvido por toda tela aberta, não cresce
   */
  ultimaLimpeza?: ResumoDaLimpeza;
}

/** Por que as regras saíram (18/12/2026): as repetidas, o juntar, as de número que não se repete ou a lixeira de uma regra. */
export type TipoDaLimpeza = 'repetidas' | 'juntar' | 'nao-se-repete' | 'manual';

/** Uma limpeza das regras (18/12/2026): as regras inteiras, como estavam, para o Desfazer (até 30 dias, a última primeiro). */
export interface LimpezaDasRegras {
  id: string;
  /** ISO */
  em: string;
  por: string;
  tipo: TipoDaLimpeza;
  /** a frase do que foi feito ("apagou 12 repetidas") */
  texto: string;
  apagadas: RegraDoLancatudo[];
  /** as que trocaram de conta no juntar: antes e depois */
  alteradas?: { antes: RegraDoLancatudo; depois: RegraDoLancatudo }[];
}

/** O resumo da limpeza que fica no config (sem as regras). */
export interface ResumoDaLimpeza { id: string; em: string; por: string; texto: string; quantas: number }

/**
 * As partidas além do principal (16/12/2026, o "Associar conta contábil" do Mister Contador): um pagamento com juros, multa,
 * desconto ou tarifa vira mais de um lançamento. A conta da linha fica com o principal; o principal é o que sobra do valor
 * do banco depois destas partidas.
 */
export type TipoDaPartida = 'juros' | 'multa' | 'desconto' | 'tarifa';
export interface PartidaDaLinha { tipo: TipoDaPartida; conta: string; /** centavos, sempre positivo */ valor: number }
/** O que a pessoa decidiu numa linha (vale mais que regra e aprendizado). */
export interface DecisaoDaLinha {
  /** a contrapartida escolhida; '' = tirou a conta (a linha volta a ficar sem conta, mesmo com regra) */
  conta?: string;
  /** o histórico final, quando a pessoa editou */
  historico?: string;
  /** o código do histórico padrão no Alterdata, quando a pessoa escolheu na linha ('' = sem código, mesmo com regra) */
  codHistorico?: string;
  /** o número do documento (vai na coluna Nota do arquivo do Alterdata) */
  documento?: string;
  /** a linha fica fora da exportação (já lançada de outro jeito) */
  ignorar?: boolean;
  /** juros, multa, desconto e tarifa da linha (sem = só o principal) */
  partidas?: PartidaDaLinha[];
  em: string;
  por: string;
}

/** Uma exportação feita (o registro de quem exportou o quê). */
export interface ExportacaoFeita {
  em: string;
  por: string;
  banco: string;
  /** quantos lançamentos foram */
  quantidade: number;
  /**
   * 'arquivo' = baixou o .xls; 'alterdata' = pediu ao robô para importar; 'conferencia' = a Simples Conferência; 'sci' = baixou a
   * planilha do SCI; 'lancamentos' = mandou aos Lançamentos do SCI (os dois últimos de 17/12/2026, para o registro dizer para onde foi)
   */
  destino: 'arquivo' | 'alterdata' | 'conferencia' | 'sci' | 'lancamentos';
  /**
   * as chaves das linhas que saíram (17/12/2026): exportar de novo o mês depois de conciliar mais uma linha mandava o mês
   * inteiro e o Alterdata ficava em dobro; com elas, a próxima leva só as novas. Sem (exportação antiga) = não dá para saber.
   */
  chaves?: string[];
}

/** O mês da empresa: as decisões de cada banco (pela chave da linha) e as exportações. */
export interface MesDoLancatudo {
  competencia: string;
  decisoes: Record<string, Record<string, DecisaoDaLinha>>;
  exportacoes: ExportacaoFeita[];
  /** os comprovantes lidos de cada conta bancária no mês (18/11/2026) */
  comprovantes?: Record<string, ComprovanteDoLancatudo[]>;
  /** as notas fiscais associadas às linhas do extrato (17/12/2026): por conta bancária e pela chave da linha */
  notas?: Record<string, Record<string, NotaAssociada>>;
  /** o saldo entre os meses que a pessoa disse estar certo (18/12/2026, o "Está certo"), por conta bancária */
  saldosCertos?: Record<string, SaldoCertoDoMes>;
  /**
   * os comprovantes que a pessoa levou daqui para outro mês ou banco (18/12/2026), por conta bancária de onde saíram: inteiros,
   * para o devolver recriar, e para a importação do Drive não trazer de novo
   */
  levados?: Record<string, LevadoDoMes[]>;
}

/** Um lugar de conferência: o mês ('aaaa-mm') e a conta bancária (o id do banco na empresa). 18/12/2026. */
export interface Lugar { competencia: string; banco: string }

/**
 * O comprovante levado para outro mês ou banco (18/12/2026), guardado inteiro no lugar de onde saiu. jaEstava: lá já havia o
 * mesmo arquivo, então nada foi posto lá (o devolver só o recria aqui).
 */
export type LevadoDoMes = ComprovanteDoLancatudo & { para: Lugar; jaEstava: boolean; levadoEm: string; levadoPor: string };

/** A diferença do saldo entre os extratos que a pessoa marcou como certa (18/12/2026): só ela cala o aviso. */
export interface SaldoCertoDoMes {
  /** centavos: a diferença que estava na tela */
  diferenca: number;
  /** 'aaaa-mm-dd': o primeiro dia do extrato que não continuava */
  comeco: string;
  em: string; por: string;
}

/**
 * A nota fiscal associada a uma linha do extrato (17/12/2026, como o Mister): a parcela que esse pagamento quita. Vem do SIEG
 * (a chave de acesso) ou do XML que a pessoa subiu; sem as duplicatas no resumo do SIEG, a parcela é a nota inteira (1/1).
 */
export interface NotaAssociada {
  /** a chave de acesso (44 posições) ou, sem ela, o número com o CNPJ (na NFS-e, desde 30/12/2026, também o modelo, a emissão e o total) */
  chave: string;
  numero: string;
  modelo: string;
  /** quem emitiu ou recebeu, do outro lado */
  empresa: string;
  cnpj: string;
  /** 'Venda' (saída), 'Compra' (entrada) ou 'Serviço tomado'/'Serviço prestado' */
  tipo: string;
  /** a parcela: o número e quantas são */
  parcela: number; parcelas: number;
  /** centavos: o valor da parcela */
  valor: number;
  /** 'aaaa-mm-dd' */
  vencimento: string;
  /** as retenções da NFS-e (ISS, IR, INSS, PIS, COFINS, CSLL), em centavos */
  retencoes?: { imposto: string; valor: number }[];
  em: string; por: string;
}

/** De onde veio a contrapartida da linha. */
/**
 * 'lancada' = a conta que já está no razão do mês (18/11/2026: "ele tem que ler a razão para auxiliar a achar as contas… procurar
 * valores em dias iguais e verificar a conta do cliente"): o mesmo valor no mesmo dia, com a contrapartida que o Alterdata tem.
 */
export type OrigemDaConta = 'pessoa' | 'regra' | 'lembrada' | 'razao' | 'lancada';

/**
 * A situação da linha: 'conciliada' = tem contrapartida certa (pela pessoa, por regra ou aprendida); 'sugerida' = só a
 * sugestão pelo razão (a pessoa confirma); 'pendente' = sem conta; 'ignorada' = fora da exportação; 'no-razao' = já
 * está no razão importado do mês (já foi lançada no Alterdata).
 */
export type SituacaoDaLinha = 'conciliada' | 'sugerida' | 'pendente' | 'ignorada' | 'no-razao';

/** Uma linha do Registro: o lançamento do extrato com a contrapartida. */
export interface LinhaDoRegistro {
  /** a chave estável da linha (sobrevive à releitura do extrato): dia, valor, histórico e a ocorrência */
  chave: string;
  data: string;
  /** centavos; + entrou, − saiu */
  valor: number;
  historicoDoBanco: string;
  /** o histórico que vai no lançamento */
  historico: string;
  codHistorico: string;
  /** o documento (vazio = sem) */
  documento: string;
  contaDoBanco: string;
  /** a contrapartida; null = sem conta */
  conta: string | null;
  nomeDaConta: string;
  origem: OrigemDaConta | null;
  /** a pessoa mexeu na conta desta linha (escolheu ou tirou): dá para voltar ao automático */
  contaEscolhida?: boolean;
  /**
   * a linha "No razão" que também está tirada da exportação (18/12/2026): a barra antiga gravava o tirar nelas; sem este
   * sinal ninguém conseguia voltar, e ela viraria "Fora" quando saísse do razão
   */
  tiradaNoRazao?: true;
  /** a regra que deu a conta */
  regra?: string;
  /** a chave da conta aprendida que deu a conta (só na origem 'lembrada'): conta as vezes para virar regra (18/12/2026) */
  lembrada?: string;
  situacao: SituacaoDaLinha;
  /** o que está errado na conta (não existe no plano, é sintética) ou nas partidas */
  problema?: string;
  /** juros, multa, desconto e tarifa (a conta da linha fica com o principal) */
  partidas?: PartidaDaLinha[];
  /** o comprovante que casou com a linha (18/11/2026: "com os comprovantes tem como saber o cliente") */
  comprovante?: Pick<ComprovanteDoLancatudo, 'id' | 'nome' | 'driveId' | 'favorecido' | 'documento' | 'tipo'>;
  /**
   * os comprovantes da linha paga em lote (17/12/2026: a folha, o pagamento a fornecedores; 2 ou mais). A linha continua UM
   * lançamento (o banco debitou um valor só): eles são a prova. Sem `comprovante` nessa linha: as regras e o que o nads aprende
   * olham só o histórico do banco (o CPF de um funcionário não vira a regra da folha inteira)
   */
  lote?: Pick<ComprovanteDoLancatudo, 'id' | 'nome' | 'driveId' | 'pagina' | 'favorecido' | 'documento' | 'tipo' | 'valor'>[];
  /** o texto de onde sai a chave do que o nads aprende (o CPF/CNPJ do comprovante na frente); sem = o historicoDoBanco */
  textoParaAprender?: string;
  /**
   * o lançamento do razão do mês com que a linha casou (19/11/2026: "quando estiver no razão, quero ver o lançamento do razão
   * em que levou a conciliação"): o dia, o valor (positivo), a contrapartida e o histórico como o Alterdata tem
   */
  doRazao?: { data: string; valor: number; conta: string; historico: string };
}

/** Os números do mês do banco. */
export interface TotaisDoRegistro {
  linhas: number;
  conciliadas: number;
  sugeridas: number;
  pendentes: number;
  ignoradas: number;
  noRazao: number;
  /** centavos */
  entradas: number;
  saidas: number;
}
