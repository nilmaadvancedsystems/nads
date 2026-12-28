// @vitest-environment jsdom
// O bloco Consultoria pelo chat: só para quem mexe na configuração do WhatsApp; o aviso sem o valor; e o Salvar com a confirmação.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { lerConsultoriaSalva, type ConsultoriaSalva, type OfertaDeConsultoria } from '../dados/consultoria';
import { ConsultoriaPeloChat } from './ConsultoriaPeloChat';

let salva: ConsultoriaSalva;
const repo = {
  consultoria: vi.fn(async () => ({ ...salva })),
  gravarConsultoria: vi.fn(async (o: OfertaDeConsultoria, por: string) => { salva = { ...o, atualizadoEm: '2026-12-23T20:00:00.000Z', atualizadoPor: por }; }),
};
vi.mock('../dados/repo', () => ({ conversasDoWhatsapp: () => repo }));

beforeEach(() => { salva = lerConsultoriaSalva(null); repo.consultoria.mockClear(); repo.gravarConsultoria.mockClear(); });
afterEach(cleanup);
const campo = (rotulo: string) => screen.getByRole('textbox', { name: rotulo }) as HTMLInputElement;

it('quem não mexe na configuração do WhatsApp não vê nem lê nada', async () => {
  const { container } = render(<ConsultoriaPeloChat por="Ana" pode={false} />);
  await act(async () => {});
  expect(container.innerHTML).toBe('');
  expect(repo.consultoria).not.toHaveBeenCalled();
});

it('vem desligada e sem o valor avisa o que a Sona vai dizer; com o valor, o aviso some', async () => {
  render(<ConsultoriaPeloChat por="Vitor" pode />);
  await act(async () => {});
  expect((screen.getByRole('switch') as HTMLInputElement).checked).toBe(false);
  expect(screen.queryByText('Sem o valor, a Sona diz que a Nilma passa antes de marcar.')).not.toBeNull();
  expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull();
  fireEvent.change(campo('Valor'), { target: { value: 'a combinar' } });
  expect(screen.queryByText('Sem o valor, a Sona diz que a Nilma passa antes de marcar.')).toBeNull();
  // o texto fica como ele digitou
  expect(campo('Valor').value).toBe('a combinar');
});

it('o Salvar pede a confirmação com o de → para e grava o que está na tela', async () => {
  render(<ConsultoriaPeloChat por="Vitor" pode />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('switch'));
  fireEvent.change(campo('Valor'), { target: { value: 'R$ 350,00' } });
  fireEvent.change(campo('Duração'), { target: { value: '1 hora' } });
  fireEvent.change(campo('Formato'), { target: { value: 'online ou presencial' } });
  fireEvent.change(campo('Forma de pagamento'), { target: { value: 'por Pix' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  expect(repo.gravarConsultoria).not.toHaveBeenCalled();
  const janela = screen.getByRole('alertdialog');
  expect(janela.textContent).toContain('Ligar a consultoria pelo chat?');
  expect(janela.textContent).toContain('Consultoria pelo chat: desligada → ligada');
  expect(janela.textContent).toContain('Valor: vazio → R$ 350,00');
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Ligar' })); });
  expect(repo.gravarConsultoria).toHaveBeenCalledWith({ ativa: true, valor: 'R$ 350,00', duracao: '1 hora', formato: 'online ou presencial', pagamento: 'por Pix' }, 'Vitor');
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull();
  expect(screen.queryByText(/Salvo por Vitor/)).not.toBeNull();
});

it('o Desfazer volta ao que estava gravado, e o banco que não deixa aparece na confirmação', async () => {
  salva = { ativa: true, valor: 'R$ 350,00', duracao: '', formato: '', pagamento: '', atualizadoEm: '', atualizadoPor: '' };
  render(<ConsultoriaPeloChat por="Vitor" pode />);
  await act(async () => {});
  fireEvent.change(campo('Valor'), { target: { value: 'R$ 400,00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
  expect(campo('Valor').value).toBe('R$ 350,00');
  fireEvent.change(campo('Valor'), { target: { value: 'R$ 400,00' } });
  repo.gravarConsultoria.mockRejectedValueOnce(new Error('Missing or insufficient permissions.'));
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Salvar' }).at(-1) as HTMLElement); });
  expect(screen.getByRole('alert').textContent).toContain('só o administrador salva a consultoria');
  expect(campo('Valor').value).toBe('R$ 400,00');
});
