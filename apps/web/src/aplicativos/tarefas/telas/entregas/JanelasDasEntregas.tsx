// O lugar das janelas da entrega de documentos (16/10/2026, a cópia fiel do Entregas: uma janela por vez, como o
// modalRoot de lá). Cada página do módulo põe a sua tela dentro dele; quem abre uma janela pede pelo useJanelasDasEntregas.
import { useContext, useMemo, useState, type ReactNode } from 'react';
import { ehDiretor } from '../../casca/navegacao';
import { useOperador } from '../../casca/operador';
import { CtxDasJanelas, type JanelaDaEntrega } from './contextoDasJanelas';

/** Quem põe as janelas pode desenhar algumas do seu jeito (o app do celular, 01/12/2026: a parada em tela cheia); null = a de sempre. */
export type DesenhoDaJanela = (j: JanelaDaEntrega) => ReactNode | null;
import { JanelaDaParada } from './JanelaDaParada';
import { JanelaDasJuntas } from './JanelaDasJuntas';
import { JanelaDoCliente } from './JanelaDoCliente';
import { JanelaAglutinar, JanelaCorrigirLocal, JanelaDaEntregaFeita, JanelaLinkDoCliente } from './JanelasDoCliente';
import { JanelaAssinarNoCelular, JanelaDaMeta, JanelaDosLembretes, JanelaLerGuia, JanelaParaCopiar, JanelaSemEntrega } from './JanelasPequenas';

export function JanelasDasEntregas({ children, desenhar }: { children: ReactNode; desenhar?: DesenhoDaJanela }) {
  // dentro de outro lugar das janelas (o app do celular põe um só para todas as telas), usa o de fora
  const deFora = useContext(CtxDasJanelas);
  return deFora ? <>{children}</> : <LugarDasJanelas desenhar={desenhar}>{children}</LugarDasJanelas>;
}

function LugarDasJanelas({ children, desenhar }: { children: ReactNode; desenhar?: DesenhoDaJanela }) {
  const [aberta, setAberta] = useState<JanelaDaEntrega | null>(null);
  // cada abertura ganha uma chave nova: abrir a mesma janela de novo (voltar do QR para a parada) remonta o quadro
  const [vez, setVez] = useState(0);
  const controle = useMemo(() => ({
    aberta,
    abrir: (j: JanelaDaEntrega) => { setAberta(j); setVez(v => v + 1); },
    fechar: () => setAberta(null),
  }), [aberta]);
  return (
    <CtxDasJanelas.Provider value={controle}>
      {children}
      {aberta && (desenhar?.(aberta) ? <JanelaPropria key={vez} j={aberta} desenhar={desenhar} /> : <Janela key={vez} j={aberta} />)}
    </CtxDasJanelas.Provider>
  );
}

function JanelaPropria({ j, desenhar }: { j: JanelaDaEntrega; desenhar: DesenhoDaJanela }) {
  return <>{desenhar(j)}</>;
}

function Janela({ j }: { j: JanelaDaEntrega }) {
  const diretor = ehDiretor(useOperador().operador);
  switch (j.tipo) {
    // quem não é Diretor não confirma entrega (06/11/2026): a parada abre só para ler
    case 'parada': return diretor
      ? <JanelaDaParada entrega={j.entrega} assinatura={j.assinatura} />
      : <JanelaDaEntregaFeita entrega={j.entrega} nome={j.entrega.clienteNome} clienteId={j.entrega.clienteId || null} voltar={null} />;
    case 'juntas': return <JanelaDasJuntas titulo={j.titulo} lista={j.entregas} />;
    case 'lembretes': return <JanelaDosLembretes clientes={j.clientes} />;
    case 'assinarNoCelular': return <JanelaAssinarNoCelular entrega={j.entrega} />;
    case 'lerGuia': return <JanelaLerGuia />;
    case 'cliente': return <JanelaDoCliente clienteId={j.clienteId} consulta={j.consulta} aba={j.aba} />;
    case 'entrega': return <JanelaDaEntregaFeita entrega={j.entrega} nome={j.nome} clienteId={j.clienteId} voltar={j.voltar} />;
    case 'corrigirLocal': return <JanelaCorrigirLocal clienteId={j.clienteId} voltar={j.voltar} />;
    case 'aglutinar': return <JanelaAglutinar clienteId={j.clienteId} voltar={j.voltar} />;
    case 'link': return <JanelaLinkDoCliente clienteId={j.clienteId} />;
    case 'meta': return <JanelaDaMeta />;
    case 'semEntrega': return <JanelaSemEntrega ids={j.ids} />;
    case 'copiar': return <JanelaParaCopiar titulo={j.titulo} texto={j.texto} />;
  }
}
