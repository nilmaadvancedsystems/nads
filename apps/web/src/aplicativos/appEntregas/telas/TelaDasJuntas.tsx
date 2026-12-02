// As entregas do mesmo endereço assinadas juntas, em tela cheia no app (01/12/2026, 2ª versão): o mesmo useJanelaDasJuntas do
// nads (as entregas incluídas, que dá para desmarcar; entregue ou não; o motivo; quem recebeu; a foto; uma assinatura para
// todas) no desenho das telas do app. Só o Diretor (e o admin) confirma; os outros veem a primeira só para ler.
import type { entregas } from '@nads/core';
import { BotaoAcao, CampoAssinatura, Icone } from '@nads/ui';
import { ehDiretor } from '../../tarefas/casca/navegacao';
import { useOperador } from '../../tarefas/casca/operador';
import { JanelaDaEntregaFeita } from '../../tarefas/telas/entregas/JanelasDoCliente';
import { useJanelaDasJuntas } from '../../tarefas/telas/entregas/useJanelaDasJuntas';
import { vibrar } from '../dados/aparelho';
import { EntregueOuNao, MotivoDaFalha, QuadroDaFoto, QuemRecebeu, TelaCheia } from './TelaDaEntrega';

type Entrega = ReturnType<typeof entregas.entregaDoDocumento>;

export function TelaDasJuntas({ titulo, lista }: { titulo: string; lista: Entrega[] }) {
  const diretor = ehDiretor(useOperador().operador);
  if (!diretor && lista[0]) return <JanelaDaEntregaFeita entrega={lista[0]} nome={lista[0].clienteNome} clienteId={lista[0].clienteId || null} voltar={null} />;
  return <Tela titulo={titulo} lista={lista} />;
}

function Tela({ titulo, lista }: { titulo: string; lista: Entrega[] }) {
  const vm = useJanelaDasJuntas(titulo, lista);
  return (
    <TelaCheia titulo={vm.titulo} sub={vm.sub} voltar={vm.fechar}
      pe={<BotaoAcao className={'appx-botao-grande' + (vm.falha ? ' falha' : '')} carregando={vm.salvando} textoCarregando="Salvando…" onClick={() => { vibrar('leve'); void vm.confirmar(); }}>
        <Icone nome={vm.falha ? 'alert' : 'check'} />{vm.rotuloDoBotao}
      </BotaoAcao>}>
      {vm.dica && <p className="appx-dica"><Icone nome="lampada" />{vm.dica}.</p>}

      <section className="appx-secao">
        <h3>Entregas incluídas</h3>
        <ul className="appx-marcaveis">
          {vm.linhas.map(l => (
            <li key={l.e.id}>
              <label className={'appx-marcavel' + (l.marcada ? ' marcada' : '')}>
                <input type="checkbox" checked={l.marcada} onChange={() => vm.alternar(l.e.id)} />
                <span className="appx-marcavel-caixa" aria-hidden="true"><Icone nome="check" /></span>
                <span className="appx-marcavel-texto">
                  <b>{l.competencia}{l.empresa && <span className="appx-suave"> · {l.empresa}</span>}</b>
                  <span className="appx-chips">{l.fichas.map((f, i) => <span key={i} className="appx-ficha">{f}</span>)}</span>
                  {l.total && <span className="appx-suave">{l.total}</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <EntregueOuNao falha={vm.falha} mudar={vm.setFalha} />

      {vm.falha ? (
        <MotivoDaFalha id="appx-lote-falha" motivos={vm.motivos} marcado={vm.motivoMarcado} usar={vm.usarMotivo} texto={vm.motivoFalha} mudar={vm.setMotivoFalha} erro={vm.erros.motivo} />
      ) : (
        <>
          <QuemRecebeu id="appx-lote-recebedor" valor={vm.recebedor} mudar={vm.setRecebedor} sugeridos={vm.sugeridos} />
          <section className="appx-secao">
            <h3>Assinatura (uma para todas)</h3>
            <div className="appx-assinatura">
              <CampoAssinatura valor={vm.assinatura} onMudar={vm.setAssinatura} altura={220} telaCheia rotulo="Assinatura de quem recebeu" textoPronta="Assinatura colhida." />
            </div>
            {vm.erros.assinatura && <p className="appx-erro"><Icone nome="alert" />{vm.erros.assinatura}</p>}
          </section>
        </>
      )}

      <QuadroDaFoto id="appx-lote-foto" rotulo={vm.rotuloDaFoto} foto={vm.foto} anexar={fs => void vm.anexarFoto(fs)} tirar={vm.tirarFoto} erro={vm.erros.foto} />
    </TelaCheia>
  );
}
