// O crédito em lote que o razão tem cliente a cliente fica "no razão" (28/12/2026). Dados fictícios.
import { describe, expect, it } from 'vitest';
import { montarRegistro, totaisDoRegistro } from './regras/registro';
import { configVazia } from './regras/mudancas';

const base = { banco: 'sicoob', contaDoBanco: '10503', config: configVazia(), decisoes: {}, plano: null };

// o lote da cobrança: um crédito no banco, três clientes no razão (no jeito do Alterdata: a entrada é negativa)
const extrato = [{ data: '2026-09-05', valor: 60000, historico: 'CRÉD.LIQ.COBRANÇA' }, { data: '2026-09-06', valor: -4590, historico: 'TARIFA PACOTE' }, { data: '2026-09-09', valor: -1000, historico: 'PIX EMIT' }];
const razaoDoMes = [
  { data: '2026-09-05', valor: -10000, historico: 'CLIENTE ALFA', conta: '11201' },
  { data: '2026-09-05', valor: -20000, historico: 'CLIENTE BETA', conta: '11202' },
  { data: '2026-09-05', valor: -30000, historico: 'CLIENTE GAMA', conta: '11203' },
  { data: '2026-09-06', valor: 4590, historico: 'TARIFAS', conta: '81012' },
];
// sem modelos: a sugestão pelo razão não entra na conta destes casos
const dados = { extrato, razaoDoMes, modelos: [], razaoInvertido: true };

describe('o crédito em lote que já está no razão', () => {
  it('fica "no razão", sem um lançamento só para mostrar; o par um a um continua com o lançamento e a conta', () => {
    const linhas = montarRegistro({ ...base, dados });
    expect(linhas.map(l => l.situacao)).toEqual(['no-razao', 'no-razao', 'pendente']);
    expect(linhas[0].doRazao).toBeUndefined();
    expect(linhas[0].origem).not.toBe('lancada');
    expect(linhas[1]).toMatchObject({ conta: '81012', origem: 'lancada', doRazao: { conta: '81012', valor: 4590 } });
    expect(totaisDoRegistro(linhas)).toMatchObject({ noRazao: 2, pendentes: 1 });
  });
  it('tirada pela pessoa, o lote também leva a marca de tirada', () => {
    const chave = montarRegistro({ ...base, dados })[0].chave;
    const [l] = montarRegistro({ ...base, dados, decisoes: { [chave]: { ignorar: true, em: '2026-09-10T00:00:00Z', por: 'teste' } } });
    expect(l).toMatchObject({ situacao: 'no-razao', tiradaNoRazao: true });
  });
  it('o lote que não soma o crédito não fica "no razão"', () => {
    const [l] = montarRegistro({ ...base, dados: { ...dados, razaoDoMes: razaoDoMes.slice(0, 2) } });
    expect(l.situacao).toBe('pendente');
  });
  it('o razão importado no mesmo sentido do banco não é invertido por causa de outro mês', () => {
    const mesmoSentido = [{ data: '2026-09-09', valor: -1000, historico: 'PIX' }];
    const linhas = montarRegistro({ ...base, dados: { extrato, razaoDoMes: mesmoSentido, modelos: [], razaoInvertido: true } });
    expect(linhas[2].situacao).toBe('no-razao');
  });
  it('o razão do robô sem contrapartida nenhuma no mês é invertido assim mesmo', () => {
    const semConta = [{ data: '2026-09-06', valor: 4590, historico: 'TARIFA' }];
    const linhas = montarRegistro({ ...base, dados: { extrato, razaoDoMes: semConta, modelos: [], razaoInvertido: true, razaoDoRobo: true } });
    expect(linhas[1].situacao).toBe('no-razao');
  });
});
