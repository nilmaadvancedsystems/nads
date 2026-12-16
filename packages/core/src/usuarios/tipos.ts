// Usuários da Nilma: quem é a pessoa (departamento e nível) e o que ela pode fazer (papéis).
// O documento é o MESMO de usuarios/{uid} do Entregas (projeto entregas-2e5e2): os campos que o
// Entregas já usa continuam iguais, e entram só departamento, nivel e ativo. Todos os sistemas do
// Entregas conferem `roles`, então é `roles` que carrega o acesso — ver regras/papeis.ts.

/** Os três departamentos do funil: Fiscal → Departamento Pessoal → Contábil. */
export type Departamento = 'fiscal' | 'dp' | 'contabil';

/** Nível na carreira, do mais alto ao mais baixo. */
export type Nivel = 'dono' | 'diretor' | 'senior' | 'pleno' | 'junior';

/**
 * Papéis que os sistemas do Entregas conferem (temPapel). 'staff' é o piso de quem tem conta;
 * 'dp' é o do Departamento Pessoal (a Tarefas já rotula).
 */
/** 'financeiro': autoriza quem não é Diretor a ver o Financeiro do nads; só o Diretor dá (09/11/2026). 'desenvolvedor': quem pode ligar o modo desenvolvedor (Vitor, 06/11/2026: "apenas para quem tá desenvolvendo"). */
export type Papel = 'staff' | 'admin' | 'contabil' | 'fiscal' | 'dp' | 'office_boy' | 'equipe_geral' | 'desenvolvedor' | 'financeiro';

/** O sexo da pessoa, quando o administrador informa (01/12/2026). */
export type Sexo = 'masculino' | 'feminino';

/** usuarios/{uid} como está gravado (campos do Entregas + os novos, todos opcionais na leitura). */
export interface DocUsuario {
  /** o nome de usuário: é o login de quem entra pelo nome (único na equipe) */
  nome?: string;
  /** o sobrenome (Vitor, 12/11/2026: "pede nome e sobrenome no cadastro"); as contas antigas não têm até alguém completar */
  sobrenome?: string;
  email?: string;
  /** quando a pessoa confirmou o e-mail principal, que é o login dela (ISO; 16/11/2026, a janela do e-mail principal) */
  emailPrincipalEm?: string;
  roles?: string[];
  /** legado: papel único, antes de existir `roles` */
  role?: string;
  criadoEm?: string;
  fotoPerfil?: string;
  /** o aniversário ('aaaa-mm-dd', 'mm-dd' ou 'dd/mm'): a saudação do Início novo (13/11/2026; as datas o Vitor manda depois) */
  aniversario?: string;
  /** os apelidos, que a saudação do Início usa no lugar do nome às vezes (16/11/2026: "Apelidos da equipe por usuário") */
  apelidos?: string[];
  /** o sexo ('masculino' | 'feminino'; sem o campo = não informado), que o administrador marca em Usuários (01/12/2026:
   *  "o um/uma vai do sexo da pessoa"; o "um"/"uma" das mensagens, como a carta do Feliz NADStal). Nunca pelo nome */
  sexo?: string;
  /** o ano em que a pessoa já viu a tela do Feliz NADStal (01/12/2026: "é apenas uma vez! Não repita"): gravado na conta, para
   *  não repetir noutro computador, noutra aba ou depois de limpar o navegador */
  felizNadstalVisto?: number;
  departamento?: string;
  nivel?: string;
  /** false = desativado (o Entregas já lê este campo na Tarefas e nos robôs) */
  ativo?: boolean;
  /** a última vez que o nads (a Tarefas) desta pessoa estava aberto (ISO; o próprio nads grava a cada 3 min) */
  nadsVistoEm?: string;
  /** a empresa e a etapa do Contábil abertas agora (o próprio nads grava; sai ao deixar a etapa) */
  nadsOnde?: Partial<OndeNoNads>;
}

/** Onde a pessoa está trabalhando no Contábil (Vitor, 09/11/2026): a empresa, a etapa, o período e quando foi o último sinal (ISO). */
export interface OndeNoNads { codigo: number | null; empresa: string; etapa: string; competencia: string; em: string }

/** A pessoa já lida e conferida, pronta para as telas. */
export interface Usuario {
  uid: string;
  nome: string;
  /** '' nas contas antigas, até completar */
  sobrenome?: string;
  email: string;
  /** quando confirmou o e-mail principal (ISO), ou null: a janela do e-mail principal pede até confirmar */
  emailPrincipalEm?: string | null;
  departamento: Departamento | null;
  nivel: Nivel | null;
  /** todos os papéis (os do departamento/nível + os dados à mão, como office_boy) */
  papeis: Papel[];
  ativo: boolean;
  fotoPerfil: string | null;
  /** o sexo informado em Usuários (null = não informado) */
  sexo?: Sexo | null;
  /** a última vez que o nads dela estava aberto (ISO), ou null se nunca abriu */
  vistoNoNads?: string | null;
  /** a empresa e a etapa do Contábil em que ela está (null = em nenhuma) */
  ondeNoNads?: OndeNoNads | null;
}
