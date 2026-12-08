// ViewModel do módulo WhatsApp (08/12/2026: "monta um modulo de whatsapp na verdade"): as conversas são as do balão do canto
// (suporte/useClientesNoWhatsapp); aqui entram a busca e o "Nova conversa", com todos os clientes do escritório, os com e os
// sem número. O número é o telefone do Entregas, o único que o robô aceita.
import { robos } from '@nads/core';
import { useState } from 'react';
import { useContatosDoEntregas, useRepo } from '../../dados/repo';
import { useClientesNoWhatsapp } from '../suporte/useClientesNoWhatsapp';

export type FiltroDeClientes = 'com' | 'sem';

export function useModuloWhatsapp() {
  const zap = useClientesNoWhatsapp(true);
  const empresas = useRepo().listarEmpresas();
  const contatos = useContatosDoEntregas();
  const [escolhendo, setEscolhendo] = useState(false);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroDeClientes>('com');
  const clientes = empresas.filter(e => e.codigo != null)
    .map(e => ({ codigo: String(e.codigo), nome: e.nome, numero: robos.numeroDoWhatsapp(contatos.get(e.codigo as number)?.whatsapp) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const com = clientes.filter(c => c.numero), sem = clientes.filter(c => !c.numero);
  const q = busca.trim().toLowerCase();
  return {
    zap, escolhendo, busca, setBusca, filtro, setFiltro,
    com: com.length, sem: sem.length,
    clientes: (filtro === 'com' ? com : sem).filter(c => !q || (c.codigo + ' ' + c.nome).toLowerCase().includes(q)).map(c => ({ ...c, formatado: robos.numeroFormatado(c.numero) })),
    novaConversa: () => { setBusca(''); setFiltro('com'); setEscolhendo(true); },
    voltar: () => { setBusca(''); setEscolhendo(false); },
    conversarCom(c: { codigo: string; nome: string; numero: string }) {
      if (!c.numero) return;
      zap.conversarCom({ numero: c.numero, empresa: c.nome, codigo: c.codigo });
      setBusca('');
      setEscolhendo(false);
    },
  };
}
