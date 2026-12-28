import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { conta, empresa, linha, nota, servico } from '../__legado__/fixtures';
import { marcarNotaNaoContabil } from '../acoes';
import { FILTRO_MOVIMENTO_VAZIO } from '../tipos';
import { chaveNota } from './cfop';
import { conferirServicos } from './servicosConferencia';
import { conferirConta, resultadoDaConta, semPendencias, soPendenciasQuePassam, totaisVerificacao, type LinhaRazao } from './verificarConta';
import { planilhaVerificacao } from './verificarContaPlanilha';
import { composicaoDiferenca } from './verificarContaTela';

const COMPRA = 'Compra para comercialização';
const base = (entradas = [nota('1102', '6', 100, '100'), nota('1102', '6', 300, '101')], nomeConta = 'Compras de Mercadorias') => empresa({
  contas: [conta('66005', nomeConta), conta('66006', nomeConta + ' Filial'), conta('31122', 'Uso e Consumo')],
  entradas,
  naturezaConta: { [COMPRA]: ['66005'], 'Uso e Consumo': ['31122'] },
});
const conferir = (e: ReturnType<typeof base>, linhas: LinhaRazao[]) =>
  conferirConta({ empresa: e, contas: [e.contas[0]], razaoPorConta: { 66005: linhas }, cfopGrupo: COMPRA, servTipo: null });
const texto = (txt: string, valor: number, sinal: 1 | -1 = 1): LinhaRazao => ({ txt, data: '05/07/2026', valor, sinal, contra: '' });

describe('nota lançada por menos', () => {
  it('a de 100 lançada por 10 é pendência e explica a diferença inteira', () => {
    const r = conferir(base(), [linha('100', 10), linha('101', 300)]);
    expect(r.valorMenor?.map(v => [v.numero, v.lancado, v.falta])).toEqual([['100', 10, 90]]);
    expect(semPendencias(r)).toBe(false);
    expect(soPendenciasQuePassam(r)).toBe(false);
    expect([totaisVerificacao(r).diferenca, totaisVerificacao(r).semExplicacao]).toEqual([90, 0]);
    expect(composicaoDiferenca(r).find(i => i.rotulo === 'Lançadas por menos')?.valor).toBe(90);
    const wb = XLSX.read(planilhaVerificacao(r, { empresa: 'EMPRESA DE TESTE LTDA', periodo: '' }), { type: 'array' });
    const resumo = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Resumo, { header: 1 });
    expect(resumo.find(l => l[0] === 'Lançadas por menos')).toEqual(['Lançadas por menos', 90, 1]);
    expect(XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets['Lançadas por menos'], { header: 1 })[1]).toEqual(expect.arrayContaining([100, 10, 90]));
  });
  it('a aba da conta em que ela está também mostra a pendência', () => {
    const r = conferir(base(), [linha('100', 10), linha('101', 300)]);
    const cod = r.linhas[0].conta || '';
    expect(r.valorMenor?.[0].contas).toEqual(cod ? [cod] : []);
    if (cod) expect(resultadoDaConta(r, cod).pendencias).toBe(90);
  });
  it('o ICMS-ST em linha própria, do mesmo lado, é parte da nota', () => {
    const r = conferir(base(), [linha('100', 100), linha('101', 264), texto('ICMS-ST s/ NF 101', 36, linha('101', 1).sinal)]);
    expect([r.valorMenor, totaisVerificacao(r).diferenca, totaisVerificacao(r).semExplicacao, semPendencias(r)]).toEqual([[], 0, 0, true]);
  });
  it('lançada em duas parcelas que somam o valor: sem pendências', () => {
    expect(semPendencias(conferir(base(), [linha('100', 100), linha('101', 120), linha('101', 180)]))).toBe(true);
  });
  it('uma linha que cita as duas notas, pela soma: sem pendências', () => {
    const r = conferir(base([nota('1102', '6', 100, '100'), nota('1102', '6', 300, '101')]), [texto('pagamento NF 100 e 101', 400)]);
    expect([r.valorMenor, semPendencias(r)]).toEqual([[], true]);
  });
  it('lançada inteira com o ICMS a recuperar creditado à parte: sem pendências', () => {
    const r = conferir(base(), [linha('100', 100), linha('101', 300), texto('ICMS a Recuperar s/ NF 101', 36, -1)]);
    expect([r.valorMenor, totaisVerificacao(r).semExplicacao, semPendencias(r)]).toEqual([[], 0, true]);
  });
  it('dividida entre as duas contas conferidas juntas: sem pendências', () => {
    const e = base();
    const r = conferirConta({ empresa: e, contas: [e.contas[0], e.contas[1]], razaoPorConta: { 66005: [linha('100', 100), linha('101', 100)], 66006: [linha('101', 200)] }, cfopGrupo: COMPRA, servTipo: null });
    expect([r.valorMenor, semPendencias(r)]).toEqual([[], true]);
  });
  it('nota com dois CFOPs em contas diferentes: cada conta com o seu item, sem pendências', () => {
    const e = base([nota('1102', '6', 400, '200'), nota('1556', '215', 50, '200')]);
    const r = conferir(e, [linha('200', 400)]);
    expect([r.valorMenor, semPendencias(r)]).toEqual([[], true]);
  });
  it('nota marcada "Não vai para o Contábil" não é cobrada', () => {
    const agua = nota('1102', '6', 80, '900');
    const e0 = base([nota('1102', '6', 100, '100'), agua]);
    const e = marcarNotaNaoContabil(e0, chaveNota(agua), true, 'água', new Date(2026, 6, 31));
    const r = conferir(e, [linha('100', 100)]);
    expect([r.foraDoContabil?.length, semPendencias(r)]).toEqual([1, true]);
  });
  it('conta de adiantamento e Caixa só procuram as notas: o valor não é cobrado', () => {
    for (const nome of ['Adiantamento a Fornecedores', 'Caixa']) {
      const r = conferir(base(undefined, nome), [linha('100', 10), linha('101', 300), texto('outro assunto', 999)]);
      expect([r.valorMenor, semPendencias(r)]).toEqual([[], true]);
    }
  });
  it('bem do ativo lançado por menos não passa; só faltando continua passando', () => {
    const e = base([nota('1551', '6', 1000, '500')]);
    const comp = 'Compra de bem para o ativo imobilizado';
    const chave = Object.keys(e.naturezaConta)[0];
    const com = { ...e, naturezaConta: { ...e.naturezaConta, [chave]: [], [comp]: ['66005'] } };
    const rodar = (linhas: LinhaRazao[]) => {
      const cfopGrupo = comp;
      return conferirConta({ empresa: com, contas: [com.contas[0]], razaoPorConta: { 66005: linhas }, cfopGrupo, servTipo: null });
    };
    expect(soPendenciasQuePassam(rodar([linha('500', 100)]))).toBe(false);
    expect(soPendenciasQuePassam(rodar([]))).toBe(true);
  });
  it('nota com dois CFOPs de contas diferentes lançada num total só: a diferença sem explicação é pendência', () => {
    const r = conferir(base([nota('1102', '6', 400, '200'), nota('1556', '215', 50, '200')]), [linha('200', 450)]);
    expect([r.valorMenor, totaisVerificacao(r).semExplicacao, semPendencias(r)]).toEqual([[], -50, false]);
  });
  it('honorário a pagar sem nota não é pendência', () => {
    const nome = 'NILMA CONTABILIDADE LTDA';
    const e = empresa({ contas: [conta('31200', 'Honorários')], servTomados: [servico('555', nome, 500, '42')], naturezaConta: { 'serv|tomados|cat:honorario': ['31200'] } });
    const r = conferirConta({ empresa: e, contas: e.contas, razaoPorConta: { 31200: [linha('555', 500), texto('Honorários a pagar 07/2026', 500)] }, cfopGrupo: null, servTipo: 'tomados' });
    expect([r.honorarioSemNota?.length, r.valorMenor, semPendencias(r)]).toEqual([1, [], true]);
  });
});

describe('contas em comum nos serviços', () => {
  const montar = (contasDoTelefone: string[]) => empresa({
    contas: [conta('31101', 'Serviços A', 300), conta('31102', 'Serviços B', 200)],
    servTomados: [servico('1', 'PRESTADOR UM', 300, '503'), servico('2', 'PRESTADOR DOIS', 200, '503')],
    naturezaConta: { 'serv|tomados|*': ['31101'], 'serv|tomados|cat:telefone': contasDoTelefone },
    servCat: { tomados: { 'prestador dois': { cat: 'telefone', nome: 'PRESTADOR DOIS' } } },
  });
  const saldo = (cs: string[]) => conferirServicos(montar(cs), 'tomados', FILTRO_MOVIMENTO_VAZIO, 'nome').saldo
    .map(l => [l.contas.join('+'), l.somaNotas, l.saldo, l.situacao.tipo, l.qtdNotas]);
  it('a conta em comum junta os dois grupos e o saldo conta uma vez só', () => {
    expect(saldo(['31101', '31102'])).toEqual([['31101+31102', 500, 500, 'ok', 2]]);
  });
  it('o grupo que já tem todas as contas entra na soma, não some', () => {
    const e = empresa({
      contas: [conta('31101', 'A', 10), conta('31102', 'B', 20), conta('31103', 'C', 40)],
      servTomados: [servico('1', 'PRESTADOR UM', 10, '503'), servico('2', 'PRESTADOR DOIS', 20, '503'), servico('3', 'PRESTADOR TRES', 40, '503')],
      naturezaConta: { 'serv|tomados|*': ['31101', '31102'], 'serv|tomados|cat:telefone': ['31102', '31103'], 'serv|tomados|cat:internet': ['31101', '31102', '31103'] },
      servCat: { tomados: { 'prestador dois': { cat: 'telefone', nome: 'PRESTADOR DOIS' }, 'prestador tres': { cat: 'internet', nome: 'PRESTADOR TRES' } } },
    });
    expect(conferirServicos(e, 'tomados', FILTRO_MOVIMENTO_VAZIO, 'nome').saldo.map(l => [l.contas.join('+'), l.somaNotas, l.qtdNotas])).toEqual([['31101+31102+31103', 70, 3]]);
  });
  it('sem conta em comum, cada grupo continua na sua linha', () => {
    expect(saldo(['31102'])).toEqual([['31101', 300, 300, 'ok', 1], ['31102', 200, 200, 'ok', 1]]);
  });
});
