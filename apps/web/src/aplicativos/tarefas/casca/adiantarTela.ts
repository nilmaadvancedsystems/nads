// A tela baixada antes do clique (22/12/2026, "os loadings tao muito lentos"): quando o mouse para num item do menu, o arquivo da
// tela dele já começa a vir. Só o arquivo: os dados do banco continuam sendo lidos quando a tela abre (nenhuma leitura a mais).
// Quem sabe qual é a tela de cada página é a rota (AplicacaoAberta), que se registra aqui.
import type { ReactNode } from 'react';
import { adiantarPedacos } from '../../../comum/pedaco';
import type { IdAplicacao } from './navegacao';

/** quanto o mouse fica em cima antes de baixar: passar por cima do menu inteiro não baixa tudo */
export const PARADO_MS = 60;

let telaDe: ((app: IdAplicacao, pagina: string) => ReactNode) | null = null;
export const registrarTelas = (f: typeof telaDe) => { telaDe = f; };

let relogio: ReturnType<typeof setTimeout> | undefined;
export function adiantarTela(app: IdAplicacao, pagina: string): void {
  clearTimeout(relogio);
  relogio = setTimeout(() => { if (telaDe && navigator.onLine) void adiantarPedacos(telaDe(app, pagina)); }, PARADO_MS);
}
