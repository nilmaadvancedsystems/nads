import { describe, expect, it } from 'vitest';
import { alternarFavorito, alternarGrupo, FAVORITOS, montarGaveta, moverFavorito, prefsDaGaveta, type PrefsDaGaveta } from './gaveta';

const apps = [
  { id: 'a', grupo: 'Rotinas' }, { id: 'b', grupo: 'Rotinas' }, { id: 'c', grupo: 'Rotinas', ativo: true },
  { id: 'd', grupo: 'Comunicação' }, { id: 'e', grupo: 'Comunicação' },
  { id: 'f', grupo: 'Escritório' },
];
const vazio: PrefsDaGaveta = { recolhidos: [], favoritos: [] };
const ids = (g: { apps: { id: string }[] } | null | undefined) => (g ? g.apps.map(a => a.id) : null);

describe('a gaveta ☰: grupos que recolhem e favoritos', () => {
  it('sem preferências, é a gaveta de sempre (grupos na ordem, sem Favoritos)', () => {
    const g = montarGaveta(apps, vazio);
    expect(g.favoritos).toBeNull();
    expect(g.grupos.map(x => [x.nome, ids(x)])).toEqual([['Rotinas', ['a', 'b', 'c']], ['Comunicação', ['d', 'e']], ['Escritório', ['f']]]);
  });

  it('o fixado sobe para os Favoritos, na ordem da pessoa, e sai do grupo dele', () => {
    const g = montarGaveta(apps, { recolhidos: [], favoritos: ['e', 'a'] });
    expect(g.favoritos?.nome).toBe(FAVORITOS);
    expect(ids(g.favoritos)).toEqual(['e', 'a']);
    expect(g.grupos.map(x => ids(x))).toEqual([['b', 'c'], ['d'], ['f']]);
  });

  it('o grupo que fica sem aplicativos some; o fixado que não existe (ou não é mais da pessoa) é ignorado', () => {
    const g = montarGaveta(apps, { recolhidos: [], favoritos: ['f', 'fantasma'] });
    expect(ids(g.favoritos)).toEqual(['f']);
    expect(g.grupos.map(x => x.nome)).toEqual(['Rotinas', 'Comunicação']);
  });

  it('o grupo recolhido mostra só o aplicativo aberto (a pessoa não perde onde está)', () => {
    const g = montarGaveta(apps, { recolhidos: ['Rotinas', 'Comunicação'], favoritos: [] });
    expect(g.grupos.map(x => [x.nome, x.recolhido, ids(x)])).toEqual([['Rotinas', true, ['c']], ['Comunicação', true, []], ['Escritório', false, ['f']]]);
  });

  it('os Favoritos também recolhem', () => {
    const g = montarGaveta(apps, { recolhidos: [FAVORITOS], favoritos: ['a', 'c'] });
    expect(g.favoritos?.recolhido).toBe(true);
    expect(ids(g.favoritos)).toEqual(['c']);
  });

  it('sem nome de grupo (outras telas que usam a casca), o trecho não recolhe', () => {
    const g = montarGaveta([{ id: 'x' }, { id: 'y' }], { recolhidos: [''], favoritos: [] });
    expect(g.grupos).toEqual([{ nome: '', apps: [{ id: 'x' }, { id: 'y' }], recolhido: false }]);
  });

  it('fixar põe no fim; fixar de novo tira', () => {
    let p = alternarFavorito(vazio, 'a');
    p = alternarFavorito(p, 'd');
    expect(p.favoritos).toEqual(['a', 'd']);
    expect(alternarFavorito(p, 'a').favoritos).toEqual(['d']);
  });

  it('subir e descer: troca com o vizinho e, no limite, não muda', () => {
    const p = { recolhidos: [], favoritos: ['a', 'b', 'c'] };
    expect(moverFavorito(p, 'b', -1).favoritos).toEqual(['b', 'a', 'c']);
    expect(moverFavorito(p, 'b', 1).favoritos).toEqual(['a', 'c', 'b']);
    expect(moverFavorito(p, 'a', -1)).toBe(p);
    expect(moverFavorito(p, 'c', 1)).toBe(p);
    expect(moverFavorito(p, 'zzz', 1)).toBe(p);
  });

  it('recolher e abrir o grupo', () => {
    const p = alternarGrupo(vazio, 'Rotinas');
    expect(p.recolhidos).toEqual(['Rotinas']);
    expect(alternarGrupo(p, 'Rotinas').recolhidos).toEqual([]);
    expect(alternarGrupo(vazio, '')).toBe(vazio);
  });

  it('o que está guardado é conferido: lixo vira vazio e a lista perde repetidos e o que não é texto', () => {
    expect(prefsDaGaveta('isto não é json')).toEqual(vazio);
    expect(prefsDaGaveta(null)).toEqual(vazio);
    expect(prefsDaGaveta('{"recolhidos":"x","favoritos":{"a":1}}')).toEqual(vazio);
    expect(prefsDaGaveta('{"recolhidos":["Rotinas","Rotinas",3,null],"favoritos":["a","","b",{"x":1}]}')).toEqual({ recolhidos: ['Rotinas'], favoritos: ['a', 'b'] });
  });
});
