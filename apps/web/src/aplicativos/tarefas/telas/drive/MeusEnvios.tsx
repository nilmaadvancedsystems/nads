// "Seus envios" (Drive › Enviar ▾, ou pelo quadro embaixo do botão grande): o que a pessoa mandou para o Claudio Secretário nos últimos 30 dias e onde cada
// arquivo foi parar depois do arquivamento. Arquivado: "Abrir a pasta" leva o Explorador até a pasta do cliente.
import { Esqueleto, Icone, useJanela } from '@nads/ui';
import { useRef } from 'react';
import { EtiquetaDoStatus } from './SeusEnvios';
import type { VmEnvio } from './useEnvioAoSecretario';

export function MeusEnvios({ vm, abrirDestino }: { vm: VmEnvio; abrirDestino: (codigo: string, subpasta: string) => boolean }) {
  // revisão da UI, 16/10/2026: Esc, foco preso e o foco de volta pela peça useJanela (antes, um Esc à mão por janela)
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, vm.fecharMeus, vm.vendoMeus);
  if (!vm.vendoMeus) return null;
  return (
    <div className="modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) vm.fecharMeus(); }}>
      <div ref={janela} className="modal envio-janela meus-envios" role="dialog" aria-modal="true" aria-labelledby="meusTitulo">
        <h3 id="meusTitulo"><Icone nome="upload" />Seus envios</h3>
        <div className="envio-corpo">
          <p className="envio-dica">Os últimos 30 dias.</p>
          {!vm.meusCarregados ? <Esqueleto linhas={3} /> : !vm.historico.length ? <p className="fraco">Você ainda não enviou nenhum arquivo.</p> : (
            <ul className="meus-lista">
              {vm.historico.map(x => (
                <li key={x.id}>
                  <div className="meus-texto">
                    <b title={x.nome}>{x.nome}</b>
                    <span>{x.detalhe}</span>
                    <span className="fraco">{x.quando}</span>
                  </div>
                  <div className="meus-lado">
                    <EtiquetaDoStatus x={x} />
                    {x.status === 'arquivado' && x.codigo && (
                      <button type="button" className="btn btn-outline" onClick={() => { if (abrirDestino(x.codigo, x.subpasta)) vm.fecharMeus(); }}><Icone nome="pasta" />Abrir a pasta</button>
                    )}
                    {x.status === 'erro' && <button type="button" className="btn btn-outline" onClick={() => { vm.fecharMeus(); vm.abrir(); }}><Icone nome="upload" />Enviar de novo</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {vm.esperando > 0 && <p className="hint">{vm.esperando === 1 ? 'Mais 1 arquivo vai subir em seguida.' : 'Mais ' + vm.esperando + ' arquivos vão subir em seguida.'}</p>}
          {vm.exemplos && <p className="hint">Dados de exemplo: os envios são de mentira.</p>}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={vm.fecharMeus}>Fechar</button>
          <button type="button" className="btn btn-primary" onClick={() => { vm.fecharMeus(); vm.abrir(); }}><Icone nome="upload" />Enviar mais</button>
        </div>
      </div>
    </div>
  );
}
