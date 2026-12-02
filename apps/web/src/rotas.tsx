// Rotas do nads: cada aplicativo com as suas rotas (aplicativos/<app>/rotas.tsx). O Concilia aí, o Conciliadorzinho e o
// Extratudo saíram (Vitor, 06/11/2026: "não quero essas aplicações rodando externas, deixa apenas nas etapas"): as
// ferramentas deles ficam só nas etapas da Tarefa (aplicativos/tarefas/etapas).
//   Conversor .................... /conversor/<etapa>  (extrato → .xls)
//   Tarefas ...................... /tarefas/<aplicação>/<página>  e  /tarefas/executar/<código>/<competência>
//   Área do Cliente .............. /cliente/<token>/<aba>  (o link secreto da empresa, Vitor, 16/10/2026)
//   Admin ........................ /admin/<página>  (só para admin: o robô, o uso, a saúde do banco; Vitor, 21/10/2026)
//   Central dos robôs ............ /robos, /robos/robo/<id>/<aba>  (só para admin; Vitor, 07/11/2026)
//   App do Entregas .............. /app  (a rota no celular do office boy; o app Android, apps/app-entregas, 01/12/2026)
// São caminhos de verdade na URL; a hospedagem (firebase.json) reescreve qualquer caminho para index.html.
//
// VITE_APLICATIVO=<id> gera um site com UM aplicativo só (o link de cada um): as rotas dos outros
// nem entram, e a raiz leva direto a ele. Sem a variável, entram todos.
//
// "Nem entram" de verdade (revisão da UI, 18/10/2026): antes a tabela abaixo citava as rotas de todos, e o site da Tarefas
// levava junto a Área do Cliente e o Conversor. Agora cada aplicativo só é citado quando o site é
// dele: a comparação com o VITE_APLICATIVO vira true/false na compilação (como em componentes/rotas.tsx) e o código dos
// outros nem é gerado.
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { rotasAdmin } from './aplicativos/admin/rotas';
import { rotasAppEntregas } from './aplicativos/appEntregas/rotas';
import { rotasComponentes } from './aplicativos/componentes/rotas';
import { rotasCliente } from './aplicativos/cliente/rotas';
import { rotasConversor } from './aplicativos/conversor/rotas';
import { rotasTarefas } from './aplicativos/tarefas/rotas';
import { rotasMandei } from './aplicativos/mandei/rotas';
import { rotasSimulador } from './aplicativos/simulador/rotas';
import { rotasRobos } from './aplicativos/robos/rotas';
import { ErroDaTela } from './comum/ErroDaTela';
import { rotasDoModoDev } from './rotasDoModoDev';
import { NOMES_DOS_APLICATIVOS, tituloDoAplicativo } from './nomesDosAplicativos';

const SO = import.meta.env.VITE_APLICATIVO || '';
const TODOS = !SO;
const APLICATIVOS: Record<string, { nome: string; rotas: RouteObject[]; raiz: string }> = {
  // o catálogo de todas as peças do nads (Vitor, 02/10/2026), num link à parte
  componentes: { nome: NOMES_DOS_APLICATIVOS['componentes'], rotas: SO === 'componentes' ? rotasComponentes : [], raiz: '/componentes' },
  // extrato do banco → .xls no layout do escritório, num link à parte e sem banco de dados (Vitor, 06/10/2026)
  conversor: { nome: NOMES_DOS_APLICATIVOS['conversor'], rotas: SO === 'conversor' ? rotasConversor : [], raiz: '/conversor' },
  // o formulário do cliente (o link do ticket do Mandei, Vitor, 07/10/2026), num site próprio
  mandei: { nome: NOMES_DOS_APLICATIVOS['mandei'], rotas: SO === 'mandei' ? rotasMandei : [], raiz: '/mandei' },
  // a Área do Cliente (Vitor, 16/10/2026): o link secreto de cada empresa, sem senha, num site próprio (fora da Tarefas)
  cliente: { nome: NOMES_DOS_APLICATIVOS['cliente'], rotas: SO === 'cliente' ? rotasCliente : [], raiz: '/cliente' },
  // o site só para admin (Vitor, 21/10/2026); no build do site, o rotasDoAdmin.tsx entra no lugar deste arquivo
  admin: { nome: NOMES_DOS_APLICATIVOS['admin'], rotas: SO === 'admin' ? rotasAdmin : [], raiz: '/admin' },
  // a Central dos robôs (Vitor, 07/11/2026): os robôs das três máquinas, num site próprio; no build do site, o rotasDosRobos.tsx
  robos: { nome: NOMES_DOS_APLICATIVOS['robos'], rotas: SO === 'robos' ? rotasRobos : [], raiz: '/robos' },
  // com a Área do Cliente e a Central dos robôs só no modo desenvolvedor (o módulo Desenvolvedor; 13/11/2026, rotasDoModoDev.tsx)
  tarefas: { nome: NOMES_DOS_APLICATIVOS['tarefas'], rotas: SO === 'tarefas' ? [...rotasTarefas, ...rotasMandei, ...rotasSimulador, ...rotasDoModoDev(true)] : [], raiz: '/tarefas' },
};

const so = APLICATIVOS[SO];
// a tela que quebra mostra o ErroDaTela (revisão da UI, 18/10/2026), em todas as rotas de cima
const comErro = (rs: RouteObject[]): RouteObject[] => rs.map(r => (r.errorElement ? r : { ...r, errorElement: <ErroDaTela /> }));
if (so) document.title = tituloDoAplicativo(SO);

export const roteador = createBrowserRouter(comErro(so
  ? [...so.rotas, ...(so.raiz !== '/' ? [{ path: '/', element: <Navigate to={so.raiz} replace /> }] : []), { path: '*', element: <Navigate to={so.raiz} replace /> }]
  : !TODOS ? [] : [
    ...rotasConversor,
    ...rotasMandei,
    // o Simulador de jornada, aberto para mandar aos clientes (02/12/2026: "quero que seja um pagina separada do nads")
    ...rotasSimulador,
    // a Área do Cliente e a Central dos robôs abrem sempre aqui; no modo desenvolvedor, com a faixa de volta ao módulo
    ...rotasDoModoDev(false),
    ...rotasAdmin,
    ...rotasComponentes,
    // o app do Entregas (01/12/2026): no app Android o site é só ele (rotasDoAppEntregas.tsx); aqui, para ver no navegador
    ...rotasAppEntregas,
    ...rotasTarefas,
    { path: '/', element: <Navigate to="/tarefas" replace /> },
    { path: '*', element: <Navigate to="/" replace /> },
  ]));
