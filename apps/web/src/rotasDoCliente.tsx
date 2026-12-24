// As rotas do site da Área do Cliente (cliente-nilma, cliente.nilmacontabilidade.com; 17/10/2026). No build desse site
// (VITE_APLICATIVO=cliente) o main.tsx recebe ESTE arquivo no lugar do rotas.tsx (o plugin nads-rotas-proprias do
// vite.config.ts): assim o pacote que vai para o cliente não leva nenhuma tela, rota nem dado da equipe — só a Área do
// Cliente. /cliente (sem token) é a entrada com e-mail e senha.
import { createBrowserRouter, Navigate } from 'react-router';
import { rotasCliente } from './aplicativos/cliente/rotas';
import { rotasMandei } from './aplicativos/mandei/rotas';
import { rotasSimulador } from './aplicativos/simulador/rotas';
import { AreaDoCliente } from './aplicativos/cliente/telas/AreaDoCliente';

document.title = 'Área do Cliente — Nilma';

export const roteador = createBrowserRouter([
  ...rotasCliente,
  // o formulário do Mandei (11/11/2026): o Responder da Visão geral abre o ticket aqui mesmo (só o formulário, sem nada da equipe)
  ...rotasMandei,
  // o Simulador de jornada da EC 141, aberto para mandar aos clientes (02/12/2026)
  ...rotasSimulador,
  // (24/12/2026) a Área fica em dois endereços. No do site da contabilidade (nilmacontabilidade.com) a raiz é do site e a
  // Área começa em /cliente: lá esta rota "/" nunca é pedida. No endereço só da Área (cliente.nilmacontabilidade.com) a raiz
  // abre a Área, como sempre. Por isso o endereço que não existe vai para /cliente, a entrada da Área, e não para a raiz
  { path: '/', element: <AreaDoCliente /> },
  { path: '*', element: <Navigate to="/cliente" replace /> },
]);
