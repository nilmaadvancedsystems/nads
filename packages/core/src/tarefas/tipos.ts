// Tarefas por etapas: para cada empresa e competência, o operador faz as etapas da rotina do
// departamento, uma de cada vez, numa tela só. O sistema confere sozinho o que dá para conferir
// (check automático) e, quando a pessoa para, guarda o motivo (a objeção). Tudo vira evento com
// hora e pessoa, para ver produtividade e onde as coisas travam.
import type { ObrigacaoDp } from '../empresas/dp';
import type { Departamento } from '../usuarios/tipos';

/** Como o "Próximo" confere a etapa. */
export type Verificacao =
  /** o Extrator tem extrato do banco com lançamentos na competência */
  | 'extratos'
  /** o Extrator tem extrato e razão do sistema na competência (dá para conferir) */
  | 'extrato-e-sistema'
  /** a pessoa confirma que fez */
  | 'manual';

/**
 * A tela própria da etapa, dentro da Tarefa (Vitor, 06/10/2026: as ferramentas que abriam em iframe viram telas do nads).
 * A tela diz o que falta para seguir; periodo: trabalha todos os meses do período de uma vez.
 */
export type TelaDaEtapa =
  // as ferramentas que eram aplicativos à parte (Vitor, 06/11/2026: 'deixa apenas nas etapas'): a Importação (a do Contábil e
  // a do Fiscal), a Conferência fiscal, o Creditor, o Cartões e as Vendas no cartão
  | 'importacao' | 'importacao-fiscal' | 'conferencia-fiscal' | 'creditor' | 'cartoes' | 'vendas-cartao'
  | 'bancos' | 'cheque-especial' | 'clientes' | 'adiantamento-fornecedores' | 'bens' | 'fornecedores' | 'adiantamento-clientes' | 'emprestimos' | 'salarios' | 'pro-labore' | 'honorarios' | 'simples' | 'resultado' | 'conciliacao-caixa' | 'adiantamento-salarial'
  // o LCDPR, a rotina inteira das empresas com ele (16/10/2026: a 62 "só precisa do lcdpr")
  | 'lcdpr';
export interface TelaPropria { id: TelaDaEtapa; periodo?: boolean }

/** O que a tela oferece para resolver uma objeção. */
export type Solucao =
  | { tipo: 'contato'; rotulo: string }
  | { tipo: 'drive'; rotulo: string }
  | { tipo: 'orientacao'; rotulo: string; texto: string }
  /** a etapa não se aplica a esta empresa/competência: conta como feita ("dispensada") */
  | { tipo: 'nao-se-aplica'; rotulo: string };

/** Um motivo comum para a etapa não andar. */
/** soMotivo: não vira botão na etapa; só aparece como motivo no Interromper (alimenta a análise do que trava) */
export interface Objecao { id: string; texto: string; solucao: Solucao; soMotivo?: boolean }

export interface Etapa {
  id: string;
  nome: string;
  /** uma linha: o que fazer */
  descricao: string;
  /** a tela própria da etapa na Tarefa */
  tela?: TelaPropria;
  verificacao: Verificacao;
  objecoes: Objecao[];
  /** o grupo da etapa na barra lateral (Preparação, Ativo, Passivo, Resultado, Fechamento) */
  secao?: string;
  /** o que conferir, item por item (aparece na etapa sem ferramenta, no lugar do "Feito no sistema") */
  conferir?: string[];
  /** o checklist da folha montado pelo balancete importado (Contabilização da Folha): o avançar só com tudo marcado */
  checklistDaFolha?: boolean;
  /** as tarefas da etapa, em ordem (a rotina do Fiscal): marca uma a uma; o avançar só com tudo marcado */
  checklist?: ItemDoChecklist[];
  /** a etapa confere o razão de uma conta: a pessoa importa o XLS da conciliação do Alterdata (conta: "caixa") */
  razao?: { conta: string };
  /** o painel do SIEG na etapa (Fiscal, 06/10/2026): as notas do mês (contagem) ou a sequência das saídas */
  sieg?: 'contagem' | 'saidas';
  /**
   * a etapa só entra na rotina do mês quando outra a adiciona (o Creditor, quando o razão do caixa tem liquidação de
   * cobrança); sem isso, não aparece e conta como concluída
   */
  soQuandoAdicionada?: boolean;
  /** só para estes regimes (o da lista de empresas: 'Simples', 'Presumido', 'Real'…); fora deles, "não se aplica" */
  regimes?: string[];
  /** só nestes meses da competência (1–12): a apuração trimestral (IRPJ/CSLL) entra em março, junho, setembro e dezembro */
  meses?: number[];
  /**
   * a obrigação do DP que a etapa faz (empresas/dp.ts): só entra para quem tem essa obrigação na planilha do DP;
   * 'envio' entra para quem tem ao menos uma; 'reinf', para quem tem a REINF autorizada
   */
  obrigacaoDp?: ObrigacaoDp | 'envio' | 'reinf';
  /** a conferência do INSS (razão do INSS a recolher × o PDF das guias pagas) dentro da etapa */
  conferenciaDoInss?: boolean;
}

/** Uma tarefa do checklist da etapa: o texto e, se tiver, os subitens, um link e um aviso. */
export interface ItemDoChecklist {
  id: string;
  texto: string;
  /** o que conferir dentro dela (aparece embaixo, menor) */
  sub?: string[];
  link?: { rotulo: string; url: string };
  /** um cuidado (aparece em destaque embaixo) */
  aviso?: string;
  /** o painel da tarefa (a "checklist disfarçada" do Fiscal, 06/10/2026): a tabelinha e o gráfico do que ela confere */
  painel?: PainelDaTarefa;
  /** os relatórios do Alterdata que a tarefa usa e que dá para importar dali (vão para a Conferência, a do Contábil) */
  importar?: RelatorioImportavel[];
}

/** Os relatórios de notas que a Conferência importa. */
export type RelatorioImportavel = 'entradas' | 'saidas' | 'tomados' | 'prestados';

/**
 * O que o painel de uma tarefa mostra: a contagem do SIEG, a sequência das saídas, as notas por CFOP e por dia, o
 * faturamento × SIEG, as retenções, a receita e a composição da base.
 */
export type PainelDaTarefa = 'sieg' | 'recebimento' | 'sequencia' | 'saidas' | 'faturamento' | 'entradas' | 'entradas-sieg'
  | 'iss-retido' | 'inss-retido' | 'irrf-retido' | 'interestaduais' | 'receitas' | 'base' | 'icms' | 'prestados' | 'irpj'
  | 'servicos' | 'folha-total' | 'relatorio-inicio' | 'relatorio-fim'
  // a segregação (monofásico e ST), a prévia do DAS e o aviso de limite (13/10/2026)
  | 'pgdas'
  // o Presumido e o Real (13/10/2026): o PIS/COFINS e os créditos do Real
  | 'piscofins' | 'creditos'
  // subir a guia do mês (o PDF do DAS ou do DAE)
  | 'guia-das' | 'guia-dae'
  // os XMLs de saída soltos direto na Conferência de saídas (15/10/2026)
  | 'xml-saidas';

export interface Rotina {
  departamento: Departamento;
  etapas: Etapa[];
  /** sair da etapa não pede o "Por que interromper?" (o X só sai; 12/11/2026, o LCDPR: "LCDPR não precisa disso") */
  semInterromper?: boolean;
}

export type SituacaoEtapa = 'pendente' | 'feita' | 'dispensada' | 'interrompida';

export interface EstadoEtapa {
  situacao: SituacaoEtapa;
  /** quem mexeu por último */
  por: string;
  /** ISO */
  em: string;
  /** interrompida/dispensada: a objeção escolhida */
  objecao?: string;
  observacao?: string;
  /** quem avisar no celular (07/10/2026: a REINF que o Fiscal transmitiu avisa o responsável do DP); o robô grava avisadoEm */
  avisar?: string;
  avisadoEm?: string;
}

/** A competência de uma empresa num departamento: o estado de cada etapa. */
export interface Execucao {
  empresa: string;
  codigo: number | null;
  /** 'aaaa-mm' */
  competencia: string;
  departamento: Departamento;
  etapas: Record<string, EstadoEtapa>;
  /** os bancos (id) que não tiveram movimento na competência ("Não teve movimento" na linha do banco) */
  semMovimento?: string[];
  /**
   * Vários meses: o período prometido que este mês faz parte ('aaaa-mm..aaaa-mm'). Enquanto estiver aqui,
   * abrir a empresa neste mês leva ao período; só sai quando todos os meses dele estiverem concluídos.
   */
  periodo?: string;
  /** as etapas "só quando adicionada" que entraram neste mês (o Creditor, pelo razão do caixa) */
  adicionadas?: string[];
  /**
   * as etapas que o balancete tirou do mês (Vitor, 15/10/2026: "observe o balancete se há adiantamento a fornecedores
   * antes de criar a tarefa"): o Adiantamento a fornecedores sem saldo no dinâmico importado em Clientes
   */
  retiradas?: string[];
  /** os valores que as etapas informam (07/10/2026: o DP informa o total da folha; o Fiscal lê ao lado do faturamento) */
  valores?: Record<string, number>;
  /**
   * a que instante se refere cada valor (ISO; informarValor): a hora de quem digitou, ou a do envio do lote de onde veio.
   * Abrir um lote antigo não troca o valor que veio depois (30/10/2026)
   */
  valoresEm?: Record<string, string>;
  /**
   * quando cada etapa foi desfeita pela última vez (ISO; voltarPara): o desfazer apaga o estado da etapa, e o que marca
   * sozinho (o envio do DP marca a Entrega) precisa saber que alguém a desfez depois (30/10/2026)
   */
  reabertas?: Record<string, string>;
  /**
   * a última vez que a rotina, já concluída, foi reaberta (11/11/2026: "quando eu termino uma empresa, quero ter a opção de
   * voltar nela"): quem, quando (ISO) e por qual etapa. O histórico inteiro fica nos eventos (tipo 'reaberta').
   */
  rotinaReaberta?: ReaberturaDaRotina;
  /**
   * as cobranças da REINF do mês (só na execução do DP; Vitor, 14/12/2026: "o cara do dp quer cobrar"), por id: quem cobrou e
   * o responsável fiscal cobrado, pelo login (reinf/cobrancaDaReinf.ts)
   */
  cobrancasReinf?: Record<string, import('./reinf/cobrancaDaReinf').CobrancaDaReinf>;
}

/** Quem reabriu a rotina concluída, quando (ISO) e em qual etapa. */
export interface ReaberturaDaRotina {
  por: string;
  em: string;
  etapa: string;
}

export type TipoEvento = 'inicio' | 'feita' | 'dispensada' | 'interrompida' | 'verificacao-falhou' | 'sem-movimento' | 'com-movimento' | 'reaberta'
  | 'periodo' | 'periodo-encerrado' | 'adicionada' | 'retirada' | 'valor' | 'cobranca';

/** O que aconteceu, quando e com quem (para produtividade e análise das objeções). */
export interface Evento {
  tipo: TipoEvento;
  etapa: string;
  por: string;
  /** ISO */
  em: string;
  objecao?: string;
  observacao?: string;
}
