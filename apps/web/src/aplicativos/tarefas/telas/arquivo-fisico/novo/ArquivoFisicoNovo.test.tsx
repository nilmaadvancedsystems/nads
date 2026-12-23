// @vitest-environment jsdom
// A página inteira do arquivo físico novo, pelo endereço: o título e a volta no topo, a barra de cada vista, a busca, os
// avisos e o Ler QR code do celular. Cada peça tem o teste dela em partes/.
import { arquivoFisico as af } from '@nads/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lerEnderecoDoArquivo } from './enderecoLido';
import { BarraDoArquivo } from './partes/BarraDoArquivo';
import { agir, clicar, estado, lerQr, montarPagina, montarPeca, prepararTeste } from './testes/ajuda';
import type { ArquivoNovo } from './useArquivoNovo';

vi.mock('../../../dados/repo', async () => (await import('./testes/mocks')).mockDoRepo());
vi.mock('../../../dados/fonte', async () => (await import('./testes/mocks')).mockDaFonte());
vi.mock('../../../casca/operador', async () => (await import('./testes/mocks')).mockDoOperador());
vi.mock('@nads/ui', async original => (await import('./testes/mocks')).mockDaUi(original));
vi.mock('../../../../../comum/leitorDeCodigo', async original => (await import('./testes/mocks')).mockDoLeitor(original));
vi.mock('../../dp/imprimirHtml', async () => (await import('./testes/mocks')).mockDoImprimirHtml());
// o ViewModel é o de verdade; o teste só o vê de fora, e pode pôr uma conferência aberta (a de verdade é testada na peça dela)
const pagina = vi.hoisted(() => ({ vm: null as unknown, conferindo: false }));
vi.mock('./useArquivoNovo', async original => {
  const m = await original<typeof import('./useArquivoNovo')>();
  return {
    ...m,
    useArquivoNovo(p: Parameters<typeof m.useArquivoNovo>[0]) {
      const vm = m.useArquivoNovo(p);
      pagina.vm = vm;
      return pagina.conferindo && vm.lugar ? { ...vm, conferencia: conferenciaAberta(vm, vm.lugar) } : vm;
    },
  };
});
const vmDaPagina = () => pagina.vm as ArquivoNovo;
const conferenciaAberta = (vm: ArquivoNovo, lugar: af.Lugar): NonNullable<ArquivoNovo['conferencia']> => ({
  lugar, resultado: af.conferirFileira(vm.caixas, lugar, []), lidos: new Set(), temMarcas: false, terminada: false, ultima: '',
  marcar: () => undefined, ler: () => false, terminar: () => undefined, continuar: () => undefined, fechar: () => undefined,
});

const CAIXAS = '/tarefas/arquivo-fisico/caixas';
const P1F1 = 'Prateleira 1 · Fileira 1';
const campo = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^(Buscar|Filtrar)/ });
const naSala = () => screen.queryByRole('button', { name: /^Prateleira 2, Fileira 1:/ });
const escrever = (texto: string) => agir(() => { fireEvent.change(campo(), { target: { value: texto } }); });
const botao = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
async function menu(): Promise<string[]> {
  await clicar(botao('Mais opções do arquivo'));
  return screen.getAllByRole('menuitem').map(x => x.textContent || '');
}
/** a leitura que falhou, com ou sem as caixas de antes */
function falhar(comLista: boolean) {
  const recarregar = vi.fn();
  const agora = { ...estado.repo.caixas(), carregada: true, erro: 'sem permissão', lendo: false };
  const lido = comLista ? agora : { ...agora, lista: [] };
  estado.repo = { ...estado.repo, caixas: () => lido, recarregar };
  return recarregar;
}

const rolar = vi.fn();
beforeEach(() => { prepararTeste(); pagina.conferindo = false; rolar.mockClear(); vi.stubGlobal('scrollTo', rolar); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('o título e a volta, no topo', () => {
  it('abre na sala, com o cursor na busca e sem volta', () => {
    const { titulo, trilha } = montarPagina();
    expect([titulo(), trilha()]).toEqual(['Prateleiras', []]);
    expect(naSala()).toBeTruthy();
    expect(document.activeElement).toBe(campo());
    expect(campo().placeholder).toBe(af.DICA_DA_BUSCA);
  });

  it('?local= abre a fileira, e "Prateleiras" no topo volta', async () => {
    const { titulo, trilha, endereco, clicarNaTrilha } = montarPagina('?local=' + P1F1);
    expect([titulo(), trilha()]).toEqual([P1F1, ['Prateleiras']]);
    expect(screen.getByText('ALFA COMERCIO LTDA', { exact: false })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Prateleiras' })).toBeNull();
    await clicarNaTrilha('Prateleiras');
    expect([endereco(), titulo(), trilha()]).toEqual([CAIXAS, 'Prateleiras', []]);
  });

  it('a prateleira que a sala não tem abre vazia, sem a estante ao lado', () => {
    const { titulo, container } = montarPagina('?local=Prateleira 9 · Fileira 1');
    expect(titulo()).toBe('Prateleira 9 · Fileira 1');
    expect(container.querySelector('.afn-lado')).toBeNull();
    expect(screen.getByText(/^Nenhuma caixa/)).toBeTruthy();
  });

  it.each([['?ver=lista', 'Todas as caixas'], ['?ver=soltas', 'Sem prateleira']])('%s: %s, com a volta', (endereco, nome) => {
    const { titulo, trilha } = montarPagina(endereco);
    expect([titulo(), trilha()]).toEqual([nome, ['Prateleiras']]);
    expect(screen.getByText('PRODUTOR RURAL INVENTADO', { exact: false })).toBeTruthy();
  });

  it.each([['arquivar', 'A arquivar'], ['retirados', 'Retirados'], ['devolucao', 'Entrega ao cliente'], ['encontrar', 'Prateleiras']])('a página %s: %s', (qual, nome) => {
    const { titulo, trilha } = montarPagina('', qual);
    expect([titulo(), trilha()]).toEqual([nome, []]);
  });
});

describe('a estante ao lado da fileira e as setas', () => {
  it('com a estante na tela não há setas; sem ela, sim', async () => {
    const { container, unmount } = montarPagina('?local=' + P1F1);
    expect(container.querySelector('.afn-lado')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Próxima fileira/ })).toBeNull();
    unmount();
    prepararTeste({ largura: 900 });
    const estreita = montarPagina('?local=' + P1F1);
    expect(estreita.container.querySelector('.afn-lado')).toBeNull();
    expect(botao('Não há fileira anterior').disabled).toBe(true);
    await clicar(botao('Próxima fileira: Prateleira 1 · Fileira 2'));
    expect(estreita.titulo()).toBe('Prateleira 1 · Fileira 2');
  });
});

describe('a rolagem', () => {
  it('a vista nova começa do alto: da sala para a fileira, a lista e as soltas, e na volta', async () => {
    const { voltar } = montarPagina();
    expect(rolar).not.toHaveBeenCalled();
    const idas = [() => vmDaPagina().verFileira({ prateleira: 1, fileira: 1 }), () => vmDaPagina().verLista(), () => vmDaPagina().verSoltas(), () => vmDaPagina().verPrateleiras()];
    for (const [i, ir] of idas.entries()) {
      await agir(ir);
      expect(rolar).toHaveBeenCalledTimes(i + 1);
    }
    expect(rolar).toHaveBeenLastCalledWith(0, 0);
    await voltar();
    expect(rolar).toHaveBeenCalledTimes(idas.length + 1);
  });

  it('não rola de uma fileira para outra, nem com janela, câmera, caixa ou conferência', async () => {
    const { titulo } = montarPagina('?local=' + P1F1);
    await clicar(screen.getByRole('button', { name: /^Prateleira 1, Fileira 2:/ }));
    expect(titulo()).toBe('Prateleira 1 · Fileira 2');
    await agir(() => { vmDaPagina().abrirCadastro(); });
    await agir(() => { vmDaPagina().fecharJanela(); });
    await agir(() => { vmDaPagina().abrirLeitor(); });
    await agir(() => { vmDaPagina().fecharLeitor(); });
    await agir(() => { vmDaPagina().abrirCaixa('27-2026-F-001'); });
    await agir(() => { vmDaPagina().hoje.fechar(); });
    await agir(() => { vmDaPagina().comecarConferencia(); });
    expect(titulo()).toBe('Conferir a Prateleira 1 · Fileira 2');
    expect(rolar).not.toHaveBeenCalled();
  });

  it('na busca, só ao começar; e da resposta para a fileira, antes de pôr a caixa à vista', async () => {
    const ordem: string[] = [];
    rolar.mockImplementation(() => { ordem.push('alto'); });
    Element.prototype.scrollIntoView = () => { ordem.push('caixa'); };
    try {
      montarPagina();
      await escrever('27');
      await escrever('27 09/2026');
      expect(ordem).toEqual(['alto']);
      await agir(() => { vmDaPagina().verFileira({ prateleira: 1, fileira: 1 }, false, '27-2026-F-001'); });
      expect(ordem).toEqual(['alto', 'alto', 'caixa']);
    } finally {
      rolar.mockReset();
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });
});

describe('a busca', () => {
  it('?q= mostra a resposta e, embaixo, a sala', () => {
    const { titulo } = montarPagina('?q=14 03/2026');
    expect(titulo()).toBe('Prateleiras');
    expect(screen.getAllByText('ALFA COMERCIO LTDA', { exact: false }).length).toBeGreaterThan(0);
    expect(naSala()).toBeTruthy();
  });

  it('no celular, só a resposta', () => {
    prepararTeste({ largura: 375 });
    montarPagina('?q=14 03/2026');
    expect(naSala()).toBeNull();
  });

  it('não perde o cursor; limpar volta para a fileira de onde se começou', async () => {
    const { endereco } = montarPagina('?local=' + P1F1);
    const c = campo();
    c.focus();
    expect(screen.queryByRole('button', { name: 'Limpar a busca' })).toBeNull();
    await escrever('27 09/2026');
    expect(campo()).toBe(c);
    expect(document.activeElement).toBe(c);
    await waitFor(() => { expect(endereco()).toBe(CAIXAS + '?q=27 09/2026'); });
    await clicar(botao('Limpar a busca'));
    expect(endereco()).toBe(CAIXAS + '?local=' + P1F1);
    expect(campo().value).toBe('');
    expect(document.activeElement).toBe(campo());
  });

  it('o Enter num lugar abre a fileira', async () => {
    const { titulo } = montarPagina();
    await escrever('P2-F1');
    await agir(() => { fireEvent.keyDown(campo(), { key: 'Enter' }); });
    expect(titulo()).toBe('Prateleira 2 · Fileira 1');
  });
});

describe('o botão principal e o ⋯', () => {
  it('na sala', async () => {
    montarPagina();
    expect(botao('Cadastrar')).toBeTruthy();
    expect(await menu()).toEqual(['Placas e etiquetas das fileiras']);
  });

  it('na fileira, um Cadastrar só', async () => {
    montarPagina('?local=' + P1F1);
    expect(screen.getAllByRole('button', { name: /^Cadastrar/ }).map(b => b.textContent)).toEqual(['Cadastrar aqui']);
    expect(await menu()).toEqual(['Selecionar caixas', 'Conferir a fileira', 'Imprimir a etiqueta desta fileira', 'Todas as caixas', 'Placas e etiquetas das fileiras']);
    await clicar(screen.getByRole('menuitem', { name: 'Imprimir a etiqueta desta fileira' }));
    await waitFor(() => { expect(estado.impresso).toHaveBeenCalledTimes(1); });
  });

  it('Todas as caixas, pelo ⋯ da fileira, abre sem o filtro de antes', async () => {
    const { titulo } = montarPagina('?local=' + P1F1);
    await agir(() => { vmDaPagina().mudarFiltro({ texto: 'alfa', situacao: 'retirada' }); });
    expect(vmDaPagina().filtrando).toBe(true);
    await menu();
    await clicar(screen.getByRole('menuitem', { name: 'Todas as caixas' }));
    expect(titulo()).toBe('Todas as caixas');
    expect(vmDaPagina().filtrando).toBe(false);
    expect(campo().value).toBe('');
    expect(campo().placeholder).toBe('Código, nome, lugar ou observação');
  });

  it('fora dos exemplos, Atualizar lê de novo, e a linha dos exemplos some', async () => {
    const recarregar = vi.fn();
    estado.repo = { ...estado.repo, exemplos: false, recarregar };
    montarPagina('?ver=lista');
    expect(await menu()).toEqual(['Selecionar caixas', 'Placas e etiquetas das fileiras', 'Atualizar']);
    await clicar(screen.getByRole('menuitem', { name: 'Atualizar' }));
    expect(recarregar).toHaveBeenCalled();
    expect(screen.queryByText(/^Dados de exemplo/)).toBeNull();
  });

  it('fora dos exemplos: na fileira, um separador antes do Atualizar; nas soltas, sem ele', async () => {
    estado.repo = { ...estado.repo, exemplos: false };
    const { unmount } = montarPagina('?local=' + P1F1);
    expect((await menu()).slice(-2)).toEqual(['Placas e etiquetas das fileiras', 'Atualizar']);
    expect(screen.getByRole('menuitem', { name: 'Atualizar' }).previousElementSibling).toBe(screen.getByRole('separator'));
    unmount();
    montarPagina('?ver=soltas');
    expect(await menu()).toEqual(['Selecionar caixas', 'Placas e etiquetas das fileiras', 'Atualizar']);
    expect(screen.queryByRole('separator')).toBeNull();
  });

  it('Selecionar caixas começa a seleção; com ela ligada, ou sem caixa, fica desligado', async () => {
    const { vm, unmount } = montarPeca(x => <BarraDoArquivo vm={x} />, { endereco: '?local=' + P1F1 });
    await menu();
    await clicar(screen.getByRole('menuitem', { name: 'Selecionar caixas' }));
    expect(vm().selecionando).toBe(true);
    await menu();
    expect(screen.getByRole<HTMLButtonElement>('menuitem', { name: 'Selecionar caixas' }).disabled).toBe(true);
    unmount();
    montarPeca(x => <BarraDoArquivo vm={x} />, { endereco: '?local=Prateleira 5 · Fileira 1' });
    await menu();
    expect(screen.getByRole<HTMLButtonElement>('menuitem', { name: 'Selecionar caixas' }).disabled).toBe(true);
  });

  it('os filtros da lista: os nomes da Situação, e limpar deixa o texto', async () => {
    const { vm } = montarPeca(x => <BarraDoArquivo vm={x} />, { endereco: '?ver=lista' });
    await escrever('alfa');
    expect(screen.queryByRole('button', { name: 'Limpar os filtros' })).toBeNull();
    await clicar(botao('Situação'));
    expect(screen.getAllByRole('menuitem').map(x => x.textContent)).toEqual(['No escritório', 'No lugar', 'Envelope retirado', 'Caixa retirada', 'Com o cliente', 'Todas']);
    await clicar(screen.getByRole('menuitem', { name: 'Envelope retirado' }));
    expect(vm().linhas.map(l => l.id)).toEqual(['14-2026-F-001']);
    await clicar(botao('Limpar os filtros'));
    expect([vm().filtro.texto, vm().filtro.situacao]).toEqual(['alfa', 'ativas']);
    await clicar(botao('Limpar a busca'));
    expect(vm().filtrando).toBe(false);
  });
});

describe('os avisos', () => {
  it('os exemplos: uma linha no fim, sem aviso amarelo', () => {
    montarPagina();
    expect(screen.getByText('Dados de exemplo: nada aqui é do arquivo de verdade.').className).toContain('hint');
    expect(document.querySelector('.alert')).toBeNull();
  });

  it('a leitura falhou sem lista: só o erro; o título continua', async () => {
    const recarregar = falhar(false);
    const { titulo } = montarPagina('?local=' + P1F1);
    expect(titulo()).toBe(P1F1);
    expect(screen.queryByRole('textbox')).toBeNull();
    await clicar(within(screen.getByRole('alert')).getByRole('button', { name: 'Tentar de novo' }));
    expect(recarregar).toHaveBeenCalled();
  });

  it('a leitura falhou com lista: o aviso com Tentar de novo, e a página embaixo', async () => {
    const recarregar = falhar(true);
    montarPagina();
    expect(screen.getByText('sem permissão')).toBeTruthy();
    expect(naSala()).toBeTruthy();
    await clicar(botao('Tentar de novo'));
    expect(recarregar).toHaveBeenCalled();
  });

  it('a caixa da etiqueta que não está na lista; com a leitura falha, um aviso só, e a frase é outra', () => {
    const { unmount } = montarPagina('?caixa=999-2026-F-001');
    expect(screen.getByText('A caixa da etiqueta não está na lista')).toBeTruthy();
    unmount();
    falhar(true);
    montarPagina('?caixa=999-2026-F-001');
    expect(screen.getByText('A leitura das caixas falhou.')).toBeTruthy();
    expect(screen.getByText('Tente de novo para procurar esta caixa.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Tentar de novo' })).toHaveLength(1);
  });
});

it('o envelope lido com a leitura falha abre a janela dele', () => {
  falhar(true);
  montarPagina('?envelope-lido=27-F-2020-01');
  expect(within(screen.getByRole('dialog', { name: 'Envelope lido' })).getByText(/^Não deu para ler o arquivo agora/)).toBeTruthy();
});

describe('no celular', () => {
  const COM_CAMERA = { largura: 375, camera: true };
  const lerQrs = () => screen.queryAllByRole('button', { name: 'Ler QR code' });

  it('com câmera: um Ler QR code no pé, que some com a câmera e com uma janela; o Cadastrar vai para o ⋯', async () => {
    prepararTeste(COM_CAMERA);
    const { container } = montarPagina();
    expect(lerQrs()).toHaveLength(1);
    expect(lerQrs()[0].closest('.afn-pe')).toBeTruthy();
    expect(container.querySelector('.afn-com-pe')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cadastrar' })).toBeNull();
    expect(await menu()).toEqual(['Cadastrar', 'Placas e etiquetas das fileiras']);
    await clicar(screen.getByRole('menuitem', { name: 'Cadastrar' }));
    expect(lerQrs()).toHaveLength(0);
  });

  it('a câmera lê por cima da página, pausa com o envelope aberto, e o QR da fileira abre a fileira', async () => {
    prepararTeste(COM_CAMERA);
    const { titulo } = montarPagina();
    await clicar(lerQrs()[0]);
    expect(lerQrs()).toHaveLength(0);
    await lerQr(af.linkDoLugar('https://exemplo.test', { prateleira: 2, fileira: 1 }));
    expect(titulo()).toBe('Prateleira 2 · Fileira 1');
    expect(estado.leitor).toBeNull();
    await clicar(lerQrs()[0]);
    await lerQr(af.linkDoEnvelope('https://exemplo.test', { codigo: 27, departamento: 'Fiscal', competencia: '2026-10' }));
    expect(estado.leitor?.ativo).toBe(false);
  });

  it('com a caixa ou o envelope aberto, o Ler QR code sai do pé', () => {
    prepararTeste(COM_CAMERA);
    const { unmount } = montarPagina('?caixa=27-2026-F-001');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(lerQrs()).toHaveLength(0);
    unmount();
    montarPagina('?envelope-lido=27-F-2026-10');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(lerQrs()).toHaveLength(0);
  });

  it('a caixa que não está na lista é só um aviso: o Ler QR code continua, e a câmera abre lendo', async () => {
    prepararTeste(COM_CAMERA);
    const { endereco } = montarPagina('?caixa=999-2026-F-001');
    expect(screen.getByText('A caixa da etiqueta não está na lista')).toBeTruthy();
    expect(lerQrs()).toHaveLength(1);
    await clicar(lerQrs()[0]);
    expect(endereco()).toBe(CAIXAS);
    expect(estado.leitor?.ativo).toBe(true);
    // lida pela câmera, quem diz é ela, pausada
    await lerQr(af.linkDaCaixa('https://exemplo.test', '999-2026-F-001'));
    expect(estado.leitor?.ativo).toBe(false);
    expect(screen.queryByText('A caixa da etiqueta não está na lista')).toBeNull();
  });

  it('as camadas: a câmera, a caixa e o Mover; ela só volta a ler com os dois fechados', async () => {
    prepararTeste(COM_CAMERA);
    montarPagina();
    await clicar(lerQrs()[0]);
    const camera = screen.getByRole('dialog');
    await lerQr(af.linkDaCaixa('https://exemplo.test', '27-2026-F-001'));
    const caixa = screen.getAllByRole('dialog')[1];
    await agir(() => { vmDaPagina().abrirMover(['27-2026-F-001']); });
    const abertas = screen.getAllByRole('dialog');
    expect(abertas).toHaveLength(3);
    expect(abertas.slice(0, 2)).toEqual([camera, caixa]);
    expect(within(abertas[2]).getByRole('button', { name: /^Mover/ })).toBeTruthy();
    expect(estado.leitor?.ativo).toBe(false);
    await agir(() => { vmDaPagina().fecharJanela(); });
    expect(estado.leitor?.ativo).toBe(false);
    await agir(() => { vmDaPagina().hoje.fechar(); });
    expect(screen.getAllByRole('dialog')).toEqual([camera]);
    expect(estado.leitor?.ativo).toBe(true);
  });

  it.each([['arquivar', 1], ['retirados', 1], ['devolucao', 0]])('a página %s: %i Ler QR code', (qual, quantos) => {
    prepararTeste(COM_CAMERA);
    montarPagina('', qual);
    expect(lerQrs()).toHaveLength(quantos);
  });

  it('sem câmera: nenhum Ler QR code, e o Cadastrar na barra', () => {
    prepararTeste({ largura: 375 });
    montarPagina();
    expect(lerQrs()).toHaveLength(0);
    expect(botao('Cadastrar')).toBeTruthy();
  });

  it('sem câmera, na busca: o Cadastrar vai para o ⋯, e não fica entre a pergunta e a resposta', async () => {
    prepararTeste({ largura: 375 });
    montarPagina('?q=14 03/2026');
    expect(screen.queryByRole('button', { name: 'Cadastrar' })).toBeNull();
    expect(await menu()).toEqual(['Cadastrar', 'Placas e etiquetas das fileiras']);
  });

  it('a dica do campo é curta, e o nome dele não muda', () => {
    prepararTeste({ largura: 375 });
    const { unmount } = montarPagina();
    expect(campo().placeholder).toBe('Ex.: 565 03/2026');
    expect(campo().getAttribute('aria-label')).toBe('Buscar uma empresa, um envelope ou um lugar');
    unmount();
    montarPagina('?ver=lista');
    expect(campo().placeholder).toBe('Código, nome ou lugar');
  });

  it('na fileira: as vizinhas pelo nome e o ⋯, sem a busca', async () => {
    prepararTeste(COM_CAMERA);
    const { titulo } = montarPagina('?local=Prateleira 1 · Fileira 6');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(botao(/^Fileira anterior/).textContent).toBe('Fileira 5');
    expect(botao(/^Próxima fileira/).textContent).toBe('Prateleira 2');
    expect(await menu()).toContain('Cadastrar aqui');
    await clicar(botao(/^Fileira anterior/));
    expect(titulo()).toBe('Prateleira 1 · Fileira 5');
  });

  it('na ponta da sala, a vizinha tocada some e o foco vai para a barra', async () => {
    prepararTeste(COM_CAMERA);
    const { container } = montarPagina('?local=Prateleira 1 · Fileira 2');
    const anterior = botao(/^Fileira anterior/);
    anterior.focus();
    await clicar(anterior);
    expect(screen.queryByRole('button', { name: /^Fileira anterior/ })).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('.afn-barra'));
  });
});

it.each([1280, 375])('com a conferência aberta (%i px), só o título dela: sem a barra e sem o Ler QR code da página', largura => {
  prepararTeste({ largura, camera: true });
  pagina.conferindo = true;
  const { titulo, trilha, container } = montarPagina('?local=' + P1F1);
  expect([titulo(), trilha()]).toEqual(['Conferir a ' + P1F1, ['Prateleiras']]);
  expect(container.querySelector('.afn-barra')).toBeNull();
  expect(container.querySelector('.afn-ler')).toBeNull();
});

it('a volta do topo pergunta antes de largar o que já foi conferido', async () => {
  const { titulo, clicarNaTrilha } = montarPagina('?local=' + P1F1);
  await menu();
  await clicar(screen.getByRole('menuitem', { name: 'Conferir a fileira' }));
  expect(titulo()).toBe('Conferir a ' + P1F1);
  await agir(() => { vmDaPagina().conferencia?.marcar('27-2026-F-001'); });
  estado.modal.mockResolvedValueOnce(false);
  await clicarNaTrilha('Prateleiras');
  expect(titulo()).toBe('Conferir a ' + P1F1);
  await clicarNaTrilha('Prateleiras');
  expect(estado.modal).toHaveBeenCalledTimes(2);
  expect(titulo()).toBe('Prateleiras');
});

it('Conferir a fileira pelo ⋯: o foco vai para a conferência, e a linha do movimento espera ela fechar', async () => {
  const { container } = montarPagina('?local=' + P1F1);
  await agir(() => { vmDaPagina().registrarMovimento([{ id: '27-2026-F-001', localAntigo: P1F1 }], { prateleira: 5, fileira: 1 }); });
  expect(screen.getByText(/^1 caixa foi para/)).toBeTruthy();
  botao('Mais opções do arquivo').focus();
  await menu();
  await clicar(screen.getByRole('menuitem', { name: 'Conferir a fileira' }));
  expect(document.activeElement).toBe(container.querySelector('.afn-vista'));
  expect(screen.queryByText(/^1 caixa foi para/)).toBeNull();
  await agir(() => { vmDaPagina().conferencia?.fechar(); });
  expect(screen.getByText(/^1 caixa foi para/)).toBeTruthy();
});

it('movida para a fileira aberta: a linha não oferece Ver a fileira', async () => {
  montarPagina('?local=' + P1F1);
  await agir(() => { vmDaPagina().registrarMovimento([{ id: '27-2026-F-001', localAntigo: 'Prateleira 5 · Fileira 1' }], { prateleira: 1, fileira: 1 }); });
  expect(screen.queryByRole('button', { name: 'Ver a fileira' })).toBeNull();
  expect(botao('Desfazer')).toBeTruthy();
});

it('no tablet com câmera, o Ler QR code fica no ⋯', async () => {
  prepararTeste({ largura: 900, camera: true });
  montarPagina();
  expect(await menu()).toContain('Ler QR code');
});

it('depois de mover: a linha com Ver a fileira e Desfazer', async () => {
  const { titulo } = montarPagina('?local=' + P1F1);
  const vm = vmDaPagina;
  await agir(() => vm().lote.mover(['27-2026-F-001'], { prateleira: 5, fileira: 1 }));
  await agir(() => { vm().registrarMovimento([{ id: '27-2026-F-001', localAntigo: P1F1 }], { prateleira: 5, fileira: 1 }); });
  const aviso = screen.getByText('1 caixa foi para Prateleira 5 · Fileira 1.').closest('.alert') as HTMLElement;
  expect(aviso.className).toContain('alert-ok');
  await clicar(within(aviso).getByRole('button', { name: 'Desfazer' }));
  expect(estado.repo.caixas().lista.find(c => c.id === '27-2026-F-001')?.local).toBe(P1F1);
  expect(screen.queryByText(/^1 caixa foi para/)).toBeNull();
  await agir(() => { vm().registrarMovimento([{ id: '27-2026-F-001', localAntigo: '' }], { prateleira: 5, fileira: 1 }); });
  expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
  await clicar(botao('Ver a fileira'));
  expect(titulo()).toBe('Prateleira 5 · Fileira 1');
});

it('o QR lido: só os endereços deste módulo, de qualquer site do nads', () => {
  const ref = { codigo: 565, departamento: 'Fiscal' as const, competencia: '2026-11' };
  expect(lerEnderecoDoArquivo(af.linkDoEnvelope('https://exemplo.test', ref))).toEqual({ tipo: 'envelope', codigo: '565-F-2026-11' });
  expect(lerEnderecoDoArquivo(af.linkDaCaixa('https://exemplo.test', '565-2026-F-001'))).toEqual({ tipo: 'caixa', id: '565-2026-F-001', envelope: '' });
  expect(lerEnderecoDoArquivo(af.linkDoLugar('https://exemplo.test', { prateleira: 4, fileira: 2 }))).toEqual({ tipo: 'lugar', lugar: { prateleira: 4, fileira: 2 } });
  for (const ruim of ['https://exemplo.test/tarefas/dp?caixa=1', 'https://exemplo.test' + CAIXAS, 'https://exemplo.test' + CAIXAS + '?envelope-lido=xx', '565', 'javascript:alert(1)']) expect(lerEnderecoDoArquivo(ruim)).toBeNull();
});
