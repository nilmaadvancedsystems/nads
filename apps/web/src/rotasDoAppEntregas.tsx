// As rotas do app do Entregas para Android (01/12/2026; apps/app-entregas). No build do app (VITE_APLICATIVO=app-entregas) o
// main.tsx recebe ESTE arquivo no lugar do rotas.tsx (o plugin nads-rotas-proprias do vite.config.ts, o mesmo do Admin e da
// Central dos robôs): o pacote leva só a rota no celular, as janelas da entrega e o login.
import { createBrowserRouter, Navigate } from 'react-router';
import { rotasAppEntregas } from './aplicativos/appEntregas/rotas';
import { ErroDaTela } from './comum/ErroDaTela';

document.title = 'Entregas — Nilma';

export const roteador = createBrowserRouter([
  ...rotasAppEntregas.map(r => ({ ...r, errorElement: <ErroDaTela /> })),
  { path: '/', element: <Navigate to="/app" replace /> },
  { path: '*', element: <Navigate to="/app" replace /> },
]);
