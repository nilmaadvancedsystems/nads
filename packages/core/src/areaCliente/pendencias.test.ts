// O que falta o cliente mandar (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e pedidos-do-mandei).
import { describe, expect, it } from 'vitest';
import { guiaDoComprovante, nomeComPrefixo } from './comprovanteDaGuia';
import { competenciaDoEnvio, documentoDoEnvio, envioDaPendencia, pendenciasDoMes, prefixoDoReenvio, prefixoDoSolto } from './pendencias';

describe('o que falta mandar', () => {
  it('os títulos do NADS, o tipo do envio e os ids estáveis', () => {
    expect(pendenciasDoMes(['extrato', 'aplicacao', 'coisa'], '2026-10')).toEqual([
      { id: 'extrato-2026-10', titulo: 'Extrato bancário de outubro', tipo: 'extrato', competencia: '2026-10' },
      { id: 'aplicacao-2026-10', titulo: 'Extrato da aplicação de outubro', tipo: 'extrato', competencia: '2026-10' },
    ]);
    expect(pendenciasDoMes(['comprovante'], '2026-01')[0].titulo).toBe('Comprovantes de pagamento de janeiro');
    expect(pendenciasDoMes(['extrato'], 'outubro')).toEqual([]);
  });
  it('o mês do extrato mandado pela Área: o do nome; sem ele, o anterior ao envio', () => {
    const novembro = new Date(2026, 10, 5);
    expect(competenciaDoEnvio('extrato', novembro, 'extrato-sicoob.pdf')).toBe('2026-10');
    expect(competenciaDoEnvio('extrato', novembro, 'Extrato SICOOB 09-2026.pdf')).toBe('2026-09');
    expect(competenciaDoEnvio('extrato', novembro, 'extrato 08/2026.pdf')).toBe('2026-08');
    expect(competenciaDoEnvio('extrato', new Date(2027, 0, 3), 'x.pdf')).toBe('2026-12');
    expect(competenciaDoEnvio('nota', novembro, 'notas 10-2026.zip')).toBeNull();
    // o comprovante também baixa (22/11/2026)
    expect(competenciaDoEnvio('comprovante', novembro, 'x.pdf')).toBe('2026-10');
  });
});

describe('qual documento o envio baixa e o que o aviso abre (22/11/2026)', () => {
  it('extrato, aplicação pelo nome, comprovante; nota e outro não', () => {
    expect(documentoDoEnvio('extrato', 'sicoob.pdf')).toBe('extrato');
    expect(documentoDoEnvio('extrato', 'Aplicação - rendimentos.pdf')).toBe('aplicacao');
    expect(documentoDoEnvio('extrato', 'aplicacao 10-2026.pdf')).toBe('aplicacao');
    expect(documentoDoEnvio('comprovante', 'Comprovante FGTS 10-2026 - x.pdf')).toBe('comprovante');
    expect(documentoDoEnvio('nota', 'x.zip')).toBeNull();
    expect(documentoDoEnvio('outro', 'x.pdf')).toBeNull();
  });
  it('o aviso da aplicação abre o extrato com o prefixo; os outros, sem', () => {
    expect(envioDaPendencia('aplicacao-2026-10')).toEqual({ documento: 'aplicacao', tipo: 'extrato', prefixo: 'Aplicação - ', competencia: '2026-10' });
    expect(envioDaPendencia('comprovante-2026-10')).toEqual({ documento: 'comprovante', tipo: 'comprovante', competencia: '2026-10' });
    expect(envioDaPendencia('ticket-9')).toBeNull();
  });
  it('o nome que sai com o prefixo do aviso é reconhecido como aplicação (não baixa o extrato)', () => {
    const p = envioDaPendencia('aplicacao-2026-10')!;
    const nome = nomeComPrefixo(p.prefixo!, 'extrato.pdf');
    expect(nome).toBe('Aplicação - extrato.pdf');
    expect(documentoDoEnvio(p.tipo, nome)).toBe('aplicacao');
  });
  it('o mês do arquivo recusado não vale pelo do novo (30/12/2026)', () => {
    const dezembro = new Date(2026, 11, 30);
    const mes = (tipo: string, recusado: string, novo: string) => competenciaDoEnvio(tipo, dezembro, nomeComPrefixo(prefixoDoSolto(recusado), novo));
    expect(mes('extrato', 'Extrato 10-2026.pdf', 'Extrato 11-2026.pdf')).toBe('2026-11');
    expect(mes('comprovante', 'Pagamentos 10.2026.pdf', 'Pagamentos 11-2026.pdf')).toBe('2026-11');
    expect(mes('extrato', '10-2026.pdf', 'foto.pdf')).toBe('2026-11');
    expect(mes('extrato', 'Extrato 24-10-2026 a 09-2026.pdf', 'Extrato 12-2026.pdf')).toBe('2026-12');
    // um recusado não se confunde com o outro, e o da Relação guarda o mês certo
    expect(prefixoDoSolto('Extrato 10-2026.pdf')).not.toBe(prefixoDoSolto('Extrato 11-2026.pdf'));
    expect(prefixoDoSolto('Relação 10-2026 entradas - nota.xml')).toBe('Relação 10-2026 entradas - nota - ');
  });
  it('o reenvio do recusado leva o prefixo de novo: a aplicação e a guia do comprovante', () => {
    const aplicacao = nomeComPrefixo(prefixoDoReenvio('extrato', 'Aplicação - a.pdf'), 'novo.pdf');
    expect(documentoDoEnvio('extrato', aplicacao)).toBe('aplicacao');
    const comprovante = nomeComPrefixo(prefixoDoReenvio('comprovante', 'Comprovante DARF INSS 10-2026 - a.pdf'), 'novo.pdf');
    expect(guiaDoComprovante(comprovante)).toEqual({ tipo: 'DARF', tributo: 'INSS', competencia: '2026-10' });
    expect(prefixoDoReenvio('extrato', 'Aplicaçãoextrato.pdf')).toBe('Aplicação - ');
    expect(prefixoDoReenvio('extrato', 'Aplicações.pdf')).toBe('');
    expect(prefixoDoReenvio('extrato', 'sicoob.pdf')).toBe('');
    expect(prefixoDoReenvio('comprovante', 'pix.pdf')).toBe('');
    expect(prefixoDoReenvio('nota', 'Aplicação - a.pdf')).toBe('');
  });
});
