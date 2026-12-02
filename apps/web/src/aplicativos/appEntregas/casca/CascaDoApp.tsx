// A casca do app do Entregas (01/12/2026, 2ª versão): o topo (o título da aba, a linha de apoio e as ações que a tela põe lá,
// como o "Adicionar à rota" da Nova entrega), o conteúdo e a barra de abas embaixo, como um app do Android. Um lugar só para
// as janelas da entrega (as telas do nads que trazem o delas usam este); a parada, as paradas juntas e a página do cliente
// abrem nas telas cheias do app (TelaDaEntrega, TelaDasJuntas, ClienteNoCelular), e também a entrega feita, Corrigir
// localização e os lembretes depois de entregar (TelasMenores) e as de apoio (TelasDeApoio: assinar no celular do cliente,
// Ler guia, a meta, sem entrega, o link do cliente, aglutinar e copiar). Todas as janelas da entrega têm a versão do app. A barra de cima do Android fica da cor do topo.
import { Icone } from '@nads/ui';
import { useEffect, type ReactNode } from 'react';
import { Outlet } from 'react-router';
import { LugarDasAcoes, TopoProvider } from '../../../comum/topo';
import { JanelasDasEntregas, type DesenhoDaJanela } from '../../tarefas/telas/entregas/JanelasDasEntregas';
import { pintarBarraDeStatus } from '../dados/aparelho';
import { ClienteNoCelular } from '../telas/ClienteNoCelular';
import { TelaDaEntrega } from '../telas/TelaDaEntrega';
import { TelaDasJuntas } from '../telas/TelaDasJuntas';
import { AglutinarNoCelular, AssinarNoCelularNoCelular, LerGuiaNoCelular, LinkDoClienteNoCelular, MetaNoCelular, ParaCopiarNoCelular, SemEntregaNoCelular } from '../telas/TelasDeApoio';
import { CorrigirLocalNoCelular, EntregaFeitaNoCelular, LembretesNoCelular } from '../telas/TelasMenores';
import { useCascaDoApp } from './useCascaDoApp';

const desenhar: DesenhoDaJanela = j => {
  if (j.tipo === 'parada') return <TelaDaEntrega entrega={j.entrega} assinatura={j.assinatura} />;
  if (j.tipo === 'juntas') return <TelaDasJuntas titulo={j.titulo} lista={j.entregas} />;
  if (j.tipo === 'cliente') return <ClienteNoCelular clienteId={j.clienteId} consulta={j.consulta} aba={j.aba} />;
  if (j.tipo === 'entrega') return <EntregaFeitaNoCelular entrega={j.entrega} nome={j.nome} clienteId={j.clienteId} voltar={j.voltar} />;
  if (j.tipo === 'corrigirLocal') return <CorrigirLocalNoCelular clienteId={j.clienteId} voltar={j.voltar} />;
  if (j.tipo === 'lembretes') return <LembretesNoCelular clientes={j.clientes} />;
  if (j.tipo === 'assinarNoCelular') return <AssinarNoCelularNoCelular entrega={j.entrega} />;
  if (j.tipo === 'lerGuia') return <LerGuiaNoCelular />;
  if (j.tipo === 'meta') return <MetaNoCelular />;
  if (j.tipo === 'semEntrega') return <SemEntregaNoCelular ids={j.ids} />;
  if (j.tipo === 'link') return <LinkDoClienteNoCelular clienteId={j.clienteId} />;
  if (j.tipo === 'aglutinar') return <AglutinarNoCelular clienteId={j.clienteId} voltar={j.voltar} />;
  if (j.tipo === 'copiar') return <ParaCopiarNoCelular titulo={j.titulo} texto={j.texto} />;
  return null;
};

export function CascaDoApp() {
  return (
    <TopoProvider>
      <JanelasDasEntregas desenhar={desenhar}>
        <Casca><Outlet /></Casca>
      </JanelasDasEntregas>
    </TopoProvider>
  );
}

function Casca({ children }: { children: ReactNode }) {
  const vm = useCascaDoApp();
  // a barra do Android acompanha o tema do nads (claro ou escuro): a cor é a do topo do app
  useEffect(() => {
    const topo = document.querySelector('.appx-topo');
    if (!topo) return;
    const cor = getComputedStyle(topo).backgroundColor;
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(cor);
    if (!m) return;
    const [r, g, b] = [m[1], m[2], m[3]].map(Number);
    const hex = '#' + [r, g, b].map(n => n.toString(16).padStart(2, '0')).join('');
    pintarBarraDeStatus(hex, r * 0.299 + g * 0.587 + b * 0.114 < 140);
  }, []);
  return (
    <div className="appx" data-aba={vm.aba}>
      <header className="appx-topo">
        {vm.voltar && <button type="button" className="appx-botao-redondo" aria-label="Voltar" onClick={vm.voltar}><Icone nome="chevronLeft" /></button>}
        <div className="appx-topo-textos">
          <h1><span className="appx-topo-titulo">{vm.titulo}</span>{vm.exemplos && <span className="appx-selo-exemplo">Exemplos</span>}</h1>
          {vm.sub && <p>{vm.sub}</p>}
        </div>
        <div className="appx-topo-acoes"><LugarDasAcoes /></div>
      </header>
      <main className="appx-conteudo">{children}</main>
      <nav className="appx-abas" aria-label="Abas do app">
        {vm.abas.map(a => (
          <button key={a.id} type="button" className={'appx-aba' + (a.ativa ? ' ativa' : '')} aria-current={a.ativa ? 'page' : undefined} onClick={a.ir}>
            <span className="appx-aba-icone"><Icone nome={a.icone} />{a.selo && <span className="appx-aba-selo">{a.selo}</span>}</span>
            <span className="appx-aba-rotulo">{a.rotulo}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
