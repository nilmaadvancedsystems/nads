import { describe, expect, it } from 'vitest';
import { perfilDeOperador, pessoasParaImitar, podeImitar, type Usuario } from '.';

const pessoa = (uid: string, nome: string, mais: Partial<Usuario> = {}): Usuario => ({
  uid, nome, email: nome.toLowerCase() + '@nilma.local', departamento: 'contabil', nivel: 'pleno', papeis: ['staff', 'contabil'], ativo: true, fotoPerfil: null, ...mais,
});

describe('imitar o perfil de alguém da equipe', () => {
  it('a conta vira o operador da tela: nome, nível, departamento, admin, financeiro e desenvolvedor', () => {
    expect(perfilDeOperador(pessoa('c1', 'Clara', { departamento: 'fiscal', nivel: 'junior', papeis: ['staff', 'fiscal', 'financeiro'] }))).toEqual({
      nome: 'Clara', email: 'clara@nilma.local', departamento: 'fiscal', nivel: 'junior', admin: false, desenvolvedor: false, financeiro: true,
    });
    expect(perfilDeOperador(pessoa('h1', 'Heverton', { nivel: 'diretor', papeis: ['staff', 'admin', 'contabil', 'desenvolvedor'] })))
      .toMatchObject({ departamento: 'contabil', nivel: 'diretor', admin: true, desenvolvedor: true, financeiro: false });
    // o dono não precisa do papel Desenvolvedor
    expect(perfilDeOperador(pessoa('d1', 'Dono', { nivel: 'dono', papeis: ['staff', 'admin', 'contabil', 'desenvolvedor'] }))?.desenvolvedor).toBe(false);
  });

  it('a conta antiga, sem cargo, tira o departamento dos papéis; sem nenhum, não entra', () => {
    expect(perfilDeOperador(pessoa('s1', 'Savio', { departamento: null, nivel: null, papeis: ['staff', 'dp'] }))?.departamento).toBe('dp');
    expect(perfilDeOperador(pessoa('x1', 'Sem', { departamento: null, nivel: null, papeis: ['staff'] }))).toBeNull();
  });

  it('só o admin ou o dono imitam', () => {
    expect(podeImitar({ admin: true, nivel: 'pleno' })).toBe(true);
    expect(podeImitar({ admin: false, nivel: 'dono' })).toBe(true);
    expect(podeImitar({ admin: false, nivel: 'diretor' })).toBe(false);
    expect(podeImitar({ admin: false, nivel: 'senior' })).toBe(false);
    expect(podeImitar(null)).toBe(false);
  });

  it('a lista: só as ativas que entram no nads, sem quem imita e sem os convidados, em ordem de nome', () => {
    const equipe = [
      pessoa('s1', 'Savio', { departamento: 'dp', papeis: ['staff', 'dp'] }),
      pessoa('g1', 'Gustavo', { nivel: 'dono', papeis: ['staff', 'admin', 'contabil'] }),
      pessoa('c1', 'Clara', { departamento: 'fiscal', nivel: 'junior', papeis: ['staff', 'fiscal', 'financeiro'] }),
      pessoa('h1', 'Heverton', { nivel: 'diretor', papeis: ['staff', 'admin', 'contabil'] }),
      pessoa('i1', 'Inativa', { ativo: false }),
      pessoa('o1', 'Office', { departamento: null, nivel: null, papeis: ['staff', 'office_boy'] }),
      pessoa('convidado-1', 'Convidado 1'),
      pessoa('', 'Sem uid'),
    ];
    expect(pessoasParaImitar(equipe, { uid: 'g1' }, ['convidado-1'])).toEqual([
      { uid: 'c1', nome: 'Clara', resumo: 'Fiscal · Júnior · Financeiro' },
      { uid: 'h1', nome: 'Heverton', resumo: 'Contábil · Diretor · Admin' },
      { uid: 's1', nome: 'Savio', resumo: 'Departamento Pessoal · Pleno' },
    ]);
    // sem o uid (nos exemplos), pelo e-mail
    expect(pessoasParaImitar(equipe, { email: 'GUSTAVO@nilma.local' }, ['convidado-1']).map(p => p.nome)).toEqual(['Clara', 'Heverton', 'Savio']);
  });
});
