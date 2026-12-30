// A janela da linha (17/12/2026): a regra que já pega não se repete, o histórico da linha não vira o da regra e o comprovante
// entra na sugestão. Só as funções puras do hook (sem montar a tela); nomes e documentos inventados.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { lancatudo as lt } from '@nads/core';
import { historicoDaNovaRegra, regraQueJaPega, useJanelaDaLinha } from './useJanelaDaLinha';

const regra = (o: Partial<lt.RegraDoLancatudo>): lt.RegraDoLancatudo => ({ id: 'r1', tipo: 'historico', expressao: 'TARIFA', sentido: 'saida', conta: '81010', banco: 'b1', comHistoricoDoExtrato: false, criadaEm: '2026-12-01', por: 'x', ...o });

describe('regraQueJaPega (R5)', () => {
  it('acha a regra do banco que casa com a linha gravada à mão', () => {
    expect(regraQueJaPega([regra({})], { historicoDoBanco: 'TARIFA PIX', valor: -5, comprovante: undefined })?.id).toBe('r1');
  });
  it('não acha quando nenhuma casa', () => {
    expect(regraQueJaPega([regra({})], { historicoDoBanco: 'PIX ENVIADO', valor: -5, comprovante: undefined })).toBeNull();
  });
  it('olha também o nome e o documento do comprovante (R8)', () => {
    const r = regra({ tipo: 'favorecido', expressao: '11222333000181' });
    const comprovante = { favorecido: 'FORNECEDOR TESTE', documento: '11222333000181' } as lt.LinhaDoRegistro['comprovante'];
    expect(regraQueJaPega([r], { historicoDoBanco: 'PIX EMITIDO OUTRA IF', valor: -9, comprovante })?.id).toBe('r1');
    expect(regraQueJaPega([r], { historicoDoBanco: 'PIX EMITIDO OUTRA IF', valor: -9, comprovante: undefined })).toBeNull();
  });
});

describe('historicoDaNovaRegra (R6)', () => {
  it('o histórico digitado só para a linha não vai para a regra', () => {
    expect(historicoDaNovaRegra(undefined, 'Pagto NF 1234 ref. novembro', 'PIX ENVIADO')).toEqual({ historico: '', comHistoricoDoExtrato: false });
  });
  it('a regra escolhida e não mexida empresta o seu texto', () => {
    const x = regra({ historico: 'Tarifas', comHistoricoDoExtrato: true });
    expect(historicoDaNovaRegra(x, lt.historicoPelaRegra(x, 'TARIFA PIX'), 'TARIFA PIX')).toEqual({ historico: 'Tarifas', comHistoricoDoExtrato: true });
  });
  it('a regra escolhida mas com o histórico mexido depois não leva o texto', () => {
    const x = regra({ historico: 'Tarifas' });
    expect(historicoDaNovaRegra(x, 'Outro texto', 'TARIFA PIX')).toEqual({ historico: '', comHistoricoDoExtrato: false });
  });
});

describe('sugestão com comprovante (R8)', () => {
  it('com o documento no textoParaAprender sai favorecido, não o texto genérico do banco', () => {
    const texto = lt.textoParaAprender('PIX EMITIDO OUTRA IF', { documento: '11.222.333/0001-81' });
    expect(lt.regraSugerida({ historico: texto, valor: -9 }).tipo).toBe('favorecido');
    expect(lt.regraSugerida({ historico: 'PIX EMITIDO OUTRA IF', valor: -9 }).tipo).toBe('historico');
  });
});

describe('a regra criada pela janela pega a própria linha (30/12/2026)', () => {
  const RAZAO = 'EMPRESA EXEMPLO ALIMENTOS LTDA';
  it.each([
    ['sem o CNPJ no Cadastro', '', 'PIX PAGO FAV.: LOJA FICTICIA Transferência Pix EMPRESA EXEMPLO ALIMENTOS L 11.222.333 0001-81 aluguel'],
    ['sem "Transferência Pix" antes do nome', '11222333000181', 'PIX PAGO FAV.: LOJA FICTICIA EMPRESA EXEMPLO ALIMENTOS L 11.222.333/0001-81 aluguel'],
  ])('Pix com a própria empresa como pagadora, %s', (_, cnpjDaEmpresa, historico) => {
    const registro = (config: lt.ConfigDoLancatudo) => lt.montarRegistro({
      dados: { extrato: [{ data: '2026-06-10', valor: -5000, historico }], razaoDoMes: [], modelos: [], razaoInvertido: false },
      banco: 'b1', contaDoBanco: '10503', config, decisoes: {}, plano: null, cnpjDaEmpresa, razaoDaEmpresa: RAZAO,
    })[0];
    const vm = { regras: [], linhas: [], linhasDoPlano: [], cnpjDaEmpresa, razaoDaEmpresa: RAZAO, nomeDoBanco: 'Banco', nomeDaConta: () => '', valor: String, dataBR: String };
    let j!: ReturnType<typeof useJanelaDaLinha>;
    function Tela() { j = useJanelaDaLinha(vm as never, registro(lt.configVazia())); return null; }
    renderToStaticMarkup(createElement(Tela));
    expect(j.expressao).not.toContain('EMPRESA EXEMPLO');
    const config = lt.criarRegra(lt.configVazia(), { tipo: j.tipoDaRegra, expressao: j.expressao, sentido: 'saida', conta: '80005', comHistoricoDoExtrato: false }, new Date('2026-06-11'), 'x');
    expect(registro({ ...config, regras: config.regras.map(r => ({ ...r, banco: 'b1' })) })).toMatchObject({ conta: '80005', situacao: 'conciliada' });
  });
});
