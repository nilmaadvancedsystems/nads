// ViewModel do Fale com o escritório: a mensagem que abre a conversa no WhatsApp e os dados do escritório, para copiar.
import { ESCRITORIO, HORARIOS } from '../dados/expediente';
import { empresaDaMensagem } from '../dados/regras';
import type { DaCasca } from './useAreaCliente';

export interface DadosDoContato { whatsapp?: string; email?: string; horario: string }

export function useContato({ area, copiar }: DaCasca, contato: DadosDoContato) {
  const empresa = empresaDaMensagem(area.resumo?.empresas);
  return {
    whatsapp: contato.whatsapp ?? '', email: contato.email ?? '', onde: ESCRITORIO,
    horarios: HORARIOS.map(x => ({ dias: x.dias, horas: x.horas })),
    copiarWhatsapp: () => { void copiar(contato.whatsapp ?? '', 'WhatsApp'); },
    copiarEmail: () => { void copiar(contato.email ?? '', 'E-mail'); },
    copiarEndereco: () => { void copiar(ESCRITORIO.rua + ', ' + ESCRITORIO.cidade, 'Endereço'); },
    /** a primeira mensagem para a Sona, com o nome da empresa */
    mensagem: 'Olá!' + (empresa ? ' Sou da empresa ' + empresa + '.' : ''),
  };
}
