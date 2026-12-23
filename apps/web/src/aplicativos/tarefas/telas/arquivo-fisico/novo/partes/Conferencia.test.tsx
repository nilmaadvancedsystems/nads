// @vitest-environment jsdom
// A conferência da fileira e a câmera, com o useConferencia de verdade (23/12/2026).
import { arquivoFisico as af } from '@nads/core';
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { agir, caixaGravada, clicar, estado, lerQr, montarPagina, montarPeca, prepararTeste } from '../testes/ajuda';
import type { ArquivoNovo } from '../useArquivoNovo';
import { Conferencia } from './Conferencia';
import { JanelaDoEnvelopeLido } from './JanelaDoEnvelopeLido';
import { LerQrCode } from './LerQrCode';

vi.mock('../../../../dados/repo', async () => (await import('../testes/mocks')).mockDoRepo());
vi.mock('../../../../dados/fonte', async () => (await import('../testes/mocks')).mockDaFonte());
vi.mock('../../../../casca/operador', async () => (await import('../testes/mocks')).mockDoOperador());
vi.mock('@nads/ui', async original => (await import('../testes/mocks')).mockDaUi(original));
vi.mock('../../../../../../comum/leitorDeCodigo', async original => (await import('../testes/mocks')).mockDoLeitor(original));

const SITE = 'https://exemplo.test';
const P1F1 = 'Prateleira 1 · Fileira 1';
const BETA = '27-2026-F-001', DE_FORA = '33-2026-P-001', LEVADA = '902-2024-F-001', ENTREGUE = '33-2021-F-001';
const qr = (id: string) => af.linkDaCaixa(SITE, id);

const conferir = async (local = P1F1) => {
  const tela = montarPeca(vm => <Conferencia vm={vm} />, { endereco: '?local=' + local });
  await agir(() => tela.vm().comecarConferencia());
  return tela;
};
const botao = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const linha = (name: RegExp) => screen.getByRole<HTMLInputElement>('checkbox', { name });
const titulo = () => screen.getByRole('heading', { level: 3 }).textContent;
const dito = () => screen.getByRole('status').textContent;
const camera = () => within(screen.getByRole('dialog', { name: 'Ler QR code' }));
/** o código sai da frente da câmera por este tempo */
const passar = (segundos: number) => vi.setSystemTime(Date.now() + segundos * 1000);

beforeEach(() => { prepararTeste(); });

describe('a conferência', () => {
  it('tocar na linha marca e desmarca, sem gravar e sem tirar a linha do lugar', async () => {
    const mudar = vi.spyOn(estado.repo, 'mudar');
    await conferir();
    expect(titulo()).toBe('0 de 8 conferidas.');
    expect(dito()).toBe('Marque as caixas que estão na fileira.');
    expect(screen.queryByRole('button', { name: 'Ler QR code' })).toBeNull();
    const antes = screen.getAllByRole('checkbox');
    expect(antes).toHaveLength(8);
    await clicar(linha(/^27 BETA/));
    expect(linha(/^27 BETA/).checked).toBe(true);
    expect([titulo(), dito()]).toEqual(['1 de 8 conferidas.', 'Conferida: 27 BETA SERVICOS LTDA, caixa 001 de 2026']);
    expect(screen.getAllByRole('checkbox')).toEqual(antes);
    await clicar(linha(/^27 BETA/));
    expect([titulo(), dito()]).toEqual(['0 de 8 conferidas.', 'Desmarcada: 27 BETA SERVICOS LTDA, caixa 001 de 2026']);
    expect(mudar).not.toHaveBeenCalled();
  });

  it('a caixa e o ano só aparecem na linha quando distinguem', async () => {
    const { unmount } = await conferir();
    expect(screen.queryByText(/Caixa 001/)).toBeNull();
    unmount();
    await conferir('Prateleira 4 · Fileira 3');
    expect(screen.getByText('Caixa 001')).toBeTruthy();
    expect(screen.getByText('Caixa 002')).toBeTruthy();
  });

  it('pelo QR: uma atrás da outra, com a câmera aberta, e a repetida', async () => {
    prepararTeste({ largura: 375, camera: true });
    await conferir();
    expect(dito()).toBe('Leia o QR code ou toque na caixa que está na fileira.');
    await clicar(botao('Ler QR code'));
    expect(camera().getByText('Aponte para o QR code da caixa.')).toBeTruthy();
    await lerQr(qr(BETA));
    const frase = 'Conferida: 27 BETA SERVICOS LTDA, caixa 001 de 2026';
    expect(camera().getByRole('status').textContent).toBe(frase);
    expect(camera().getByText('1 de 8 conferidas.')).toBeTruthy();
    // o mesmo código parado na frente da câmera não troca a frase
    await lerQr(qr(BETA));
    expect(camera().getByRole('status').textContent).toBe(frase);
    // duas etiquetas no quadro: a nova entra, a já lida não
    await lerQr(qr(BETA), qr('41-2026-F-001'));
    expect(camera().getByRole('status').textContent).toMatch(/^Conferida: 41 DELTA/);
    await lerQr(qr(BETA), qr('41-2026-F-001'));
    expect(camera().getByRole('status').textContent).toMatch(/^Conferida: 41 DELTA/);
    // voltou a ela depois: já lida, e continua marcada
    passar(4);
    await lerQr(qr(BETA));
    expect(camera().getByRole('status').textContent).toMatch(/^Já lida: 27 BETA/);
    await clicar(camera().getByRole('button', { name: 'Voltar para a lista' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(titulo()).toBe('2 de 8 conferidas.');
    expect(linha(/^27 BETA/).checked).toBe(true);
  });

  it('o QR que não é de caixa não marca e diz de que é', async () => {
    prepararTeste({ largura: 375, camera: true });
    const { vm, endereco } = await conferir();
    await clicar(botao('Ler QR code'));
    const antes = endereco();
    await lerQr('https://outro.test/x');
    expect(camera().getByRole('status').textContent).toBe('Esse QR code não é do arquivo físico.');
    await lerQr(af.linkDoLugar(SITE, { prateleira: 2, fileira: 1 }));
    expect(camera().getByRole('status').textContent).toBe('Esse QR code é de uma fileira. Leia o da caixa.');
    await lerQr(af.linkDoEnvelope(SITE, { codigo: 27, departamento: 'Fiscal', competencia: '2026-10' }));
    expect(camera().getByRole('status').textContent).toBe('Esse QR code é de um envelope. Leia o da caixa.');
    expect([vm().conferencia?.temMarcas, endereco()]).toEqual([false, antes]);
    // o Esc fecha só a câmera
    await agir(() => fireEvent.keyDown(document, { key: 'Escape' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(vm().conferencia).not.toBeNull();
  });

  it('a de outro lugar: Mudar para esta fileira grava e ela passa a contar', async () => {
    const { vm } = await conferir();
    await agir(() => vm().conferencia!.ler(qr(DE_FORA)));
    expect(dito()).toBe('Consta na Prateleira 2 · Fileira 1: 33 GAMA TRANSPORTES LTDA, caixa 001 de 2026');
    const aMais = within(screen.getByRole('list', { name: 'As que não são desta fileira' }));
    expect(aMais.getByText('Consta na Prateleira 2 · Fileira 1')).toBeTruthy();
    await clicar(botao(/^Mudar para esta fileira/));
    expect(caixaGravada(DE_FORA).local).toBe(P1F1);
    expect(screen.queryByRole('list', { name: 'As que não são desta fileira' })).toBeNull();
    expect([titulo(), dito()]).toEqual(['1 de 9 conferidas.', 'Conferida: 33 GAMA TRANSPORTES LTDA, caixa 001 de 2026']);
    expect(estado.toast).toHaveBeenCalledExactlyOnceWith('Caixa mudada para esta fileira. A etiqueta dela ainda traz o lugar antigo.');
  });

  it('a mudança que não grava avisa, e a linha fica', async () => {
    const { vm } = await conferir();
    await agir(() => vm().conferencia!.ler(qr(DE_FORA)));
    estado.repo.mudar = async () => 'Sem internet.';
    await clicar(botao(/^Mudar para esta fileira/));
    expect(estado.toast).toHaveBeenCalledExactlyOnceWith('Sem internet.');
    expect(botao(/^Mudar para esta fileira/).disabled).toBe(false);
  });

  it('sem prateleira, com o lugar escrito à mão, a entregue e a que não está na lista', async () => {
    const { vm } = await conferir();
    const ler = async (id: string) => { await agir(() => vm().conferencia!.ler(qr(id))); return dito(); };
    expect(await ler('901-2025-P-001')).toMatch(/^Consta sem prateleira: 901 /);
    expect(await ler('9103-2025-F-001')).toMatch(/^Consta em Sala dos fundos: 9103 /);
    expect(await ler(ENTREGUE)).toMatch(/^Consta como entregue ao cliente: 33 /);
    expect(await ler('999-2026-F-001')).toBe('A caixa desta etiqueta não está na lista.');
    expect(screen.getAllByRole('button', { name: /^Mudar para esta fileira/ })).toHaveLength(2);
    // desmarcar tira a que entrou por engano
    await clicar(linha(/^999-2026-F-001/));
    expect(screen.queryByText('999-2026-F-001')).toBeNull();
  });

  it('a que constava como retirada: o Devolver só depois de lida ali', async () => {
    await conferir('Prateleira 3 · Fileira 2');
    expect(titulo()).toBe('0 de 1 conferida.');
    // só o tempo vai para o vermelho
    const tempo = screen.getByText('há 12 dias');
    expect([tempo.className, tempo.parentElement?.className, tempo.parentElement?.textContent]).toEqual(['afn-perigo', 'afn-retirado', 'Consta retirada com Vitor (teste) há 12 dias']);
    expect(screen.queryByRole('button', { name: /^Devolver/ })).toBeNull();
    await clicar(linha(/^902 /));
    expect(dito()).toMatch(/^Consta retirada, com Vitor \(teste\): 902 /);
    await clicar(botao(/^Devolver/));
    expect(af.linhaDaCaixa(caixaGravada(LEVADA), new Date()).fora).toEqual([]);
    expect(screen.queryByText(/Consta retirada/)).toBeNull();
    expect([titulo(), linha(/^902 /).checked]).toEqual(['1 de 2 conferidas.', true]);
  });

  it('terminar mostra só as que faltaram, e Fechar sai', async () => {
    const { vm } = await conferir('Prateleira 4 · Fileira 3');
    await clicar(screen.getAllByRole('checkbox')[0]);
    await clicar(botao('Terminar'));
    expect(titulo()).toBe('Faltou 1 caixa.');
    expect(within(screen.getByRole('list', { name: 'As que faltaram' })).getAllByRole('listitem').map(l => l.textContent)).toEqual([expect.stringContaining('Caixa 00')]);
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(document.activeElement).toBe(botao('Fechar'));
    await clicar(botao('Fechar'));
    expect(vm().conferencia).toBeNull();
    // recomeça do zero
    await agir(() => vm().comecarConferencia());
    expect(titulo()).toBe('0 de 2 conferidas.');
  });

  it('o Terminar sem querer tem volta: continuar mantém as marcas', async () => {
    const { vm } = await conferir();
    expect(botao('Terminar').className).toBe('btn btn-outline');
    await clicar(linha(/^27 BETA/));
    expect(botao('Terminar').className).toBe('btn btn-primary');
    await clicar(botao('Terminar'));
    expect(titulo()).toBe('Faltaram 7 caixas.');
    await clicar(botao('Continuar conferindo'));
    expect([titulo(), linha(/^27 BETA/).checked, vm().conferencia?.terminada]).toEqual(['1 de 8 conferidas.', true, false]);
    expect(document.activeElement).toBe(botao('Terminar'));
    // e sair volta a perguntar
    estado.modal.mockResolvedValueOnce(false);
    await agir(() => vm().verPrateleiras());
    expect(estado.modal).toHaveBeenCalledTimes(1);
    expect(titulo()).toBe('1 de 8 conferidas.');
  });

  it('a leitura das caixas falhou: a câmera não diz que a caixa não existe, e tenta de novo', async () => {
    prepararTeste({ largura: 375, camera: true });
    const recarregar = vi.fn();
    const lidas = { ...estado.repo.caixas(), erro: 'Sem internet.' };
    estado.repo = { ...estado.repo, caixas: () => lidas, recarregar };
    const falhou = 'A leitura das caixas falhou. Tente de novo para procurar esta caixa.';
    await conferir();
    await clicar(botao('Ler QR code'));
    await lerQr(qr('999-2026-F-001'));
    expect(camera().getByRole('status').textContent).toBe(falhou);
    await clicar(camera().getByRole('button', { name: 'Tentar de novo' }));
    expect(recarregar).toHaveBeenCalledTimes(1);
    // a que está na lista continua valendo
    await lerQr(qr(BETA));
    expect(camera().getByRole('status').textContent).toMatch(/^Conferida: 27 BETA/);
    expect(camera().queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    passar(4);
    await lerQr(qr('999-2026-F-001'));
    await clicar(camera().getByRole('button', { name: 'Voltar para a lista' }));
    expect(dito()).toBe(falhou);
  });

  it('terminar sem falta', async () => {
    await conferir('Prateleira 2 · Fileira 1');
    await clicar(linha(/^33 GAMA/));
    await clicar(botao('Terminar'));
    expect(screen.queryByRole('button', { name: 'Continuar conferindo' })).toBeNull();
    expect(titulo()).toBe('A caixa está no lugar.');
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('no celular os botões e a frase ficam no pé', async () => {
    prepararTeste({ largura: 375, camera: true });
    const { container } = await conferir();
    const pe = within(container.querySelector<HTMLElement>('.afn-pe')!);
    expect(pe.getAllByRole('button').map(b => b.textContent)).toEqual(['Ler QR code', 'Terminar']);
    expect(pe.getByRole('status')).toBeTruthy();
    await clicar(pe.getByRole('button', { name: 'Terminar' }));
    expect(pe.getAllByRole('button').map(b => b.textContent)).toEqual(['Fechar', 'Continuar conferindo']);
  });

  it('na página do celular há um pé só, e a folga da última linha é a da conferência', async () => {
    prepararTeste({ largura: 375, camera: true });
    const { container } = montarPagina('?local=' + P1F1);
    expect(container.querySelector('.afn-com-pe')).toBeTruthy();
    await clicar(botao('Mais opções do arquivo'));
    await clicar(screen.getByRole('menuitem', { name: 'Conferir a fileira' }));
    expect(container.querySelectorAll('.afn-pe')).toHaveLength(1);
    // a página perde a folga dela: a lista tem de estar dentro da que a conferência dá
    expect(container.querySelector('.afn-com-pe')).toBeNull();
    expect(container.querySelector('.afn-conf-com-pe')?.contains(screen.getByRole('list', { name: 'As caixas da fileira' }))).toBe(true);
  });

  it('sair da fileira com marcas pergunta; sem marcas, não; o voltar só descarta', async () => {
    const { vm, voltar, unmount } = await conferir();
    await clicar(linha(/^27 BETA/));
    estado.modal.mockResolvedValueOnce(false);
    await agir(() => vm().verPrateleiras());
    expect([titulo(), vm().vista]).toEqual(['1 de 8 conferidas.', 'fileira']);
    await agir(() => vm().verPrateleiras());
    expect([vm().conferencia, vm().vista]).toEqual([null, 'prateleiras']);
    expect(estado.modal).toHaveBeenCalledTimes(2);

    await agir(() => vm().verFileira({ prateleira: 1, fileira: 1 }));
    await agir(() => vm().comecarConferencia());
    expect(vm().conferencia?.temMarcas).toBe(false);
    await clicar(linha(/^27 BETA/));
    await voltar();
    expect([vm().conferencia, vm().vista]).toEqual([null, 'prateleiras']);
    unmount();

    const outra = await conferir();
    await agir(() => outra.vm().verLista());
    expect(outra.vm().vista).toBe('lista');
    expect(estado.modal).toHaveBeenCalledTimes(2);
  });

  it('a fileira que o sistema diz vazia', async () => {
    await conferir('Prateleira 5 · Fileira 1');
    expect(titulo()).toBe('O sistema não tem caixa nesta fileira.');
    expect(screen.queryByRole('list')).toBeNull();
  });
});

describe('a câmera de sempre', () => {
  // como a página monta: a câmera embaixo, pausada enquanto há algo por cima
  const Pagina = ({ vm }: { vm: ArquivoNovo }) => (
    <>
      {vm.cameraAberta && <LerQrCode vm={vm} pausada={!!vm.hoje.lido || !!vm.hoje.aberta || vm.caixaNaoAchada} />}
      {vm.hoje.lido && <JanelaDoEnvelopeLido vm={vm} />}
    </>
  );
  const abrir = async () => {
    const tela = montarPeca(vm => <Pagina vm={vm} />);
    await agir(() => tela.vm().abrirLeitor());
    return tela;
  };
  beforeEach(() => { prepararTeste({ largura: 375, camera: true }); });

  it('abre o envelope por cima, guarda e volta a ler, sem reabrir o mesmo', async () => {
    const { vm } = await abrir();
    await lerQr('https://outro.test/x');
    expect(screen.getByText('Esse QR code não é do arquivo físico.')).toBeTruthy();
    const envelope = af.linkDoEnvelope(SITE, { codigo: 27, departamento: 'Fiscal', competencia: '2026-10' });
    await lerQr(envelope);
    expect(estado.leitor?.ativo).toBe(false);
    await clicar(botao(/^Guardar/));
    expect(caixaGravada(BETA).envelopes.some(e => e.competencia === '2026-10')).toBe(true);
    // guardado, a janela pode ficar mostrando onde ele está: fechar volta para a câmera
    if (vm().hoje.lido) await agir(() => vm().hoje.fechar());
    expect(estado.leitor?.ativo).toBe(true);
    await lerQr(envelope);
    expect(vm().hoje.lido).toBeNull();
    expect(screen.getByText('Esse já foi lido. Aponte para o próximo.')).toBeTruthy();
    passar(4);
    await lerQr(envelope);
    expect(vm().hoje.lido).toBeTruthy();
  });

  it('a caixa que não está na lista: explica e lê outro; o × fecha', async () => {
    const { vm } = await abrir();
    await lerQr(qr('999-2026-F-001'));
    expect(screen.getByRole('alert').textContent).toBe('A caixa desta etiqueta não está na lista. Ela pode ter sido excluída.');
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    await clicar(botao('Ler outro'));
    expect(estado.leitor?.ativo).toBe(true);
    await clicar(botao(/^Fechar/));
    expect(vm().cameraAberta).toBe(false);
  });

  it('a leitura das caixas falhou: diz isso e tenta de novo', async () => {
    const recarregar = vi.fn();
    const lidas = { ...estado.repo.caixas(), erro: 'Sem internet.' };
    estado.repo = { ...estado.repo, caixas: () => lidas, recarregar };
    const { vm } = await abrir();
    await lerQr(qr('999-2026-F-001'));
    expect(vm().erro).toBe('Sem internet.');
    expect(screen.getByRole('alert').textContent).toBe('A leitura das caixas falhou. Tente de novo para procurar esta caixa.');
    await clicar(botao('Tentar de novo'));
    expect(recarregar).toHaveBeenCalledTimes(1);
  });
});
