// De ponta a ponta nos exemplos (29/12/2026: "toda integracao da area do cliente que fizemso hj com o nads"): o que o cliente
// faz no exemplo da Área do Cliente chega ao exemplo da equipe, e o que a equipe faz volta. A ponte faz o papel dos robôs.
import { areaCliente as ac, empresas as em } from '@nads/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ponteDaAreaDeExemplo } from '../../../comum/ponteDaAreaDeExemplo';
import type { EstadoDaArea } from '../../cliente/dados/areaCliente';
import { criarRepoAreaClienteMemoria, TOKEN_DE_EXEMPLO } from '../../cliente/dados/areaCliente.memoria';
import { pedidoFeito } from '../../cliente/dados/pedidosFeitos';
import { textoDasFerias } from '../../cliente/dados/regras';
import { criarAreaClienteMemoria } from './areaCliente';
import { chegadaDaSolicitacao, filaDaSolicitacao, filaDoHoje } from './hojeDaArea';

const AGORA = new Date('2026-12-29T15:00:00Z');
const arquivo = (nome: string) => new File(['x'], nome);
const FERIAS = textoDasFerias({ empregado: 'Fulana de Exemplo', inicio: '01/02/2027', dias: '30 dias', adiantar13: false, observacoes: '' });

function doisLados() {
  const cliente = criarRepoAreaClienteMemoria(() => AGORA);
  const equipe = criarAreaClienteMemoria(() => 'Savio');
  let tela: EstadoDaArea | null = null;
  const parar = cliente.assinar(TOKEN_DE_EXEMPLO, e => { tela = e; });
  return { cliente, equipe, tela: () => tela!, parar };
}

describe('a ponte dos exemplos da Área do Cliente', () => {
  beforeEach(() => ponteDaAreaDeExemplo.paraTeste(true));
  afterEach(() => ponteDaAreaDeExemplo.paraTeste(null));

  it('o pedido de férias chega à equipe, o DP abre e marca o passo, e o cliente acompanha', async () => {
    const { cliente, equipe, tela, parar } = doisLados();
    const id = await cliente.abrirChamado(TOKEN_DE_EXEMPLO, { tipo: 'ferias', texto: FERIAS });
    const naEquipe = () => equipe.chamados().lista.find(c => c.id === id)!;
    expect(naEquipe()).toMatchObject({ codigos: [9999], tipo: 'ferias', situacao: 'aberto', titulo: 'Férias: Fulana de Exemplo a partir de 01/02/2027' });
    expect(chegadaDaSolicitacao(naEquipe(), filaDaSolicitacao(naEquipe())!)).toEqual({
      titulo: 'Férias: Fulana de Exemplo a partir de 01/02/2027', oQue: 'Férias · 30 dias', fazer: 'Abrir o pedido (o cliente ainda vê Enviada)',
    });
    const noCliente = () => pedidoFeito(tela().chamados.find(c => c.id === id)!)!;
    expect(noCliente().etapa).toBe(0);
    expect(ac.etapaNoCliente(naEquipe())).toBe(0);

    await equipe.marcarPasso(id, 'Pedido recebido', true);
    expect(noCliente()).toMatchObject({ etapa: 1, nota: 'O DP está cuidando' });
    await equipe.marcarPasso(id, 'Férias calculadas', true);
    expect(noCliente()).toMatchObject({ etapa: 1, nota: 'Férias calculadas' });
    // a equipe e o cliente leem o mesmo ponto
    expect(ac.etapaNoCliente(naEquipe())).toBe(noCliente().etapa);

    await equipe.responder(id, 'Recibo pronto, está em Documentos');
    await equipe.mudarSituacao(id, 'concluido');
    expect(noCliente()).toMatchObject({ etapa: 2, respostas: [{ autor: 'Escritório', texto: 'Recibo pronto, está em Documentos' }] });
    expect(ac.etapaNoCliente(naEquipe())).toBe(2);
    parar();
  });

  it('o recálculo chega com as guias, e a resposta do cliente volta a pôr o pedido na fila da equipe', async () => {
    const { cliente, equipe, parar } = doisLados();
    const texto = 'Recalcular guias\n\nDAS, competência 11/2026, R$ 1.284,37, para pagar em 29/12/2026\nDARF PIS, competência 11/2026, R$ 412,88, para pagar em 30/12/2026';
    const id = await cliente.abrirChamado(TOKEN_DE_EXEMPLO, { tipo: 'documento', texto });
    const naEquipe = () => equipe.chamados().lista.find(c => c.id === id)!;
    expect(chegadaDaSolicitacao(naEquipe(), 'equipe')).toEqual({ titulo: 'Recalcular 2 guias vencidas', oQue: 'DAS 11/2026 para 29/12/2026, DARF PIS 11/2026 para 30/12/2026', fazer: 'Recalcular e mandar a guia nova' });
    await equipe.responder(id, 'Qual o banco?');
    expect(filaDaSolicitacao(naEquipe())).toBe('cliente');
    await cliente.responderChamado(TOKEN_DE_EXEMPLO, id, 'Sicoob');
    expect(filaDaSolicitacao(naEquipe())).toBe('equipe');
    expect(naEquipe().mensagens.map(m => m.de)).toEqual(['cliente', 'escritorio', 'cliente']);
    parar();
  });

  it('os documentos do mês chegam juntos no Hoje; aprovar e recusar voltam para o cliente; o que ele tira some da equipe', async () => {
    const { cliente, equipe, tela, parar } = doisLados();
    await cliente.enviar(TOKEN_DE_EXEMPLO, 'nota', [arquivo(ac.prefixoDaRelacao('entradas', '2026-11') + 'notas.xml'), arquivo(ac.prefixoDaRelacao('saidas', '2026-11') + '25 arquivos.zip')]);
    await cliente.enviar(TOKEN_DE_EXEMPLO, 'extrato', [arquivo(ac.prefixoDaRelacao('extrato-sicoob', '2026-11') + 'extrato.pdf')]);
    const doCliente = () => equipe.recebidos().lista.filter(r => r.codigo === 9999);
    expect(doCliente()).toHaveLength(3);
    const fila = filaDoHoje({ chamados: [], recebidos: doCliente(), agora: new Date(), legivel: true, banco: () => 'Sicoob' });
    expect(fila).toHaveLength(1);
    expect(fila[0]).toMatchObject({ fila: 'revisar', titulo: 'Documentos de 11/2026', codigo: 9999, fazer: 'Conferir 3 arquivos', relacao: { codigo: 9999, competencia: '2026-11' } });
    expect(fila[0].oQue).toContain('Extrato Sicoob');

    const [entrada, saida, extrato] = ['entradas', 'saidas', 'extrato-sicoob'].map(item => doCliente().find(r => ac.arquivoDaRelacao(r.nome)?.item === item)!);
    await equipe.aprovar(extrato.id);
    await equipe.recusar(saida.id, 'O pacote veio vazio');
    const noCliente = (id: string) => tela().envios.find(e => e.id === id)!;
    expect(noCliente(extrato.id).aprovado).toBeTruthy();
    expect(noCliente(saida.id).recusa?.motivo).toBe('O pacote veio vazio');
    // o aprovado e o recusado saem da fila; sobra a nota de entrada
    expect(filaDoHoje({ chamados: [], recebidos: doCliente(), agora: new Date(), legivel: true })[0]).toMatchObject({ fazer: 'Conferir 1 arquivo' });

    await cliente.removerEnvios?.(TOKEN_DE_EXEMPLO, [entrada.id]);
    expect(doCliente().map(r => r.id).sort()).toEqual([saida.id, extrato.id].sort());
    parar();
  });

  it('desligar no cadastro tira o checklist do cliente, ligar devolve, e o visto da equipe volta', () => {
    const { tela, parar } = doisLados();
    // o nads de exemplo ainda não disse nada: o exemplo do cliente segue com a relação que ele traz
    expect(tela().relacao).not.toBeNull();
    // o cadastro da empresa de teste com o checklist desligado: nada sai (o papel do robô), e o cliente volta para a janela de sempre
    let cadastro: em.cadastro.CadastroDaEmpresa = { ...em.cadastro.cadastroVazio('EMPRESA DE TESTE', 999999), fiscal: { segmentos: ['servico'] }, relacaoNaArea: false };
    const levar = () => ponteDaAreaDeExemplo.levarRelacao(ac.relacaoDoCadastro(cadastro, AGORA));
    levar();
    expect(tela().relacao).toBeNull();
    // ligou em Cadastro › Relação de documentos: o cliente passa a ver o checklist com os bancos do cadastro
    cadastro = em.cadastro.ligarRelacaoNaArea(cadastro, true, [{ id: 'sicoob-1', marca: 'sicoob', nome: 'Sicoob', conta: '123' }], 'Savio', AGORA);
    levar();
    const itens = () => ac.relacaoDaEmpresa(tela().relacao!, tela().relacao!.desmarcados, '2026-11').map(i => i.id);
    expect(itens()).toEqual(['entradas', 'saidas', 'nfse', 'extrato-sicoob-1', 'comprovantes-sicoob-1', 'distribuicao']);
    // a equipe desmarca um item e dá o visto em outro: os dois voltam
    cadastro = em.cadastro.marcarNaRelacao(cadastro, { id: 'saidas', rotulo: 'Notas de saída' }, false, 'Savio', AGORA);
    cadastro = em.cadastro.conferirNaRelacao(cadastro, '2026-11', { id: 'nfse', rotulo: 'NFS-e emitidas' }, true, 'Savio', AGORA);
    levar();
    expect(itens()).not.toContain('saidas');
    expect(tela().relacao!.conferidos).toEqual(['2026-11:nfse']);
    // desligou de novo
    cadastro = em.cadastro.ligarRelacaoNaArea(cadastro, false, [], 'Savio', AGORA);
    levar();
    expect(tela().relacao).toBeNull();
    parar();
  });

  it('desligada (sem o modo desenvolvedor), os dois exemplos seguem cada um no seu canto', async () => {
    ponteDaAreaDeExemplo.paraTeste(false);
    const { cliente, equipe, tela, parar } = doisLados();
    const id = await cliente.abrirChamado(TOKEN_DE_EXEMPLO, { tipo: 'ferias', texto: FERIAS });
    await cliente.enviar(TOKEN_DE_EXEMPLO, 'nota', [arquivo('notas.xml')]);
    expect(tela().chamados.some(c => c.id === id)).toBe(true);
    expect(equipe.chamados().lista.some(c => c.id === id)).toBe(false);
    expect(equipe.recebidos().lista.some(r => r.codigo === 9999)).toBe(false);
    expect(equipe.links().lista.some(l => l.codigo === 9999)).toBe(false);
    parar();
  });
});
