// Por onde os boletos saem (17/12/2026: "no financeiro na parte de envio de boleto tenha opcao de disparar para whatsapp"):
// a escolha dentro da janela do Disparar e do Enviar de novo, com as logos, como no lote do DP. O WhatsApp fica travado com a
// chave boletos desligada (Central dos robôs › Ajustes › WhatsApp); com a trava fechada, avisa que vai ao escritório como TESTE.
import { financeiro } from '@nads/core';
import { LogoGmail, LogoWhatsApp, Segmentado } from '@nads/ui';
import { useState, type ReactNode } from 'react';
import type { WhatsappDosBoletos } from '../../dados/boletos';

const ICONE: Record<financeiro.ViaDoBoleto, ReactNode> = {
  email: <LogoGmail />, whatsapp: <LogoWhatsApp />, ambos: <span className="fin-via-dois"><LogoGmail /><LogoWhatsApp /></span>,
};
const DESLIGADO = 'O WhatsApp dos boletos está desligado: ligue em Central dos robôs › Ajustes › WhatsApp';

/** os clientes sem WhatsApp no cadastro (30/12/2026), ditos antes de mandar: até três nomes, o resto em número */
function avisoSemWhatsapp(nomes: readonly string[], via: financeiro.ViaDoBoleto): string {
  if (!nomes.length || via === 'email') return '';
  const um = nomes.length === 1;
  const quem = nomes.length > 3 ? `${nomes.slice(0, 3).join(', ')} e mais ${nomes.length - 3}` : nomes.join(', ');
  return `Sem WhatsApp no cadastro: ${quem}. ${via === 'whatsapp' ? (um ? 'Não vai' : 'Não vão') : (um ? 'Vai só pelo e-mail' : 'Vão só pelo e-mail')}; para corrigir, Empresas › Contato.`;
}

export function EscolhaDaViaDoBoleto({ inicial, whatsapp, semWhatsapp, aoMudar }: { inicial: financeiro.ViaDoBoleto; whatsapp: WhatsappDosBoletos; semWhatsapp: readonly string[]; aoMudar: (v: financeiro.ViaDoBoleto) => void }) {
  const [via, setVia] = useState(inicial);
  const opcoes = financeiro.VIAS_DO_BOLETO.map(v => ({
    valor: v, rotulo: financeiro.ROTULO_DA_VIA_DO_BOLETO[v], icone: ICONE[v], soIcone: true, travada: (v !== 'email' && !whatsapp.ligado ? DESLIGADO : false) as string | false,
  }));
  const zap = via !== 'email';
  const falta = avisoSemWhatsapp(semWhatsapp, via);
  return (
    <div className="fin-via-do-boleto">
      <Segmentado valor={via} opcoes={opcoes} onMudar={v => { if (v !== 'email' && !whatsapp.ligado) return; setVia(v); aoMudar(v); }} />
      <p className="fraco">
        {via === 'email' ? 'Para os e-mails da linha.' : via === 'whatsapp' ? 'Para o WhatsApp do cadastro (Empresas › Contato), com o PDF.' : 'Para os e-mails da linha e o WhatsApp do cadastro, com o PDF.'}
        {zap && !whatsapp.liberado ? ' A trava do WhatsApp está fechada: a mensagem vai ao escritório como TESTE.' : ''}
        {!whatsapp.ligado ? ' ' + DESLIGADO + '.' : ''}
      </p>
      {falta && <p className="fgts-pedido-erro" role="status">{falta}</p>}
    </div>
  );
}
