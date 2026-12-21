// O ⚡ de cada tela do Vendas no cartão (Vitor, 21/12/2026: "coloca opcao de dados teste em todas as etapas de vendas no cartao"):
// só no modo desenvolvedor, e só os testes da tela aberta (saiu dela, somem). Nada vai para o banco: é o estado da tela.
import { useRetorno } from '@nads/ui';
import { useDadosDeTesteDaEtapa, useEtapaAberta } from '../../../telas/executor/etapas/contexto';
import { etapas, type IdEtapa } from './navegacao';
import { tudoDeTeste } from './dadosDeTeste';
import { useSessao, type Estado } from './sessao';

export interface TesteDaTela { id: string; rotulo: string; fazer: () => void }

export function useTesteDaTela(testes: TesteDaTela[]) {
  const dev = useEtapaAberta().dev;
  const { toast } = useRetorno();
  useDadosDeTesteDaEtapa(dev ? testes.map(t => ({ id: t.id, rotulo: t.rotulo })) : [], id => {
    const t = testes.find(x => x.id === id);
    if (!t) return;
    t.fazer();
    toast('Dados de teste: só nesta tela, nada vai para o banco.');
  });
}

/** O teste "Tudo de teste": preenche todas as telas e abre a pedida (os Totais, os Arquivos). */
export function useTudoDeTeste(abrir: IdEtapa): TesteDaTela {
  const s = useSessao();
  return {
    id: 'tudo-' + abrir,
    rotulo: 'Tudo de teste, até ' + (abrir === 'arquivos' ? 'os Arquivos' : 'os Totais'),
    fazer: () => {
      const novo: Estado = tudoDeTeste(s.estado, s.meses);
      const i = etapas(novo.bandeiras, !s.doCadastro).findIndex(x => x.id === abrir);
      s.mudar(() => ({ ...novo, alcancada: Math.max(novo.alcancada, i) }));
      s.definirEtapa(abrir);
    },
  };
}
