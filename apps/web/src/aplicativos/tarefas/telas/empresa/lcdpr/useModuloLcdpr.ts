// ViewModel do módulo LCDPR (03/12/2026: "deixa apenas para gustavo.s um modulo do lcdpr", depois que a 62 saiu do
// Contábil): as telas da etapa LCDPR fora da rotina. A página vem da barra lateral; a empresa é a que faz o LCDPR (com
// mais de uma, escolhe no topo); os meses abrem no mês corrente, e o "Meses" marca outros, como na etapa.
import { empresas, lcdpr } from '@nads/core';
import { useGuardado } from '../../../../../comum/guardado';
import { PAGINAS_DO_LCDPR } from '../../../casca/navegacao';
import { useMesesDoLcdpr } from './useMesesDoLcdpr';

const nomeDa = (codigo: number) => empresas.EMPRESAS.find(e => e.codigo === codigo)?.nome || 'Empresa ' + codigo;

function mesDeHoje(): string {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

export function useModuloLcdpr(paginaDaRota: string) {
  const [guardada, setEmpresa] = useGuardado<number>('lcdpr-modulo|empresa', lcdpr.EMPRESAS_COM_LCDPR[0]);
  const codigo = lcdpr.EMPRESAS_COM_LCDPR.includes(guardada) ? guardada : lcdpr.EMPRESAS_COM_LCDPR[0];
  const nome = nomeDa(codigo);
  const meses = useMesesDoLcdpr('lcdpr-modulo|' + codigo, codigo, nome, mesDeHoje());
  const pagina = PAGINAS_DO_LCDPR.find(p => p.id === paginaDaRota) || PAGINAS_DO_LCDPR[0];
  return {
    pagina: pagina.id,
    titulo: pagina.titulo || 'LCDPR',
    meses,
    empresa: codigo + ' · ' + nome,
    /** as outras empresas com LCDPR (vazio com uma só) */
    outras: lcdpr.EMPRESAS_COM_LCDPR.length > 1 ? lcdpr.EMPRESAS_COM_LCDPR.map(c => ({ codigo: c, rotulo: c + ' · ' + nomeDa(c), marcado: c === codigo })) : [],
    escolherEmpresa: (c: number) => setEmpresa(c),
  };
}
