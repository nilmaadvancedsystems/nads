// O que dizer depois de criar o ticket ou pedir de novo: o envio é do robô, depois (está na fila, não "enviado"). Sem e-mail,
// o link vai só pelo WhatsApp; sem os dois, nenhum pedido vai ao robô (mandei.firestore.ts, pedidoDoEmail).
import { mandei as m } from '@nads/core';
import type { OpcoesAviso } from '@nads/ui';

/** para quem o ticket vai, na tela: o e-mail; sem ele, o WhatsApp */
export const destinatario = (t: m.Ticket): string => t.para.email || (t.para.whatsapp ? 'WhatsApp ' + t.para.whatsapp : '');

const SEM_CONTATO = 'O cliente não tem e-mail nem WhatsApp: nada sai. Copie o link no ticket e mande a ele.';

/** por onde vai; '' = por lugar nenhum */
function porOnde(t: m.Ticket): string {
  const email = t.para.email.trim(), whatsapp = t.para.whatsapp?.trim();
  if (email) return 'O e-mail para ' + email + ' está na fila.' + (whatsapp ? ' O WhatsApp ' + whatsapp + ' vai depois dele.' : '');
  return whatsapp ? 'Sem e-mail: o WhatsApp para ' + whatsapp + ' está na fila.' : '';
}

export function avisoDoTicketCriado(t: m.Ticket): OpcoesAviso {
  const numero = 'Ticket ' + m.rotuloDoNumero(t.numero) + ' criado';
  const onde = porOnde(t);
  return onde ? { tom: 'ok', titulo: numero, texto: onde } : { tom: 'erro', titulo: numero + ', mas não enviado', texto: SEM_CONTATO };
}

export function avisoDoPedidoDeNovo(t: m.Ticket, respostas: number, validoAte: string): OpcoesAviso {
  const numero = m.rotuloDoNumero(t.numero);
  const onde = porOnde(t);
  if (!onde) return { tom: 'erro', titulo: numero + ': pedido salvo, mas não enviado', texto: SEM_CONTATO };
  return { tom: 'ok', titulo: numero + ': pedido na fila', texto: (respostas === 1 ? '1 resposta volta' : respostas + ' respostas voltam') + ' ao cliente, num link novo que vale até ' + validoAte + '. ' + onde };
}
