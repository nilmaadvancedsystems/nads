// Recalcular guia vencida (29/12/2026, o Vitor: "Abre uma popup que vai listar os impostos, o usuario consegue selecionar uma
// data para todos, ou uma data para cada um... Mas vai ter uma tela anterior para avisar qual imposto ele quer calcular"):
// primeiro marca os impostos, depois o dia. O pedido vai para o escritório como solicitação (aparece em Pedidos).
import { BotaoFechar, CampoDataComCalendario, Segmentado, useJanela } from '@nads/ui';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { erroDaData, type ItemDoRecalculo } from '../dados/recalculo';
import type { TipoDoQuadradinho } from '../dados/areaCliente';
import { SiglaDaGuia } from './SiglaDaGuia';
import './janelaDeRecalculo.css';

export interface GuiaParaRecalcular { id: string; tipo: TipoDoQuadradinho | null; nome: string; ref: string; valor: string }

export function JanelaDeRecalculo({ guias, marcadas: doInicio, umaSo, hoje, fechar, pedir }: {
  guias: GuiaParaRecalcular[]; marcadas: readonly string[];
  /** veio dos três pontinhos de uma guia: o imposto já está escolhido, abre direto no dia (o Voltar mostra os outros) */
  umaSo?: boolean;
  /** 'aaaa-mm-dd' */
  hoje: string;
  fechar: () => void; pedir: (itens: ItemDoRecalculo[]) => Promise<void>;
}) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  const hojeEscrito = hoje.slice(8, 10) + '/' + hoje.slice(5, 7) + '/' + hoje.slice(0, 4);
  const [passo, setPasso] = useState<'quais' | 'quando'>(umaSo ? 'quando' : 'quais');
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(() => new Set(doInicio));
  const [jeito, setJeito] = useState<'todas' | 'cada'>('todas');
  const [paraTodas, setParaTodas] = useState(hojeEscrito);
  const [deCada, setDeCada] = useState<Readonly<Record<string, string>>>({});
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const escolhidas = guias.filter(g => marcadas.has(g.id));
  const cada = jeito === 'cada' && escolhidas.length > 1;
  const dataDe = (id: string) => (cada ? deCada[id] ?? paraTodas : paraTodas);
  const marcar = (id: string) => setMarcadas(m => { const n = new Set(m); if (!n.delete(id)) n.add(id); return n; });
  const bloqueado = (dia: string) => (dia < hoje ? 'Escolha de hoje em diante' : null);

  async function enviar() {
    const problema = escolhidas.map(g => erroDaData(dataDe(g.id), hoje)).find(Boolean);
    if (problema) { setErro(problema); return; }
    setErro(''); setEnviando(true);
    try { await pedir(escolhidas.map(g => ({ nome: g.nome, ref: g.ref, valor: g.valor, data: dataDe(g.id) }))); }
    finally { setEnviando(false); }
  }

  return createPortal(
    <div className="modal-overlay cli-rec-fundo" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={janela} className="cli-app cli-rec" role="dialog" aria-modal="true" aria-labelledby="cli-rec-titulo">
        <header>
          <h2 id="cli-rec-titulo">{passo === 'quais' ? 'Qual imposto recalcular?' : 'Para pagar em que dia?'}</h2>
          <BotaoFechar onClick={fechar} />
        </header>
        {passo === 'quais' ? (
          <ul>
            {guias.map(g => (
              <li key={g.id}>
                <label className="cli-rec-linha">
                  <input type="checkbox" checked={marcadas.has(g.id)} onChange={() => marcar(g.id)} />
                  {g.tipo && <SiglaDaGuia tipo={g.tipo} tamanho={32} />}
                  <span className="cli-rec-nome"><b>{g.nome}</b><small>{g.ref}</small></span>
                  <span className="cli-rec-valor">{g.valor}</span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <>
            {escolhidas.length > 1 && <Segmentado valor={jeito} onMudar={setJeito} opcoes={[{ valor: 'todas', rotulo: 'Mesmo dia para todos' }, { valor: 'cada', rotulo: 'Um dia para cada' }]} />}
            {!cada && <div className="cli-rec-dia"><CampoDataComCalendario rotulo="Dia do pagamento" valor={paraTodas} onMudar={setParaTodas} bloqueado={bloqueado} /></div>}
            <ul>
              {escolhidas.map(g => (
                <li key={g.id} className="cli-rec-linha">
                  {g.tipo && <SiglaDaGuia tipo={g.tipo} tamanho={32} />}
                  <span className="cli-rec-nome"><b>{g.nome}</b><small>{g.ref}</small></span>
                  {cada ? <CampoDataComCalendario rotulo={'Dia do pagamento de ' + g.nome} valor={dataDe(g.id)} onMudar={v => setDeCada(d => ({ ...d, [g.id]: v }))} bloqueado={bloqueado} />
                    : <span className="cli-rec-valor">{g.valor}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
        {erro && <p className="cli-rec-erro" role="alert">{erro}</p>}
        <footer>
          {passo === 'quando' && <button type="button" className="cli-q-pilula" onClick={() => { setPasso('quais'); setErro(''); }}>Voltar</button>}
          {passo === 'quais'
            ? <button type="button" className="cli-q-pilula principal" disabled={!escolhidas.length} onClick={() => setPasso('quando')}>Continuar</button>
            : <button type="button" className="cli-q-pilula principal" disabled={enviando} onClick={() => { void enviar(); }}>{enviando ? 'Enviando…' : 'Pedir ao escritório'}</button>}
        </footer>
      </div>
    </div>,
    document.body,
  );
}
