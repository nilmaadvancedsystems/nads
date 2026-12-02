// A rota do Simulador de jornada (02/12/2026: "quero que seja um pagina separada do nads, e para mandar aos clientes"):
// /simulador-jornada, sem login e sem nada do sistema do escritório. Fica no site da Área do Cliente e no do nads.
import type { RouteObject } from 'react-router';
import { NaEspera, pedaco } from '../../comum/pedaco';

// um pedaço à parte: só baixa quando alguém abre o link
const SimuladorDeJornada = pedaco(() => import('./telas/SimuladorDeJornada'), 'SimuladorDeJornada');

export const rotasSimulador: RouteObject[] = [
  { path: '/simulador-jornada', element: <NaEspera inteira><SimuladorDeJornada /></NaEspera> },
];
