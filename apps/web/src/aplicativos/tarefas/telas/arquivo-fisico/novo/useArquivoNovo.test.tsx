// @vitest-environment jsdom
// O ViewModel da tela nova, sem tela: a busca e a volta dela, a câmera, mover com desfazer, as etiquetas, a seleção, a caixa
// apontada e a pergunta antes de sair da conferência.
import { arquivoFisico as af } from '@nads/core';
import { waitFor } from '@testing-library/react';
import { useLayoutEffect, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPRESAS_DE_TESTE } from '../../../dados/arquivoFisicoDeTeste';
import { agir, caixaGravada, estado, montarPeca, prepararTeste } from './testes/ajuda';
import type { ArquivoNovo } from './useArquivoNovo';
import type { VmDaConferencia } from './useConferencia';

vi.mock('../../../dados/repo', async () => (await import('./testes/mocks')).mockDoRepo());
vi.mock('../../../dados/fonte', async () => (await import('./testes/mocks')).mockDaFonte());
vi.mock('../../../casca/operador', async () => (await import('./testes/mocks')).mockDoOperador());
vi.mock('@nads/ui', async original => (await import('./testes/mocks')).mockDaUi(original));
vi.mock('../../dp/imprimirHtml', async () => (await import('./testes/mocks')).mockDoImprimirHtml());
// a conferência tem os testes dela: aqui basta uma que saiba se há marcas e se terminou
vi.mock('./useConferencia', () => ({
  useConferencia({ lugar, fechar }: { lugar: af.Lugar | null; fechar: () => void }): Partial<VmDaConferencia> | null {
    const [marcas, setMarcas] = useState(0);
    const [terminada, setTerminada] = useState(false);
    if (!lugar) return null;
    return { lugar, temMarcas: marcas > 0, terminada, marcar: () => setMarcas(1), terminar: () => setTerminada(true), fechar };
  },
}));

const CAIXAS = '/tarefas/arquivo-fisico/caixas';
const P1F1 = 'Prateleira 1 · Fileira 1';
const F11 = { prateleira: 1, fileira: 1 }, F21 = { prateleira: 2, fileira: 1 }, F51 = { prateleira: 5, fileira: 1 };
const montar = (endereco = '', pagina?: 'devolucao' | 'retirados') => montarPeca(() => null, { endereco, pagina });
const naFileira = () => montar('local=' + P1F1);

beforeEach(() => { prepararTeste(); });

describe('a janela e a lista de empresas', () => {
  it.each([[1280, false, true, false], [1279, true, true, false], [1180, true, true, false], [1179, true, false, false], [375, true, false, true]])('em %i px', (largura, media, aoLado, estreita) => {
    prepararTeste({ largura });
    const { vm } = montar();
    expect([vm().media, vm().cabeEstanteAoLado, vm().estreita]).toEqual([media, aoLado, estreita]);
  });

  it('as empresas são as do repositório, mais as que só existem nas caixas', () => {
    prepararTeste({ empresas: EMPRESAS_DE_TESTE.filter(e => e.codigo !== 27) });
    const { vm } = montar();
    expect(vm().empresas.map(e => e.codigo)).toEqual([14, 27, 33, 41, 901, 902, 903, 9101, 9102, 9103]);
    expect(vm().empresas[1]).toEqual({ codigo: 27, nome: 'BETA SERVICOS LTDA', regime: '' });
  });

  it('o mapa sabe o que está atrasado', () => {
    const { vm } = montar();
    expect(vm().mapa.linhas.flat().filter(c => c.atrasada).map(c => c.local)).toEqual(['Prateleira 3 · Fileira 2']);
  });
});

describe('a busca', () => {
  it('limpar volta para a fileira de onde a pessoa começou, antes e depois de o endereço mudar', async () => {
    const { vm, endereco } = naFileira();
    await agir(() => vm().mudarBusca('27'));
    expect(vm().vista).toBe('busca');
    await agir(() => vm().mudarBusca(''));
    expect([vm().vista, vm().textoDaBusca, endereco()]).toEqual(['fileira', '', CAIXAS + '?local=' + P1F1]);

    await agir(() => vm().mudarBusca('27'));
    await waitFor(() => expect(endereco()).toBe(CAIXAS + '?q=27'));
    await agir(() => vm().mudarBusca(''));
    expect([vm().vista, endereco()]).toEqual(['fileira', CAIXAS + '?local=' + P1F1]);
  });

  it('limpar volta para as que estão sem prateleira; e, sem saber de onde, para as prateleiras', async () => {
    const soltas = montar('ver=soltas');
    await agir(() => soltas.vm().mudarBusca('27'));
    await agir(() => soltas.vm().mudarBusca(''));
    expect(soltas.vm().vista).toBe('soltas');
    soltas.unmount();
    const direto = montar('q=27');
    await agir(() => direto.vm().mudarBusca(''));
    expect([direto.vm().vista, direto.endereco()]).toEqual(['prateleiras', CAIXAS]);
  });

  it('sair da busca não passa pela sala inteira no caminho', async () => {
    const vistas: string[] = [];
    function Anotar({ vm }: { vm: ArquivoNovo }) {
      useLayoutEffect(() => { const agora = vm.vista + ' "' + vm.textoDaBusca + '"'; if (vistas.at(-1) !== agora) vistas.push(agora); });
      return null;
    }
    const { vm, endereco } = montarPeca(x => <Anotar vm={x} />, { endereco: 'q=27' });
    await agir(() => vm().verFileira(F11));
    // o campo esvazia na hora, com a resposta ainda na tela
    expect(vistas).toEqual(['busca "27"', 'busca ""', 'fileira ""']);

    // o Enter antes de o texto entrar no endereço
    vistas.length = 0;
    await agir(() => vm().mudarBusca('P2-F1'));
    await agir(() => vm().enterNaBusca());
    expect(vistas).toEqual(['busca "P2-F1"', 'busca ""', 'fileira ""']);

    // e ao limpar
    await agir(() => vm().mudarBusca('27'));
    await waitFor(() => expect(endereco()).toBe(CAIXAS + '?q=27'));
    vistas.length = 0;
    await agir(() => vm().mudarBusca(''));
    expect(vistas).toEqual(['busca ""', 'fileira ""']);
  });

  it('depois de sair e voltar, o campo continua respondendo', async () => {
    const { vm, voltar } = montar('q=27');
    await agir(() => vm().verFileira(F11));
    await voltar();
    expect([vm().vista, vm().textoDaBusca]).toEqual(['busca', '27']);
    await agir(() => vm().mudarBusca('14'));
    expect(vm().gruposDaResposta.map(g => g.codigo)).toEqual([14]);
  });

  const buscar = async ({ vm, endereco }: ReturnType<typeof montar>, texto: string) => {
    await agir(() => vm().mudarBusca(texto));
    await waitFor(() => expect(endereco()).toBe(CAIXAS + '?q=' + texto));
  };

  it('cada busca do histórico lembra de onde começou', async () => {
    const tela = montar();
    await buscar(tela, '27');
    await agir(() => tela.vm().verFileira(F11));
    await buscar(tela, '14');
    await tela.voltar();
    await tela.voltar();
    expect(tela.endereco()).toBe(CAIXAS + '?q=27');
    await agir(() => tela.vm().mudarBusca(''));
    expect([tela.vm().vista, tela.endereco()]).toEqual(['prateleiras', CAIXAS]);
  });

  it('limpar não deixa entrada repetida: um voltar da fileira cai na sala', async () => {
    const tela = montar();
    await agir(() => tela.vm().verFileira(F11));
    await buscar(tela, '27');
    // continuar digitando troca a entrada, e a origem continua nela
    await buscar(tela, '14');
    await agir(() => tela.vm().mudarBusca(''));
    expect(tela.endereco()).toBe(CAIXAS + '?local=' + P1F1);
    await tela.voltar();
    expect([tela.vm().vista, tela.endereco()]).toEqual(['prateleiras', CAIXAS]);
  });

  it('abrir e fechar uma caixa da resposta não perde de onde a busca começou', async () => {
    const tela = naFileira();
    await buscar(tela, '14');
    await agir(() => tela.vm().abrirCaixa('14-2026-F-001'));
    await agir(() => tela.vm().hoje.fechar());
    await agir(() => tela.vm().mudarBusca(''));
    expect([tela.vm().vista, tela.endereco()]).toEqual(['fileira', CAIXAS + '?local=' + P1F1]);
  });

  it('os grupos por empresa e o que acende na estante, só na busca', async () => {
    const { vm } = montar();
    expect([vm().gruposDaResposta, vm().acesas]).toEqual([[], null]);
    await agir(() => vm().mudarBusca('14'));
    expect(vm().gruposDaResposta.map(g => [g.codigo, g.linhas.length])).toEqual([[14, 3]]);
    expect([...vm().acesas!.locais].sort()).toEqual([P1F1, 'Prateleira 4 · Fileira 3']);
    await agir(() => vm().mudarBusca('ltda'));
    expect(vm().acesas).toBeNull();
  });

  it.each([['90', '901'], ['90 03/2026', '901 03/2026'], ['90 mar 2026 fiscal', '901 03/2026 Fiscal'], ['90 2025', '901 2025']])('completar o código de "%s"', async (texto, depois) => {
    const { vm } = montar();
    await agir(() => vm().mudarBusca(texto));
    const antes = vm().resposta!.pedido;
    expect(vm().resposta!.comecamCom).toEqual([901, 902, 903]);
    await agir(() => vm().completarBusca(901));
    expect(vm().textoDaBusca).toBe(depois);
    expect(vm().resposta!.pedido).toEqual({ ...antes, empresa: '901' });
  });

  it('o Enter num lugar abre a fileira', async () => {
    const { vm, endereco } = montar();
    await agir(() => vm().mudarBusca('P2-F1'));
    await agir(() => vm().enterNaBusca());
    expect([vm().vista, endereco()]).toEqual(['fileira', CAIXAS + '?local=Prateleira 2 · Fileira 1']);
  });

  it('o cursor nasce no campo só ao abrir as prateleiras no computador', async () => {
    const { vm, voltar, unmount } = montar();
    expect(vm().focarNaBusca).toBe(true);
    await agir(() => vm().abrirPlacas());
    expect(vm().focarNaBusca).toBe(false);
    await agir(() => vm().fecharJanela());
    await agir(() => vm().verFileira(F11));
    await voltar();
    expect([vm().vista, vm().ultimoLugar, vm().focarNaBusca]).toEqual(['prateleiras', F11, false]);
    unmount();
    expect(montar('caixa=27-2026-F-001').vm().focarNaBusca).toBe(false);
    prepararTeste({ largura: 375 });
    expect(montar().vm().focarNaBusca).toBe(false);
  });
});

describe('a retirada na linha', () => {
  it('com o mês, leva o envelope; quem registrou fica gravado', async () => {
    const { vm } = montar();
    await agir(() => vm().mudarBusca('27 03/2026'));
    await agir(() => vm().comecarRetirada(vm().gruposDaResposta[0].linhas[0]));
    expect(vm().retirada).toMatchObject({ rotulo: 'Março', quem: 'Savio' });
    await agir(() => vm().mudarRetirada({ quem: 'Clara' }));
    await agir(() => vm().confirmarRetirada());
    expect(vm().retirada).toBeNull();
    const c = caixaGravada('27-2026-F-001');
    expect([c.envelopes.find(e => e.competencia === '2026-03')!.retiradas[0].quem, c.atualizadaPor]).toEqual(['Clara', 'Savio']);
  });

  it('com a opção do menu, vale também na linha que já tem algo retirado; a desligada não', async () => {
    const { vm } = montar();
    await agir(() => vm().mudarBusca('14 2026'));
    const [linha] = vm().gruposDaResposta[0].linhas;
    const opcoes = af.opcoesDeRetirada(linha.caixa!, vm().agora);
    await agir(() => vm().comecarRetirada(linha, opcoes.find(o => o.desligada)));
    expect(vm().retirada).toBeNull();
    await agir(() => vm().comecarRetirada(linha, opcoes[0]));
    expect(vm().retirada).toMatchObject({ caixa: '14-2026-F-001', rotulo: 'Janeiro', alvo: opcoes[0].alvo });
  });
});

describe('registrar a retirada', () => {
  it('grava quem leva e quem registrou, com o aviso de cada caso', async () => {
    const { vm } = montar();
    const envelope = caixaGravada('27-2026-F-001').envelopes[0].id;
    let deu = false;
    await agir(async () => { deu = await vm().registrarRetirada('27-2026-F-001', { envelope }, 'Clara', 'conferir'); });
    const c = caixaGravada('27-2026-F-001');
    expect([deu, c.envelopes[0].retiradas[0].quem, c.envelopes[0].retiradas[0].motivo, c.atualizadaPor]).toEqual([true, 'Clara', 'conferir', 'Savio']);
    await agir(() => vm().registrarRetirada('33-2026-P-001', { envelope: null }, 'Clara', ''));
    expect(estado.toast.mock.calls).toEqual([['Retirada do envelope registrada.'], ['Retirada da caixa registrada.']]);
  });

  it('a caixa já entregue: diz "entregue", e nada muda', async () => {
    const entregue = { ...caixaGravada('41-2022-F-001'), devolvidaEm: '2026-11-16', devolvidaPara: 'Sr. Exemplo' };
    prepararTeste({ caixas: [entregue] });
    const { vm } = montar();
    let deu = true;
    await agir(async () => { deu = await vm().registrarRetirada(entregue.id, { envelope: null }, 'Clara', ''); });
    expect([deu, estado.toast.mock.calls]).toEqual([false, [['A caixa já foi entregue ao cliente.']]]);
    expect(caixaGravada(entregue.id).retiradas).toEqual(entregue.retiradas);
  });
});

describe('a caixa apontada', () => {
  it('vale na fileira dela; some ao sair ou ao apontar outra', async () => {
    const { vm, voltar } = montar();
    await agir(() => vm().verFileira(F11, false, '27-2026-F-001'));
    expect(vm().caixaApontada).toBe('27-2026-F-001');
    await agir(() => vm().verFileira(F21, true, '33-2026-P-001'));
    expect(vm().caixaApontada).toBe('33-2026-P-001');
    await agir(() => vm().verFileira(F11, true));
    expect(vm().caixaApontada).toBeNull();
    await agir(() => vm().verFileira(F11, true, '14-2026-F-001'));
    expect(vm().caixaApontada).toBe('14-2026-F-001');
    await voltar();
    await agir(() => vm().verFileira(F11));
    expect(vm().caixaApontada).toBeNull();
  });

  it('também a partir da resposta da busca', async () => {
    const { vm } = montar('q=27');
    await agir(() => vm().verFileira(F11, false, '27-2026-F-001'));
    expect([vm().vista, vm().caixaApontada]).toEqual(['fileira', '27-2026-F-001']);
  });
});

describe('selecionar', () => {
  it('começa, marca, desmarca e termina', async () => {
    const { vm } = naFileira();
    expect([vm().selecionando, vm().marcadas]).toEqual([false, []]);
    await agir(() => vm().comecarSelecao());
    expect([vm().selecionando, vm().marcadas.length]).toEqual([true, 0]);
    await agir(() => vm().marcarTodas());
    expect(vm().marcadas).toHaveLength(8);
    await agir(() => vm().marcar('27-2026-F-001'));
    expect([vm().marcadas.length, vm().estaMarcada('27-2026-F-001')]).toEqual([7, false]);
    await agir(() => vm().desmarcar());
    expect([vm().selecionando, vm().marcadas.length]).toEqual([true, 0]);
    await agir(() => vm().terminarSelecao());
    expect(vm().selecionando).toBe(false);
  });

  it('trocar de fileira termina, e voltar não traz as marcadas', async () => {
    const { vm } = naFileira();
    await agir(() => vm().marcar('27-2026-F-001'));
    expect(vm().selecionando).toBe(true);
    await agir(() => vm().verFileira(F21, true));
    expect(vm().selecionando).toBe(false);
    await agir(() => vm().verFileira(F11, true));
    expect([vm().selecionando, vm().marcadas]).toEqual([false, []]);
  });
});

describe('a câmera', () => {
  beforeEach(() => { prepararTeste({ largura: 375, camera: true }); });

  it('fica por baixo: abrir e fechar as janelas não fecha a câmera', async () => {
    const { vm } = montar();
    await agir(() => vm().abrirLeitor());
    expect([vm().cameraAberta, vm().janela]).toEqual([true, null]);
    await agir(() => vm().abrirPeloQr(af.linkDaCaixa('https://exemplo.test', '27-2026-F-001')));
    await agir(() => vm().abrirMover(['27-2026-F-001']));
    expect([vm().cameraAberta, vm().hoje.aberta?.id, vm().janela?.tipo]).toEqual([true, '27-2026-F-001', 'mover']);
    await agir(() => vm().fecharJanela());
    expect([vm().cameraAberta, vm().hoje.aberta?.id, vm().janela]).toEqual([true, '27-2026-F-001', null]);
    await agir(() => vm().hoje.fechar());
    expect([vm().cameraAberta, vm().hoje.aberta]).toEqual([true, null]);
    await agir(() => vm().fecharLeitor());
    expect(vm().cameraAberta).toBe(false);
  });

  it('o QR de uma fileira fecha a câmera e abre a fileira', async () => {
    const { vm } = montar();
    await agir(() => vm().abrirLeitor());
    let abriu = false;
    await agir(() => { abriu = vm().abrirPeloQr(af.linkDoLugar('https://exemplo.test', F21)); });
    expect([abriu, vm().cameraAberta, vm().lugar]).toEqual([true, false, F21]);
  });
});

describe('o envelope no histórico', () => {
  const UM = '27-F-2026-10', DOIS = '14-F-2026-10', TRES = '33-F-2026-10';

  it('o próximo da fila entra no lugar do anterior: um voltar sai', async () => {
    const { vm, endereco, voltar } = montar('', 'retirados');
    const pagina = endereco();
    await agir(() => vm().abrirEnvelope(UM));
    await agir(() => vm().abrirEnvelope(DOIS));
    expect(endereco()).toBe(pagina + '?envelope-lido=' + DOIS);
    await voltar();
    expect(endereco()).toBe(pagina);
  });

  it('por cima da caixa aberta, também', async () => {
    const { vm, endereco, voltar } = montar();
    await agir(() => vm().abrirCaixa('27-2026-F-001'));
    await agir(() => vm().abrirEnvelope(UM));
    expect(endereco()).toBe(CAIXAS + '?envelope-lido=' + UM);
    await voltar();
    expect(endereco()).toBe(CAIXAS);
  });

  it('pela câmera, só o primeiro de cada vez que ela abre empilha', async () => {
    prepararTeste({ largura: 375, camera: true });
    const { vm, endereco, voltar } = montar();
    await agir(() => vm().verFileira(F11));
    await agir(() => vm().abrirLeitor());
    for (const codigo of [UM, DOIS, TRES]) {
      await agir(() => vm().abrirEnvelope(codigo));
      expect(endereco()).toContain('envelope-lido=' + codigo);
      await agir(() => vm().hoje.fecharLido());
    }
    await agir(() => vm().fecharLeitor());
    // a fileira, a entrada dos envelopes e a sala: dois passos, e não quatro
    await voltar();
    expect(vm().vista).toBe('fileira');
    await voltar();
    expect(vm().vista).toBe('prateleiras');
  });
});

describe('mover e desfazer', () => {
  const mover = async (vm: ReturnType<typeof montar>['vm'], ids: string[]) => {
    const movidas = ids.map(id => ({ id, localAntigo: caixaGravada(id).local }));
    await agir(() => vm().lote.mover(ids, F51));
    await agir(() => vm().registrarMovimento(movidas, F51));
  };

  it('cada uma volta para o lugar de antes; a que não tinha lugar fica', async () => {
    const { vm } = montar('ver=lista');
    await mover(vm, ['27-2026-F-001', '33-2026-P-001', '901-2025-P-001']);
    expect(vm().movimento).toEqual({ frase: '3 caixas foram para Prateleira 5 · Fileira 1.', lugar: F51, podeDesfazer: true });
    await agir(() => vm().desfazerMovimento());
    expect(['27-2026-F-001', '33-2026-P-001', '901-2025-P-001'].map(id => caixaGravada(id).local)).toEqual([P1F1, 'Prateleira 2 · Fileira 1', 'Prateleira 5 · Fileira 1']);
    expect(estado.toast.mock.calls).toEqual([['2 voltaram; 1 não tinha lugar antes. ' + af.AVISO_DAS_ETIQUETAS_AO_DESFAZER]]);
    expect(vm().movimento).toBeNull();
  });

  it('a que não grava continua na linha, com o motivo no aviso', async () => {
    const deVerdade = estado.repo;
    let semRede = false;
    estado.repo = { ...deVerdade, mudar: (id, f) => (semRede && id === '33-2026-P-001' ? Promise.resolve('Sem internet.') : deVerdade.mudar(id, f)) };
    const { vm } = montar('ver=lista');
    await mover(vm, ['27-2026-F-001', '33-2026-P-001']);
    semRede = true;
    await agir(() => vm().desfazerMovimento());
    expect(estado.toast.mock.calls[0][0]).toContain('1 não voltou: Sem internet.');
    expect(vm().movimento?.frase).toBe('1 caixa foi para Prateleira 5 · Fileira 1.');
    await agir(() => vm().desfazerMovimento());
    expect(estado.toast.mock.calls[1]).toEqual(['Sem internet.']);
    semRede = false;
    await agir(() => vm().desfazerMovimento());
    expect([caixaGravada('33-2026-P-001').local, vm().movimento]).toEqual(['Prateleira 2 · Fileira 1', null]);
  });

  it('nenhuma tinha lugar: sem Desfazer; some ao fechar e ao mudar de vista', async () => {
    const { vm } = montar('ver=soltas');
    await mover(vm, ['901-2025-P-001']);
    expect(vm().movimento?.podeDesfazer).toBe(false);
    await agir(() => vm().fecharMovimento());
    expect(vm().movimento).toBeNull();
    await agir(() => vm().registrarMovimento([{ id: '27-2026-F-001', localAntigo: P1F1 }], F51));
    await agir(() => vm().verLista());
    expect(vm().movimento).toBeNull();
  });
});

describe('imprimir as etiquetas', () => {
  /** N caixas de mentira, na ordem contrária à das prateleiras */
  const varias = (n: number) => Array.from({ length: n }, (_, i) => af.montarCaixa({
    codigo: 100 + i, nome: 'EMPRESA INVENTADA ' + i + ' LTDA', tipo: 'PJ-F', departamento: 'Fiscal', ano: 2026, numero: 1, arquivadaEm: '2026-11-10', local: 'Prateleira ' + (n - i) + ' · Fileira 1', observacoes: '',
  }, 'Savio', '2026-11-10T15:00:00.000Z'));

  it('até 10 folhas sai direto, na ordem do lugar', async () => {
    prepararTeste({ caixas: varias(20) });
    const { vm } = montar('ver=lista');
    await agir(() => vm().marcarTodas());
    await agir(() => vm().imprimirEtiquetas());
    await waitFor(() => expect(estado.impresso).toHaveBeenCalledTimes(1));
    expect(vm().janela).toBeNull();
    const html = estado.impresso.mock.calls[0][0];
    expect(html.indexOf('EMPRESA INVENTADA 19 LTDA')).toBeGreaterThan(-1);
    expect(html.indexOf('EMPRESA INVENTADA 19 LTDA')).toBeLessThan(html.indexOf('EMPRESA INVENTADA 0 LTDA'));
    // o botão volta um segundo depois
    expect(vm().imprimindo).toBe(true);
    await waitFor(() => expect(vm().imprimindo).toBe(false), { timeout: 3000 });
  });

  it('acima de 10 folhas, pergunta', async () => {
    prepararTeste({ caixas: varias(21) });
    const { vm } = montar('ver=lista');
    await agir(() => vm().marcarTodas());
    await agir(() => vm().imprimirEtiquetas());
    const { janela } = vm();
    expect([janela?.tipo, janela?.tipo === 'etiquetas' && janela.caixas.length]).toEqual(['etiquetas', 21]);
    expect(estado.impresso).not.toHaveBeenCalled();
  });

  it('sem nenhuma marcada, nada', async () => {
    const { vm } = naFileira();
    await agir(() => vm().imprimirEtiquetas());
    expect([vm().janela, vm().imprimindo]).toEqual([null, false]);
  });
});

describe('a conferência', () => {
  const comecar = async (comMarca = true) => {
    const tela = naFileira();
    await agir(() => tela.vm().comecarConferencia());
    if (comMarca) await agir(() => tela.vm().conferencia!.marcar('27-2026-F-001'));
    return tela;
  };

  it('só começa numa fileira aberta', async () => {
    const { vm } = montar();
    await agir(() => vm().comecarConferencia());
    await agir(() => vm().verFileira(F11));
    expect(vm().conferencia).toBeNull();
  });

  it('sem marcas ou já terminada, sai sem perguntar', async () => {
    const semMarcas = await comecar(false);
    expect(semMarcas.vm().conferencia?.lugar).toEqual(F11);
    await agir(() => semMarcas.vm().verPrateleiras());
    expect([semMarcas.vm().conferencia, semMarcas.vm().vista]).toEqual([null, 'prateleiras']);
    semMarcas.unmount();
    const { vm } = await comecar();
    await agir(() => vm().conferencia!.terminar());
    await agir(() => vm().verLista());
    expect(vm().vista).toBe('lista');
    expect(estado.modal).not.toHaveBeenCalled();
  });

  it.each([
    ['outra fileira', 'fileira', (vm: ReturnType<typeof montar>['vm']) => vm().verFileira(F21)],
    ['as prateleiras', 'prateleiras', (vm: ReturnType<typeof montar>['vm']) => vm().verPrateleiras()],
    ['a lista', 'lista', (vm: ReturnType<typeof montar>['vm']) => vm().verLista()],
    ['as sem prateleira', 'soltas', (vm: ReturnType<typeof montar>['vm']) => vm().verSoltas()],
    ['a busca', 'busca', (vm: ReturnType<typeof montar>['vm']) => vm().mudarBusca('27')],
  ])('com marcas, ir para %s pergunta', async (_, vista, ir) => {
    const { vm } = await comecar();
    estado.modal.mockResolvedValueOnce(false);
    await agir(() => ir(vm));
    expect(estado.modal.mock.calls[0][0]).toMatchObject({ titulo: 'Sair da conferência?', texto: 'O que foi conferido não fica guardado.' });
    expect([vm().conferencia?.temMarcas, vm().lugar, vm().textoDaBusca]).toEqual([true, F11, '']);
    await agir(() => ir(vm));
    expect([vm().conferencia, vm().vista]).toEqual([null, vista]);
  });

  it('a mesma fileira não é saída; o voltar do navegador só descarta', async () => {
    const { vm, voltar } = montar();
    await agir(() => vm().verFileira(F11));
    await agir(() => vm().comecarConferencia());
    await agir(() => vm().conferencia!.marcar('27-2026-F-001'));
    await agir(() => vm().verFileira(F11, false, '27-2026-F-001'));
    expect([vm().conferencia?.temMarcas, vm().caixaApontada]).toEqual([true, '27-2026-F-001']);
    await voltar();
    expect([vm().vista, vm().conferencia]).toEqual(['prateleiras', null]);
    expect(estado.modal).not.toHaveBeenCalled();
  });
});

it('guardar pela resposta da busca diz em que caixa ficou', async () => {
  const { vm } = montar();
  await agir(() => vm().mudarBusca('27 10/2026'));
  const { ref, guardarEm } = vm().gruposDaResposta[0].linhas[0];
  await agir(() => vm().guardarNaCaixa(ref!, guardarEm[0]));
  expect(estado.toast.mock.calls).toEqual([['Envelope 10/2026 guardado na caixa 001.']]);
});

it('a entrega leva a data, e o filtro de texto vale na página dela', async () => {
  prepararTeste({ admin: true });
  const { vm } = montar('', 'devolucao');
  await agir(() => vm().mudarTextoDaPagina('delta'));
  expect(vm().devolucao?.mostrados).toBe(2);
  await agir(() => vm().mudarTextoDaPagina('14'));
  expect(vm().devolucao?.mostrados).toBe(0);
  await agir(() => vm().lote.entregar(['41-2022-F-001'], 'Sr. Exemplo', '2026-11-16'));
  expect(caixaGravada('41-2022-F-001')).toMatchObject({ devolvidaEm: '2026-11-16', devolvidaPara: 'Sr. Exemplo' });
});

