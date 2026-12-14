import { describe, expect, it } from 'vitest';
import { alternarOculta, aplicarFixo, descreverFiltro, escreverFiltro, FILTRO_VAZIO, igualAoFixo, lerFiltro, podeFiltrar } from './filtroSalvo';

describe('filtro salvo de Minhas empresas do Contábil', () => {
  it('só o sênior, o diretor e o dono, no Contábil', () => {
    expect(podeFiltrar('contabil', 'senior')).toBe(true);
    expect(podeFiltrar('contabil', 'diretor')).toBe(true);
    expect(podeFiltrar('contabil', 'dono')).toBe(true);
    expect(podeFiltrar('contabil', 'pleno')).toBe(false);
    expect(podeFiltrar('contabil', 'junior')).toBe(false);
    expect(podeFiltrar('fiscal', 'dono')).toBe(false);
  });

  it('lê o que guardou e ignora lixo', () => {
    const f = { ocultas: ['1EMPRESA A', '2EMPRESA B'], fixo: { situacao: 'parada', apenas: 'minhas' } };
    expect(lerFiltro(escreverFiltro(f))).toEqual(f);
    expect(lerFiltro('')).toEqual(FILTRO_VAZIO);
    expect(lerFiltro('{quebrado')).toEqual(FILTRO_VAZIO);
    expect(lerFiltro(JSON.stringify({ ocultas: ['x', 3, 'x', ''], fixo: { situacao: 5, outro: 'a', ordem: 'nome' } }))).toEqual({ ocultas: ['x'], fixo: { ordem: 'nome' } });
  });

  it('oculta e mostra de novo', () => {
    const um = alternarOculta(FILTRO_VAZIO, 'k');
    expect(um.ocultas).toEqual(['k']);
    expect(alternarOculta(um, 'k').ocultas).toEqual([]);
  });

  it('o filtro fixo entra só quando a URL vem sem filtro', () => {
    const f = { ocultas: [], fixo: { situacao: 'parada', sistema: 'sci' } };
    const novo = aplicarFixo(f, new URLSearchParams('competencia=2026-11'));
    expect(novo?.toString()).toBe('competencia=2026-11&situacao=parada&sistema=sci');
    expect(aplicarFixo(f, new URLSearchParams('situacao=concluida'))).toBeNull();
    expect(aplicarFixo(FILTRO_VAZIO, new URLSearchParams())).toBeNull();
    expect(igualAoFixo(f, novo as URLSearchParams)).toBe(true);
    expect(igualAoFixo(f, new URLSearchParams('situacao=parada'))).toBe(false);
  });

  it('descreve o filtro', () => {
    expect(descreverFiltro({ sistema: 'sci', situacao: 'parada', apenas: 'minhas', ordem: 'nome', dir: 'desc' }, () => 'Paradas', () => 'Empresa'))
      .toBe('SCI · Paradas · apenas as minhas · ordem: Empresa ↓');
    expect(descreverFiltro({}, s => s, c => c)).toBe('sem filtro');
    // os responsáveis vão pelo uid; o nome vem de quem descreve
    expect(descreverFiltro({ resp: 'uid-clara,sem' }, s => s, c => c, u => (u === 'sem' ? 'sem responsável' : 'Clara'))).toBe('Clara, sem responsável');
  });
});
