// O detalhe de uma dúvida no filtro Dúvidas das Notificações (10/12/2026): o texto inteiro, como ficou e o print marcado.
import { entregas, tarefas } from '@nads/core';
import { Icone } from '@nads/ui';
import { useEffect, useState } from 'react';
import { SeloDaChamada } from './JanelaDeChamar';
import { abrirChamarNaMesa } from './useMesaDoTreino';
import { abrirPopupDoPerfil } from './estadoDoPopup';
import type { HistoricoDaMesa } from './useMesaDoTreino';

export function DetalheDaDuvida({ c, enviada, imagem }: { c: tarefas.mesa.ChamadaNaMesa; enviada: boolean; imagem: HistoricoDaMesa['imagem'] }) {
  const [print, setPrint] = useState<string | null>(null);
  const [semPrint, setSemPrint] = useState('');
  useEffect(() => {
    if (!c.temImagem || c.imagemRemovidaEm) return;
    let vale = true;
    void imagem(c.id).then(x => { if (vale) { setPrint(x); if (!x) setSemPrint('O print não chegou.'); } }).catch((e: unknown) => { if (vale) setSemPrint(e instanceof Error ? e.message : 'O print não abriu.'); });
    return () => { vale = false; };
  }, [c.id, c.temImagem, c.imagemRemovidaEm, imagem]);
  const outro = enviada ? (c.supervisorNome || 'os supervisores') : c.juniorNome;
  const quando = new Date(c.criadaEm).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const texto = c.texto.split('\n\nNo print:')[0];
  // a caixa com título (Vitor, 10/12/2026: "deixa essa box mais bonita, com titulo e talz")
  return (
    <article className="mesa-historico-detalhe">
      <header className="mesa-historico-topo">
        <span className="mesa-historico-inicial" aria-hidden="true">{(outro || '?').trim().charAt(0).toUpperCase()}</span>
        <div className="mesa-historico-titulo">
          <h4>{enviada ? 'Você chamou ' + outro : outro + ' chamou você na mesa'}</h4>
          <span className="hint">{quando}{c.respondidaEm && c.supervisorNome ? ' · atendida por ' + c.supervisorNome : ''}</span>
        </div>
        <SeloDaChamada c={c} agora={new Date()} />
      </header>
      <section className="mesa-historico-bloco">
        <span className="mesa-historico-rotulo"><Icone nome="mensagem" />A dúvida</span>
        <p className={'mesa-historico-texto' + (texto ? '' : ' hint')}>{texto || 'Só chamou, sem detalhar a dúvida.'}</p>
      </section>
      {c.temImagem && (
        <section className="mesa-historico-bloco">
          {/* o print no Drive some depois de 30 dias (10/12/2026): fica só o texto */}
          {c.imagemRemovidaEm ? <p className="hint"><Icone nome="clipe" /> {entregas.ANEXO_REMOVIDO}.</p>
            : print ? <a href={print} target="_blank" rel="noreferrer" title="Abrir o print inteiro"><img className="mesa-historico-print" src={print} alt="O print marcado da dúvida" /></a>
            : <p className="hint">{semPrint || 'Carregando o print…'}</p>}
        </section>
      )}
      {c.aberta && !c.id.startsWith('exemplo-') && (
        <footer className="mesa-historico-pe">
          <button type="button" className="btn btn-primary" onClick={enviada ? abrirChamarNaMesa : abrirPopupDoPerfil}>
            <Icone nome="mao" />{enviada ? 'Ver a chamada' : 'Responder'}
          </button>
        </footer>
      )}
    </article>
  );
}
