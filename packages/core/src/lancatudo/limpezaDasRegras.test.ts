// 18/12/2026: limpar as regras pela conferência (apagar em lote, juntar e desfazer). Dados inventados.
import { describe, expect, it } from 'vitest';
import { conferirRegras } from './regras/conferenciaDasRegras';
import { configDoDocumento, documentoDaConfig, documentoDasLimpezas, limpezasDoDocumento } from './regras/documento';
import {
  apagarComLimpeza, bytesDoDocumento, desfazerLimpeza, juntarRegras, limpezasParaGravar, loteParaDesfazer, podarLimpezas, repetidasSeguras, semLinhaNoMes,
  type DadosDaLimpeza,
} from './regras/limpezaDasRegras';
import type { ConfigDoLancatudo, LimpezaDasRegras, RegraDoLancatudo } from './tipos';

let n = 0;
const regra = (r: Partial<RegraDoLancatudo>): RegraDoLancatudo => ({
  id: 'r' + ++n, tipo: 'historico', expressao: '', sentido: 'saida', conta: '31303', comHistoricoDoExtrato: false, criadaEm: '2026-01-01', por: 'Ana', ...r,
});
const config = (regras: RegraDoLancatudo[]): ConfigDoLancatudo => ({ regras, lembradas: {} });
const AGORA = new Date('2026-12-18T12:00:00Z');
const seguras = (regras: RegraDoLancatudo[], d: Partial<DadosDaLimpeza> = {}) => {
  const dados: DadosDaLimpeza = { banco: 'b1', bancos: ['b1'], ...d };
  const doBanco = regras.filter(r => !r.banco || r.banco === dados.banco);
  return repetidasSeguras(config(regras), conferirRegras(config(doBanco), dados), dados);
};

describe('as repetidas que dá para apagar', () => {
  it('a repetida que outra já faz sai', () => {
    const curta = regra({ expressao: 'PAGTO NFE', conta: '21001', banco: 'b1' });
    const longa = regra({ expressao: 'PAGTO NFE 1234 LOJA ALFA', conta: '21001', banco: 'b1' });
    expect(seguras([curta, longa])).toEqual([longa.id]);
  });

  it('a repetida que muda uma linha do mês (com comprovante) fica', () => {
    const curta = regra({ expressao: 'PIX ENVIADO', conta: '21001', banco: 'b1' });
    const longa = regra({ expressao: 'PIX ENVIADO*LOJA ALFA', conta: '21001', banco: 'b1' });
    // com o nome do comprovante, só a longa e a de favorecido (de outra conta) casam; sem a longa, a de favorecido vence
    const outra = regra({ tipo: 'favorecido', expressao: 'LOJA ALFA', conta: '41001', banco: 'b1' });
    const linhas = [{ historico: 'PIX ENVIADO', valor: -1000, comprovante: { favorecido: 'LOJA ALFA', documento: '' } }];
    const ids = seguras([curta, longa, outra], { linhas });
    expect(ids).not.toContain(longa.id);
  });

  it('a geral é conferida em cada conta bancária (a do banco vence a geral: lá nada muda)', () => {
    const geral = regra({ expressao: 'TARIFA PACOTE', conta: '31303' });
    const cobre = regra({ expressao: 'TARIFA', conta: '31303' });
    const doB2 = regra({ expressao: 'TARIFA', conta: '35003', banco: 'b2' });
    expect(seguras([geral, cobre, doB2], { bancos: ['b1', 'b2'], linhasDosOutros: { b2: [] } })).toEqual([geral.id]);
  });

  it('a geral que muda uma linha do mês fica', () => {
    const geral = regra({ expressao: 'MERCADO CENTRAL', conta: '31303' });
    const cobre = regra({ expressao: 'MERCADO', conta: '31303' });
    // na 1ª linha a geral vence (casa menos linhas); sem ela, vence a de outra conta, mais longa que "MERCADO"
    const outra = regra({ expressao: 'MERCADO*ZONA SUL', conta: '35003' });
    const linhas = [{ historico: 'MERCADO CENTRAL ZONA SUL', valor: -900 }, { historico: 'MERCADO ZONA SUL', valor: -500 }];
    expect(seguras([geral, cobre, outra], { bancos: ['b1', 'b2'], linhasDosOutros: { b2: [] }, linhas })).toEqual([]);
    // a linha pode ser de outra conta bancária
    expect(seguras([geral, cobre, outra], { bancos: ['b1', 'b2'], linhasDosOutros: { b2: linhas } })).toEqual([]);
    // sem as linhas da outra conta, a geral não sai
    expect(seguras([geral, cobre, outra], { bancos: ['b1', 'b2'] })).toEqual([]);
    // sem as linhas do mês, ela é repetida segura
    expect(seguras([geral, cobre, outra], { bancos: ['b1', 'b2'], linhasDosOutros: { b2: [] } })).toEqual([geral.id]);
  });

  it('a cadeia b → a → c não apaga as duas por razões que se anulam', () => {
    const c = regra({ expressao: 'TARIFA', conta: '31303', banco: 'b1' });
    const a = regra({ expressao: 'TARIFA PIX', conta: '31303', banco: 'b1' });
    const b = regra({ expressao: 'TARIFA PIX ENVIADO', conta: '31303', banco: 'b1' });
    const ids = seguras([c, a, b]);
    expect(ids).toContain(b.id);
    // depois de tirar b, a continua coberta por c: sai também, e c fica
    expect(ids).not.toContain(c.id);
  });

  it('a da aplicação automática nunca sai', () => {
    const ap = regra({ expressao: 'APLIC', descricao: 'Aplicação automática (aplicação)', conta: '11201', banco: 'b1' });
    const r = apagarComLimpeza(config([ap]), [ap.id], 'repetidas', 'apagou 1', AGORA, 'Ana');
    expect(r).toBeNull();
    // pela lixeira, sai (e volta pelo Desfazer)
    const m = apagarComLimpeza(config([ap]), [ap.id], 'manual', 'apagou "APLIC"', AGORA, 'Ana')!;
    expect(m.config.regras).toHaveLength(0);
    expect(m.lote.apagadas.map(x => x.id)).toEqual([ap.id]);
  });
});

describe('as de número que não se repete', () => {
  it('sai só a que não pegou linha do mês, só da conta bancária aberta', () => {
    const pegou = regra({ expressao: 'PAGTO NF 778899', conta: '21001', banco: 'b1' });
    const nao = regra({ expressao: 'PAGTO NF 112233', conta: '21001', banco: 'b1' });
    const geral = regra({ expressao: 'PAGTO NF 445566', conta: '21001' });
    const regras = [pegou, nao, geral];
    const d: DadosDaLimpeza = { banco: 'b1', bancos: ['b1', 'b2'], linhas: [{ historico: 'PAGTO NF 778899', valor: -500 }] };
    const ids = semLinhaNoMes(config(regras), conferirRegras(config(regras), d), d);
    expect(ids).toEqual([nao.id]);
    // com as linhas da outra conta: a geral sai, a não ser que pegue linha lá
    const comOutra = { ...d, linhasDosOutros: { b2: [{ historico: 'TARIFA', valor: -100 }] } };
    expect(semLinhaNoMes(config(regras), conferirRegras(config(regras), comOutra), comOutra).sort()).toEqual([nao.id, geral.id].sort());
    const pegaLa = { ...d, linhasDosOutros: { b2: [{ historico: 'PAGTO NF 445566', valor: -100 }] } };
    expect(semLinhaNoMes(config(regras), conferirRegras(config(regras), pegaLa), pegaLa)).toEqual([nao.id]);
    // com uma conta bancária só, a geral também
    const so = { ...d, bancos: ['b1'] };
    expect(semLinhaNoMes(config(regras), conferirRegras(config(regras), so), so).sort()).toEqual([nao.id, geral.id].sort());
  });
});

describe('juntar a mesma expressão numa conta', () => {
  it('apaga a coberta e troca a conta da que só ela cobria', () => {
    const fica = regra({ expressao: 'ESTORNO', sentido: 'saida', conta: '1', banco: 'b1' });
    const sai = regra({ expressao: 'ESTORNO', sentido: 'saida', conta: '2', banco: 'b1' });
    const troca = regra({ expressao: 'ESTORNO', sentido: 'ambos', conta: '3', banco: 'b1' });
    const r = juntarRegras(config([fica, sai, troca]), [fica.id, sai.id, troca.id], '1', AGORA, 'Bia')!;
    expect(r.config.regras.map(x => x.id)).toEqual([fica.id, troca.id]);
    expect(r.config.regras[1]).toMatchObject({ conta: '1', alteradaPor: 'Bia' });
    expect(r.lote.apagadas.map(x => x.id)).toEqual([sai.id]);
    expect(r.lote.alteradas?.[0].antes.conta).toBe('3');
    expect(r.mexidas.sort()).toEqual([sai.id, troca.id].sort());
    expect(r.config.ultimaLimpeza).toMatchObject({ quantas: 2, texto: 'juntou "ESTORNO" na 1' });
  });

  it('não mexe na geral quando a escolhida é de uma conta bancária', () => {
    const doBanco = regra({ expressao: 'ESTORNO', conta: '1', banco: 'b1' });
    const geral = regra({ expressao: 'ESTORNO', conta: '2' });
    expect(juntarRegras(config([doBanco, geral]), [doBanco.id, geral.id], '1', AGORA, 'Bia')).toBeNull();
    // escolhida a geral, a do banco sai (a geral já cobre)
    const r = juntarRegras(config([doBanco, geral]), [doBanco.id, geral.id], '2', AGORA, 'Bia')!;
    expect(r.config.regras.map(x => x.id)).toEqual([geral.id]);
  });

  it('a geral continua valendo nos outros bancos quando só a do banco a cruza', () => {
    const geralEntrada = regra({ expressao: 'ESTORNO', sentido: 'entrada', conta: '1' });
    const saidaB1 = regra({ expressao: 'ESTORNO', sentido: 'saida', conta: '1', banco: 'b1' });
    const geralSaida = regra({ expressao: 'ESTORNO', sentido: 'saida', conta: '2' });
    const ids = [geralEntrada.id, saidaB1.id, geralSaida.id];
    expect(juntarRegras(config([geralEntrada, saidaB1, geralSaida]), ids, '1', AGORA, 'Bia')).toBeNull();
  });

  it('não junta favorecido com histórico: troca a conta em vez de apagar', () => {
    const hist = regra({ expressao: 'LOJA ALFA', conta: '1', banco: 'b1' });
    const fav = regra({ expressao: 'LOJA ALFA', tipo: 'favorecido', conta: '2', banco: 'b1' });
    const r = juntarRegras(config([hist, fav]), [hist.id, fav.id], '1', AGORA, 'Bia')!;
    expect(r.lote.apagadas).toHaveLength(0);
    expect(r.config.regras.find(x => x.id === fav.id)?.conta).toBe('1');
  });

  it('sem regra na conta escolhida, nada', () => {
    const a = regra({ expressao: 'X', conta: '1' });
    expect(juntarRegras(config([a]), [a.id], '9', AGORA, 'Bia')).toBeNull();
  });
});

describe('desfazer', () => {
  it('volta as apagadas e as alteradas, também depois da ida e volta pelo banco', () => {
    const fica = regra({ expressao: 'ESTORNO', sentido: 'saida', conta: '1', banco: 'b1' });
    const sai = regra({ expressao: 'ESTORNO', sentido: 'saida', conta: '2', banco: 'b1', historico: 'Estorno' });
    const troca = regra({ expressao: 'ESTORNO', sentido: 'ambos', conta: '3', banco: 'b1', codHistorico: '12' });
    const r = juntarRegras(config([fica, sai, troca]), [fica.id, sai.id, troca.id], '1', AGORA, 'Bia')!;
    // a config e o lote passam pelo documento (a ordem dos campos muda)
    const relida = configDoDocumento(documentoDaConfig(r.config));
    expect(relida.ultimaLimpeza?.id).toBe(r.lote.id);
    const [lote] = limpezasDoDocumento(documentoDasLimpezas([r.lote]));
    const d = desfazerLimpeza(relida, lote);
    expect(d.voltaram).toBe(2);
    expect(d.ficaram).toBe(0);
    expect(d.config.regras.find(x => x.id === troca.id)?.conta).toBe('3');
    expect(d.config.regras.some(x => x.id === sai.id)).toBe(true);
    expect(d.config.ultimaLimpeza).toBeUndefined();
  });

  it('não volta a alterada mexida depois nem duplica o id recriado', () => {
    const fica = regra({ expressao: 'ESTORNO', sentido: 'saida', conta: '1', banco: 'b1' });
    const troca = regra({ expressao: 'ESTORNO', sentido: 'ambos', conta: '3', banco: 'b1' });
    const r = juntarRegras(config([fica, troca]), [fica.id, troca.id], '1', AGORA, 'Bia')!;
    const mexida = { ...r.config, regras: r.config.regras.map(x => (x.id === troca.id ? { ...x, conta: '7' } : x)) };
    expect(desfazerLimpeza(mexida, r.lote)).toMatchObject({ voltaram: 0, ficaram: 1 });

    const a = regra({ expressao: 'TARIFA', banco: 'b1' });
    const ap = apagarComLimpeza(config([a]), [a.id], 'manual', 'apagou "TARIFA"', AGORA, 'Ana')!;
    const recriada = { ...ap.config, regras: [a] };
    const d = desfazerLimpeza(recriada, ap.lote, { id: 'lx', em: '2026-12-01T00:00:00Z', por: 'Ana', texto: 'antes', quantas: 1 });
    expect(d.config.regras).toHaveLength(1);
    expect(d.ficaram).toBe(1);
    expect(d.config.ultimaLimpeza?.id).toBe('lx');
  });

  it('o Desfazer pega a última limpeza no prazo', () => {
    const lote = (id: string, em: string): LimpezaDasRegras => ({ id, em, por: 'Ana', tipo: 'manual', texto: id, apagadas: [regra({ expressao: id })] });
    const lotes = [lote('novo', '2026-12-17T00:00:00Z'), lote('velho', '2026-12-01T00:00:00Z')];
    expect(loteParaDesfazer(lotes, AGORA)).toMatchObject({ lote: { id: 'novo' }, resto: [{ id: 'velho' }] });
    expect(loteParaDesfazer([lote('antigo', '2026-10-01T00:00:00Z')], AGORA)).toBeNull();
  });
});

describe('o documento das limpezas', () => {
  const lote = (id: string, em: string, quantas: number): LimpezaDasRegras =>
    ({ id, em, por: 'Ana', tipo: 'repetidas', texto: id, apagadas: Array.from({ length: quantas }, (_, i) => regra({ expressao: 'TEXTO ' + i })) });

  it('poda por 30 dias, 20 lotes e 800 regras (o mais novo fica sempre)', () => {
    expect(podarLimpezas([lote('a', '2026-12-10T00:00:00Z', 1), lote('b', '2026-11-01T00:00:00Z', 1)], AGORA).map(l => l.id)).toEqual(['a']);
    const vinte = Array.from({ length: 25 }, (_, i) => lote('x' + i, '2026-12-15T00:00:00Z', 1));
    expect(podarLimpezas(vinte, AGORA)).toHaveLength(20);
    expect(podarLimpezas([lote('g', '2026-12-17T00:00:00Z', 700), lote('h', '2026-12-16T00:00:00Z', 200)], AGORA).map(l => l.id)).toEqual(['g']);
    expect(podarLimpezas([lote('enorme', '2026-12-17T00:00:00Z', 900)], AGORA)).toHaveLength(1);
  });

  it('acima do limite de bytes, sai o mais velho; só o novo já passando, não grava', () => {
    const grande = (id: string) => ({ ...lote(id, '2026-12-17T00:00:00Z', 1), texto: 'é'.repeat(300_000) });
    const r = limpezasParaGravar([grande('a')], grande('b'), AGORA, documentoDasLimpezas);
    expect(r?.map(l => l.id)).toEqual(['b']);
    const enorme = { ...lote('c', '2026-12-17T00:00:00Z', 1), texto: 'é'.repeat(500_000) };
    expect(limpezasParaGravar([], enorme, AGORA, documentoDasLimpezas)).toBeNull();
    expect(bytesDoDocumento({ t: 'é' })).toBe(JSON.stringify({ t: 'é' }).length + 1);
  });

  it('a regra relida guarda quem alterou', () => {
    const r = regra({ expressao: 'X', alteradaEm: '2026-12-18T00:00:00Z', alteradaPor: 'Bia' });
    expect(configDoDocumento(documentoDaConfig(config([r]))).regras[0]).toMatchObject({ alteradaEm: '2026-12-18T00:00:00Z', alteradaPor: 'Bia' });
  });
});
