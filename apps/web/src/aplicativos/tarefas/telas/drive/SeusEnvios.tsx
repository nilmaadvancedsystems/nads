// "Seus envios" (30/12/2026, o Vitor: "deixa um historico, onde cada usuario ve se o arquivo foi arquivado"; "Status: Arquivando,
// Arquivado, Erro"): a etiqueta de cada status, e o botão embaixo do quadro grande do Drive, que abre o histórico.
import { Icone } from '@nads/ui';
import type { LinhaDoHistorico, VmEnvio } from './useEnvioAoSecretario';

const ICONE = { arquivando: 'clock', arquivado: 'checkCircle', erro: 'alert' } as const;

export function EtiquetaDoStatus({ x }: { x: LinhaDoHistorico }) {
  return <span className={'envio-status ' + x.status}><Icone nome={ICONE[x.status]} />{x.rotulo}</span>;
}

/** O botão embaixo do quadro de soltar (31/12/2026: "coloca isso como um botão"; era um quadro com os últimos): abre a janela
 *  com o histórico. Ao lado do nome, só o que pede atenção: quantos ainda estão indo, ou o erro do último. */
export function SeusEnvios({ vm }: { vm: VmEnvio }) {
  const indo = vm.historico.filter(x => x.status === 'arquivando').length + vm.esperando;
  const falhou = !indo && vm.historico[0]?.status === 'erro';
  return (
    <button type="button" className="btn btn-outline seus-envios" onClick={vm.verMeus}>
      <Icone nome="clock" />Seus envios
      <span aria-live="polite">
        {indo > 0 && <span className="envio-status arquivando">{indo} arquivando</span>}
        {falhou && <span className="envio-status erro"><Icone nome={ICONE.erro} />Erro</span>}
      </span>
    </button>
  );
}
