// Ponto do escritório: o que fica guardado. Horas em minutos desde a 00:00 do dia (a madrugada do dia seguinte passa de 1440).

export type TipoDeDia = 'util' | 'sabado' | 'domingo' | 'feriado' | 'folga';

/** Os primeiros `ate` minutos do dia pagam `per1`; o que passar paga `per2`. `ate` nulo = tudo em `per1`. */
export interface FaixaDeExtra { ate: number | null; per1: number; per2: number }

export interface DefinicaoDoPonto {
  id: string;
  nome: string;
  tolEntrada: number[];
  tolSaida: number[];
  tolExtra: number;
  /** Art. 58 da CLT: até 5 minutos por batida e 10 no dia. Vale no lugar das outras tolerâncias. */
  tolClt: boolean;
  /** A tolerância de atraso e saída vale para a soma do dia, e não para cada batida. */
  atrasoDiario: boolean;
  extraDiario: boolean;
  faixas: Record<TipoDeDia, FaixaDeExtra>;
  /** Faixas pela soma do período, no lugar das do dia. */
  mensal: { faixas: { ate: number | null; per: number }[]; separarFeriado: boolean; separarFolga: boolean } | null;
  /** `hora`: quantos minutos valem uma hora noturna (52,5). */
  noturno: { inicio: number; fim: number; hora: number };
  dsr: { sabado: number; domingo: number; feriado: number; folga: number };
  tolDsr: number;
  descontaDsr: boolean;
  /** 'posicao': a 2ª batida é sempre o almoço (como o Expert). 'reconhecer': separa a pausa curta do almoço. */
  pausas: 'posicao' | 'reconhecer';
}

export interface HorarioDoPonto {
  id: string;
  nome: string;
  /** entrada, saída, entrada, saída… (2 a 8) */
  pontos: number[];
  /** Hora em que o dia vira: batida antes dela é do dia anterior. */
  virada: number;
  /** Intervalos que contam como trabalhados (1º, 2º, 3º). */
  intervaloPago: boolean[];
}

/** O dia de uma escala: um horário fixo, uma carga sem horário, ou descanso. */
export type DiaDaEscala =
  | { tipo: 'horario'; horario: string }
  | { tipo: 'carga'; minutos: number }
  | { tipo: 'folga' };

export interface EscalaDoPonto {
  id: string;
  nome: string;
  tipo: 'fixa' | 'flexivel' | 'ciclica' | 'livre';
  /** fixa e flexível: segunda a domingo */
  semana: DiaDaEscala[];
  /** cíclica: a sequência, a partir de `inicio` */
  ciclo: { dias: number; dia: DiaDaEscala }[];
  inicio: string;
  /** cíclica: a folga do ciclo paga DSR */
  pagaDsr: boolean;
  /** livre: o que entra sozinho como descanso, e se conta o adicional noturno */
  livre: { sabado: boolean; domingo: boolean; feriado: boolean; noturno: boolean };
  /** flexível e livre: hora em que o dia vira */
  virada: number;
}

export interface JustificativaDoPonto { id: string; nome: string; sigla: string; conta: 'trabalhada' | 'abonada' }
export interface FeriadoDoPonto { data: string; nome: string }
export interface ItemDoPonto { id: string; nome: string }
export interface PeriodoDoPonto { inicio: string; fim: string }

export interface FuncionarioDoPonto {
  /** O número dele no relógio. */
  id: string;
  nome: string;
  cpf: string;
  ctps: string;
  admissao: string;
  rescisao: string;
  setor: string;
  cargo: string;
  definicao: string;
  escala: string;
  intervalo: 'manual' | 'automatico';
  intervaloFlexivel: boolean;
  folgaNoFeriado: boolean;
  feriadoComoDsr: boolean;
  /** Sai na folha impressa. */
  observacao: string;
  /** Só para o escritório. */
  anotacao: string;
  /** O usuário do nads que bate o ponto pelo nads (quem não usa o relógio, como o meio período). Vazio: só o relógio. */
  usuario?: string;
  ferias: PeriodoDoPonto[];
  afastamentos: (PeriodoDoPonto & { justificativa: string })[];
  trocasDeEscala: (PeriodoDoPonto & { escala: string })[];
  definicoesPorPeriodo: (PeriodoDoPonto & { definicao: string })[];
}

export interface EmpresaDoPonto { nome: string; cnpj: string; endereco: string }

export interface CadastroDoPonto {
  empresa: EmpresaDoPonto;
  definicoes: DefinicaoDoPonto[];
  horarios: HorarioDoPonto[];
  escalas: EscalaDoPonto[];
  justificativas: JustificativaDoPonto[];
  feriados: FeriadoDoPonto[];
  setores: ItemDoPonto[];
  cargos: ItemDoPonto[];
  funcionarios: FuncionarioDoPonto[];
  /** Até que dia o relógio já foi importado. */
  importadoAte: string;
}

/** O que o escritório mudou num dia. A batida do relógio nunca é alterada: fica em `batidas`. */
export interface AjusteDoDia {
  /** As batidas que valem, na ordem (nulo = faltou). */
  marcas?: (number | null)[];
  /** A sigla mostrada no lugar da hora, por posição. */
  siglas?: (string | null)[];
  abonos?: { posicao: number; minutos: number; justificativa: string }[];
  horario?: string;
  carga?: number;
  incluir?: 'feriado' | 'folga';
  /** Posições da hora extra que não contam. */
  semExtra?: number[];
  perExtra?: number;
  dsr?: 'pagar' | 'descontar';
}

/** Um mês: as batidas do relógio e os ajustes. `batidas[funcionario][AAAA-MM-DD]` = minutos do dia. */
export interface MesDoPonto {
  batidas: Record<string, Record<string, number[]>>;
  ajustes: Record<string, Record<string, AjusteDoDia>>;
}

export interface LancamentoDoBanco {
  id: string;
  funcionario: string;
  data: string;
  /** Positivo = a favor do funcionário. */
  minutos: number;
  origem: 'extra' | 'desconto' | 'manual' | 'pagamento';
  posicao: number;
  justificativa: string;
  anotacao: string;
  /** Já pago ou zerado: sai da lista e fica no histórico. */
  liquidado: boolean;
  por: string;
}

export const mesVazio = (): MesDoPonto => ({ batidas: {}, ajustes: {} });
