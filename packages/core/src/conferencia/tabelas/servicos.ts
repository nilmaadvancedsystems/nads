// Serviços prestados e tomados: configuração e categorias fixas do escritório.
// Origem: conferencia.html SV (~L4266) e SERV_CAT (~L4417).
import type { TipoServico } from '../tipos';

export interface ConfigServico {
  campo: 'servPrestados' | 'servTomados';
  rotulo: string;
  rotValor: string;
  /** lançamento padrão quando o participante não está numa categoria */
  lancPadrao: string;
  part: string;
  parts: string;
}

export const SV: Readonly<Record<TipoServico, ConfigServico>> = {
  prestados: { campo: 'servPrestados', rotulo: 'Serviços prestados', rotValor: 'Valor base', lancPadrao: '160', part: 'cliente', parts: 'clientes' },
  tomados: { campo: 'servTomados', rotulo: 'Serviços tomados', rotValor: 'Valor do documento', lancPadrao: '527', part: 'fornecedor', parts: 'fornecedores' },
};

export interface CategoriaServico {
  id: string;
  nome: string;
  /** lançamento fixo da categoria */
  lanc: string;
  /** permanente: ninguém tira nem coloca participante */
  travado?: boolean;
  /** participantes que sempre são desta categoria (comparação normalizada, por trecho) */
  fixos?: string[];
  fixosRot?: string[];
  dica?: string;
  /**
   * o tipo só aparece na empresa que tem (Vitor, 01/12/2026: "como tem muitos, dê a opção do usuário adicionar caso aquela
   * empresa tenha"): pelo "Adicionar tipo", ou sozinho quando já tem conta, fornecedor ou nota lançada com o lançamento dele
   */
  opcional?: boolean;
}

/** Categorias padrão do escritório (iguais em todas as empresas); a conta é de cada empresa. */
export const SERV_CAT: Readonly<Record<TipoServico, readonly CategoriaServico[]>> = {
  tomados: [
    { id: 'geral', nome: 'Serviços tomados gerais', lanc: '527' },
    { id: 'honorario', nome: 'Honorário', lanc: '42', travado: true, fixos: ['NILMA DIAS OLIVEIRA', 'NILMA CONTABILIDADE'], fixosRot: ['NILMA DIAS OLIVEIRA - ME', 'NILMA CONTABILIDADE LTDA'] },
    { id: 'telefone', nome: 'Telefone', lanc: '38', opcional: true },
    { id: 'internet', nome: 'Internet', lanc: '52', opcional: true },
    // Vitor, 01/10/2026: a conta de água (COPASA, lanç. 39) e a de energia (CEMIG, lanç. 40) também vêm como serviço tomado
    { id: 'agua', nome: 'Água', lanc: '39', opcional: true },
    { id: 'energia', nome: 'Energia elétrica', lanc: '40', opcional: true },
    // comissões de representantes (na 292, lançadas com o 527, o mesmo dos serviços gerais; a conta é outra: 80005)
    { id: 'comissoes', nome: 'Comissões', lanc: '527', opcional: true },
    { id: 'viagem', nome: 'Despesas de viagem', lanc: '259', opcional: true },
    { id: 'sistemas', nome: 'Locação de sistemas', lanc: '503', opcional: true },
    // Vitor, 01/12/2026: "coloca outro tipo aí, Royalties de Franquia" (o lançamento, o 527 dos serviços gerais, como as comissões)
    { id: 'royalties', nome: 'Royalties de Franquia', lanc: '527', opcional: true },
  ],
  prestados: [
    { id: 'geral', nome: 'Serviços prestados', lanc: '160' },
  ],
};

export function ehServ(t: string): t is TipoServico {
  return t === 'prestados' || t === 'tomados';
}
