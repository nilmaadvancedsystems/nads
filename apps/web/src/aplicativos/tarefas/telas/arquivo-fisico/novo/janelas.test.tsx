// @vitest-environment jsdom
// As janelas do arquivo físico novo (23/12/2026): a caixa, Editar e o envelope lido, sobre os dados fixos; e, no fim, o Editar
// da tela de hoje, que usa o mesmo hook.
import { arquivoFisico as af } from '@nads/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { caixasDeTeste } from '../../../dados/arquivoFisicoDeTeste';
import { ArquivoFisico } from '../ArquivoFisico';
import { JanelaDaCaixa } from './partes/JanelaDaCaixa';
import { JanelaDoEnvelopeLido } from './partes/JanelaDoEnvelopeLido';
import { agir, caixaGravada, clicar, estado, montarPeca, prepararTeste } from './testes/ajuda';
import type { ArquivoNovo } from './useArquivoNovo';

vi.mock('../../../dados/repo', async () => (await import('./testes/mocks')).mockDoRepo());
vi.mock('../../../dados/fonte', async () => (await import('./testes/mocks')).mockDaFonte());
vi.mock('../../../casca/operador', async () => (await import('./testes/mocks')).mockDoOperador());
vi.mock('@nads/ui', async original => (await import('./testes/mocks')).mockDaUi(original));
vi.mock('../../dp/imprimirHtml', async () => (await import('./testes/mocks')).mockDoImprimirHtml());

beforeEach(() => { prepararTeste(); });

/** a caixa e o envelope, como a página os abre */
const Janelas = (vm: ArquivoNovo) => (
  <>
    {vm.hoje.aberta && <JanelaDaCaixa vm={vm} caixa={vm.hoje.aberta} />}
    {(vm.hoje.lido || vm.hoje.lidoInvalido || vm.hoje.lidoSemResposta) && <JanelaDoEnvelopeLido vm={vm} />}
  </>
);
const abrir = (endereco: string) => montarPeca(Janelas, { endereco });
const janela = () => within(screen.getByRole('dialog'));
const botao = (name: string | RegExp) => janela().getByRole<HTMLButtonElement>('button', { name });
const semBotao = (name: string | RegExp) => expect(janela().queryByRole('button', { name })).toBeNull();
const campo = (name: string) => janela().getByRole<HTMLInputElement>('textbox', { name });
const noMenu = async (nome: string) => { await clicar(botao('Mais ações da caixa')); return screen.getByText(nome); };
const comErro = () => { const repo = estado.repo; estado.repo = { ...repo, caixas: () => ({ ...repo.caixas(), erro: 'Sem internet.' }) }; };

const ALFA = '14-2026-F-001', BETA = '27-2026-F-001', RETIRADA = '902-2024-F-001', ENTREGUE = '33-2021-F-001';

// --------------------------------------------------------------------------------------------------------- a caixa

it('a caixa: o nome, a etiqueta e o lugar, sem selo nem botão a mais', () => {
  abrir('?caixa=' + ALFA);
  expect(janela().getByRole('heading', { level: 2 }).textContent).toBe('14 ALFA COMERCIO LTDA');
  expect(janela().getByText('Caixa 001 · 2026 · PJ-F')).toBeTruthy();
  expect(janela().queryByText('Envelope fora')).toBeNull();
  semBotao('Ver a fileira');
  expect(janela().getByText('Pode ser entregue ao cliente a partir de 01/01/2030').textContent).not.toContain('Arquivada');
  // o menu e o fechar no mesmo canto, fora do bloco do nome
  expect(botao('Fechar').parentElement).toBe(botao('Mais ações da caixa').closest('.afn-topo-botoes'));
}, 15_000);

it('a caixa abre com o foco nela mesma, e não no ⋯', async () => {
  abrir('?caixa=' + ALFA);
  await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByRole('dialog')));
});

it('o próprio lugar abre a fileira, com a caixa apontada', async () => {
  const { endereco, vm } = abrir('?caixa=' + ALFA);
  await clicar(botao('Prateleira 1 · Fileira 1'));
  expect(endereco()).toBe('/tarefas/arquivo-fisico/caixas?local=Prateleira 1 · Fileira 1');
  expect(vm().caixaApontada).toBe(ALFA);
});

it('o lugar escrito à mão não é link; sem lugar, o botão é Escolher o lugar', () => {
  const { unmount } = abrir('?caixa=9103-2025-F-001');
  expect(janela().getByText('Sala dos fundos')).toBeTruthy();
  semBotao('Sala dos fundos');
  unmount();
  abrir('?caixa=901-2025-P-001');
  expect(janela().getByText('Sem prateleira')).toBeTruthy();
  expect(botao('Escolher o lugar')).toBeTruthy();
});

it('a grade nos quatro estados: só o que foge do normal tem texto', () => {
  const { unmount } = abrir('?caixa=' + ALFA);
  expect(botao('Janeiro, na caixa').textContent).toBe('Jan');
  const retirado = botao('Março, com Clara (teste)');
  expect(retirado.textContent).toBe('MarClara');
  expect(retirado.classList.contains('fora')).toBe(true);
  expect(retirado.title).toBe('Com Clara (teste) há 2 dias');
  expect(botao('Novembro, falta').textContent).toBe('Novfalta');
  expect(botao('Janeiro, na caixa').className.trim()).toBe('af-mes');
  unmount();
  abrir('?caixa=' + BETA);
  expect(botao('Outubro, impresso, falta arquivar').textContent).toBe('Outimpresso');
});

it('guardar o mês impresso confirma o arquivamento', async () => {
  abrir('?caixa=' + BETA);
  await clicar(botao(/^Outubro/));
  expect(janela().getByText(/^Impresso por Clara \(teste\) em .*\. Guardar confirma o arquivamento\.$/)).toBeTruthy();
  await clicar(botao('Guardar o envelope'));
  expect(caixaGravada(BETA).envelopes.some(e => e.competencia === '2026-10' && e.arquivadoPor === 'Savio')).toBe(true);
  expect(estado.repo.impressos().lista.some(x => x.id === '27-F-2026-10' && !x.arquivadoEm)).toBe(false);
});

it('guardar os dois que faltam: pergunta antes, e só grava os meses que já fecharam', async () => {
  const caixas = caixasDeTeste().map(c => (c.id === BETA ? { ...c, envelopes: c.envelopes.filter(e => e.competencia !== '2026-09') } : c));
  prepararTeste({ caixas });
  abrir('?caixa=' + BETA);
  estado.modal.mockResolvedValueOnce(false);
  await clicar(botao('Guardar os 2 que faltam'));
  expect(estado.modal.mock.calls[0][0]).toMatchObject({ texto: 'De 2026: set, out.', botoes: [{ rotulo: 'Cancelar' }, { rotulo: 'Guardar os 2' }] });
  expect(caixaGravada(BETA).envelopes).toHaveLength(8);
  await clicar(botao('Guardar os 2 que faltam'));
  expect(af.mesesDosEnvelopes(caixaGravada(BETA))).toBe('jan–out');
  expect(estado.toast).toHaveBeenCalledWith('2 envelopes guardados.');
  expect(estado.repo.impressos().lista.some(x => x.id === '27-F-2026-10' && !x.arquivadoEm)).toBe(false);
  semBotao(/que falta/);
});

it('o mês que está em outra caixa da empresa diz em qual, e não entra nos que faltam', async () => {
  abrir('?caixa=14-2025-F-001');
  expect(botao('Junho, na caixa 002').textContent).toBe('Junna 002');
  await clicar(botao('Guardar os 3 que faltam'));
  expect(estado.modal.mock.calls[0][0].texto).toBe('De 2025: out, nov, dez.');
  expect(caixaGravada('14-2025-F-001').envelopes.map(e => e.competencia.slice(5))).toEqual(['01', '02', '03', '04', '05', '10', '11', '12']);
});

it('tocar no mês que está em outra caixa só oferece abrir essa caixa, no envelope dele', async () => {
  const { endereco } = abrir('?caixa=14-2025-F-001');
  await clicar(botao('Junho, na caixa 002'));
  const painel = within(janela().getByRole('group', { name: 'Junho de 2025: na caixa 002' }));
  expect(painel.getAllByRole('button').map(b => b.textContent)).toEqual(['Abrir a caixa 002']);
  expect(painel.queryByRole('textbox')).toBeNull();
  await clicar(botao('Abrir a caixa 002'));
  expect(endereco()).toContain('caixa=14-2025-F-002');
  expect(janela().getByText('Caixa 002 · 2025 · PJ-F')).toBeTruthy();
  expect(botao('Junho, na caixa').getAttribute('aria-pressed')).toBe('true');
  expect(caixaGravada('14-2025-F-001').envelopes.some(e => e.competencia === '2025-06')).toBe(false);
});

it('Outro envelope: o mês que já está em outra caixa só se guarda com a observação', async () => {
  abrir('?caixa=14-2025-F-001');
  const doMes = (mes: string) => caixaGravada('14-2025-F-001').envelopes.filter(e => e.competencia === mes).map(e => e.observacao);
  const escolher = async (mes: string) => { await clicar(janela().getByTitle('De quando é o envelope')); await clicar(screen.getByText(mes)); };
  const aviso = 'Já está na caixa 002. Para guardar outro envelope deste mês, escreva o que tem nele.';
  await clicar(botao('Outro envelope'));
  await escolher('10/2025');
  expect(janela().queryByText(aviso)).toBeNull();
  expect(botao('Guardar o envelope').disabled).toBe(false);
  await escolher('06/2025');
  expect(janela().getByText(aviso)).toBeTruthy();
  expect(botao('Guardar o envelope').disabled).toBe(true);
  // o Enter no campo também não guarda, nem só com espaços
  fireEvent.change(campo('Observação do envelope'), { target: { value: '  ' } });
  await agir(() => { fireEvent.submit(campo('Observação do envelope')); });
  expect(doMes('2025-06')).toEqual([]);
  fireEvent.change(campo('Observação do envelope'), { target: { value: 'Notas de entrada' } });
  expect(janela().queryByText(aviso)).toBeNull();
  await clicar(botao('Guardar o envelope'));
  expect(doMes('2025-06')).toEqual(['Notas de entrada']);
  // o normal de junho continua na 002: a segunda tentativa, sem observação, também não guarda
  await clicar(botao('Outro envelope'));
  await escolher('06/2025');
  expect(janela().getByText(aviso)).toBeTruthy();
  expect(botao('Guardar o envelope').disabled).toBe(true);
  await agir(() => { fireEvent.submit(campo('Observação do envelope')); });
  expect(doMes('2025-06')).toEqual(['Notas de entrada']);
});

it('o mês que na outra caixa só tem um avulso: diz o que há lá e deixa guardar aqui', async () => {
  const caixas = caixasDeTeste().map(c => (c.id === '14-2025-F-002' ? af.adicionarEnvelopes(c, ['2025-12'], 'Fiscal', 'Notas de entrada', 'Ana', '2026-11-18T15:00:00.000Z').caixa : c));
  prepararTeste({ caixas });
  abrir('?caixa=14-2025-F-001');
  // pode ser o do mês com um recado: não entra nos que se guardam de uma vez
  expect(botao('Guardar os 2 que faltam')).toBeTruthy();
  await clicar(botao('Dezembro, na caixa 002'));
  expect(janela().getByText('Na caixa 002 está “Notas de entrada”. Se este for outro envelope, guarde aqui.')).toBeTruthy();
  expect(botao('Abrir a caixa 002')).toBeTruthy();
  semBotao('Etiqueta');
  await clicar(botao('Guardar o envelope'));
  expect(caixaGravada('14-2025-F-001').envelopes.filter(e => e.competencia === '2025-12').map(e => e.observacao)).toEqual(['']);
  expect(botao('Dezembro, na caixa')).toBeTruthy();
});

it('guardar o único que falta não pergunta, e não inventa novembro nem dezembro', async () => {
  abrir('?caixa=' + BETA);
  await clicar(botao('Guardar o que falta'));
  expect(estado.modal).not.toHaveBeenCalled();
  expect(af.mesesDosEnvelopes(caixaGravada(BETA))).toBe('jan–out');
  expect(estado.toast).toHaveBeenCalledWith('Envelope 10/2026 guardado.');
});

it('guardar os que faltam sem conseguir gravar diz por quê', async () => {
  estado.repo = { ...estado.repo, mudar: async () => 'Sem internet.' };
  abrir('?caixa=' + BETA);
  await clicar(botao('Guardar o que falta'));
  expect(estado.toast.mock.calls).toEqual([['Sem internet.']]);
  expect(botao('Guardar o que falta')).toBeTruthy();
});

it('retirar e devolver um mês; o histórico começa fechado e guarda quem levou', async () => {
  abrir('?caixa=' + ALFA);
  await clicar(botao('Abril, na caixa'));
  await clicar(botao('Retirar'));
  expect(janela().getByText('Quem leva').tagName).toBe('LABEL');
  expect(campo('Quem leva').value).toBe('Savio');
  expect(document.activeElement).toBe(campo('Quem leva'));
  fireEvent.change(campo('Para quê'), { target: { value: 'Conferir' } });
  await agir(() => { fireEvent.submit(campo('Quem leva')); });
  expect(botao('Abril, com Savio')).toBeTruthy();
  expect(janela().getByText('Com Savio desde hoje').className).toBe('afn-retirado');
  await clicar(botao('Devolver'));
  expect(botao('Abril, na caixa')).toBeTruthy();
  expect(janela().queryByText(/Arquivada em/)).toBeNull();
  await clicar(botao('Histórico'));
  expect(janela().getByText('Conferir · devolução registrada por Savio')).toBeTruthy();
  expect(janela().getByText('Arquivada em 10/11/2026')).toBeTruthy();
  expect(janela().getByText(/^Atualizada por Savio em 18\/11\/2026/)).toBeTruthy();
});

it('retirar da caixa que acabou de ser entregue diz isso, e o formulário continua aberto', async () => {
  const entregar = () => agir(() => estado.repo.mudar(BETA, c => af.devolverAoCliente(c, 'Ana', 'João', '2026-11-18', '2026-11-18T15:00:00.000Z')));
  const registrar = () => agir(() => { fireEvent.submit(campo('Quem leva')); });
  const { unmount } = abrir('?caixa=' + BETA);
  await clicar(botao('Retirar a caixa'));
  await entregar();
  await registrar();
  expect(estado.toast.mock.calls).toEqual([['A caixa já foi entregue ao cliente.']]);
  expect(campo('Quem leva').value).toBe('Savio');
  unmount();
  // o mês, na mesma janela
  prepararTeste();
  abrir('?caixa=' + BETA);
  await clicar(botao('Janeiro, na caixa'));
  await clicar(botao('Retirar'));
  await entregar();
  await registrar();
  expect(estado.toast.mock.calls).toEqual([['A caixa já foi entregue ao cliente.']]);
});

it('a observação que não gravou continua no campo; a que gravou fecha', async () => {
  const gravar = estado.repo.mudar;
  const mudar = vi.fn(async (..._: Parameters<typeof gravar>) => 'Sem internet.');
  estado.repo = { ...estado.repo, mudar };
  abrir('?caixa=' + ALFA);
  await clicar(botao('Abril, na caixa'));
  await clicar(botao('Escrever uma observação'));
  fireEvent.change(campo('Observação do envelope'), { target: { value: 'Falta a guia' } });
  await agir(() => { fireEvent.keyDown(campo('Observação do envelope'), { key: 'Enter' }); });
  expect(estado.toast.mock.calls).toEqual([['Sem internet.']]);
  expect(campo('Observação do envelope').value).toBe('Falta a guia');
  mudar.mockImplementation(gravar);
  await agir(() => { fireEvent.blur(campo('Observação do envelope')); });
  expect(janela().queryByRole('textbox')).toBeNull();
  expect(caixaGravada(ALFA).envelopes.find(e => e.competencia === '2026-04')?.observacao).toBe('Falta a guia');
});

it('o histórico existe também na caixa que ninguém levou', async () => {
  abrir('?caixa=' + BETA);
  await clicar(botao('Histórico'));
  expect(janela().getByText('Ninguém levou nada desta caixa.')).toBeTruthy();
});

it('a caixa inteira retirada: com quem, há quantos dias, e Devolver a caixa', async () => {
  abrir('?caixa=' + RETIRADA);
  // só o tempo vai para o vermelho
  expect(janela().getByText('há 12 dias').className).toBe('afn-perigo');
  expect(janela().getByText('há 12 dias').parentElement).toMatchObject({ className: 'afn-retirado', textContent: 'Com Vitor (teste) há 12 dias' });
  semBotao('Retirar a caixa');
  await clicar(botao('Devolver a caixa'));
  expect(botao('Retirar a caixa')).toBeTruthy();
  expect(af.situacaoDaCaixa(caixaGravada(RETIRADA))).toBe('no-lugar');
});

it('no toque, com o nome já escrito, o foco vai para o Registrar', async () => {
  prepararTeste({ largura: 375 });
  abrir('?caixa=' + ALFA);
  await clicar(botao('Retirar a caixa'));
  expect(campo('Quem leva').value).toBe('Savio');
  expect(document.activeElement).toBe(botao('Registrar'));
  expect(campo('Quem leva').closest('[data-sem-foco-inicial]')).toBeTruthy();
});

it('o Esc na retirada desiste só dela', async () => {
  abrir('?caixa=' + ALFA);
  await clicar(botao('Retirar a caixa'));
  await agir(() => { fireEvent.keyDown(campo('Quem leva'), { key: 'Escape' }); });
  expect(janela().queryByRole('textbox', { name: 'Quem leva' })).toBeNull();
  await agir(() => { fireEvent.keyDown(document.body, { key: 'Escape' }); });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('mudar de lugar abre o Mover com esta caixa', async () => {
  const { vm } = abrir('?caixa=' + ALFA);
  await clicar(botao('Mudar de lugar'));
  expect(vm().janela).toMatchObject({ tipo: 'mover', caixas: [{ id: ALFA }] });
});

it('tirar todos os envelopes: com a pergunta; travado quando há um retirado', async () => {
  const { unmount } = abrir('?caixa=' + BETA);
  await clicar(await noMenu('Tirar todos os envelopes'));
  expect(estado.modal.mock.calls[0][0]).toMatchObject({ titulo: 'Tirar os 9 envelopes da caixa?', botoes: [{ rotulo: 'Cancelar' }, { rotulo: 'Tirar os 9' }] });
  expect(caixaGravada(BETA).envelopes).toHaveLength(0);
  unmount();
  abrir('?caixa=' + ALFA);
  expect((await noMenu('Tirar todos os envelopes')).closest('button')?.disabled).toBe(true);
  // só o admin entrega
  expect(screen.queryByText('Entregar ao cliente')).toBeNull();
});

it('tirar um envelope: Cancelar não mexe; Tirar grava e fecha o painel', async () => {
  abrir('?caixa=' + BETA);
  await clicar(botao('Janeiro, na caixa'));
  estado.modal.mockResolvedValueOnce(false);
  await clicar(botao('Tirar da caixa'));
  expect(estado.modal.mock.calls[0][0]).toMatchObject({ titulo: 'Tirar o envelope 01/2026 da caixa?', botoes: [{ rotulo: 'Cancelar' }, { rotulo: 'Tirar', variante: 'btn-danger' }] });
  expect(caixaGravada(BETA).envelopes).toHaveLength(9);
  await clicar(botao('Tirar da caixa'));
  expect(af.mesesDosEnvelopes(caixaGravada(BETA))).toBe('fev–set');
  expect(estado.toast.mock.calls).toEqual([['Envelope tirado da caixa.']]);
  expect(janela().queryByRole('group', { name: /^(Envelope 01|Janeiro)/ })).toBeNull();
});

it('tirar um envelope da caixa que acabou de ser entregue diz isso, e o painel continua', async () => {
  abrir('?caixa=' + BETA);
  await clicar(botao('Janeiro, na caixa'));
  estado.modal.mockImplementationOnce(async () => {
    await estado.repo.mudar(BETA, c => af.devolverAoCliente(c, 'Ana', 'João', '2026-11-18', '2026-11-18T15:00:00.000Z'));
    return true;
  });
  await clicar(botao('Tirar da caixa'));
  expect(estado.toast.mock.calls).toEqual([['A caixa já saiu do escritório.']]);
  expect(caixaGravada(BETA).envelopes).toHaveLength(9);
  expect(janela().getByRole('group', { name: 'Envelope 01/2026' })).toBeTruthy();
});

it('excluir a caixa vazia: Cancelar não mexe; se não grava, continua aberta; Excluir apaga e fecha', async () => {
  prepararTeste({ caixas: caixasDeTeste().map(c => (c.id === BETA ? { ...c, envelopes: [] } : c)) });
  const excluir = estado.repo.excluir;
  const gravar = vi.fn(excluir).mockResolvedValueOnce('Sem internet.');
  estado.repo = { ...estado.repo, excluir: gravar };
  const { endereco } = abrir('?caixa=' + BETA);
  estado.modal.mockResolvedValueOnce(false);
  await clicar(await noMenu('Excluir a caixa vazia'));
  expect(estado.modal.mock.calls[0][0]).toMatchObject({ botoes: [{ rotulo: 'Cancelar' }, { rotulo: 'Excluir', variante: 'btn-danger' }] });
  expect(estado.modal.mock.calls[0][0].titulo).toBe('Excluir a caixa 001?');
  expect(estado.modal.mock.calls[0][0].texto).toMatch(/^27 BETA SERVICOS LTDA · 2026 · PJ-F\. /);
  expect(gravar).not.toHaveBeenCalled();
  await clicar(await noMenu('Excluir a caixa vazia'));
  expect(estado.toast.mock.calls).toEqual([['Sem internet.']]);
  expect(screen.getByRole('dialog')).toBeTruthy();
  await clicar(await noMenu('Excluir a caixa vazia'));
  expect(estado.toast).toHaveBeenLastCalledWith('Caixa excluída.');
  expect(estado.repo.caixas().lista.some(c => c.id === BETA)).toBe(false);
  expect(endereco()).toBe('/tarefas/arquivo-fisico/caixas');
  expect(screen.queryByRole('dialog')).toBeNull();
});

// --------------------------------------------------------------------------------------------------------- a entrega

it('o admin entrega ao cliente: o prazo, quem recebeu e a confirmação', async () => {
  prepararTeste({ admin: true });
  abrir('?caixa=' + BETA);
  await clicar(await noMenu('Entregar ao cliente'));
  expect(janela().getByText(/O prazo desta caixa só termina em 01\/01\/2030/)).toBeTruthy();
  expect(botao('Entregar').disabled).toBe(true);
  fireEvent.change(campo('Quem recebeu a caixa'), { target: { value: 'João' } });
  await clicar(botao('Entregar'));
  expect(estado.modal.mock.calls[0][0]).toMatchObject({ titulo: 'Entregar a caixa 001 ao cliente?', botoes: [{ rotulo: 'Cancelar' }, { rotulo: 'Entregar', variante: 'btn-danger' }] });
  expect(estado.modal.mock.calls[0][0].texto).toMatch(/^27 BETA SERVICOS LTDA · 2026 · PJ-F\. Quem recebeu: João\. /);
  expect(caixaGravada(BETA).devolvidaPara).toBe('João');
  expect(janela().getByText('Com o cliente')).toBeTruthy();
});

it('a entrega e a retirada de um envelope não ficam abertas juntas', async () => {
  prepararTeste({ admin: true });
  abrir('?caixa=' + BETA);
  await clicar(botao('Janeiro, na caixa'));
  await clicar(await noMenu('Entregar ao cliente'));
  await clicar(botao('Retirar'));
  expect(janela().queryByRole('textbox', { name: 'Quem recebeu a caixa' })).toBeNull();
  expect(campo('Quem leva')).toBeTruthy();
  await clicar(await noMenu('Entregar ao cliente'));
  expect(campo('Quem recebeu a caixa')).toBeTruthy();
  expect(janela().queryByRole('textbox', { name: 'Quem leva' })).toBeNull();
});

it('com um envelope retirado, a entrega diz o que falta', async () => {
  prepararTeste({ admin: true });
  abrir('?caixa=' + ALFA);
  const item = (await noMenu('Entregar ao cliente')).closest('button')!;
  expect(item.disabled).toBe(true);
  expect(document.body.textContent + item.title).toContain('Falta voltar o envelope 03/2026, com Clara (teste).');
});

it('a caixa entregue: onde ela está, onde ficava, e a segunda via do recibo', async () => {
  abrir('?caixa=' + ENTREGUE);
  expect(janela().getByText('Com o cliente')).toBeTruthy();
  expect(janela().getByText('Ficava na Prateleira 6 · Fileira 2').className).toBe('fraco');
  expect(janela().getByText('Entregue a Sr. Exemplo (teste) em 20/10/2026 por Ana (teste)')).toBeTruthy();
  semBotao('Mudar de lugar'); semBotao('Retirar a caixa'); semBotao('Outro envelope'); semBotao(/que falta/);
  await clicar(await noMenu('Imprimir o recibo de novo'));
  expect(estado.impresso).toHaveBeenCalledTimes(1);
  const papel = estado.impresso.mock.calls[0][0];
  for (const texto of ['GAMA TRANSPORTES LTDA', 'Sr. Exemplo (teste)', '20 de outubro de 2026']) expect(papel).toContain(texto);
});

it('a descartada não tem recibo', async () => {
  abrir('?caixa=9101-2019-F-001');
  expect(janela().getByText('Descartada')).toBeTruthy();
  await noMenu('Etiqueta da caixa');
  expect(screen.queryByText('Imprimir o recibo de novo')).toBeNull();
});

// --------------------------------------------------------------------------------------------------------- editar

const editar = () => within(screen.getByRole('dialog', { name: 'Editar a caixa' }));

it('editar a caixa: fechar com mudança pergunta; salvar grava', async () => {
  abrir('?caixa=' + ALFA);
  await clicar(await noMenu('Editar a caixa'));
  fireEvent.change(editar().getByLabelText('Observações'), { target: { value: 'Tampa quebrada' } });
  estado.modal.mockResolvedValueOnce(false);
  await clicar(editar().getByRole('button', { name: 'Fechar' }));
  expect(estado.modal.mock.calls[0][0].titulo).toBe('Descartar as mudanças?');
  await clicar(editar().getByRole('button', { name: 'Salvar' }));
  expect(caixaGravada(ALFA).observacoes).toBe('Tampa quebrada');
  expect(janela().getByText('Tampa quebrada')).toBeTruthy();
});

it('com a gravação andando, fechar o Editar não pergunta nem descarta', async () => {
  const gravar = estado.repo.mudar;
  let soltar = () => {};
  const espera = new Promise<void>(r => { soltar = r; });
  estado.repo = { ...estado.repo, mudar: async (...a) => { await espera; return gravar(...a); } };
  abrir('?caixa=' + ALFA);
  await clicar(await noMenu('Editar a caixa'));
  fireEvent.change(editar().getByLabelText('Observações'), { target: { value: 'Tampa quebrada' } });
  await clicar(editar().getByRole('button', { name: 'Salvar' }));
  expect(editar().getByRole<HTMLButtonElement>('button', { name: 'Cancelar' }).disabled).toBe(true);
  await clicar(editar().getByRole('button', { name: 'Fechar' }));
  expect(estado.modal).not.toHaveBeenCalled();
  expect(estado.toast.mock.calls).toEqual([['Espere terminar a gravação.']]);
  expect(editar().getByLabelText('Observações')).toBeTruthy();
  await agir(soltar);
  expect(screen.queryByRole('dialog', { name: 'Editar a caixa' })).toBeNull();
  expect(caixaGravada(ALFA).observacoes).toBe('Tampa quebrada');
});

it('o formulário de uma caixa não aparece em outra', async () => {
  const { vm, voltar } = abrir('');
  await agir(() => vm().abrirCaixa(ALFA));
  await clicar(await noMenu('Editar a caixa'));
  expect(editar().getByLabelText('Lugar')).toBeTruthy();
  // o voltar do celular fecha a caixa sem passar pelo fechar
  await voltar();
  expect(screen.queryByRole('dialog')).toBeNull();
  await agir(() => vm().abrirCaixa(BETA));
  expect(janela().getByRole('heading', { level: 2 }).textContent).toBe('27 BETA SERVICOS LTDA');
  expect(vm().hoje.form).toBeNull();
});

it('fechar a caixa e abrir outra pelo envelope lido também limpam o formulário', async () => {
  const { vm } = abrir('?caixa=' + ALFA);
  await agir(() => vm().hoje.editarCaixa(caixaGravada(ALFA)));
  await agir(() => vm().hoje.fechar());
  expect(vm().hoje.form).toBeNull();
  await agir(() => vm().hoje.editarCaixa(caixaGravada(ALFA)));
  await agir(() => vm().hoje.abrirCaixaDoLido(BETA, 'x'));
  expect(vm().hoje.form).toBeNull();
});

it('o formulário que ficou de outra caixa não é desenhado', async () => {
  const { vm } = abrir('?caixa=' + BETA);
  await agir(() => vm().hoje.editarCaixa(caixaGravada(ALFA)));
  expect(vm().hoje.editando).toBe(ALFA);
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
});

// --------------------------------------------------------------------------------------------------------- o envelope lido

it('o envelope lido: guarda na caixa certa e segue para o próximo da fila', async () => {
  const { endereco } = abrir('?envelope-lido=27-F-2026-10');
  expect(janela().getByText('Este envelope ainda não está no arquivo.')).toBeTruthy();
  await clicar(botao('Guardar na caixa 001 · Prateleira 1 · Fileira 1'));
  expect(caixaGravada(BETA).envelopes.some(e => e.competencia === '2026-10')).toBe(true);
  expect(botao('Prateleira 1 · Fileira 1')).toBeTruthy();
  expect(janela().getByText('Caixa 001 · 2026 · PJ-F')).toBeTruthy();
  expect(janela().getByText(/^O próximo: 10\/2025 de 14 /)).toBeTruthy();
  await clicar(botao('Próximo da fila'));
  expect(endereco()).toBe('/tarefas/arquivo-fisico/caixas?envelope-lido=14-F-2025-10');
});

it('com a caixa de destino retirada: diz com quem, e a principal é a que está no lugar', () => {
  prepararTeste({ caixas: caixasDeTeste().map(c => (c.id === '14-2025-F-002' ? af.retirar(c, { envelope: null }, 'Vitor', '', '2026-11-11T12:00:00Z').caixa : c)) });
  abrir('?envelope-lido=14-F-2025-10');
  expect(botao(/^Guardar na caixa 001/).className).toContain('btn-primary');
  expect(botao(/^Guardar na caixa 002/).className).toContain('btn-outline');
  expect(janela().getByText('A caixa está com Vitor desde 11/11')).toBeTruthy();
});

it('o envelope guardado e retirado: Devolver; com a caixa inteira levada, Devolver a caixa', async () => {
  const { unmount } = abrir('?envelope-lido=14-F-2026-03');
  expect(janela().getByText('O envelope está com Clara (teste) há 2 dias').className).toBe('afn-retirado');
  await clicar(botao('Devolver'));
  expect(janela().getByText('Na caixa.')).toBeTruthy();
  expect(botao('Retirar')).toBeTruthy();
  unmount();
  abrir('?envelope-lido=902-F-2024-01');
  expect(janela().getByText('há 12 dias').className).toBe('afn-perigo');
  expect(janela().getByText('há 12 dias').parentElement).toMatchObject({ className: 'afn-retirado', textContent: 'A caixa inteira está com Vitor (teste) há 12 dias' });
  expect(botao('Devolver a caixa')).toBeTruthy();
});

it('retirar pelo envelope lido: grava com quem registrou', async () => {
  abrir('?envelope-lido=27-F-2026-01');
  await clicar(botao('Retirar'));
  fireEvent.change(campo('Quem leva'), { target: { value: 'Clara' } });
  await agir(() => { fireEvent.submit(campo('Quem leva')); });
  expect(janela().getByText('O envelope está com Clara desde hoje')).toBeTruthy();
  expect(caixaGravada(BETA).envelopes[0].retiradas).toMatchObject([{ quem: 'Clara' }]);
  expect(caixaGravada(BETA).atualizadaPor).toBe('Savio');
  expect(janela().queryByRole('textbox')).toBeNull();
});

it('com a leitura falha não dá para guardar nem criar: só tentar de novo', async () => {
  comErro();
  const reler = vi.fn();
  estado.repo = { ...estado.repo, recarregar: reler };
  abrir('?envelope-lido=27-F-2026-10');
  expect(janela().getByRole('heading', { level: 2 }).textContent).toBe('Envelope 10/2026');
  expect(janela().getByText(/^27$/).parentElement?.textContent).toBe('27 BETA SERVICOS LTDA · Fiscal');
  expect(janela().getByText('Não deu para ler o arquivo agora. Tente de novo antes de guardar este envelope.')).toBeTruthy();
  semBotao(/Guardar/); semBotao(/Criar/);
  await clicar(botao('Tentar de novo'));
  expect(reler).toHaveBeenCalledTimes(1);
});

it('enquanto lê de novo, o botão fica desligado; e o achado na lista antiga continua valendo', () => {
  const repo = estado.repo;
  estado.repo = { ...repo, caixas: () => ({ ...repo.caixas(), erro: 'Sem internet.', lendo: true }) };
  const { unmount } = abrir('?envelope-lido=27-F-2026-10');
  expect(botao('Tentar de novo').disabled).toBe(true);
  unmount();
  abrir('?envelope-lido=27-F-2026-01');
  expect(janela().getByText('Na caixa.')).toBeTruthy();
});

it('o QR que não é de um envelope', () => {
  abrir('?envelope-lido=xyz');
  expect(janela().getByText('Esse QR não é de um envelope do arquivo.')).toBeTruthy();
});

it('criar a caixa do envelope: o nome e o tipo vêm da lista da tela, no lugar escolhido', async () => {
  abrir('?envelope-lido=9102-F-2026-10');
  expect(janela().getByText(/^9102$/).parentElement?.textContent).toBe('9102 PADARIA INVENTADA LTDA · Fiscal');
  await clicar(botao('Prateleira'));
  await clicar(screen.getByRole('menuitem', { name: 'Prateleira 5' }));
  expect(janela().getByText('Escolha também a fileira.')).toBeTruthy();
  expect(botao('Criar a caixa 001 e guardar').disabled).toBe(true);
  await clicar(botao('Fileira'));
  await clicar(screen.getByRole('menuitem', { name: 'Fileira 2' }));
  await clicar(botao('Criar a caixa 001 e guardar'));
  expect(caixaGravada('9102-2026-F-001')).toMatchObject({ nome: 'PADARIA INVENTADA LTDA', tipo: 'PJ-F', local: 'Prateleira 5 · Fileira 2', arquivadaEm: '2026-11-18', atualizadaPor: 'Savio' });
  expect(caixaGravada('9102-2026-F-001').envelopes.map(e => e.competencia)).toEqual(['2026-10']);
  expect(estado.toast).toHaveBeenCalledWith('Caixa 001 criada, com o envelope 10/2026 dentro.');
  // e segue para a fila
  expect(botao('Próximo da fila')).toBeTruthy();
});

it('o lugar escolhido para uma caixa não passa para o próximo da fila', async () => {
  const { endereco } = abrir('?envelope-lido=9102-F-2026-10');
  await clicar(botao('Prateleira'));
  await clicar(screen.getByRole('menuitem', { name: 'Prateleira 5' }));
  await clicar(botao('Fileira'));
  await clicar(screen.getByRole('menuitem', { name: 'Fileira 2' }));
  await clicar(botao('Criar a caixa 001 e guardar'));
  await clicar(botao('Próximo da fila'));
  expect(endereco()).not.toContain('9102-F-2026-10');
  // o próximo pode já ter caixa: aí o formulário abre pelo link
  const criar = janela().queryByRole('button', { name: /^Criar a caixa \d+$/ });
  if (criar) await clicar(criar);
  expect(botao('Prateleira').textContent).toBe('Prateleira');
  expect(botao('Fileira').textContent).toBe('Fileira');
});

it('criar a caixa da fila tira o envelope dela; sem lugar, fica sem prateleira', async () => {
  abrir('?envelope-lido=903-P-2026-10');
  await clicar(botao('Criar a caixa 001 e guardar'));
  expect(caixaGravada('903-2026-P-001')).toMatchObject({ nome: 'EXEMPLO EMPRESA NOVA LTDA', tipo: 'PJ-P', local: '' });
  expect(janela().getByText('Sem prateleira')).toBeTruthy();
  expect(estado.repo.impressos().lista.some(x => x.id === '903-P-2026-10' && !x.arquivadoEm)).toBe(false);
});

it('criar outra caixa mesmo já havendo; se não grava, diz por quê e continua ali', async () => {
  estado.repo = { ...estado.repo, criar: async () => 'Sem internet.' };
  abrir('?envelope-lido=27-F-2026-10');
  await clicar(botao('Criar a caixa 002'));
  await clicar(botao('Criar a caixa 002 e guardar'));
  expect(estado.toast.mock.calls).toEqual([['Sem internet.']]);
  expect(botao('Criar a caixa 002 e guardar')).toBeTruthy();
});

// --------------------------------------------------------------------------------------------------------- a tela de hoje

it('na tela de hoje, o Editar continua abrindo e gravando', async () => {
  render(<MemoryRouter initialEntries={['/tarefas/arquivo-fisico/caixas']}><ArquivoFisico pagina="caixas" /></MemoryRouter>);
  await clicar(screen.getAllByText('BETA SERVICOS LTDA', { exact: false }).map(x => x.closest('tr')).find(Boolean)!);
  await clicar(janela().getByRole('button', { name: /Mais/ }));
  await clicar(screen.getByText('Editar a caixa'));
  fireEvent.change(editar().getByLabelText('Observações'), { target: { value: 'Tampa quebrada' } });
  await clicar(editar().getByRole('button', { name: /Salvar/ }));
  expect(estado.repo.caixas().lista.some(c => c.observacoes === 'Tampa quebrada')).toBe(true);
  expect(screen.queryByRole('dialog', { name: 'Editar a caixa' })).toBeNull();
});
