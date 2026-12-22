// O número do sino igual ao da Caixa de entrada (Vitor, 16/12/2026: "deixa com o numero que ta a caixa de entrada"; "Existem
// atualizacoes que o sistema nao ta me avisando"): a mesma lista da central, só contando as não lidas, sem desenhar nada.
import { memo } from 'react';
import { ListaDeNotificacoes } from './partes/NotificacoesDoInicio';
import { useInicio } from './useInicio';
import { useInicioNovo } from './useInicioNovo';

// memo: fica montado em toda tela; só refaz a conta quando os dados mudam, não a cada redesenho da casca (22/12/2026)
export const ContadorDaCaixa = memo(function ContadorDaCaixa({ contar }: { contar: (n: number) => void }) {
  const vm = { ...useInicioNovo(), abrir: () => {} };
  const mural = useInicio();
  return <ListaDeNotificacoes vm={vm} mural={mural} podeMexer={false} contar={contar} />;
});
