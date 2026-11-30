// @vitest-environment jsdom
// O X do aviso na linha (30/11/2026: "não tem um botão de limpar também"): o Alerta passava o onFechar com o nome errado
// para a caixa da linha, e o X nunca aparecia (a faixa "Uma gravação não subiu" do Entregas ficava sem como limpar).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Alerta } from './componentes';

afterEach(cleanup);

describe('o aviso na linha', () => {
  it('com onFechar, mostra o X e ele fecha', () => {
    const fechar = vi.fn();
    render(<Alerta naLinha titulo="Uma gravação não subiu" texto="19 registros" onFechar={fechar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(fechar).toHaveBeenCalledTimes(1);
  });
  it('sem onFechar, não tem X', () => {
    render(<Alerta naLinha titulo="Sincronizando." texto="1 registro esperando" />);
    expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull();
  });
});
