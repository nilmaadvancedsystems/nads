// Rotas da Área do Cliente (Vitor, 16/10/2026): /cliente/<token>/<aba>. O link secreto de cada empresa, sem senha e sem
// nada do sistema do escritório. Por enquanto só com os dados de exemplo (token "exemplo").
import type { RouteObject } from 'react-router';
// a Área do Cliente toda no visual Cristal (dados/aparencia.ts liga ao carregar)
import './dados/aparencia';
import { AreaDoCliente } from './telas/AreaDoCliente';
import { CriarSenha } from './telas/CriarSenha';

export const rotasCliente: RouteObject[] = [
  // a revisão da UI (29/12/2026): só nos exemplos, o site de verdade não leva
  ...(import.meta.env.VITE_FONTE === 'banco' ? [] : [{ path: '/cliente/revisao', lazy: async () => ({ Component: (await import('./telas/Revisao')).Revisao }) },
    { path: '/cliente/ver-entrada', lazy: async () => ({ Component: (await import('./telas/VerEntrada')).VerEntrada }) },
    { path: '/cliente/ver-envio', lazy: async () => ({ Component: (await import('./telas/VerEnvio')).VerEnvio }) },
    { path: '/cliente/ver-animacoes', lazy: async () => ({ Component: (await import('./telas/VerAnimacoes')).VerAnimacoes }) }]),
  // a página própria de criar a senha (19/11/2026): o link do e-mail do Firebase cai aqui
  { path: '/cliente/senha', element: <CriarSenha /> },
  { path: '/cliente/:token/:aba?', element: <AreaDoCliente /> },
  { path: '/cliente', element: <AreaDoCliente /> },
];
