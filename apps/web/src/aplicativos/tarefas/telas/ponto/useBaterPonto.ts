// O ViewModel do Bater ponto no topo do nads (17/12/2026): quem bate pelo nads, as batidas de hoje e o bater com confirmação.
import { ponto as p } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { usePontoRepo } from '../../dados/repo';

export function useBaterPonto() {
  const repo = usePontoRepo();
  const { toast, modal, aviso } = useRetorno();
  const [batendo, setBatendo] = useState(false);
  // só quem está na lista (Felipe e Gustavo.S) lê se está ligado: os outros nem consultam o banco
  const pode = p.podeBaterPeloNads(repo.meuNome());
  const meu = pode ? repo.meuPonto() : null;
  const hoje = p.horaDeBrasilia(new Date()).data;
  // as de hoje (o dia começa à meia-noite de Brasília); só lê quando a pessoa bate pelo nads
  const deHoje = meu?.valor ? repo.minhasBatidas(hoje + 'T03:00:00.000Z') : null;
  const horas = deHoje?.valor.map(em => p.horaCerta(p.horaDeBrasilia(em).minuto)) ?? [];
  const qual = p.proximaBatida(horas.length) === 'entrada' ? 'entrada' : 'saída';

  async function bater() {
    const agora = p.horaCerta(p.horaDeBrasilia(new Date()).minuto);
    const ok = await modal<boolean>({
      icone: 'clock', titulo: 'Bater a ' + qual + '?',
      texto: 'Fica a hora do servidor (agora, ' + agora + ') e não dá para excluir depois.' + (horas.length ? ' Hoje: ' + horas.join(', ') + '.' : ''),
      botoes: [{ rotulo: 'Bater a ' + qual, valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false }],
    });
    if (!ok) return;
    setBatendo(true);
    try {
      await repo.baterPonto();
      toast((qual === 'entrada' ? 'Entrada' : 'Saída') + ' batida às ' + agora + '.');
    } catch (e) {
      aviso({ tom: 'erro', titulo: 'O ponto não foi batido', texto: e instanceof Error ? e.message : String(e) });
    } finally { setBatendo(false); }
  }

  return { aparece: !!meu?.valor && !!deHoje?.carregado && !deHoje.erro, horas, qual, batendo, bater };
}
