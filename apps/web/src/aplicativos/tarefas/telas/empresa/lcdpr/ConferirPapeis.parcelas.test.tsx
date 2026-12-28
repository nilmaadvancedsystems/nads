// @vitest-environment jsdom
// As parcelas no "Conferir papéis" (28/12/2026): o valor sem os centavos, o dia no futuro e a soma maior que a nota.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConferirPapeis } from './ConferirPapeis';

const h = vi.hoisted(() => ({ parcelas: [] as { valor: number; vencimento: string }[], gravar: vi.fn(() => ''), modal: vi.fn(async () => false) }));
const aMao = { conta: '35', data: '' };
vi.mock('@nads/ui', () => ({
  BotaoFechar: () => null, CampoArquivos: () => null, Icone: () => null, useJanela: () => {}, useRetorno: () => ({ modal: h.modal }),
}));
vi.mock('./BancoEDia', () => ({ BancoEDia: () => null }));
vi.mock('./BiparNotas', () => ({ NotaParaPagar: () => null }));
vi.mock('./JanelaDoLancamento', () => ({ JanelaDoLancamento: () => null }));
vi.mock('./useConferirPapeis', () => ({
  ACEITA_PAPEIS: '.pdf',
  useConferirPapeis: () => ({
    temPaginas: true, lendo: null, naEspera: 0, lendoNoClaude: 0, grupos: [], deFora: [], soNoSieg: [], mesesParaPuxar: [], avisoAMao: '', erro: '', manual: null,
    resumo: { paginas: 3, documentos: 1, faltam: 1 },
    bipar: { contas: [{ codigo: '35', nome: 'Caixa' }], nota: { id: 1, pago: '' } },
    escolhido: { id: 'n', nome: 'PECAS FICTICIAS', valor: '', imagens: [], ehConta: false, lancamento: { valor: 3000 }, aMao: { anotacao: null, lendo: false, erro: '', ...aMao }, parcelas: h.parcelas.map(p => ({ ...p, aMao })) },
    gravarParcelas: h.gravar,
  }),
}));

const salvar = () => screen.getByRole('button', { name: /Salvar as parcelas/ }) as HTMLButtonElement;
const valor = (n: number) => screen.getByLabelText('Valor da parcela ' + n) as HTMLInputElement;

describe('as parcelas', () => {
  beforeEach(() => { h.gravar.mockClear(); h.modal.mockClear(); h.parcelas = [{ valor: 1500, vencimento: '2026-01-05' }, { valor: 1500, vencimento: '2026-02-05' }]; });
  afterEach(cleanup);
  it('o valor digitado sem os centavos é de milhar, e a soma igual grava sem perguntar', async () => {
    render(<ConferirPapeis fechar={() => {}} />);
    fireEvent.change(valor(1), { target: { value: '1.500' } });
    fireEvent.click(salvar());
    await waitFor(() => expect(h.gravar).toHaveBeenCalled());
    expect((h.gravar.mock.calls[0] as unknown[])[0]).toMatchObject([{ valor: 1500 }, { valor: 1500 }]);
    expect(h.modal).not.toHaveBeenCalled();
  });
  it('a soma maior que a nota pergunta antes de gravar', async () => {
    render(<ConferirPapeis fechar={() => {}} />);
    fireEvent.change(valor(2), { target: { value: '3.000,00' } });
    fireEvent.click(salvar());
    await waitFor(() => expect(h.modal).toHaveBeenCalled());
    expect(h.gravar).not.toHaveBeenCalled();
    h.modal.mockResolvedValueOnce(true);
    fireEvent.click(salvar());
    await waitFor(() => expect(h.gravar).toHaveBeenCalledTimes(1));
  });
  it('o vencimento que ainda não chegou vem preenchido, mas não grava', () => {
    h.parcelas = [{ valor: 1500, vencimento: '2026-01-05' }, { valor: 1500, vencimento: '2099-12-05' }];
    render(<ConferirPapeis fechar={() => {}} />);
    expect((screen.getByLabelText('Dia do pagamento da parcela 2') as HTMLInputElement).value).toBe('05/12/2099');
    expect(salvar().disabled).toBe(true);
    expect(screen.queryByText(/ainda não chegou/)).not.toBeNull();
  });
});
