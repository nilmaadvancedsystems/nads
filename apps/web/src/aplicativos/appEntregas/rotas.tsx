// Rotas do app do Entregas (01/12/2026, 2ª versão): a casca com as abas de baixo — /app (a Rota), /app/nova (Nova entrega),
// /app/painel (o Painel), /app/clientes, /app/mais e, por ela, /app/honorarios. A Nova entrega é a tela do nads (todas as funções), no
// visual do app (appEntregas.css, .appx-nads).
import { Navigate, type RouteObject } from 'react-router';
import { AppEntregas } from './AppEntregas';
import { CascaDoApp } from './casca/CascaDoApp';
import { ClientesNoCelular } from './telas/ClientesNoCelular';
import { DigitalizarNoCelular } from './telas/DigitalizarNoCelular';
import { HonorariosNoCelular } from './telas/HonorariosNoCelular';
import { MaisNoCelular } from './telas/MaisNoCelular';
import { NovaNoCelular } from './telas/NovaNoCelular';
import { PainelNoCelular } from './telas/PainelNoCelular';
import { RotaNoCelular } from './telas/RotaNoCelular';

export const rotasAppEntregas: RouteObject[] = [
  {
    path: '/app',
    element: <AppEntregas />,
    children: [{
      element: <CascaDoApp />,
      children: [
        { index: true, element: <RotaNoCelular /> },
        { path: 'nova', element: <NovaNoCelular /> },
        { path: 'painel', element: <PainelNoCelular /> },
        { path: 'clientes', element: <ClientesNoCelular /> },
        { path: 'mais', element: <MaisNoCelular /> },
        // os honorários do mês (a aba Honorários do entregas.html; o admin e o office boy, pela aba Mais)
        { path: 'honorarios', element: <HonorariosNoCelular /> },
        // o digitalizador rápido (23/12/2026): as guias fotografadas vão para a pasta do cliente e para a rota (pela aba Mais)
        { path: 'digitalizar', element: <DigitalizarNoCelular /> },
        { path: '*', element: <Navigate to="/app" replace /> },
      ],
    }],
  },
];
