// O histórico do que a empresa pediu (Solicitações, no menu do alto): o RH e o recálculo de guias, em que ponto está e o que foi
// cancelado. 29/12/2026: "solicitou a admissao e ferias, deixa uma aba para ver essas solicitacoes, se foi atendida ou vista pelo dp";
// 30/12/2026: "Tanto para o rh quanto para recalculos, seria interessante ter esse historico"; "Ele pode cancelar a solicitacao tambem".
// Só a lógica.
import { areaCliente as ac } from '@nads/core';
import { recalculoDoTexto } from './recalculo';

export interface PedidoFeito {
  id: string; assunto: 'rh' | 'recalculo' | 'envio'; quem: string; oQue: string; pedidoEm: string;
  /** as três etapas, com o nome de quem cuida */
  etapas: readonly [string, string, string];
  /** a última etapa cumprida: 0 enviada, 1 vista, 2 atendida */
  etapa: 0 | 1 | 2;
  cancelada: boolean;
  /** enquanto não foi atendida nem cancelada */
  podeCancelar: boolean;
  /** o que o escritório está fazendo, ou o que falta, em poucas palavras */
  nota: string;
  dados: { rotulo: string; valor: string }[];
  respostas: { autor: string; texto: string; em: string }[];
}
const TIPO: Record<string, string> = { admissao: 'Admissão', ferias: 'Férias', demissao: 'Demissão' };

/**
 * O cancelamento vai como resposta do cliente na própria solicitação, com esta frase: a equipe lê na conversa e conclui, mesmo que já
 * tenha começado, e nada some da lista dela sem ninguém ver. A tela do cliente reconhece a frase e mostra "Cancelada".
 */
export const TEXTO_DO_CANCELAMENTO = 'Cancelei esta solicitação. Não precisa mais fazer.';

export function pedidoFeito(c: ac.ChamadoDoCliente): PedidoFeito | null {
  const doCliente = c.mensagens.filter(m => m.de === 'cliente'), respostas = c.mensagens.filter(m => m.de === 'escritorio');
  const texto = doCliente[0]?.texto ?? '';
  const guias = c.tipo === 'documento' ? recalculoDoTexto(texto) : [];
  const envio = c.tipo === 'documento' ? ac.envioDoTexto(texto) : null;
  const tipo = TIPO[c.tipo];
  if (!tipo && !guias.length && !envio) return null;
  const cancelada = doCliente.some(m => m.texto.trim() === TEXTO_DO_CANCELAMENTO);
  const etapa = c.situacao === 'concluido' ? 2 : c.situacao === 'aberto' && !c.passo && !respostas.length ? 0 : 1;
  const resto = {
    id: c.id, pedidoEm: c.mensagens[0]?.em ?? '', etapa, cancelada, podeCancelar: !cancelada && etapa !== 2,
    respostas: respostas.map(m => ({ autor: m.autor, texto: m.texto, em: m.em })),
  } as const;
  if (envio) {
    const arquivos = (n: number) => n.toLocaleString('pt-BR') + (n === 1 ? ' arquivo' : ' arquivos');
    return {
      // os arquivos já estão com o escritório: não há o que cancelar
      ...resto, podeCancelar: false, assunto: 'envio', quem: 'Documentos de ' + envio.mes, oQue: 'Envio · ' + arquivos(envio.total),
      etapas: ['Enviada', 'Vista', 'Atendida'],
      nota: etapa === 2 ? '' : etapa === 0 ? 'Com a contabilidade' : c.situacao === 'respondido' ? 'O escritório respondeu' : 'O escritório está conferindo',
      dados: envio.documentos.map(d => ({ rotulo: d.documento, valor: arquivos(d.arquivos) })),
    };
  }
  if (guias.length) {
    const dias = [...new Set(guias.map(g => g.data))];
    return {
      ...resto, assunto: 'recalculo', quem: guias[0].nome + (guias.length > 1 ? ' e mais ' + (guias.length - 1) : ''),
      oQue: 'Recálculo · ' + (dias.length === 1 ? 'para pagar em ' + dias[0] : 'um dia para cada guia'),
      etapas: ['Enviada', 'Vista', 'Atendida'],
      nota: cancelada || etapa === 2 ? '' : etapa === 0 ? 'Com o escritório' : c.situacao === 'respondido' ? 'O escritório respondeu' : 'O escritório está cuidando',
      dados: guias.map(g => ({ rotulo: g.nome + ' · ' + g.ref, valor: g.valor + ', para ' + g.data })),
    };
  }
  // o texto do pedido (dados/regras.ts): o título na primeira linha e, embaixo, "Rótulo: valor"
  const dados = texto.split('\n').slice(1).flatMap(l => {
    const i = l.indexOf(': ');
    return i > 0 ? [{ rotulo: l.slice(0, i), valor: l.slice(i + 2).trim() }] : [];
  });
  const campo = (...nomes: string[]) => dados.find(d => nomes.includes(d.rotulo))?.valor ?? '';
  const quem = campo('Nome completo', 'Funcionário');
  const quando = campo('Início', 'Último dia');
  return {
    ...resto, assunto: 'rh', quem: quem || c.titulo,
    oQue: [tipo, quando && (c.tipo === 'demissao' ? 'último dia ' : 'a partir de ') + quando].filter(Boolean).join(' · '),
    etapas: ['Enviada', 'Vista pelo DP', 'Atendida'],
    nota: cancelada || etapa === 2 ? '' : etapa === 0 ? 'O DP ainda não viu' : c.situacao === 'respondido' ? 'O DP respondeu' : c.passo && c.passo.n > 1 ? c.passo.nome : 'O DP está cuidando',
    // o número do RH NET é só do escritório
    dados: dados.filter(d => d.rotulo !== 'ID no RH NET'),
  };
}

const emAberto = (p: PedidoFeito) => !p.cancelada && p.etapa !== 2;
/** as que faltam primeiro, a mais nova no alto; as atendidas e as canceladas embaixo */
export function pedidosFeitos(chamados: readonly ac.ChamadoDoCliente[]): PedidoFeito[] {
  return chamados.flatMap(c => pedidoFeito(c) ?? [])
    .sort((a, b) => Number(emAberto(b)) - Number(emAberto(a)) || b.pedidoEm.localeCompare(a.pedidoEm));
}
