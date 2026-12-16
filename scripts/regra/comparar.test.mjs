import { describe, expect, it } from 'vitest';
import { acharBase, fraseDoTamanho, listarLinhas, motivoDaFalha, novoControle, separarDiferencas, sha256, situacao } from './comparar.mjs';

const BASE = "rules_version = '2';\nmatch /a/{id} { allow read: if true; }\n";
const DE_OUTRA_SESSAO = BASE + 'match /nadsPresenca/{uid} { allow read: if true; }\n';
const MINHA = BASE + 'match /fatorR/{id} { allow read: if true; }\n';
const controleDe = (conteudo, ruleset = 'projects/p/rulesets/base') => ({ ruleset, sha256: sha256(conteudo) });

describe('o tamanho da regra compilada', () => {
  it('diz a folga e avisa perto do limite', () => {
    expect(fraseDoTamanho(230_000)).toBe('a compilada no ar tem 230.000 de 256.000 bytes (folga de 26.000).');
    expect(fraseDoTamanho(255_538)).toContain('ATENÇÃO');
  });
  it('acha o motivo de verdade, que o 409 esconde, e não passa o resto da saída', () => {
    const saida = 'Bearer segredo\nPATCH {"error":{"code":400,"message":"Total size of compiled executables must be smaller","status":"X"}}\nPOST {"error":{"code":409,"message":"Release x already exists.","status":"Y"}}';
    expect(motivoDaFalha(saida)).toBe('Total size of compiled executables must be smaller');
    expect(motivoDaFalha('POST {"error":{"code":409,"message":"Release x already exists."}}')).toBe('Release x already exists.');
    expect(motivoDaFalha('nada')).toBe('');
  });
});

describe('situacao', () => {
  it('pode publicar quando o ar é o que o repositório conhece e a regra mudou', () => {
    expect(situacao({ noAr: { ruleset: 'r1', conteudo: BASE }, local: MINHA, controle: controleDe(BASE) })).toEqual({ tipo: 'pode-publicar' });
  });

  it('recusa a cópia velha: o ar tem uma publicação de outra sessão que o repositório não conhece', () => {
    const s = situacao({ noAr: { ruleset: 'r2', conteudo: DE_OUTRA_SESSAO }, local: MINHA, controle: controleDe(BASE) });
    expect(s.tipo).toBe('ar-desconhecido');
  });

  it('recusa também quando a outra sessão só TIROU linhas (o ar mudou, mesmo sem linha nova)', () => {
    const s = situacao({ noAr: { ruleset: 'r2', conteudo: "rules_version = '2';\n" }, local: MINHA, controle: controleDe(BASE) });
    expect(s.tipo).toBe('ar-desconhecido');
  });

  it('nada a publicar quando é igual; avisa se o controle está velho', () => {
    expect(situacao({ noAr: { ruleset: 'r1', conteudo: BASE }, local: BASE, controle: controleDe(BASE) })).toEqual({ tipo: 'igual', controleDesatualizado: false });
    expect(situacao({ noAr: { ruleset: 'r2', conteudo: MINHA }, local: MINHA, controle: controleDe(BASE) })).toEqual({ tipo: 'igual', controleDesatualizado: true });
    expect(situacao({ noAr: { ruleset: 'r2', conteudo: MINHA }, local: MINHA, controle: null })).toEqual({ tipo: 'igual', controleDesatualizado: true });
  });

  it('sem a regra ou sem o controle no repositório, pede para trazer', () => {
    expect(situacao({ noAr: { ruleset: 'r1', conteudo: BASE }, local: null, controle: null }).tipo).toBe('sem-local');
    expect(situacao({ noAr: { ruleset: 'r1', conteudo: BASE }, local: MINHA, controle: null }).tipo).toBe('sem-controle');
  });

  it('compara o texto exato: fim de linha diferente é diferença', () => {
    const s = situacao({ noAr: { ruleset: 'r1', conteudo: BASE }, local: BASE.replace(/\n/g, '\r\n'), controle: controleDe(BASE) });
    expect(s.tipo).toBe('pode-publicar');
  });
});

describe('separarDiferencas', () => {
  const diff = [
    'diff --git repositorio/a.rules no-ar/b.rules',
    '--- repositorio/a.rules',
    '+++ no-ar/b.rules',
    '@@ -1,3 +1,3 @@',
    " rules_version = '2';",
    '-match /fatorR/{id} {}',
    '+match /nadsPresenca/{uid} {}',
    ' fim',
    '@@ -10,2 +10,3 @@ service',
    ' x',
    '+  match /mensagens/{m} {}',
    ' y',
    '\\ No newline at end of file',
  ].join('\n');

  it('separa o que só o ar tem do que só o repositório tem, com o número da linha', () => {
    expect(separarDiferencas(diff)).toEqual({
      soNoAr: [{ linha: 2, texto: 'match /nadsPresenca/{uid} {}' }, { linha: 11, texto: '  match /mensagens/{m} {}' }],
      soNoRepositorio: [{ linha: 2, texto: 'match /fatorR/{id} {}' }],
    });
  });

  it('não confunde o cabeçalho (--- e +++) com linhas', () => {
    const { soNoAr, soNoRepositorio } = separarDiferencas(diff);
    expect([...soNoAr, ...soNoRepositorio].some(l => l.texto.includes('.rules'))).toBe(false);
  });

  it('sem diferença, nada', () => {
    expect(separarDiferencas('')).toEqual({ soNoAr: [], soNoRepositorio: [] });
  });
});

describe('acharBase e o controle', () => {
  it('acha, entre as versões do git, a que o controle conhece', () => {
    expect(acharBase([MINHA, null, BASE, DE_OUTRA_SESSAO], sha256(BASE))).toBe(BASE);
    expect(acharBase([MINHA], sha256(BASE))).toBeNull();
  });

  it('o controle guarda o ruleset e o sha256 do texto', () => {
    const c = novoControle({ projeto: 'p', ruleset: 'projects/p/rulesets/x', conteudo: BASE, criadoEm: 't0', como: 'trazido do ar', agora: 't1' });
    expect(c).toEqual({ projeto: 'p', ruleset: 'projects/p/rulesets/x', sha256: sha256(BASE), criadoEm: 't0', como: 'trazido do ar', registradoEm: 't1' });
  });

  it('lista as linhas cortando as compridas', () => {
    const linhas = Array.from({ length: 5 }, (_, i) => ({ linha: i + 1, texto: 'l' + i }));
    expect(listarLinhas(linhas, 2)).toEqual(['      1 | l0', '      2 | l1', '  … e mais 3 linha(s)']);
  });
});
