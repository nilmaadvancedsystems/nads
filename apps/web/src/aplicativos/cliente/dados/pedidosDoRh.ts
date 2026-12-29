// As solicitações do RH como a empresa acompanha (29/12/2026: "solicitou a admissao e ferias, deixa uma aba para ver essas
// solicitacoes, se foi atendida ou vista pelo dp"): de quem é, o que foi pedido e em que ponto está. Só a lógica.
import type { areaCliente as ac } from '@nads/core';

export const ETAPAS_DO_PEDIDO = ['Enviada', 'Vista pelo DP', 'Atendida'] as const;
export interface PedidoDoRh {
  id: string; quem: string; oQue: string; pedidoEm: string;
  /** a última etapa cumprida: 0 enviada, 1 vista pelo DP, 2 atendida */
  etapa: 0 | 1 | 2;
  /** o que o DP está fazendo, ou o que falta, em poucas palavras */
  nota: string;
  dados: { rotulo: string; valor: string }[];
  respostas: { autor: string; texto: string; em: string }[];
}
const TIPO: Record<string, string> = { admissao: 'Admissão', ferias: 'Férias', demissao: 'Demissão' };

export function pedidoDoRh(c: ac.ChamadoDoCliente): PedidoDoRh | null {
  const tipo = TIPO[c.tipo];
  if (!tipo) return null;
  const doCliente = c.mensagens.filter(m => m.de === 'cliente'), respostas = c.mensagens.filter(m => m.de === 'escritorio');
  // o texto do pedido (dados/regras.ts): o título na primeira linha e, embaixo, "Rótulo: valor"
  const dados = (doCliente[0]?.texto ?? '').split('\n').slice(1).flatMap(l => {
    const i = l.indexOf(': ');
    return i > 0 ? [{ rotulo: l.slice(0, i), valor: l.slice(i + 2).trim() }] : [];
  });
  const campo = (...nomes: string[]) => dados.find(d => nomes.includes(d.rotulo))?.valor ?? '';
  const quem = campo('Nome completo', 'Funcionário');
  const quando = campo('Início', 'Último dia');
  const etapa = c.situacao === 'concluido' ? 2 : c.situacao === 'aberto' && !c.passo && !respostas.length ? 0 : 1;
  return {
    id: c.id, quem: quem || c.titulo, pedidoEm: c.mensagens[0]?.em ?? '',
    oQue: [tipo, quando && (c.tipo === 'demissao' ? 'último dia ' : 'a partir de ') + quando].filter(Boolean).join(' · '),
    etapa,
    nota: etapa === 2 ? '' : etapa === 0 ? 'O DP ainda não viu' : c.situacao === 'respondido' ? 'O DP respondeu' : c.passo && c.passo.n > 1 ? c.passo.nome : 'O DP está cuidando',
    // o número do RH NET é só do escritório
    dados: dados.filter(d => d.rotulo !== 'ID no RH NET'),
    respostas: respostas.map(m => ({ autor: m.autor, texto: m.texto, em: m.em })),
  };
}

/** as que faltam primeiro, a mais nova no alto; as atendidas embaixo */
export function pedidosDoRh(chamados: readonly ac.ChamadoDoCliente[]): PedidoDoRh[] {
  return chamados.flatMap(c => pedidoDoRh(c) ?? [])
    .sort((a, b) => Number(a.etapa === 2) - Number(b.etapa === 2) || b.pedidoEm.localeCompare(a.pedidoEm));
}
