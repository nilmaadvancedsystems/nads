import { describe, expect, it } from 'vitest';
import { cadastroDoDocumento, cadastroVazio, documentoDoCadastro, gravacaoDoCadastro, pedirTransferencia, quemPodeSerResponsavel, responderTransferencia, responsavelAntigo, trocarResponsavelDireto } from './regras';

const agora = new Date('2026-11-17T12:00:00.000Z');

describe('trocar o responsável direto, pelo Cadastro › Dados da empresa', () => {
  it('grava quem cuida, no departamento, com o registro no histórico', () => {
    const c = trocarResponsavelDireto(cadastroVazio('DOUGLAS AUTO CENTER LTDA', 510), 'fiscal', 'Heverton', 'Nilma', agora);
    expect(c.responsaveis).toEqual({ fiscal: 'Heverton' });
    expect(c.historico[0]).toMatchObject({ por: 'Nilma', acao: 'Responsável', detalhe: 'Fiscal: Heverton' });
  });

  it('a mesma pessoa não muda nada; vazio tira o responsável', () => {
    const c = trocarResponsavelDireto(cadastroVazio('X', 1), 'contabil', 'Clara', 'Nilma', agora);
    expect(trocarResponsavelDireto(c, 'contabil', 'Clara', 'Nilma', agora)).toBe(c);
    expect(trocarResponsavelDireto(c, 'contabil', '', 'Nilma', agora).responsaveis).toEqual({});
  });

  it('a transferência pedida no departamento cai; a do outro fica', () => {
    let c = trocarResponsavelDireto(cadastroVazio('X', 1), 'fiscal', 'Adivania', 'Nilma', agora);
    c = trocarResponsavelDireto(c, 'contabil', 'Clara', 'Nilma', agora);
    c = pedirTransferencia(c, 'fiscal', 'Adivania', 'Heverton', 'Nilma', agora).cadastro;
    c = pedirTransferencia(c, 'contabil', 'Clara', 'Felipe', 'Nilma', agora).cadastro;
    const d = trocarResponsavelDireto(c, 'fiscal', 'Heverton', 'Nilma', agora);
    expect(d.responsaveis).toEqual({ fiscal: 'Heverton', contabil: 'Clara' });
    expect(d.transferencias?.fiscal).toBeUndefined();
    expect(d.transferencias?.contabil).toMatchObject({ de: 'Clara', para: 'Felipe' });
    expect(d.historico.slice(0, 2).map(h => h.acao)).toEqual(['Responsável', 'Cancelou a transferência']);
  });

  it('quem pode ser responsável: os ativos do departamento ou com o papel dele, em ordem de nome', () => {
    const equipe = [
      { nome: 'Heverton', ativo: true, departamento: 'fiscal', papeis: ['staff', 'fiscal'] },
      { nome: 'Adivania', ativo: true, departamento: 'fiscal', papeis: ['staff', 'fiscal'] },
      { nome: 'Vitor', ativo: true, departamento: 'contabil', papeis: ['staff', 'contabil', 'fiscal'] },
      { nome: 'Saiu', ativo: false, departamento: 'fiscal', papeis: ['staff', 'fiscal'] },
      { nome: 'Sávio', ativo: true, departamento: 'dp', papeis: ['staff', 'dp'] },
    ];
    expect(quemPodeSerResponsavel(equipe, 'fiscal')).toEqual(['Adivania', 'Heverton', 'Vitor']);
    expect(quemPodeSerResponsavel(equipe, 'contabil')).toEqual(['Vitor']);
  });
});

describe('o responsável a partir de uma competência (08/12/2026, a 66)', () => {
  const dia = new Date('2026-12-08T12:00:00.000Z');
  const luiz = trocarResponsavelDireto(cadastroVazio('ADERLEI', 66), 'fiscal', 'Luiz', 'Vitor', dia);
  const quem = (c: typeof luiz, m: string) => responsavelAntigo(c, 'fiscal', m) || c.responsaveis?.fiscal || '';

  it('até a 10 fica o Luiz; da 11 em diante, o Heverton; e volta igual do banco', () => {
    const c = trocarResponsavelDireto(luiz, 'fiscal', 'Heverton', 'Vitor', dia, '2026-11');
    expect(['2025-01', '2026-10', '2026-11', '2026-12'].map(m => quem(c, m))).toEqual(['Luiz', 'Luiz', 'Heverton', 'Heverton']);
    expect(c.historico[0].detalhe).toBe('Fiscal: Heverton, a partir de 11/2026');
    expect(cadastroDoDocumento('ADERLEI', 66, documentoDoCadastro(c)).responsaveisAntes).toEqual({ fiscal: [{ nome: 'Luiz', ate: '2026-10' }] });
    expect(trocarResponsavelDireto(c, 'fiscal', 'Heverton', 'Vitor', dia, '2026-11')).toBe(c);
  });

  it('janeiro: o mês anterior é dezembro do ano de antes', () => {
    expect(trocarResponsavelDireto(luiz, 'fiscal', 'Heverton', 'Vitor', dia, '2027-01').responsaveisAntes?.fiscal).toEqual([{ nome: 'Luiz', ate: '2026-12' }]);
  });

  it('outra troca mais para a frente, uma mais para trás e a volta em todos os meses', () => {
    const c = trocarResponsavelDireto(luiz, 'fiscal', 'Heverton', 'Vitor', dia, '2026-09');
    const d = trocarResponsavelDireto(c, 'fiscal', 'Nilma', 'Vitor', dia, '2026-11');
    expect(['2026-08', '2026-09', '2026-10', '2026-11'].map(m => quem(d, m))).toEqual(['Luiz', 'Heverton', 'Heverton', 'Nilma']);
    const e = trocarResponsavelDireto(d, 'fiscal', 'Nilma', 'Vitor', dia, '2026-08');
    expect(['2026-07', '2026-08', '2026-10'].map(m => quem(e, m))).toEqual(['Luiz', 'Nilma', 'Nilma']);
    const f = trocarResponsavelDireto(d, 'fiscal', 'Luiz', 'Vitor', dia);
    expect(f.responsaveisAntes).toBeUndefined();
    expect(gravacaoDoCadastro(d, f).apagar).toEqual(['responsaveisAntes']);
  });

  it('sem escolha no cadastro, os meses antes ficam com o da planilha', () => {
    const c = trocarResponsavelDireto(cadastroVazio('X', 1), 'fiscal', 'Heverton', 'Vitor', dia, '2026-11', 'Fabiana');
    expect([quem(c, '2026-10'), quem(c, '2026-11')]).toEqual(['Fabiana', 'Heverton']);
  });

  it('a transferência aceita pelos dois vale da competência em trabalho em diante', () => {
    let c = pedirTransferencia(luiz, 'fiscal', 'Luiz', 'Heverton', 'Gustavo.S', dia).cadastro;
    c = responderTransferencia(responderTransferencia(c, 'fiscal', 'Heverton', true, dia), 'fiscal', 'Luiz', true, dia);
    expect([quem(c, '2026-10'), quem(c, '2026-11')]).toEqual(['Luiz', 'Heverton']);
    expect(c.transferencias).toEqual({});
    expect(c.historico[0].acao).toBe('Transferida');
    expect(c.historico[1].acao).toBe('Aceitou a transferência');
  });
});
