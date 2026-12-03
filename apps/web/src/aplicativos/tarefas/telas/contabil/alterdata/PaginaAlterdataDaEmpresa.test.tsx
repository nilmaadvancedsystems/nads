// @vitest-environment jsdom
// A troca da página Alterdata da empresa: só no modo desenvolvedor a nova entra no lugar da de pedir ao robô.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PaginaAlterdataDaEmpresa } from './PaginaAlterdataDaEmpresa';

const estado = vi.hoisted(() => ({ dev: false, vista: 'balancete' as 'balancete' | 'pedidos' }));
vi.mock('./useBalanceteNaEmpresa', () => ({ useBalanceteNaEmpresa: () => ({ dev: estado.dev, vista: estado.vista, setVista: () => {}, codigo: 292, competencia: '2026-09', setCompetencia: () => {} }) }));
vi.mock('./AlterdataDaEmpresa', () => ({ AlterdataDaEmpresa: () => <p>tela de pedir ao robô</p> }));
vi.mock('./BalanceteDoAlterdata', () => ({ BalanceteDoAlterdata: ({ codigo }: { codigo: number }) => <p>balancete guardado da {codigo}</p> }));
vi.mock('@nads/ui', () => ({ Segmentado: () => null, SeletorMes: () => null, Vazio: () => null }));

afterEach(cleanup);

describe('página Alterdata da empresa aberta', () => {
  it('fora do modo desenvolvedor, continua a de pedir ao robô', () => {
    estado.dev = false;
    render(<PaginaAlterdataDaEmpresa />);
    expect(screen.queryByText('tela de pedir ao robô')).not.toBeNull();
    expect(screen.queryByText(/balancete guardado/)).toBeNull();
  });
  it('no modo desenvolvedor, o balancete guardado entra no lugar', () => {
    estado.dev = true;
    render(<PaginaAlterdataDaEmpresa />);
    expect(screen.queryByText('balancete guardado da 292')).not.toBeNull();
    expect(screen.queryByText('tela de pedir ao robô')).toBeNull();
  });
  it('no modo desenvolvedor, a aba de pedidos traz a página de pedir ao robô', () => {
    estado.dev = true;
    estado.vista = 'pedidos';
    render(<PaginaAlterdataDaEmpresa />);
    expect(screen.queryByText('tela de pedir ao robô')).not.toBeNull();
    expect(screen.queryByText(/balancete guardado/)).toBeNull();
  });
});
