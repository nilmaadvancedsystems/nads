// Os meses abertos do LCDPR, igual na etapa do executor e no módulo do menu (03/12/2026): o botão "Meses" marca e desmarca
// cada mês dos últimos 12 (e os atalhos: só o principal, os últimos 3, o ano até o último). A escolha fica guardada na
// chave de quem usa; os lançamentos de cada mês ficam no mês dele (abrirMeses diz à sessão quais estão abertos).
import { formatos, lcdpr } from '@nads/core';
import { useEffect } from 'react';
import { useGuardado } from '../../../../../comum/guardado';
import { useLcdpr } from '../../../dados/repo';
import { abrirMeses } from './useSessaoDoLcdpr';

/** as listas de cada aba de cadastro (as Tabelas de apoio juntam quatro, como na página antiga) */
export const LISTAS_DA_PAGINA: Record<string, readonly lcdpr.ListaDoLcdpr[]> = {
  categorias: ['categorias'],
  regras: ['ncmRules'],
  plano: ['planoContas'],
  tabelas: ['imoveis', 'ieDest', 'tipoDoc', 'tipoLanc'],
};

/**
 * chave: onde a escolha fica guardada; principal: o mês que abre sozinho; daTarefa: os meses que entram nas opções mesmo
 * antes dos 12 (os da Tarefa, no executor).
 */
export function useMesesDoLcdpr(chave: string, codigo: number | null, nome: string, principal: string, daTarefa: readonly string[] = [principal]) {
  const ultimo = [...daTarefa, principal].sort().slice(-1)[0] || principal;
  // os anos do LCDPR que o robô trouxe do backup do Alterdata (03/12/2026: "puxa do backup os lancamentos de anos
  // anteriores"): cada um vira um atalho, e os meses dele podem ficar abertos
  const repo = useLcdpr();
  const anosDoAlterdata = codigo != null ? repo.alterdata(codigo).anos.map(a => a.ano).filter(a => a < ultimo.slice(0, 4)) : [];
  const dosAnos = anosDoAlterdata.flatMap(a => lcdpr.mesesDoAno(a + '-12'));
  const [guardados, setMeses] = useGuardado<string[]>(chave + '|meses', [principal]);
  const permitidos = new Set([...lcdpr.mesesAte(ultimo, 12), ...daTarefa, ...dosAnos]);
  const abertos = (Array.isArray(guardados) ? guardados : []).filter(m => permitidos.has(m));
  // os meses para escolher: os 12 até o último, os da Tarefa e os abertos de antes
  const opcoes = [...new Set([...lcdpr.mesesAte(ultimo, 12), ...daTarefa, ...abertos])].sort().reverse();
  const meses = abertos.length ? [...abertos].sort() : [principal];
  const chaveDosMeses = meses.join(',');
  useEffect(() => { abrirMeses(codigo, chaveDosMeses.split(','), nome); }, [codigo, nome, chaveDosMeses]);
  return {
    /** o botão "Meses": o que está aberto, cada mês para marcar e os atalhos */
    rotulo: meses.length === 1 ? formatos.rot(meses[0]) : meses.length + ' meses: ' + meses.map(formatos.mesCurto).join(', '),
    opcoes: opcoes.map(m => ({ valor: m, rotulo: formatos.rot(m), marcado: meses.includes(m) })),
    alternar: (m: string) => setMeses(lcdpr.alternarMes(meses, m)),
    atalhos: [
      { rotulo: 'Só ' + formatos.rot(principal), meses: [principal] },
      { rotulo: 'Os últimos 3 meses', meses: lcdpr.mesesAte(ultimo, 3).reverse() },
      { rotulo: 'O ano de ' + ultimo.slice(0, 4) + ' até ' + formatos.mesCurto(ultimo), meses: lcdpr.mesesDoAno(ultimo) },
      ...[...anosDoAlterdata].reverse().map(a => ({ rotulo: 'O ano de ' + a + ' (o que foi para o Alterdata)', meses: lcdpr.mesesDoAno(a + '-12') })),
    ],
    abrirSo: (ms: string[]) => setMeses(ms),
  };
}

export type MesesDoLcdpr = ReturnType<typeof useMesesDoLcdpr>;
