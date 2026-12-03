// As empresas que fazem o LCDPR (16/10/2026: "coloque o lcdpr como parte da empresa 62 de carlos lucas apenas"; na rotina,
// o mesmo dia: "ele só precisa do lcdpr"). Mora no core porque decide a rotina do Contábil delas (tarefas/rotinas/rotinaDo:
// rotinaDaEmpresa) e o aplicativo lê daqui.
import { chaveDoNome } from '../usuarios/regras/login';

export const EMPRESAS_COM_LCDPR: readonly number[] = [62];

/** A empresa faz o LCDPR? (código do ERP) */
export const temLcdpr = (codigo: number | null | undefined): boolean => codigo != null && EMPRESAS_COM_LCDPR.includes(codigo);

/**
 * Quem vê o módulo LCDPR no menu (03/12/2026: "deixa apenas para gustavo.s um modulo do lcdpr", depois que a 62 saiu do
 * Contábil): o LCDPR fora da rotina, com a empresa e os meses na barra. Mais alguém: é só pôr o nome do login aqui.
 */
export const QUEM_VE_O_MODULO_LCDPR: readonly string[] = ['Gustavo.S'];

/** A pessoa (o nome do login, sem ligar para maiúsculas e acentos) vê o módulo LCDPR? */
export const veOModuloLcdpr = (nome: string | null | undefined): boolean =>
  !!nome && QUEM_VE_O_MODULO_LCDPR.some(n => chaveDoNome(n) === chaveDoNome(nome));
