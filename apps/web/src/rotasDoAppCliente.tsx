// As rotas do app da Área do Cliente para Android (02/12/2026; apps/app-cliente). No build do app (VITE_APLICATIVO=app-cliente) o
// main.tsx recebe ESTE arquivo no lugar do rotas.tsx (o plugin nads-rotas-proprias do vite.config.ts): a Área do Cliente inteira
// (as mesmas rotas do site, rotasDoCliente.tsx: a Área, o Mandei e o Simulador) por baixo da camada do Android (NativoDoCliente), e a entrada do app na raiz.
import { createBrowserRouter, Navigate } from 'react-router';
import { NativoDoCliente } from './aplicativos/appCliente/NativoDoCliente';
import { EntradaDoApp } from './aplicativos/appCliente/telas/EntradaDoApp';
import { rotasCliente } from './aplicativos/cliente/rotas';
import { rotasMandei } from './aplicativos/mandei/rotas';
import { rotasSimulador } from './aplicativos/simulador/rotas';
import { ErroDaTela } from './comum/ErroDaTela';

document.title = 'Nilma';

export const roteador = createBrowserRouter([
  {
    element: <NativoDoCliente />,
    errorElement: <ErroDaTela />,
    children: [
      { path: '/', element: <EntradaDoApp /> },
      // a Área sem empresa (no site, "use o link que o escritório mandou"): no app, a entrada
      { path: '/cliente', element: <Navigate to="/" replace /> },
      ...rotasCliente.filter(r => r.path !== '/cliente'),
      // como no site da Área: o formulário do Mandei (o Responder da Visão geral) e o Simulador de jornada
      ...rotasMandei,
      ...rotasSimulador,
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
