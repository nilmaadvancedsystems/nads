// @vitest-environment jsdom
// Cadastrar, mover, etiquetas e placas da tela nova do arquivo físico, sobre os dados fixos (18/11/2026).
import { arquivoFisico as af } from '@nads/core';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { caixasDeTeste, EMPRESAS_DE_TESTE } from '../../../dados/arquivoFisicoDeTeste';
import { CadastrarCaixas } from './partes/CadastrarCaixas';
import { EtiquetasDasMarcadas } from './partes/EtiquetasDasMarcadas';
import { MoverCaixas } from './partes/MoverCaixas';
import { PlacasDasFileiras } from './partes/PlacasDasFileiras';
import { agir, caixaGravada, clicar, estado, montarPeca, prepararTeste } from './testes/ajuda';
import type { ArquivoNovo } from './useArquivoNovo';

vi.mock('../../../dados/repo', async () => (await import('./testes/mocks')).mockDoRepo());
vi.mock('../../../dados/fonte', async () => (await import('./testes/mocks')).mockDaFonte());
vi.mock('../../../casca/operador', async () => (await import('./testes/mocks')).mockDoOperador());
vi.mock('@nads/ui', async original => (await import('./testes/mocks')).mockDaUi(original));

const impressao = vi.hoisted(() => ({ caixas: vi.fn(), placas: vi.fn(), lugares: vi.fn() }));
vi.mock('../imprimirEtiquetas', () => ({ imprimirEtiquetasDasCaixas: impressao.caixas, imprimirPlacasDasPrateleiras: impressao.placas, imprimirEtiquetasDosEnvelopes: vi.fn() }));
vi.mock('./imprimirFileiras', () => ({ imprimirEtiquetasDosLugares: impressao.lugares }));

beforeEach(() => { prepararTeste(); vi.clearAllMocks(); });

const P1F1 = 'Prateleira 1 · Fileira 1';
const P2F1 = 'Prateleira 2 · Fileira 1';

function janelas(vm: ArquivoNovo) {
  const j = vm.janela;
  return j?.tipo === 'cadastrar' ? <CadastrarCaixas vm={vm} lugar={j.lugar} empresa={j.empresa} />
    : j?.tipo === 'mover' ? <MoverCaixas vm={vm} caixas={j.caixas} />
      : j?.tipo === 'etiquetas' ? <EtiquetasDasMarcadas vm={vm} caixas={j.caixas} />
        : j?.tipo === 'placas' ? <PlacasDasFileiras vm={vm} /> : null;
}

const botao = (nome: string | RegExp) => screen.getByRole('button', { name: nome }) as HTMLButtonElement;
const apertar = (nome: string | RegExp) => clicar(botao(nome));
/** depois de imprimir, o botão fica um segundo desligado (o clique duplo não manda outro papel) */
const ligado = (nome: string) => waitFor(() => expect(botao(nome).disabled).toBe(false), { timeout: 3000 });
const campo = () => screen.getByRole('combobox', { name: 'Empresas' }) as HTMLInputElement;
const escrever = (el: Element, value: string) => agir(() => { fireEvent.change(el, { target: { value } }); });
const tecla = (el: Element, key: string) => agir(() => { fireEvent.keyDown(el, { key }); });
const digitar = async (texto: string) => { await escrever(campo(), texto); await tecla(campo(), 'Enter'); };
/** o botão do CampoEscolha: o nome lido é o valor, e o do campo vai no title */
const escolha = (rotulo: string) => document.querySelector('button[title="' + rotulo + '"]') as HTMLButtonElement;
/** abre o campo pelo botão e clica na opção */
async function escolher(rotulo: string, opcao: string) {
  await clicar(escolha(rotulo));
  const item = [...document.querySelectorAll('[role^="menuitem"]')].find(x => x.textContent?.trim() === opcao);
  if (!item) throw new Error('Não há a opção ' + opcao);
  await clicar(item);
}

async function cadastrar(lugar: string | null = P1F1) {
  const tela = montarPeca(janelas);
  await agir(() => tela.vm().abrirCadastro({ lugar: lugar ? af.lerLugar(lugar) : null }));
  return tela;
}

// ----------------------------------------------------------------------------------------------- cadastrar

it('cadastra várias e move a que já existia; nada grava antes; imprime e passa para a próxima fileira', async () => {
  await cadastrar(P2F1);
  expect(document.activeElement).toBe(campo());
  expect(screen.getByText('Lá já tem 1 caixa de 2026: 33.')).toBeTruthy();
  expect(screen.getByText('Com os envelopes até outubro, arquivadas em 18/11/2026.', { exact: false })).toBeTruthy();
  expect(screen.queryByLabelText('Data do arquivamento')).toBeNull();
  await digitar('903 9102 14');
  expect(estado.repo.caixas().lista.some(c => c.id === '903-2026-F-001')).toBe(false);
  await apertar('Cadastrar 2 caixas e mover 1');
  expect(caixaGravada('903-2026-F-001').local).toBe(P2F1);
  expect(caixaGravada('14-2026-F-001').local).toBe(P2F1);
  await apertar('Imprimir as 3 etiquetas (2 folhas)');
  expect(impressao.caixas).toHaveBeenCalledTimes(1);
  await apertar('Próxima fileira');
  expect(botao('Cadastrar').disabled).toBe(true);
  expect(document.activeElement).toBe(campo());
});

it('a outra caixa; os códigos que não existem num aviso só, e de volta ao campo com o ano', async () => {
  await cadastrar();
  await digitar('14, 77 2022, 88, xyz');
  expect(screen.getByText('Não há empresa com os códigos 77 e 88.')).toBeTruthy();
  expect(screen.getByText('Nenhuma empresa com "xyz".')).toBeTruthy();
  expect(campo().value).toBe('77 2022, 88, xyz');
  expect(screen.getByText('Já está aqui')).toBeTruthy();
  await apertar('É outra caixa (002)');
  await apertar('Cadastrar 1 caixa');
  expect(caixaGravada('14-2026-F-002').local).toBe(P1F1);
});

it('aceita a empresa que só existe nas caixas', async () => {
  prepararTeste({ empresas: EMPRESAS_DE_TESTE.filter(e => e.codigo !== 27) });
  await cadastrar(P2F1);
  await digitar('27');
  expect(screen.queryByText(/Não há empresa/)).toBeNull();
  expect(screen.getByText('BETA SERVICOS LTDA')).toBeTruthy();
  expect(botao('Mover 1')).toBeTruthy();
});

it('cola a coluna da planilha, escolhe a sugestão pelas setas e o Ctrl+Enter grava', async () => {
  await cadastrar(P2F1);
  await agir(() => { fireEvent.paste(campo(), { clipboardData: { getData: () => '903\n9102' } }); });
  expect(botao('Cadastrar 2 caixas')).toBeTruthy();
  // "91" é começo de três códigos e de nenhuma empresa: só entra quem for marcado pelas setas
  await escrever(campo(), '91');
  for (let i = 0; i < 3; i++) await tecla(campo(), 'ArrowDown');
  expect(campo().getAttribute('aria-activedescendant')).toBe('afn-lote-s2');
  expect(screen.getByRole('option', { selected: true }).textContent).toContain('9103');
  await tecla(campo(), 'Enter');
  expect(botao('Cadastrar 3 caixas')).toBeTruthy();
  await agir(() => { fireEvent.keyDown(campo(), { key: 'Enter', ctrlKey: true }); });
  expect(caixaGravada('9103-2026-F-001').local).toBe(P2F1);
  expect(caixaGravada('903-2026-F-001').local).toBe(P2F1);
});

it('o que falha fica com o motivo, e repetir grava só ele', async () => {
  let semRede = true;
  const real = estado.repo;
  estado.repo = { ...real, criar: async c => (semRede && c.codigo === 9102 ? 'Sem internet.' : real.criar(c)) };
  await cadastrar(P2F1);
  await digitar('903 9102');
  await apertar('Cadastrar 2 caixas');
  expect(screen.getByText('Não gravou: Sem internet.')).toBeTruthy();
  expect(screen.getByText('1 não gravou: o motivo está na linha dela.')).toBeTruthy();
  expect(document.activeElement).toBe(campo());
  semRede = false;
  await apertar('Cadastrar 1 caixa');
  expect(caixaGravada('9102-2026-F-001').local).toBe(P2F1);
});

it('remover a linha que não gravou leva junto o aviso dela', async () => {
  estado.repo = { ...estado.repo, criar: async () => 'Sem internet.' };
  await cadastrar(P2F1);
  await digitar('9102');
  await apertar('Cadastrar 1 caixa');
  expect(screen.getByText('1 não gravou: o motivo está na linha dela.')).toBeTruthy();
  await apertar(/^Remover 9102/);
  expect(screen.queryByText(/não gravou/)).toBeNull();
});

it('a 001 que falha não some quando a 002 da mesma empresa grava: repetir grava a 001 com os envelopes', async () => {
  let semRede = true;
  const real = estado.repo;
  estado.repo = { ...real, criar: async c => (semRede && c.numero === 1 ? 'Sem internet.' : real.criar(c)) };
  const { vm } = await cadastrar(P2F1);
  await digitar('9102 9102');
  await apertar('É outra caixa (002)');
  await apertar('Cadastrar 2 caixas');
  expect(caixaGravada('9102-2026-F-002').local).toBe(P2F1);
  expect(screen.getByText('Não gravou: Sem internet.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Próxima fileira' })).toBeNull();
  estado.modal.mockResolvedValueOnce(false);
  await apertar('Fechar');
  expect(vm().janela?.tipo).toBe('cadastrar');
  semRede = false;
  await apertar('Cadastrar 1 caixa');
  expect(caixaGravada('9102-2026-F-001').envelopes).toHaveLength(10);
  expect(screen.getByText('2 caixas cadastradas.')).toBeTruthy();
});

it('a nova cujo código outra pessoa pegou fica na lista, e fechar pergunta', async () => {
  const real = estado.repo;
  estado.repo = { ...real, criar: async c => { await real.criar(c); return 'Essa caixa já existe (alguém acabou de criar).'; }, mudar: async () => 'Sem internet.' };
  const { vm } = await cadastrar(P2F1);
  await digitar('9102');
  await apertar('Cadastrar 1 caixa');
  expect(screen.getByText(/^Não gravou: Essa caixa já existe/)).toBeTruthy();
  estado.modal.mockResolvedValueOnce(false);
  await apertar('Fechar');
  expect(vm().janela?.tipo).toBe('cadastrar');
  await apertar('É outra caixa (002)');
  expect(botao('Cadastrar 1 caixa')).toBeTruthy();
});

it('"Próxima fileira" não apaga o que está escrito no campo, e fechar pergunta por ele', async () => {
  const { vm } = await cadastrar(P2F1);
  await digitar('9102');
  await escrever(campo(), '903');
  await apertar('Cadastrar 1 caixa');
  await apertar('Próxima fileira');
  expect(campo().value).toBe('903');
  estado.modal.mockResolvedValueOnce(false);
  await apertar('Fechar');
  expect(vm().janela?.tipo).toBe('cadastrar');
});

it('sem lugar não grava; fechar com linhas pergunta', async () => {
  const { vm } = await cadastrar(null);
  await digitar('9102');
  expect(botao('Cadastrar 1 caixa').disabled).toBe(true);
  expect(screen.getByText('Escolha a prateleira e a fileira.')).toBeTruthy();
  estado.modal.mockResolvedValueOnce(false);
  await apertar('Fechar');
  expect(vm().janela?.tipo).toBe('cadastrar');
  expect(screen.getByText('PADARIA INVENTADA LTDA')).toBeTruthy();
  await apertar('Fechar');
  expect(vm().janela).toBeNull();
});

it('"Mudar" abre os envelopes e a data, e a escolha vale para as linhas', async () => {
  await cadastrar(P2F1);
  await digitar('9102');
  await apertar('Mudar os envelopes e a data');
  expect((screen.getByRole('textbox', { name: 'Data do arquivamento' }) as HTMLInputElement).value).toBe('18/11/2026');
  await escolher('Envelopes', 'Nenhum');
  expect(screen.getByText(/nenhum envelope/)).toBeTruthy();
});

it('o botão de copiar só conta as que ainda não estão na lista', async () => {
  await cadastrar(P2F1);
  await escrever(screen.getByRole('textbox', { name: 'Ano' }), '2027');
  await digitar('14');
  await apertar('Copiar as empresas de 2026');
  expect(screen.getByText('1 já está na lista.')).toBeTruthy();
  await apertar('Copiar 5 empresas');
  expect(botao('Cadastrar 6 caixas')).toBeTruthy();
  await apertar('Copiar as empresas de 2026');
  expect(botao('Nada a copiar').disabled).toBe(true);
  expect(screen.getByText('6 já estão na lista.')).toBeTruthy();
});

it('copia as empresas do ano passado, avisa as que já têm e fecha a linha', async () => {
  await cadastrar(P2F1);
  await escrever(screen.getByRole('textbox', { name: 'Ano' }), '2027');
  await apertar('Copiar as empresas de 2026');
  expect(botao('Copiar 6 empresas')).toBeTruthy();
  await apertar('Copiar 6 empresas');
  expect(screen.queryByRole('button', { name: /^Copiar \d/ })).toBeNull();
  await apertar('Cadastrar 6 caixas');
  expect(caixaGravada('14-2027-F-001').local).toBe(P2F1);
  await escrever(screen.getByRole('textbox', { name: 'Ano' }), '2027');
  await apertar('Copiar as empresas de 2026');
  expect(botao('Nada a copiar').disabled).toBe(true);
  expect(screen.getByText('6 já têm caixa de 2027 e não entraram.')).toBeTruthy();
});

// ----------------------------------------------------------------------------------------------- mover

async function moverDuas() {
  const tela = montarPeca(janelas, { endereco: '?local=' + P1F1 });
  await agir(() => tela.vm().marcar('14-2026-F-001'));
  await agir(() => tela.vm().marcar('27-2026-F-001'));
  await agir(() => tela.vm().abrirMover());
  return tela;
}

it('mover pergunta o lugar, diz o que há nele, registra o movimento e termina a seleção', async () => {
  const { vm } = await moverDuas();
  expect(screen.getByText('Hoje na ' + P1F1 + '.')).toBeTruthy();
  expect(botao('Mover 2 caixas').disabled).toBe(true);
  expect(screen.queryByText(/já estão aí/)).toBeNull();
  expect(document.activeElement).toBe(escolha('Prateleira'));
  await escolher('Prateleira', 'Prateleira 2');
  await escolher('Fileira', 'Fileira 1 · 1 caixa');
  expect(screen.getByText('Lá já tem 1 caixa de 2026: 33.')).toBeTruthy();
  expect(screen.getByText('Imprimir as etiquetas novas (1 folha)')).toBeTruthy();
  expect(screen.queryByText(/lugar antigo/)).toBeNull();
  await clicar(screen.getByRole('checkbox'));
  expect(screen.getByText('A etiqueta da caixa vai continuar com o lugar antigo.')).toBeTruthy();
  await clicar(screen.getByRole('checkbox'));
  await apertar('Mover 2 caixas');
  expect(caixaGravada('14-2026-F-001').local).toBe(P2F1);
  expect((impressao.caixas.mock.calls[0][0] as af.Caixa[]).map(c => c.local)).toEqual([P2F1, P2F1]);
  expect(vm().janela).toBeNull();
  expect(vm().selecionando).toBe(false);
  expect(vm().movimento).toMatchObject({ frase: '2 caixas foram para ' + P2F1 + '.', podeDesfazer: true });
  await agir(() => vm().desfazerMovimento());
  expect(caixaGravada('14-2026-F-001').local).toBe(P1F1);
});

it('mover com falha deixa a janela aberta, e repetir mantém as primeiras no Desfazer', async () => {
  let semRede = true;
  const real = estado.repo;
  estado.repo = { ...real, mudar: async (id, f) => (semRede && id === '27-2026-F-001' ? 'Sem internet.' : real.mudar(id, f)) };
  const { vm } = await moverDuas();
  await escolher('Prateleira', 'Prateleira 2');
  await escolher('Fileira', 'Fileira 1 · 1 caixa');
  await apertar('Mover 2 caixas');
  expect(screen.getByText(/Sem internet\./)).toBeTruthy();
  expect(vm().movimento?.frase).toBe('1 caixa foi para ' + P2F1 + '.');
  semRede = false;
  await ligado('Mover 1 caixa');
  await apertar('Mover 1 caixa');
  expect(vm().movimento?.frase).toBe('2 caixas foram para ' + P2F1 + '.');
  expect(vm().janela).toBeNull();
});

// ----------------------------------------------------------------------------------------------- etiquetas e placas

it('acima de 10 folhas as etiquetas perguntam antes, com o foco no Imprimir', async () => {
  const modelo = caixasDeTeste()[1];
  const muitas = Array.from({ length: 21 }, (_, i) => ({ ...modelo, id: 'muitas-' + i, numero: i + 1 }));
  prepararTeste({ caixas: muitas });
  const { vm } = montarPeca(janelas);
  await agir(() => vm().imprimirEtiquetas(muitas.map(c => c.id)));
  expect(impressao.caixas).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(botao('Imprimir 11 folhas'));
  await apertar('Imprimir 11 folhas');
  expect(impressao.caixas.mock.calls[0][0]).toHaveLength(21);
  expect(vm().janela).toBeNull();
});

it('placas e etiquetas: um botão para cada, com as folhas; uma prateleira só; o tamanho em "Mudar"', async () => {
  const { vm } = montarPeca(janelas);
  await agir(() => vm().abrirPlacas());
  expect(document.activeElement).toBe(botao('Imprimir 6 folhas: placas das prateleiras'));
  expect(screen.getByText('6 prateleiras de 6 fileiras')).toBeTruthy();
  expect(screen.queryByRole('textbox')).toBeNull();
  await apertar('Imprimir 6 folhas: placas das prateleiras');
  expect(impressao.placas).toHaveBeenCalledWith(6, 6);
  expect(botao('Imprimir 5 folhas: etiquetas das fileiras')).toBeTruthy();
  await escolher('De qual prateleira', 'Só a Prateleira 4');
  await ligado('Imprimir 1 folha: etiquetas das fileiras');
  await apertar('Imprimir 1 folha: etiquetas das fileiras');
  const lugares = impressao.lugares.mock.calls[0][0] as af.Lugar[];
  expect(lugares).toHaveLength(6);
  expect(lugares.every(l => l.prateleira === 4)).toBe(true);
  await apertar('Mudar o tamanho do arquivo');
  await escrever(screen.getByRole('textbox', { name: 'Prateleiras' }), '7');
  expect(botao('Imprimir 7 folhas: placas das prateleiras')).toBeTruthy();
});
