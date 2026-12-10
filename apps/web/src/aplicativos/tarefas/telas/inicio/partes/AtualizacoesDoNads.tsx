// As atualizações do nads (Vitor, 10/12/2026: "coloca um botao, de atualizacoes, para esses avisos de atualizacao, para quem e
// desenvolvedor"): o botão no alto do Início, só para o Desenvolvedor, com as apresentações da corujinha. Ver abre como a equipe
// vê; Publicar manda para todos, pedindo o Recebido, uma vez só ("so precisa uma vez, nao faz mais de uma"): publicada,
// o botão vira Publicado na hora ("ao inves de bloquear, coloca publicado direto"). No modo desenvolvedor, publicar não grava nada.
import { tarefas } from '@nads/core';
import { BotaoFechar, Icone, useJanela, useRetorno } from '@nads/ui';
import { useRef, useState } from 'react';
import { useNovidade } from '../../../../../comum/novidades';
import { abrirPopupDeTeste } from '../../../casca/popupsDeTeste';
import { useOperador } from '../../../casca/operador';
import { useAvisos, useTarefasDelegadas } from '../../../dados/repo';

function JanelaDasAtualizacoes({ fechar }: { fechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useJanela(ref, fechar);
  const { toast, aviso } = useRetorno();
  const { operador } = useOperador();
  const uid = useTarefasDelegadas().eu()?.uid;
  const avisos = useAvisos();
  const mural = avisos.lista();
  const [publicadasAgora, setPublicadasAgora] = useState<string[]>([]);
  const publicada = (valor: string) => publicadasAgora.includes(valor) || mural.avisos.some(x => x.modelo === valor);
  /** a que espera o segundo clique do Publicar */
  const [confirmando, setConfirmando] = useState('');
  const [publicando, setPublicando] = useState(false);
  async function publicar(a: (typeof tarefas.ATUALIZACOES_DO_NADS)[number]) {
    if (!mural.carregados || publicada(a.valor)) return;
    setPublicando(true);
    try {
      await avisos.publicar(a.texto, operador?.nome || '', { tipo: 'aviso', titulo: a.titulo, link: '', quando: '', pedeConfirmacao: true, modelo: a.valor }, uid);
      toast('Publicado para todos.');
      setPublicadasAgora(l => [...l, a.valor]);
      setConfirmando('');
    } catch (e) { aviso({ tom: 'erro', titulo: 'Não foi publicada', texto: e instanceof Error ? e.message : String(e) }); }
    finally { setPublicando(false); }
  }
  return (
    <div className="modal-overlay">
      <div ref={ref} className="modal mesa-janela" role="dialog" aria-modal="true" aria-label="Atualizações">
        <header className="mesa-janela-topo">
          <div><h3>Atualizações</h3><p className="hint">As novidades do nads, apresentadas pela corujinha.</p></div>
          <BotaoFechar onClick={fechar} />
        </header>
        <ul className="atualizacoes">
          {tarefas.ATUALIZACOES_DO_NADS.map(a => (
            <li key={a.valor}>
              <div><b>{a.rotulo}</b><span className="hint">{a.titulo}</span></div>
              {confirmando === a.valor ? <>
                <button type="button" className="btn btn-sm btn-ghost" disabled={publicando} onClick={() => setConfirmando('')}>Cancelar</button>
                <button type="button" className="btn btn-sm btn-primary" disabled={publicando} onClick={() => void publicar(a)}><Icone nome="check" />Publicar para todos</button>
              </> : <>
                <button type="button" className="btn btn-sm btn-outline" onClick={() => { fechar(); abrirPopupDeTeste(`modelo-${a.valor}`); }}>Ver</button>
                {publicada(a.valor) ? <span className="badge badge-ok">Publicado</span>
                  : <button type="button" className="btn btn-sm btn-primary" disabled={!mural.carregados} onClick={() => setConfirmando(a.valor)}>Publicar</button>}
              </>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function BotaoDasAtualizacoes() {
  const ligada = useNovidade('atualizacoes');
  const { operador } = useOperador();
  const [aberta, setAberta] = useState(false);
  if (!ligada || !operador?.desenvolvedor) return null;
  return (
    <>
      <button type="button" className="btn btn-outline" onClick={() => setAberta(true)}><Icone nome="coruja" />Atualizações</button>
      {aberta && <JanelaDasAtualizacoes fechar={() => setAberta(false)} />}
    </>
  );
}
