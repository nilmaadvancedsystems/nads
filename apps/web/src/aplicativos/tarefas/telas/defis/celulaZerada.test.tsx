// @vitest-environment jsdom
// O zero digitado na planilha (um traço na tela) se apaga; o zero calculado não grava ao sair do campo (30/12/2026).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Folha } from '../drive/VisualizadorDePlanilha';
import { textoNoCampo } from './useModuloDefis';

afterEach(cleanup);
const celula = (coluna: number) => ({ coluna, texto: '–', numero: true, colunas: 1, linhas: 1 });
const aba = { nome: 'DRE', totalDeLinhas: 5, colunas: [{ letra: 'A', largura: 80 }, { letra: 'B', largura: 80 }], linhas: [{ numero: 5, altura: 20, celulas: [celula(0), celula(1)] }] };

it('apagar o zero digitado avisa a tela; sair sem mexer, não', () => {
  const aoEditar = vi.fn();
  render(<Folha aba={aba} semReguas editavel={() => true} noCampo={e => textoNoCampo({ 'DRE!A5': 0 }, 'DRE!' + e)} aoEditar={aoEditar} />);
  const abrir = (k: number) => { fireEvent.click(screen.getAllByRole('cell')[k]); return screen.getByRole('textbox') as HTMLInputElement; };
  expect(abrir(0).value).toBe('0,00');
  fireEvent.blur(screen.getByRole('textbox'));
  expect(abrir(1).value).toBe('');
  fireEvent.blur(screen.getByRole('textbox'));
  expect(aoEditar).not.toHaveBeenCalled();
  const campo = abrir(0);
  fireEvent.change(campo, { target: { value: '' } });
  fireEvent.keyDown(campo, { key: 'Enter' });
  expect(aoEditar).toHaveBeenCalledWith('A5', '');
});
