// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { alternarGrupo, comNome, fixarAba, guardarAbas, moverAba, moverGrupo, lerAbas, MAX_ABAS, MAX_MONTADAS, navegou, semAAba, SEM_ABAS, telaDoEndereco, vizinha, type EstadoDasAbas, type Navegacao } from './abas';

let n = 0;
const ir = (e: EstadoDasAbas, url: string, mais: Partial<Navegacao> = {}) => navegou(e, { local: 'k' + ++n, url: '/tarefas' + url, acao: 'PUSH', pelasAbas: false, ...mais });
const menu = (e: EstadoDasAbas, url: string) => ir(e, url, { pelasAbas: true });
const trocar = (e: EstadoDasAbas, url: string) => ir(e, url, { acao: 'REPLACE' });
const telas = (e: EstadoDasAbas) => e.abas.map(a => (a.id === e.ativa ? '*' : '') + a.tela);
const LISTA = '/minhas-empresas/empresas';

describe('as abas do nads (08/12/2026)', () => {
  beforeEach(() => { n = 0; sessionStorage.clear(); });

  it('a tela do endereço: o app, a Tarefa e a página da empresa, por setor', () => {
    expect(telaDoEndereco('/tarefas/drive/pastas?c=1')).toBe('drive');
    expect(telaDoEndereco('/tarefas/executar/49/2026-01..2026-10')).toBe('executar/49/');
    expect(telaDoEndereco('/tarefas/executar/49/2026-01?dep=fiscal')).toBe('executar/49/fiscal');
    expect(telaDoEndereco('/tarefas/minhas-empresas/empresa/49/drive')).toBe('empresa/49/');
    expect(telaDoEndereco('/tarefas')).toBe('');
  });

  it('o menu abre em aba nova; o clique dentro da tela continua na mesma', () => {
    let e = ir(SEM_ABAS, LISTA);
    e = ir(e, '/executar/49/2026-10');
    expect(telas(e)).toEqual(['*executar/49/']);
    e = menu(e, '/drive/pastas');
    expect(telas(e)).toEqual(['executar/49/', '*drive']);
    e = menu(e, LISTA);
    // a lista entra no grupo das empresas (09/12/2026)
    expect(telas(e)).toEqual(['executar/49/', '*minhas-empresas', 'drive']);
  });

  it('a tela que já tem aba volta para ela, com o endereço novo; as páginas do app ficam na aba dele', () => {
    let e = menu(menu(SEM_ABAS, '/fiscal/reinf'), '/drive/pastas');
    e = ir(e, '/drive/pastas?c=9');
    e = menu(e, '/fiscal/sieg');
    expect(telas(e)).toEqual(['*fiscal', 'drive']);
    expect(e.abas.map(a => a.url)).toEqual(['/tarefas/fiscal/sieg', '/tarefas/drive/pastas?c=9']);
  });

  it('a mesma empresa nunca fica em duas abas; abrir ela pela lista mantém a lista', () => {
    let e = menu(ir(SEM_ABAS, '/executar/49/2026-10'), LISTA);
    e = ir(e, '/executar/49/2026-10');
    expect(telas(e)).toEqual(['*executar/49/', 'minhas-empresas']);
  });

  it('sair da empresa para a lista já aberta fecha a aba da empresa; pela faixa das abas, não', () => {
    const e = menu(ir(menu(SEM_ABAS, LISTA), LISTA), '/drive/pastas');
    const com49 = ir(e, '/executar/49/2026-10');
    expect(telas(com49)).toEqual(['minhas-empresas', '*executar/49/']);
    expect(telas(ir(com49, LISTA))).toEqual(['*minhas-empresas']);
    expect(telas(menu(com49, LISTA))).toEqual(['*minhas-empresas', 'executar/49/']);
  });

  it('o redirecionamento não deixa aba perdida', () => {
    const e = menu(menu(SEM_ABAS, '/inicio'), '/relatorios/cartas');
    expect(telas(trocar(e, '/fiscal/cartas'))).toEqual(['inicio', '*fiscal']);
    expect(telas(trocar(e, '/inicio'))).toEqual(['*inicio']);
  });

  it('o voltar do navegador passa pelas abas, e reabre a que foi fechada', () => {
    let e = menu(ir(ir(SEM_ABAS, LISTA), '/executar/49/2026-10'), '/drive/pastas');
    e = ir(e, '/executar/49/2026-10', { local: 'k2', acao: 'POP' });
    expect(telas(e)).toEqual(['*executar/49/', 'drive']);
    e = ir(e, LISTA, { local: 'k1', acao: 'POP' });
    expect(telas(e)).toEqual(['*minhas-empresas', 'drive']);
    e = semAAba(e, 2);
    expect(telas(e)).toEqual(['*minhas-empresas']);
    expect(telas(ir(e, '/drive/pastas', { local: 'k3', acao: 'POP' }))).toEqual(['minhas-empresas', '*drive']);
  });

  it('fechar a da tela vai para a da direita; sem ela, a da esquerda', () => {
    const e = menu(menu(menu(SEM_ABAS, '/inicio'), '/drive/pastas'), '/fiscal/reinf');
    expect(vizinha(e.abas, 2)?.tela).toBe('fiscal');
    expect(vizinha(e.abas, 3)?.tela).toBe('drive');
    expect(telas(trocar(e, '/drive/pastas'))).toEqual(['inicio', '*drive']);
    expect(semAAba(e, 3)).toBe(e);
  });

  it('muitas abas: a mais antiga sai; só as últimas usadas ficam montadas; as Senhas nunca ficam escondidas', () => {
    let e = SEM_ABAS;
    for (let i = 0; i < MAX_ABAS + 2; i++) e = menu(e, '/app' + i + '/x');
    expect(e.abas).toHaveLength(MAX_ABAS);
    expect(e.abas[0].tela).toBe('app2');
    expect(e.abas.filter(a => a.montada)).toHaveLength(MAX_MONTADAS);
    const s = menu(SEM_ABAS, '/senhas/empresas');
    expect(s.abas[0].montada).toBe(true);
    expect(menu(s, '/drive/pastas').abas.map(a => !!a.montada)).toEqual([false, true]);
  });

  it('o nome da empresa some quando a aba muda de tela', () => {
    const e = comNome(ir(SEM_ABAS, '/executar/49/2026-10'), 1, '49 · Importação', 'X');
    expect(ir(e, '/executar/49/2026-11').abas[0].nome).toBe('49 · Importação');
    expect(ir(e, LISTA).abas[0].nome).toBeUndefined();
  });

  it('recarregar mantém as abas da mesma pessoa, sem montar; outra pessoa começa do zero', () => {
    const e = menu(ir(SEM_ABAS, '/executar/49/2026-10'), '/drive/pastas');
    guardarAbas('a@x', e);
    const lidas = lerAbas('a@x');
    expect(lidas.abas.map(a => a.montada)).toEqual([false, false]);
    expect(telas(ir(lidas, '/drive/pastas', { local: 'k2', acao: 'POP' }))).toEqual(['executar/49/', '*drive']);
    // o endereço digitado na mesma guia abre outra aba
    expect(telas(ir(lidas, '/inicio', { local: 'default', acao: 'POP' }))).toEqual(['executar/49/', 'drive', '*inicio']);
    expect(lerAbas('b@x')).toBe(SEM_ABAS);
  });

  it('as abas do mesmo app ficam juntas: a empresa nova entra no fim do grupo das empresas (09/12/2026)', () => {
    let e = menu(menu(menu(SEM_ABAS, LISTA), '/drive/pastas'), '/fiscal/reinf');
    e = menu(e, '/executar/49/2026-10');
    e = menu(e, '/executar/62/2026-10');
    expect(telas(e)).toEqual(['minhas-empresas', 'executar/49/', '*executar/62/', 'drive', 'fiscal']);
  });

  it('arrastar: a aba muda de lugar; a do grupo só dentro dele; o grupo arrasta inteiro', () => {
    let e = menu(menu(menu(SEM_ABAS, LISTA), '/drive/pastas'), '/fiscal/reinf');
    e = menu(menu(e, '/executar/49/2026-10'), '/executar/62/2026-10');
    const id = (tela: string) => e.abas.find(a => a.tela === tela)!.id;
    expect(telas(moverAba(e, id('fiscal'), id('minhas-empresas')))).toEqual(['fiscal', 'minhas-empresas', 'executar/49/', '*executar/62/', 'drive']);
    expect(telas(moverAba(e, id('drive'), null))).toEqual(['minhas-empresas', 'executar/49/', '*executar/62/', 'fiscal', 'drive']);
    expect(telas(moverAba(e, id('executar/62/'), id('minhas-empresas')))).toEqual(['*executar/62/', 'minhas-empresas', 'executar/49/', 'drive', 'fiscal']);
    // a do grupo solta no meio de outras volta para junto do grupo dela
    expect(telas(moverAba(e, id('executar/49/'), id('fiscal')))).toEqual(['minhas-empresas', '*executar/62/', 'executar/49/', 'drive', 'fiscal']);
    expect(telas(moverGrupo(e, 'minhas-empresas', null))).toEqual(['drive', 'fiscal', 'minhas-empresas', 'executar/49/', '*executar/62/']);
    expect(moverGrupo(e, 'minhas-empresas', id('executar/49/'))).toBe(e);
    expect(moverAba(e, id('drive'), id('fiscal'))).toBe(e);
  });

  it('recolher o grupo; ir para uma aba dele abre de novo; a ordem e os grupos recolhidos continuam depois de recarregar', () => {
    let e = menu(menu(menu(SEM_ABAS, LISTA), '/executar/49/2026-10'), '/drive/pastas');
    e = alternarGrupo(e, 'minhas-empresas');
    expect(e.recolhidos).toEqual(['minhas-empresas']);
    e = moverAba(e, e.abas.find(a => a.tela === 'drive')!.id, 1);
    guardarAbas('a@x', e);
    expect(telas(lerAbas('a@x'))).toEqual(['*drive', 'minhas-empresas', 'executar/49/']);
    expect(lerAbas('a@x').recolhidos).toEqual(['minhas-empresas']);
    expect(menu(e, '/fiscal/reinf').recolhidos).toEqual(['minhas-empresas']);
    expect(menu(e, LISTA).recolhidos).toEqual([]);
  });
});

describe('a guia fixada', () => {
  const nav = (e: EstadoDasAbas, local: string, url: string, acao: 'PUSH' | 'REPLACE' | 'POP' = 'PUSH', pelasAbas = false) => navegou(e, { local, url, acao, pelasAbas });
  it('vai para o começo, não troca de tela, não some e volta ao abrir de novo', () => {
    let e = nav(SEM_ABAS, 'a', '/tarefas/inicio', 'POP');
    e = nav(e, 'b', '/tarefas/executar/49?dep=contabil', 'PUSH', true);
    const id = e.ativa;
    e = fixarAba(e, id);
    expect(e.abas[0]).toMatchObject({ id, fixa: true });
    // o clique dentro dela abre outra aba
    e = nav(e, 'c', '/tarefas/minhas-empresas');
    expect(e.ativa).not.toBe(id);
    expect(e.abas.find(a => a.id === id)?.tela).toBe('executar/49/contabil');
    for (let i = 0; i < 20; i++) e = nav(e, 'x' + i, '/tarefas/app' + i, 'PUSH', true);
    expect(e.abas[0].id).toBe(id);
    expect(fixarAba(e, id).abas.some(a => a.fixa)).toBe(false);
  });

  it('o Início não vira guia: o clique nele que vai para outra tela abre uma guia nova, e ele continua por trás (14/12/2026)', () => {
    let e = ir(SEM_ABAS, '/inicio');
    e = ir(e, '/executar/49/2026-10');
    expect(telas(e)).toEqual(['inicio', '*executar/49/']);
    // trocar a aba de dentro do Início (replace) continua nele
    expect(telas(trocar(ir(SEM_ABAS, '/inicio'), '/inicio?aba=tarefas'))).toEqual(['*inicio']);
    // o logo volta para ele como estava
    e = menu(e, '/inicio');
    expect(telas(e)).toEqual(['*inicio', 'executar/49/']);
  });
});
