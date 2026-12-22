import { useRef } from 'react';
// View da pergunta "Quais meses?" ao iniciar uma empresa: De e Até; o mesmo mês é um mês só, meses diferentes é Em lote.
import { tarefas as t } from '@nads/core';
import { BotaoFechar, CampoEscolha, classeDaJanela, Icone, useJanela } from '@nads/ui';
import type { usePerguntaDoPeriodo } from './usePerguntaDoPeriodo';

export function JanelaDoPeriodo({ vm }: { vm: ReturnType<typeof usePerguntaDoPeriodo> }) {
  const p = vm.pedido;
  // revisão da UI, 16/10/2026: Esc, foco preso e o foco de volta pela peça useJanela (antes, um Esc à mão por janela)
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, vm.cancelar, !!p);
  if (!p) return null;
  return (
    <div className="modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) vm.cancelar(); }}>
      <div ref={janela} className={classeDaJanela({ icone: 'calendar' }) + ' periodo-janela'} role="dialog" aria-modal="true" aria-labelledby="periodoTitulo">
        <BotaoFechar canto onClick={vm.cancelar} />
        <h3 id="periodoTitulo">{p.titulo || 'Quais meses?'}</h3>
        <p><b>{p.nome}</b></p>
        <div className="periodo-campos">
          <div className="field">
            <span>De</span>
            <CampoEscolha rotulo="De" valor={p.de} vazio={t.rotuloCompetencia(p.de)} opcoes={vm.meses} onMudar={vm.setDe} />
          </div>
          <div className="field">
            <span>Até</span>
            <CampoEscolha rotulo="Até" valor={p.ate} vazio={t.rotuloCompetencia(p.ate)} opcoes={vm.meses} onMudar={vm.setAte} />
          </div>
        </div>
        <p className="periodo-resumo">{vm.qtd > 1 ? <><b>Em lote</b>: {vm.qtd} meses, todas as etapas de uma vez</> : 'Um mês'}</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-primary" autoFocus onClick={vm.iniciar}>{p.botao ? p.botao : <><Icone nome="play" />Iniciar</>}</button>
        </div>
      </div>
    </div>
  );
}
