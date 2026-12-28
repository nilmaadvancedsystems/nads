// 28/12/2026: o nome que só começa igual levava a nota para a conta de outro CNPJ. Nomes e documentos inventados.
import { describe, expect, it } from 'vitest';
import { lancamentosFaltando } from './lancamentosFaltando';
import { numerosDoHistorico, partesDoHistorico, type LinhaRazao, type NotaAlvo, type ResultadoVerificacao } from './verificarConta';

const linha = (txt: string, contra: string): LinhaRazao => ({ txt, contra, data: '05/07/2026', valor: 100, sinal: -1 });
const DE_OUTRO = 'CASA NOVA 00012 Pela compra conf. Nota Fiscal nº - 15-11222333000144-CASA NOVA';
const nota = (doc: string): NotaAlvo => ({ numero: '88', nome: 'CASA NOVA MATERIAIS ELETRICOS LTDA', doc, valor: 1500, tipo: 'Entrada', data: '14/07/2026', comp: '2026-07', cfop: '1102', lanc: '', desc: '' });
const rodar = (n: NotaAlvo, linhas: LinhaRazao[]) => lancamentosFaltando({
  faltando: [n], duplicada: [], aMais: [], operacaoIncorreta: [], operacoesDaConta: [], peloValor: [], icms: [],
  somaRazao: 0, somaSemIcms: 0, icmsSub: 0, somaFiscal: 0, serv: null, conta: { codigo: '70002', nome: 'Compras' }, contas: null, fonte: '', linhas,
} as ResultadoVerificacao);

describe('a conta do participante com nome parecido', () => {
  it('CNPJ de outra raiz não serve: a nota vai para "sem conta"', () => {
    const r = rodar(nota('99888777000166'), [linha(DE_OUTRO, '21101')]);
    expect(r.lancamentos).toEqual([]);
    expect(r.semConta.map(n => n.numero)).toEqual(['88']);
  });
  it('filial da mesma raiz continua casando pelo nome', () => {
    expect(rodar(nota('11222333000225'), [linha(DE_OUTRO, '21101')]).lancamentos[0]?.credito).toBe('21101');
  });
  it('nota sem documento e histórico sem documento continuam casando pelo nome', () => {
    expect(rodar(nota(''), [linha(DE_OUTRO, '21101')]).lancamentos[0]?.credito).toBe('21101');
    expect(rodar(nota('99888777000166'), [linha('CASA NOVA', '21101')]).lancamentos[0]?.credito).toBe('21101');
  });
  it('o documento zerado no histórico é "sem documento"', () => {
    expect(rodar(nota('11222333000181'), [linha(DE_OUTRO.replace('11222333000144', '000000000000000'), '21101')]).lancamentos[0]?.credito).toBe('21101');
  });
});

describe('CNPJ com letras (desde 31/07/2026)', () => {
  const COM_LETRAS = 'CASA NOVA 00012 Pela compra conf. Nota Fiscal nº - 15-12.ABC.345/01DE-35-CASA NOVA';
  it('o documento do histórico sai inteiro e os pedaços dele não são nota', () => {
    expect(partesDoHistorico(COM_LETRAS)).toMatchObject({ nota: '15', doc: '12ABC34501DE35', nome: 'CASA NOVA' });
    expect(numerosDoHistorico(COM_LETRAS, false)).toEqual(['15']);
  });
  it('o lançamento sai com o CNPJ da nota, sem trocar número dentro do modelo', () => {
    const r = rodar(nota('12ABC34501DE35'), [linha(COM_LETRAS, '21101')]).lancamentos[0];
    expect(r?.credito).toBe('21101');
    expect(r?.historico).toContain('88-12ABC34501DE35-CASA NOVA MATERIAIS');
  });
});
