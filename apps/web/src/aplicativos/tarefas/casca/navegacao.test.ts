import { afterEach, describe, expect, it, vi } from 'vitest';
import { abasDoCadastroDe, aplicacoesDe, caminhoDeVolta, caminhoDoInicio, ehDiretor, iniciosDe, podeAjustarAEmpresa, ehDoPonto, podeMexerNoCadastro, podeTrocarRazaoSocial, podeVerOFinanceiro, semMinhasEmpresas } from './navegacao';
import type { Operador } from './operador';

const op = (nivel: Operador['nivel'], admin = false): Operador => ({ nome: 'X', departamento: 'contabil', nivel, admin, desenvolvedor: false });
const cadastroDe = (o: Operador) => aplicacoesDe(o).find(a => a.id === 'cadastro');

describe('a razão social (13/11/2026: "só diretor")', () => {
  it('troca só o nível Diretor e o Dono; o admin sem esse nível, o sênior, o pleno e o júnior não', () => {
    expect(podeTrocarRazaoSocial(op('diretor'))).toBe(true);
    expect(podeTrocarRazaoSocial(op('dono'))).toBe(true);
    expect(podeTrocarRazaoSocial(op('senior', true))).toBe(false);
    expect(podeTrocarRazaoSocial(op(null, true))).toBe(false);
    for (const n of ['senior', 'pleno', 'junior'] as const) expect(podeTrocarRazaoSocial(op(n))).toBe(false);
    expect(podeTrocarRazaoSocial(null)).toBe(false);
  });
});

describe('o Cadastro por nível (Vitor, 19/10/2026: o sênior vê e mexe no cadastro das empresas; 21/12/2026: o pleno também)', () => {
  it('mexem o admin, o diretor, o sênior e o pleno; o júnior não', () => {
    expect(podeMexerNoCadastro(op('senior'))).toBe(true);
    expect(podeMexerNoCadastro(op('diretor'))).toBe(true);
    expect(podeMexerNoCadastro(op(null, true))).toBe(true);
    expect(podeMexerNoCadastro(op('pleno'))).toBe(true);
    expect(podeMexerNoCadastro(op('junior'))).toBe(false);
    expect(podeMexerNoCadastro(null)).toBe(false);
  });

  it('as Configurações: só Empresas para o sênior e o pleno (os Usuários são do diretor e do admin; 09/11/2026); as do Admin só para o admin', () => {
    expect(cadastroDe(op('senior'))?.paginas.map(p => p.id)).toEqual(['empresas']);
    expect(cadastroDe(op('pleno'))?.paginas.map(p => p.id)).toEqual(['empresas']);
    expect(cadastroDe(op('diretor'))?.paginas.map(p => p.id)).toEqual(['empresas', 'usuarios']);
    const doAdmin = cadastroDe(op('senior', true));
    expect(doAdmin?.nome).toBe('Configurações');
    expect(doAdmin?.paginas.map(p => p.id)).toEqual(['empresas', 'usuarios', 'arquivador', 'banco', 'cota', 'feedbacks', 'registro', 'sci']); // o Registro de alterações (22/11/2026, ficha E20); a Integração SCI (24/11/2026); sem a Visão geral, os robôs, o Uso, o Sistema e a Releitura (25/11/2026)
    expect(cadastroDe(op('junior'))).toBeUndefined();
  });

  it('o Financeiro: o Diretor sempre; os outros só com o papel; o admin sem o nível não entra (09/11/2026)', () => {
    const vê = (o: Operador) => aplicacoesDe(o).some(a => a.id === 'financeiro');
    expect(vê(op('diretor'))).toBe(true);
    expect(vê({ ...op('diretor', true), financeiro: false })).toBe(true);
    expect(vê(op('senior', true))).toBe(false);
    expect(vê({ ...op('pleno'), nome: 'Nilma' })).toBe(false);
    expect(vê({ ...op('pleno'), financeiro: true })).toBe(true);
    expect(podeVerOFinanceiro(null)).toBe(false);
  });
});

describe('o Plano de contas do Financeiro é aba (19/11/2026: "pode colocar de volta em uma aba separada")', () => {
  const paginas = (o: Operador) => aplicacoesDe(o).find(a => a.id === 'financeiro')?.paginas.map(p => p.id) ?? [];
  it('o Diretor vê a aba Plano de contas, junto com a Equipe; quem tem o papel Financeiro também', () => {
    expect(paginas(op('diretor'))).toContain('plano');
    expect(paginas(op('diretor'))).toContain('equipe');
    expect(paginas({ ...op('pleno'), financeiro: true })).toContain('plano');
  });
});

describe('a Área do Cliente para toda a equipe, o Fiscal também (26/11/2026, o módulo refeito)', () => {
  const vê = (o: Operador) => aplicacoesDe(o).some(a => a.id === 'area-cliente');
  const paginas = (o: Operador) => aplicacoesDe(o).find(a => a.id === 'area-cliente')?.paginas.map(p => p.id);
  it('o Fiscal, o Contábil, o DP e o admin veem', () => {
    expect(vê({ ...op('pleno'), departamento: 'fiscal' })).toBe(true);
    expect(vê({ ...op('diretor'), departamento: 'fiscal' })).toBe(true);
    expect(vê(op('pleno'))).toBe(true);
    expect(vê({ ...op('pleno'), departamento: 'dp' })).toBe(true);
  });
  it('as seis seções (Atendimentos desde 12/2026); o Mandei saiu da gaveta (26/11/2026: "remove o madei")', () => {
    expect(paginas({ ...op('pleno'), admin: true })).toEqual(['hoje', 'solicitacoes', 'documentos', 'comunicados', 'atendimentos', 'clientes']);
    // os Clientes com acesso, só o admin (30/11/2026: "quem não é adm não deveria ter acesso a essa tela")
    expect(paginas(op('pleno'))).toEqual(['hoje', 'solicitacoes', 'documentos', 'comunicados', 'atendimentos']);
    expect(paginas({ ...op('diretor'), departamento: 'fiscal' })).not.toContain('clientes');
    expect(aplicacoesDe(op('pleno')).some(a => a.id === 'mandei')).toBe(false);
  });
});

describe('Sênior, Pleno e Júnior: Entregas só o Painel, e o Início para todos (Vitor, 06/11/2026)', () => {
  const paginas = (o: Operador) => aplicacoesDe(o).find(a => a.id === 'entregas')?.paginas.map(p => p.id);
  it('quem não é Diretor só vê o Painel do Entregas; o Diretor e o admin veem tudo', () => {
    for (const n of ['senior', 'pleno', 'junior'] as const) expect(paginas({ ...op(n), departamento: 'fiscal' })).toEqual(['painel']);
    expect(paginas(op('diretor'))).toEqual(['nova', 'rota', 'painel']);
    expect(paginas(op('pleno', true))).toEqual(['nova', 'rota', 'painel']);
  });
  it('o Início volta para todo mundo', () => {
    for (const n of ['diretor', 'senior', 'pleno', 'junior'] as const) for (const d of ['fiscal', 'contabil', 'dp'] as const)
      expect(aplicacoesDe({ ...op(n), departamento: d }).some(a => a.id === 'inicio')).toBe(true);
  });
  it('só o Diretor (ou o admin) é Diretor', () => {
    expect(ehDiretor(op('diretor'))).toBe(true);
    expect(ehDiretor(op('junior', true))).toBe(true);
    for (const n of ['senior', 'pleno', 'junior'] as const) expect(ehDiretor(op(n))).toBe(false);
    expect(ehDiretor(null)).toBe(false);
  });
});

describe('os usuários cadastrados só para o Diretor e o admin (Vitor, 06/11/2026)', () => {
  const paginas = (o: Operador, app: string) => aplicacoesDe(o).find(a => a.id === app)?.paginas.map(p => p.id) ?? [];
  it('sênior, pleno e júnior não veem os Usuários; ninguém abaixo do diretor vê a Liberação de acessos', () => {
    for (const n of ['senior', 'pleno', 'junior'] as const) expect(paginas(op(n), 'cadastro')).not.toContain('usuarios');
    for (const n of ['senior', 'pleno', 'junior'] as const) expect(paginas(op(n), 'senhas')).not.toContain('acesso');
  });
  it('o diretor e o admin veem', () => {
    for (const o of [op('diretor'), op('pleno', true)]) {
      expect(paginas(o, 'cadastro')).toContain('usuarios');
      expect(paginas(o, 'senhas')).toContain('acesso');
    }
  });
});

// a Área do Cliente por setor (30/12/2026: "separe por setor isso / Nao quero nada inutil"): só no modo desenvolvedor
describe('a Área do Cliente por setor, no modo desenvolvedor', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const comModoDev = (ligado: boolean) => vi.stubGlobal('localStorage', { getItem: (k: string) => (ligado && k === 'nads-modo-desenvolvedor' ? '1' : null) });
  const paginas = (o: Operador) => aplicacoesDe(o).find(a => a.id === 'area-cliente')?.paginas.map(p => p.id);
  it('uma página só no lugar de Hoje, Solicitações e Documentos; sem Comunicados; Atendimentos só de quem abre a Sona', () => {
    comModoDev(true);
    expect(paginas({ ...op('pleno'), departamento: 'dp' })).toEqual(['hoje']);
    expect(paginas({ ...op('diretor'), departamento: 'fiscal' })).toEqual(['hoje', 'atendimentos']);
    // o link e as senhas dos clientes continuam, só para o admin
    expect(paginas({ ...op('pleno'), admin: true })).toEqual(['hoje', 'atendimentos', 'clientes']);
  });
  it('sem o modo desenvolvedor, tudo como antes', () => {
    comModoDev(false);
    expect(paginas(op('pleno'))).toEqual(['hoje', 'solicitacoes', 'documentos', 'comunicados', 'atendimentos']);
  });
});

// o módulo Desenvolvedor (13/11/2026): a Área do Cliente e a Central dos robôs dentro do nads, só no modo desenvolvedor
describe('o módulo Desenvolvedor', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const comModoDev = (ligado: boolean) => vi.stubGlobal('localStorage', { getItem: (k: string) => (ligado && k === 'nads-modo-desenvolvedor' ? '1' : null) });
  const vê = (o: Operador) => aplicacoesDe(o).some(a => a.id === 'desenvolvedor');

  it('aparece para quem é desenvolvedor, só com o modo ligado', () => {
    comModoDev(true);
    expect(vê({ ...op('diretor', true), desenvolvedor: true })).toBe(true);
    comModoDev(false);
    expect(vê({ ...op('diretor', true), desenvolvedor: true })).toBe(false);
  });

  it('quem não é desenvolvedor não vê, nem o admin, nem com a chave ligada', () => {
    comModoDev(true);
    expect(vê(op('diretor', true))).toBe(false);
    expect(vê(op('pleno'))).toBe(false);
  });
});

describe('Minhas empresas fora do Fiscal, e o júnior ajusta a empresa dele (30/12/2026)', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const doFiscal = (n: Operador['nivel'], admin = false): Operador => ({ ...op(n, admin), departamento: 'fiscal' });
  const vê = (o: Operador) => aplicacoesDe(o).some(a => a.id === 'minhas-empresas');
  it('o Fiscal não vê; o Contábil, o DP, o diretor e o admin veem', () => {
    for (const n of ['senior', 'pleno', 'junior'] as const) expect(vê(doFiscal(n))).toBe(false);
    expect([vê(doFiscal('diretor')), vê(doFiscal('senior', true)), vê(op('junior')), vê({ ...op('pleno'), departamento: 'dp' })]).toEqual([true, true, true, true]);
  });
  it('quem não tem volta para o Início, mesmo com Minhas empresas escolhida para abrir', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'nads-tarefas-inicio' ? 'empresas' : null) });
    expect(caminhoDeVolta(doFiscal('senior'))).toBe('/tarefas/inicio');
    expect(caminhoDoInicio(doFiscal('senior'))).toBe('/tarefas/inicio');
    expect(iniciosDe(doFiscal('senior')).map(i => i.valor)).not.toContain('empresas');
    expect(caminhoDoInicio(op('junior'))).toBe('/tarefas/minhas-empresas/empresas');
  });
  it('o júnior: só os dados, as particularidades e o contato; o pleno, também as outras abas', () => {
    expect(podeAjustarAEmpresa(op('junior'))).toBe(true);
    expect(podeAjustarAEmpresa(op(null))).toBe(false);
    expect(abasDoCadastroDe(op('junior')).map(a => a.id)).toEqual(['empresa', 'particularidades', 'contato']);
    expect(abasDoCadastroDe(op('pleno')).map(a => a.id)).toEqual(expect.arrayContaining(['bancos', 'senhas', 'historico']));
  });
  it('as Ferramentas são de todos', () => {
    for (const o of [op('junior'), doFiscal('junior')]) expect(aplicacoesDe(o).some(a => a.id === 'ferramentas')).toBe(true);
  });
});

describe('a DEFIS (07/12/2026: "libera pra todos do fiscal")', () => {
  const vê = (o: Operador) => aplicacoesDe(o).some(a => a.id === 'defis');
  it('o Fiscal inteiro e o admin veem; o Contábil, só no modo desenvolvedor; o DP, não', () => {
    expect(vê({ ...op('junior'), departamento: 'fiscal' })).toBe(true);
    expect(vê(op('pleno', true))).toBe(true);
    expect(vê(op('pleno'))).toBe(false);
    expect(vê({ ...op('pleno'), departamento: 'dp' })).toBe(false);
  });
});

describe('o Ponto dentro do DP (08/12/2026: "coloca o ponto dentro do dp")', () => {
  const paginas = (o: Operador) => aplicacoesDe(o).find(a => a.id === 'dp')?.paginas.map(p => p.id) ?? [];
  const doPonto = (o: Operador) => paginas(o).filter(ehDoPonto).length;
  it('só o Diretor e o Dono veem o Ponto; o DP e o admin sem esse nível, só o resto do DP', () => {
    expect(doPonto({ ...op('senior'), departamento: 'dp' })).toBe(0);
    expect(doPonto(op('senior', true))).toBe(0);
    expect(paginas({ ...op('senior'), departamento: 'dp' })).toContain('obrigacoes');
    expect(doPonto(op('dono', true))).toBe(6);
    expect(paginas(op('dono', true))).toContain('obrigacoes');
  });
  it('o Diretor de outro setor, sem ser admin, entra no DP só pelo Ponto; os outros setores não veem o DP', () => {
    expect(paginas(op('diretor')).every(ehDoPonto)).toBe(true);
    expect(doPonto(op('diretor'))).toBe(6);
    expect(paginas(op('pleno'))).toEqual([]);
  });
});

describe('o WhatsApp dos clientes saiu do menu (19/12/2026: "saia de um módulo e vire um popup")', () => {
  it('ninguém tem mais o módulo WhatsApp: nem o Gustavo.S, nem o Diretor, nem o Dono, nem o admin (é a janela do canto)', () => {
    const tem = (o: Operador) => aplicacoesDe(o).some(a => (a.id as string) === 'whatsapp');
    expect([tem({ ...op('pleno'), nome: 'Gustavo.S' }), tem(op('diretor')), tem(op('dono')), tem(op('pleno', true)), tem(op('senior'))]).toEqual([false, false, false, false, false]);
  });
});

describe('o Arquivo físico na tela nova (23/12/2026), pela novidade do modo desenvolvedor', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const paginas = (modoDev: boolean) => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (modoDev && k === 'nads-modo-desenvolvedor' ? '1' : null) });
    return aplicacoesDe(op('pleno')).find(a => a.id === 'arquivo-fisico')?.paginas.map(p => [p.id, p.rotulo, p.titulo]);
  };
  it('com a novidade: Prateleiras, A arquivar, Retirados e Entrega, sem o Encontrar e com os mesmos endereços', () => {
    expect(paginas(true)).toEqual([
      ['caixas', 'Prateleiras', 'Prateleiras'], ['arquivar', 'A arquivar', 'A arquivar'], ['retirados', 'Retirados', 'Retirados'], ['devolucao', 'Entrega', 'Entrega ao cliente'],
    ]);
  });
  it('sem a novidade, o menu de hoje', () => {
    expect(paginas(false)).toEqual([
      ['caixas', 'Caixas', 'Caixas do arquivo'], ['arquivar', 'A arquivar', 'Aguardando arquivamento'], ['encontrar', 'Encontrar', 'Encontrar um documento'],
      ['retirados', 'Retirados', 'Retirados'], ['devolucao', 'Devolução', 'Volta para o cliente'],
    ]);
  });
});

describe('o Fiscal sem Minhas empresas (30/12/2026)', () => {
  const vê = (o: Operador) => aplicacoesDe(o).some(a => a.id === 'minhas-empresas');
  const fiscal = (n: Operador['nivel'], admin = false): Operador => ({ ...op(n, admin), departamento: 'fiscal' });
  it('some do menu do Fiscal; o Diretor, o admin e os outros setores continuam vendo', () => {
    for (const n of ['senior', 'pleno', 'junior'] as const) expect(vê(fiscal(n))).toBe(false);
    expect(vê(fiscal('diretor'))).toBe(true);
    expect(vê(fiscal('pleno', true))).toBe(true);
    expect(vê(op('pleno'))).toBe(true);
    expect(vê({ ...op('pleno'), departamento: 'dp' })).toBe(true);
    expect(semMinhasEmpresas(fiscal('pleno'))).toBe(true);
  });
});
