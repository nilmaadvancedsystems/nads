// ViewModel do módulo WhatsApp (08/12/2026: "monta um modulo de whatsapp na verdade"): as conversas são as do balão do canto
// (suporte/useClientesNoWhatsapp); aqui entram a busca e o "Nova conversa", com todos os clientes do escritório, os com e os
// sem número. O número é o telefone do Entregas, o único que o robô aceita.
import { robos } from '@nads/core';
import { useEffect, useState } from 'react';
import { conversasDoWhatsapp, useWhatsappDoRobo } from '../../../robos/dados/repo';
import { useContatosDoEntregas, useRepo } from '../../dados/repo';
import type { VmDosClientes } from '../suporte/useClientesNoWhatsapp';

export type FiltroDeClientes = 'com' | 'sem';

/**
 * O aviso do chip do escritório (18/12/2026: o robô ficou 4 dias desconectado e ninguém viu): '' quando está conectado e o robô
 * dá notícia; senão uma frase simples. Sem leitura do robô ainda (atualizadoEm vazio) ou sem acesso à situação, não diz nada.
 */
export function avisoDoChip(w: robos.WhatsappDoRobo, agora: number): string {
  const quando = Date.parse(w.atualizadoEm);
  // a idade é medida com a hora de agora (18/12/2026): se o robô morrer com a aba aberta, não chega snapshot novo para avisar
  const semNoticia = w.situacao === 'conectado' && agora - quando >= robos.WHATSAPP_SEM_NOTICIA_MS;
  if (!Number.isFinite(quando) || (w.pronto && !semNoticia)) return '';
  const dia = new Date(quando).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return w.situacao === 'conectado'
    ? 'O robô do WhatsApp não dá notícia desde ' + dia + ': as mensagens novas podem não estar chegando aqui.'
    : 'O WhatsApp do escritório está desconectado desde ' + dia + ': as mensagens novas não chegam aqui.';
}

/**
 * 19/12/2026 (o módulo virou a janela do canto): as conversas (zap) e a busca vêm da janela, montada uma vez na casca, para a
 * conversa aberta, o rascunho e a busca continuarem ao reabrir; aqui fica o que só vale com a janela à vista.
 */
export function useModuloWhatsapp(zap: VmDosClientes, busca: string, setBusca: (b: string) => void) {
  // a mesma escuta da situação do robô que a Central usa (uma só por aba)
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 60000); return () => clearInterval(t); }, []);
  const avisoDoRobo = avisoDoChip(useWhatsappDoRobo().situacao, agora);
  const empresas = useRepo().listarEmpresas();
  const contatos = useContatosDoEntregas();
  const [escolhendo, setEscolhendo] = useState(false);
  const [configurando, setConfigurando] = useState(false);
  const [filtro, setFiltro] = useState<FiltroDeClientes>('com');
  // os contatos registrados no nads entram na lista dos com número
  const [registrados, setRegistrados] = useState<robos.ContatoDoWhatsapp[]>([]);
  useEffect(() => { if (escolhendo) conversasDoWhatsapp().contatos().then(setRegistrados, () => setRegistrados([])); }, [escolhendo]);
  const clientes = empresas.filter(e => e.codigo != null)
    .map(e => ({ codigo: String(e.codigo), nome: e.nome, numero: robos.numeroDoWhatsapp(contatos.get(e.codigo as number)?.whatsapp), contato: '', razao: '' }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const com = [...registrados.map(c => ({ codigo: c.empresas[0]?.codigo || '', nome: c.nome, numero: c.numero, contato: c.empresas.map(e => e.nome).join(', ') || 'Contato', razao: c.empresas[0]?.nome || '' })), ...clientes.filter(c => c.numero)], sem = clientes.filter(c => !c.numero);
  const q = busca.trim().toLowerCase();
  return {
    zap, avisoDoRobo, configurando, setConfigurando, escolhendo, busca, setBusca, filtro, setFiltro,
    com: com.length, sem: sem.length,
    clientes: (filtro === 'com' ? com : sem).filter(c => !q || (c.codigo + ' ' + c.nome).toLowerCase().includes(q)).map(c => ({ ...c, formatado: robos.numeroFormatado(c.numero) })),
    novaConversa: () => { setBusca(''); setFiltro('com'); setConfigurando(false); setEscolhendo(true); },
    voltar: () => { setBusca(''); setEscolhendo(false); },
    conversarCom(c: { codigo: string; nome: string; numero: string; contato: string; razao: string }) {
      if (!c.numero) return;
      zap.conversarCom({ numero: c.numero, codigo: c.codigo, empresa: c.contato ? c.razao : c.nome, nome: c.contato ? c.nome : '' });
      setBusca('');
      setEscolhendo(false);
    },
  };
}
