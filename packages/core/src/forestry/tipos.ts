// As compras das empresas Forestry (08/12/2026, o dono: "é pra ser um módulo pra Fernando, usando os dados do backup"; "que ele
// possa alterar e conferir tipo o LCDPR"). Todo mês o grupo manda a planilha do Aegro, com o destino de cada compra; as notas,
// o plano de contas e o histórico vêm do backup do Alterdata (forestryCompras, gravado pelo robô do escritório).

export type TipoDaNota = 'NF' | 'SERV';

/** Uma nota de entrada ou um serviço tomado do Fiscal do Alterdata, como o robô grava. */
export interface NotaDoAlterdata {
  /** empresa */ e: number;
  t: TipoDaNota;
  /** o CNPJ do fornecedor; "PF" na pessoa física */ f: string;
  /** número */ n: string;
  /** série */ s: string;
  /** emissão (AAAA-MM-DD) */ em: string;
  /** entrada (AAAA-MM-DD) */ en: string;
  /** valor */ v: number;
  /** CFOPs, com "+" entre eles */ cf: string;
  /** conta de débito; vazia = ainda não lançada no Contábil */ d: string;
  /** conta de crédito */ c: string;
  /** como o robô casou a nota com o lançamento */ k: string;
}

/** O plano, o histórico e a conta de cada fornecedor, como o robô grava. */
export interface BaseDoAlterdata {
  /** empresa → plano de contas */ planos: Record<string, string>;
  /** plano, código, classificação, descrição, recebeu compra no ano (1) */ contas: [string, string, string, string, number][];
  /** empresa, CNPJ, tipo, conta de débito, quantidade, total, última nota */ historico: [number, string, TipoDaNota, string, number, number, string][];
  /** plano, CNPJ, conta de crédito, quantidade */ fornecedores: [string, string, string, number][];
  /** CNPJ, razão social (só pessoa jurídica) */ nomes: [string, string][];
  /** os históricos padrão, um cadastro só para todas as empresas: (vazio), código com os zeros, descrição */ historicos?: [string, string, string][];
  /** empresa, tipo, conta de débito, código do histórico, quantidade */ usoHistorico?: [number, TipoDaNota, string, string, number][];
  /** empresa, CNPJ, tipo, código do histórico, quantidade */ histFornecedor?: [number, string, TipoDaNota, string, number][];
}

/** Uma linha de compra da planilha do Aegro (a folha, os impostos e os bancos não entram). */
export interface LinhaDoAegro {
  id: string;
  base: 'conta' | 'extrato';
  fornecedor: string;
  /** os CNPJs do fornecedor (o extrato traz; na base das contas, pelo nome) */ cnpjs: string[];
  /** o número da nota sem zeros; vazio = sem número */ nota: string;
  /** o que está escrito na coluna Nota Fiscal */ documento: string;
  /** os números escritos na descrição */ numeros: string[];
  valor: number;
  /** AAAA-MM-DD */ data: string;
  categorias: { nome: string; valor: number }[];
  empresa: string;
  centro: string;
  unidade: string;
  local: string;
  item: string;
  /** as placas de veículo escritas na descrição */ placas?: string[];
}

export type Certeza = 'alta' | 'boa' | 'conferir';

/** O que o Fernando decidiu numa nota. */
export interface DecisaoDaNota {
  /** conta de débito escolhida */ d?: string;
  /** conta de crédito escolhida */ c?: string;
  /** código do histórico padrão escolhido; '' = nenhum */ h?: string;
  /** o texto do histórico digitado */ x?: string;
  /** o documento digitado */ n?: string;
  /** a data digitada (AAAA-MM-DD) */ dt?: string;
  /** conferida por ele */ ok?: boolean;
  /** quando saiu na planilha de importação (ISO) */ saiu?: string;
  por?: string;
  em?: string;
}
