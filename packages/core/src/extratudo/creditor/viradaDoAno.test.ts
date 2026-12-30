// As pastas da empresa nos dois anos do Drive, juntas numa árvore (30/12/2026). Dados inventados.
import { describe, expect, it } from 'vitest';
import { acharExtratoNoDrive } from '../extrator';
import { anosParaProcurar, juntarPastas, type ItemDrive } from '.';

const arvore = (raiz: string, caminhos: string[]) => {
  const itens = new Map<string, ItemDrive>();
  for (const c of caminhos) {
    let p = raiz;
    const partes = c.split('/');
    partes.forEach((n, k) => {
      const i = p + '/' + n;
      if (!itens.has(i)) itens.set(i, { i, n, p, t: k === partes.length - 1 ? 'f' : 'd' });
      p = i;
    });
  }
  return { raiz, nome: '9001 - TESTE', itens: [...itens.values()] };
};
const banco = { nome: 'SICOOB', marca: 'sicoob' };
const NOV = 'CONTÁBIL/EXTRATOS/2026/11/BANCÁRIOS/SICOOB/11-2026.pdf', DEZ = 'CONTÁBIL/EXTRATOS/2026/12/BANCÁRIOS/SICOOB/12-2026.pdf', JAN = 'CONTÁBIL/EXTRATOS/2027/01/BANCÁRIOS/SICOOB/01-2027.pdf';

describe('os anos em que procurar', () => {
  const hoje = new Date(2027, 0, 5);
  it('dezembro pode estar na pasta de janeiro; o meio do ano é só dele', () => {
    expect(anosParaProcurar(['2026-12'], hoje)).toEqual(['2027', '2026']);
    expect(anosParaProcurar(['2027-01'], hoje)).toEqual(['2027', '2026']);
    expect(anosParaProcurar(['2026-06'], hoje)).toEqual(['2026']);
    expect(anosParaProcurar(undefined, hoje)).toEqual(['2027', '2026']);
  });
  it('em 31/12 não procura o ano que não começou, nem os que o robô não acompanha', () => {
    expect(anosParaProcurar(['2026-12'], new Date(2026, 11, 31))).toEqual(['2026']);
    expect(anosParaProcurar(['2024-06'], hoje)).toEqual([]);
  });
});

describe('as pastas juntas', () => {
  const p26 = arvore('r26', [NOV]), p27 = arvore('r27', [DEZ, JAN]);
  it('acha cada mês, esteja ele na pasta de que ano estiver, nas duas ordens', () => {
    for (const ordem of [[p26, p27], [p27, p26]]) {
      const j = juntarPastas(ordem)!;
      expect(j.raiz).toBe(ordem[0].raiz);
      const achados = ['2026-11', '2026-12', '2027-01', '2026-10'].map(m => acharExtratoNoDrive(j.itens, j.raiz, m, banco).arquivo?.id);
      expect(achados).toEqual(['r26/' + NOV, 'r27/' + DEZ, 'r27/' + JAN, undefined]);
      expect(j.itens.filter(i => i.t === 'd' && i.n === 'EXTRATOS')).toHaveLength(1);
    }
  });
  it('uma pasta só fica como veio; nenhuma, null; e a original não muda', () => {
    const n = p26.itens.length;
    juntarPastas([p26, p27]);
    expect(p26.itens).toHaveLength(n);
    expect(juntarPastas([p26])).toBe(p26);
    expect(juntarPastas([])).toBeNull();
  });
});
