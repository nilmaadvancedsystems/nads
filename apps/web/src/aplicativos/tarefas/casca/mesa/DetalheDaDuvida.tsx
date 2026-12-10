// O detalhe de uma dúvida no filtro Dúvidas das Notificações (10/12/2026): o texto inteiro, como ficou e o print marcado.
import { tarefas } from '@nads/core';
import { Icone } from '@nads/ui';
import { useEffect, useState } from 'react';
import { SeloDaChamada } from './JanelaDeChamar';
import { abrirChamarNaMesa } from './useMesaDoTreino';
import { abrirPopupDoPerfil } from './estadoDoPopup';
import type { HistoricoDaMesa } from './useMesaDoTreino';

export function DetalheDaDuvida({ c, enviada, imagem }: { c: tarefas.mesa.ChamadaNaMesa; enviada: boolean; imagem: HistoricoDaMesa['imagem'] }) {
  const [print, setPrint] = useState<string | null>(null);
  useEffect(() => {
    if (!c.temImagem) return;
    let vale = true;
    void imagem(c.id).then(x => { if (vale) setPrint(x); }).catch(() => undefined);
    return () => { vale = false; };
  }, [c.id, c.temImagem, imagem]);
  return (
    <div className="mesa-historico-detalhe">
      <div className="mesa-historico-linha">
        <SeloDaChamada c={c} agora={new Date()} />
        <span className="hint">{enviada ? 'Para ' + (c.supervisorNome || 'os supervisores') : 'De ' + c.juniorNome}</span>
        <span className="tarefas-barra-espaco" />
        {c.aberta && !c.id.startsWith('exemplo-') && (
          <button type="button" className="btn btn-sm btn-primary" onClick={enviada ? abrirChamarNaMesa : abrirPopupDoPerfil}>
            <Icone nome="mao" />{enviada ? 'Ver a chamada' : 'Responder'}
          </button>
        )}
      </div>
      <p className="mesa-historico-texto">{c.texto || 'Só chamou, sem detalhar a dúvida.'}</p>
      {c.temImagem && (print ? <img className="mesa-historico-print" src={print} alt="O print marcado da dúvida" /> : <p className="hint">Carregando o print…</p>)}
    </div>
  );
}
