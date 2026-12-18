// 18/12/2026: os textos do comprovante de outro mês ou banco (bancos e valores inventados)
import { describe, expect, it } from 'vitest';
import { dicaDoOutroLugar, nomeDoMes, perguntaParaLevar, rotuloDoLugar, textoDoLevado } from './outroLugarDaTela';

const aqui = { competencia: '2026-03', banco: 'alfa' };

describe('rotuloDoLugar', () => {
  it('só o banco no mesmo mês, só o mês no mesmo banco, senão os dois', () => {
    expect(rotuloDoLugar({ competencia: '2026-03', banco: 'beta' }, aqui, 'Banco Beta')).toBe('Banco Beta');
    expect(rotuloDoLugar({ competencia: '2026-04', banco: 'alfa' }, aqui, 'Banco Alfa')).toBe('abril');
    expect(rotuloDoLugar({ competencia: '2026-02', banco: 'beta' }, aqui, 'Banco Beta')).toBe('fevereiro · Banco Beta');
    expect(nomeDoMes('2025-12', '2026-03')).toBe('dezembro de 2025');
  });
});

describe('perguntaParaLevar e textoDoLevado', () => {
  it('a pergunta lista os destinos e diz que o arquivo fica no Drive', () => {
    const p = perguntaParaLevar([{ rotulo: 'abril', quantos: 2 }, { rotulo: 'Banco Beta', quantos: 1 }], 1);
    expect(p.titulo).toBe('Levar 3 comprovantes?');
    expect(p.texto).toContain('2 para abril, 1 para Banco Beta');
    expect(p.texto).toContain('continuam onde estão no Drive');
    expect(p.texto).toContain('a ligação se perde');
    expect(perguntaParaLevar([{ rotulo: 'abril', quantos: 1 }]).titulo).toBe('Levar o comprovante?');
  });
  it('o resumo diz o que foi, o que já estava, o que chegou sem linha e o exportado', () => {
    expect(textoDoLevado({ grupos: [{ rotulo: 'abril', quantos: 3 }], jaEstavam: 1, semLinhaLa: 1, exportados: ['abril'] }))
      .toBe('3 comprovantes levados · 3 para abril · 1 já estava lá · 1 chegou sem linha (a linha de lá já tinha comprovante) · abril já foi exportado');
  });
});

describe('dicaDoOutroLugar', () => {
  const r = () => 'abril';
  it('a linha, os vários e só a data', () => {
    expect(dicaDoOutroLugar({ por: 'linha', destino: { competencia: '2026-04', banco: 'alfa' }, linha: { data: '2026-04-02', historico: 'PIX', valor: -1 } }, r, '2026-03')).toBe('para abril (02/04)');
    expect(dicaDoOutroLugar({ por: 'varios', destinos: [] }, r, '2026-03')).toBe('casa em 0 lugares');
    expect(dicaDoOutroLugar({ por: 'data', competencia: '2026-01', semExtrato: true }, r, '2026-03')).toBe('é de janeiro: o extrato de lá ainda não chegou');
  });
});
