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
  expect(estado.modal.mock.calls[0][0].texto).toBe('De 2026: set, out.');
  expect(caixaGravada(BETA).envelopes).toHaveLength(8);
  await clicar(botao('Guardar os 2 que faltam'));
  expect(af.mesesDosEnvelopes(caixaGravada(BETA))).toBe('jan–out');
  expect(estado.toast).toHaveBeenCalledWith('2 envelopes guardados.');
  expect(estado.repo.impressos().lista.some(x => x.id === '27-F-2026-10' && !x.arquivadoEm)).toBe(false);
  semBotao(/que falta/);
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
  expect(janela().getByText('Com Vitor (teste) há 12 dias').className).toBe('afn-perigo');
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
  expect(estado.modal.mock.calls[0][0].titulo).toBe('Tirar os 9 envelopes da caixa?');
  expect(caixaGravada(BETA).envelopes).toHaveLength(0);
  unmount();
  abrir('?caixa=' + ALFA);
  expect((await noMenu('Tirar todos os envelopes')).closest('button')?.disabled).toBe(true);
  // só o admin entrega
  expect(screen.queryByText('Entregar ao cliente')).toBeNull();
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
  expect(estado.modal.mock.calls[0][0]).toMatchObject({ botoes: [{ rotulo: 'Voltar' }, { rotulo: 'Entregar', variante: 'btn-danger' }] });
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
  expect(janela().getByText('A caixa inteira está com Vitor (teste) há 12 dias').className).toBe('afn-perigo');
  expect(botao('Devolver a caixa')).toBeTruthy();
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
