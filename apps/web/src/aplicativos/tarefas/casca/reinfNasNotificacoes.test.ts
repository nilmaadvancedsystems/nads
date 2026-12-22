// O grupo das REINF cobradas só é novo com uma cobrança ainda não vista (22/12/2026: renascia a cada empresa transmitida).
import { describe, expect, it } from 'vitest';
import { idsAntigosDaReinf, juntar, membrosDaReinf, reinfNaoAvisadas, type ReinfNaNotificacao } from './reinfNasNotificacoes';

const cobrada = (n: number): ReinfNaNotificacao => ({
  id: 'reinf|cobrada|E' + n, tipo: 'cobrada', curto: 'Sávio cobrou', texto: '', linha1: '', linha2: 'Transmita até 15/12', em: '2026-12-14T12:00:0' + n + '.000Z',
  pessoa: { uid: 's', nome: 'Sávio' }, empresas: [n + ' – E' + n], caminho: '/reinf?competencia=2026-11', atrasada: false, cobrancas: [],
});
const ids = (l: ReinfNaNotificacao[]) => l.flatMap(membrosDaReinf).map(m => m.id);

describe('o grupo das cobradas', () => {
  const tres = juntar([cobrada(1), cobrada(2), cobrada(3)]);
  it('junta numa só, e avisa', () => {
    expect(tres).toHaveLength(1);
    expect(reinfNaoAvisadas(tres, [])).toHaveLength(1);
  });
  it('encolheu (até sem a mais nova, até uma só): não reavisa; entrou outra: avisa', () => {
    const ja = ids(tres);
    expect(reinfNaoAvisadas(juntar([cobrada(1), cobrada(2)]), ja)).toEqual([]);
    expect(reinfNaoAvisadas(juntar([cobrada(1)]), ja)).toEqual([]);
    expect(reinfNaoAvisadas(juntar([cobrada(1), cobrada(4)]), ja)).toHaveLength(1);
  });
  it('o já avisado com o id de antes ("a mais nova|quantas") continua avisado', () => {
    expect(idsAntigosDaReinf(juntar([cobrada(2), cobrada(3)])[0])).toContain('reinf|cobrada|E3|3');
    expect(reinfNaoAvisadas(juntar([cobrada(2), cobrada(3)]), ['reinf|cobrada|E3|3'])).toEqual([]);
    expect(reinfNaoAvisadas(juntar([cobrada(3)]), ['reinf|cobrada|E3|3'])).toEqual([]);
  });
});
