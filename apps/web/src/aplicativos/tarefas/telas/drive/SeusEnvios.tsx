// "Seus envios" (30/12/2026, o Vitor: "deixa um historico, onde cada usuario ve se o arquivo foi arquivado"; "Status: Arquivando,
// Arquivado, Erro"): a etiqueta de cada status, a linha do histórico e o quadro embaixo do botão grande do Drive, com os últimos.
import { Icone } from '@nads/ui';
import type { LinhaDoHistorico, VmEnvio } from './useEnvioAoSecretario';

const ICONE = { arquivando: 'clock', arquivado: 'checkCircle', erro: 'alert' } as const;
const ULTIMOS = 5;

export function EtiquetaDoStatus({ x }: { x: LinhaDoHistorico }) {
  return <span className={'envio-status ' + x.status}><Icone nome={ICONE[x.status]} />{x.rotulo}</span>;
}

export function SeusEnvios({ vm }: { vm: VmEnvio }) {
  if (!vm.meusCarregados) return null;
  const sobram = vm.historico.length - ULTIMOS;
  return (
    <section className="card seus-envios" aria-label="Seus envios">
      <div className="card-head"><h3>Seus envios</h3></div>
      {!vm.historico.length && !vm.esperando ? <p className="seus-vazio">O arquivo que você enviar aparece aqui, até ser arquivado.</p> : (
        <ul aria-live="polite">
          {vm.historico.slice(0, ULTIMOS).map(x => (
            <li key={x.id}>
              <button type="button" onClick={vm.verMeus} title={x.nome + ' · ' + x.quando}>
                <b>{x.nome}</b>
                <EtiquetaDoStatus x={x} />
                <span className="seus-detalhe">{x.detalhe}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {vm.esperando > 0 && <p className="seus-vazio">{vm.esperando === 1 ? 'Mais 1 arquivo vai subir em seguida' : 'Mais ' + vm.esperando + ' arquivos vão subir em seguida'}</p>}
      {sobram > 0 && <button type="button" className="seus-todos" onClick={vm.verMeus}>Ver todos</button>}
    </section>
  );
}
