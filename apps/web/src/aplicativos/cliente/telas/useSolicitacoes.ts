// ViewModel das Solicitações da Área do Cliente (30/12/2026): o histórico do RH e dos recálculos, e o cancelar.
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { pedidosFeitos, TEXTO_DO_CANCELAMENTO } from '../dados/pedidosFeitos';
import { repoAreaCliente } from '../dados/repo';
import type { DaCasca } from './useAreaCliente';

export function useSolicitacoes({ token, area }: DaCasca) {
  const { modal, toast } = useRetorno();
  const [aberto, setAberto] = useState('');
  const [cancelando, setCancelando] = useState('');
  async function cancelar(id: string) {
    const sim = await modal<boolean>({
      titulo: 'Cancelar esta solicitação?',
      corpo: 'O escritório recebe o aviso. Se já tiver começado, ele ainda pode falar com você.',
      botoes: [{ rotulo: 'Cancelar solicitação', valor: true, variante: 'btn-primary' }, { rotulo: 'Voltar', valor: false, variante: 'btn-outline' }],
    });
    if (!sim) return;
    setCancelando(id);
    try {
      await repoAreaCliente.responderChamado(token, id, TEXTO_DO_CANCELAMENTO);
      toast('Solicitação cancelada.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não deu para cancelar. Tente de novo.');
    } finally { setCancelando(''); }
  }
  return { pedidos: pedidosFeitos(area.chamados, area.envios), aberto, abrir: (id: string) => setAberto(a => (a === id ? '' : id)), cancelar, cancelando };
}
