// A janela da linha (17/12/2026): a regra que já pega não se repete, o histórico da linha não vira o da regra e o comprovante
// entra na sugestão. Só as funções puras do hook (sem montar a tela); nomes e documentos inventados.
import { describe, expect, it } from 'vitest';
import { lancatudo as lt } from '@nads/core';
import { historicoDaNovaRegra, regraQueJaPega } from './useJanelaDaLinha';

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
