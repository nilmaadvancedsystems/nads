// A moldura das janelas por etapas da Área (29/12/2026: "admissao por etapas tbm", e as férias no celular): o topo parado com a barra, uma
// etapa por tela, Voltar e Continuar sempre embaixo e, no fim, a conferência, onde tocar numa linha volta à etapa.
import { BotaoFechar, Icone, useJanela, type NomeIcone } from '@nads/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './caixaDeEnvio.css';
import './janelaDeRecalculo.css';
import './janelaDeDocumentos.css';

export interface EtapaDaJanela { id: string; nome: string; icone: NomeIcone; /** o que falta, ou '' se está pronta */ erro: string; resumo: string; campos: ReactNode }

export function JanelaPorEtapas({ titulo, etapas, conferir, noFim, rotuloDoEnvio, enviar, fechar, classe = '', mexeu }: {
  titulo: string; etapas: EtapaDaJanela[];
  /** o título da conferência e o que ela mostra embaixo da lista */
  conferir: string; noFim?: ReactNode;
  rotuloDoEnvio: string;
  /** manda o pedido; devolve o erro em português, ou '' quando foi (quem abriu fecha a janela) */
  enviar: () => Promise<string>;
  fechar: () => void; classe?: string;
  /** muda quando a pessoa preenche algo: o aviso do erro some */
  mexeu: unknown;
}) {
  const fim = etapas.length;
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; de: unknown }>({ texto: '', de: null });
  const erro = aviso.de === mexeu ? aviso.texto : '';
  /** a etapa na tela; a de número `fim` é a conferência. Abre na primeira que falta */
  const [n, setN] = useState(() => { const k = etapas.findIndex(e => e.erro); return k < 0 ? fim : k; });
  const [andou, setAndou] = useState(false);
  const janela = useRef<HTMLDivElement>(null);
  const cabeca = useRef<HTMLHeadingElement>(null);
  const sair = () => { if (!enviando) fechar(); };
  useJanela(janela, sair);
  useEffect(() => { if (andou) cabeca.current?.focus(); }, [andou, n]);
  const irPara = (k: number, texto = '') => { setAviso({ texto, de: mexeu }); setAndou(true); setN(k); };
  const etapa = etapas[n] as EtapaDaJanela | undefined;

  /** uma resposta de agora pode desmentir uma etapa de antes: volta na primeira que não passa */
  function continuar() {
    const k = etapas.findIndex((e, i) => i <= n && e.erro);
    if (k < 0) irPara(n + 1); else irPara(k, etapas[k].erro);
  }
  async function mandar() {
    if (enviando) return;
    setEnviando(true); setAviso({ texto: '', de: mexeu });
    const problema = await enviar();
    if (problema) { setAviso({ texto: problema, de: mexeu }); setEnviando(false); }
  }

  return createPortal(
    <div className="modal-overlay cli-rec-fundo" onMouseDown={e => { if (e.target === e.currentTarget) sair(); }}>
      <div ref={janela} className={('cli-app cli-rec cli-docs cli-por-etapas ' + classe).trim()} role="dialog" aria-modal="true" aria-labelledby="cli-etapas-titulo">
        <div className="cli-docs-topo">
          <header>
            <h2 id="cli-etapas-titulo">{titulo}</h2>
            <BotaoFechar onClick={sair} />
          </header>
          <div className="cli-docs-comp"><span>{etapa ? 'Etapa ' + (n + 1) + ' de ' + fim : 'Conferência'}</span></div>
          <span className="cli-envio-passos" aria-hidden="true">{etapas.map((e, k) => <i key={e.id} className={(e.erro ? '' : 'feito') + (k === n ? ' atual' : '')} />)}</span>
        </div>
        <form id="cli-etapas-form" key={n} className="cli-docs-corpo" noValidate onSubmit={e => { e.preventDefault(); if (etapa) continuar(); else void mandar(); }}>
          <h3 ref={cabeca} tabIndex={-1}>{etapa ? <><span className="cli-docs-logo" aria-hidden="true"><Icone nome={etapa.icone} width={26} height={26} /></span>{etapa.nome}</> : conferir}</h3>
          {etapa ? etapa.campos : <>
            <ul>
              {etapas.map((e, k) => (
                <li key={e.id} className="cli-docs-grupo">
                  <button type="button" className="cli-rec-linha" onClick={() => irPara(k)}>
                    <span className="cli-docs-logo" aria-hidden="true"><Icone nome={e.icone} width={26} height={26} /></span>
                    <span className="cli-rec-nome"><b>{e.nome}</b>{e.resumo && <small>{e.resumo}</small>}</span>
                    {!e.erro && <span className="cli-docs-marca feita" role="img" aria-label="Preenchida"><Icone nome="check" width={14} height={14} /></span>}
                    <Icone nome="chevronRight" width={18} height={18} className="cli-docs-seta" />
                  </button>
                </li>
              ))}
            </ul>
            {noFim}
          </>}
        </form>
        <footer>
          {erro && <p className="cli-rec-erro" role="alert">{erro}</p>}
          {n > 0 && <button type="button" className="cli-q-pilula" disabled={enviando} onClick={() => irPara(n - 1)}>Voltar</button>}
          <button type="submit" form="cli-etapas-form" className="cli-q-pilula principal" disabled={enviando}>{etapa ? 'Continuar' : enviando ? 'Enviando…' : rotuloDoEnvio}</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
