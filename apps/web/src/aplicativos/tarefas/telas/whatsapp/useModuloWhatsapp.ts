// ViewModel do módulo WhatsApp (08/12/2026: "monta um modulo de whatsapp na verdade"): as conversas são as do balão do canto
// (suporte/useClientesNoWhatsapp); aqui entram a busca e o "Nova conversa", com todos os clientes do escritório, os com e os
// sem número. O número é o telefone do Entregas, o único que o robô aceita.
import { robos } from '@nads/core';
import { useEffect, useState } from 'react';
import { conversasDoWhatsapp } from '../../../robos/dados/repo';
import { useContatosDoEntregas, useRepo } from '../../dados/repo';
import { useClientesNoWhatsapp } from '../suporte/useClientesNoWhatsapp';

export type FiltroDeClientes = 'com' | 'sem';

export function useModuloWhatsapp() {
  const zap = useClientesNoWhatsapp(true);
  const empresas = useRepo().listarEmpresas();
  const contatos = useContatosDoEntregas();
  const [escolhendo, setEscolhendo] = useState(false);
  const [configurando, setConfigurando] = useState(false);
  const [busca, setBusca] = useState('');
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
    zap, configurando, setConfigurando, escolhendo, busca, setBusca, filtro, setFiltro,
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
