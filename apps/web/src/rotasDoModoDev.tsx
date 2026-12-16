// A Área do Cliente e a Central dos robôs dentro do nads, no modo desenvolvedor (Vitor, 13/11/2026: "quero que a Área do
// Cliente e a do robô estejam no modo dev do nads"; "um botão que só aparece ou funciona no modo dev que fica lá no nads,
// pode colocar como um módulo pra quem tá no modo dev"). O botão é o módulo Desenvolvedor da gaveta ☰ da Tarefas
// (telas/desenvolvedor); daqui vêm as rotas que ele abre, as mesmas dos sites deles: /cliente/<token>/<aba> e /robos/*.
//
// No site da Tarefas (exigir), as rotas só abrem com o modo desenvolvedor ligado; desligado, o endereço volta para a
// Tarefas. No npm run dev com todos os aplicativos, abrem sempre, como antes. Com o modo ligado, as telas leem o banco de
// verdade e nada é gravado: as travas ficam nos repositórios (a Área do Cliente: travaDoModoDev.ts; a Central: guardar e
// guardarPedido), e a faixa azul no canto lembra disso e leva de volta ao módulo.
// A Central dos robôs mudou em 09/12/2026 ("deixa disponível apenas para desenvolvedores, em configurações"): o botão fica
// nas Configurações e ela abre para quem tem o papel Desenvolvedor, mesmo com o modo desligado (aí os comandos valem).
//
// O caminho é só de ida: a Tarefas leva as telas do cliente e dos robôs (em pedaços à parte, que só baixam quando abertos);
// o site do cliente (rotasDoCliente.tsx) e o dos robôs (rotasDosRobos.tsx) continuam sem nada daqui.
import type { ReactNode } from 'react';
import { Navigate, useNavigate, type RouteObject } from 'react-router';
import { Icone } from '@nads/ui';
import { useAvisoDeBloqueio, useModoDesenvolvedor } from './comum/modoDesenvolvedor';
import { NaEspera, pedaco } from './comum/pedaco';

const AreaDoCliente = pedaco(() => import('./aplicativos/cliente/telas/AreaDoCliente'), 'AreaDoCliente');
// a página própria de criar a senha da Área do Cliente (19/11/2026)
const CriarSenha = pedaco(() => import('./aplicativos/cliente/telas/CriarSenha'), 'CriarSenha');
const AppRobos = pedaco(() => import('./aplicativos/robos/AppRobos'), 'AppRobos');
const Central = pedaco(() => import('./aplicativos/robos/casca/Central'), 'Central');

/** O módulo Desenvolvedor da Tarefas (para onde a faixa da Área do Cliente volta). */
export const CAMINHO_DO_MODULO_DEV = '/tarefas/desenvolvedor/sites';
/** A Central dos robôs nas Configurações (09/12/2026; para onde a faixa da Central volta). */
export const CAMINHO_DA_CENTRAL_NO_NADS = '/tarefas/cadastro/robos';

/** A faixa do canto: o caminho de volta ao nads e, no modo desenvolvedor, o lembrete de que nada é gravado. */
function FaixaDoModoDev({ voltar = CAMINHO_DO_MODULO_DEV, dev = true }: { voltar?: string; dev?: boolean }) {
  const ir = useNavigate();
  return (
    // no alto, com o Voltar à esquerda (Vitor, 13/11/2026: "Voltar sempre lado esquerdo superior, sempre! na aplicacao toda")
    <div className="faixa-modo-dev" role="status">
      <button type="button" className="btn" onClick={() => ir(voltar)}>
        <Icone nome="chevronLeft" width={14} height={14} />Voltar ao nads
      </button>
      {dev
        ? <span className="faixa-modo-dev-txt"><b>Modo desenvolvedor</b><small>Lê o banco; nada é gravado nem enviado.</small></span>
        : <span className="faixa-modo-dev-txt"><b>Central dos robôs</b><small>Só para desenvolvedores. Os comandos valem de verdade.</small></span>}
    </div>
  );
}

function NoModoDev({ exigir, children }: { exigir: boolean; children: ReactNode }) {
  const [dev] = useModoDesenvolvedor();
  // o pedido recusado pela trava (enviar, solicitar, comandar um robô): o aviso em cima, como na Tarefas
  useAvisoDeBloqueio();
  if (!dev) return exigir ? <Navigate to="/tarefas" replace /> : <>{children}</>;
  return <><FaixaDoModoDev />{children}</>;
}

/**
 * A Central dos robôs no nads (09/12/2026: "deixa disponível apenas para desenvolvedores, em configurações"). No site da
 * Tarefas (exigir), abre para quem tem o papel Desenvolvedor, com o modo ligado ou não (AppRobos soDesenvolvedor); com o modo
 * ligado, só olhar, como antes. No npm run dev com todos os aplicativos, abre sempre.
 */
function CentralNoNads({ exigir }: { exigir: boolean }) {
  const [dev] = useModoDesenvolvedor();
  useAvisoDeBloqueio();
  const app = <NaEspera inteira><AppRobos soDesenvolvedor={exigir} /></NaEspera>;
  if (!exigir && !dev) return app;
  return <><FaixaDoModoDev voltar={CAMINHO_DA_CENTRAL_NO_NADS} dev={dev} />{app}</>;
}

const cliente = <NaEspera inteira><AreaDoCliente /></NaEspera>;
const central = <NaEspera inteira><Central /></NaEspera>;

/** As rotas da Área do Cliente e da Central dos robôs no nads. exigir: só abrem com o modo desenvolvedor ligado. */
export function rotasDoModoDev(exigir: boolean): RouteObject[] {
  const noModo = (tela: ReactNode) => <NoModoDev exigir={exigir}>{tela}</NoModoDev>;
  return [
    { path: '/cliente/senha', element: noModo(<NaEspera inteira><CriarSenha /></NaEspera>) },
    { path: '/cliente/:token/:aba?', element: noModo(cliente) },
    { path: '/cliente', element: noModo(cliente) },
    {
      path: '/robos',
      element: <CentralNoNads exigir={exigir} />,
      children: [
        { index: true, element: central },
        { path: '*', element: central },
      ],
    },
  ];
}
