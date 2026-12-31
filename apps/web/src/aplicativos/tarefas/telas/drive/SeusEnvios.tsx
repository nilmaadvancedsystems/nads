// "Seus envios" (30/12/2026, o Vitor: "deixa um historico, onde cada usuario ve se o arquivo foi arquivado"; "Status: Arquivando,
// Arquivado, Erro"): o botão Enviar da barra do Drive, com o que pede atenção ao lado, e o histórico dos últimos 30 dias, que fica
// dentro da janela de enviar (31/12/2026: "coloca a função de enviar junto aqui"; eram dois botões e duas janelas).
import { Esqueleto, Icone } from '@nads/ui';
import type { LinhaDoHistorico, VmEnvio } from './useEnvioAoSecretario';

const ICONE = { arquivando: 'clock', arquivado: 'checkCircle', erro: 'alert' } as const;

function EtiquetaDoStatus({ x }: { x: LinhaDoHistorico }) {
  return <span className={'envio-status ' + x.status}><Icone nome={ICONE[x.status]} />{x.rotulo}</span>;
}

/** O Enviar da barra: ao lado do nome, quantos ainda estão indo, ou o erro do último. */
export function BotaoEnviar({ vm }: { vm: VmEnvio }) {
  const indo = vm.historico.filter(x => x.status === 'arquivando').length + vm.esperando;
  const falhou = !indo && vm.historico[0]?.status === 'erro';
  return (
    <button type="button" className="btn btn-outline seus-envios" title="Enviar arquivos e ver onde cada um foi parar" onClick={() => vm.abrir()}>
      <Icone nome="upload" />Enviar
      <span aria-live="polite">
        {indo > 0 && <span className="envio-status arquivando">{indo} arquivando</span>}
        {falhou && <span className="envio-status erro"><Icone nome={ICONE.erro} />Erro</span>}
      </span>
    </button>
  );
}

/** O que a pessoa mandou nos últimos 30 dias e onde cada arquivo foi parar. Arquivado: a pasta abre no clique. */
export function Historico({ vm, abrirDestino }: { vm: VmEnvio; abrirDestino: (codigo: string, subpasta: string) => boolean }) {
  return (
    <aside className="envio-historico" aria-label="Seus envios">
      <div className="envio-historico-rola">
        <h4>Seus envios <small>últimos 30 dias</small></h4>
        {vm.esperando > 0 && <p className="hint">{vm.esperando === 1 ? 'Mais 1 arquivo vai subir em seguida.' : 'Mais ' + vm.esperando + ' arquivos vão subir em seguida.'}</p>}
        {!vm.meusCarregados ? <Esqueleto linhas={3} /> : !vm.historico.length ? <p className="hint">O que você enviar aparece aqui, até ser arquivado.</p> : (
          <ul>
            {vm.historico.map(x => (
              <li key={x.id}>
                <b title={x.nome}>{x.nome}</b>
                <EtiquetaDoStatus x={x} />
                <span className="envio-historico-onde">{x.detalhe}</span>
                <span className="envio-historico-pe">{x.quando}
                  {x.status === 'arquivado' && x.codigo && <button type="button" onClick={() => { if (abrirDestino(x.codigo, x.subpasta)) vm.fechar(); }}>Abrir a pasta</button>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
