// A virada do ano no Drive (30/12/2026): a raiz pode ser do ano atual ou do anterior; o outro fica em raiz-AAAA. Dados inventados.
import { describe, expect, it } from 'vitest';
import { anoAindaNaoLido, clientesDosAnos, ehAnoAindaNaoLido, MAPA_VAZIO, mapaDaRaiz, outroAnoAoVivo, pastaDaEmpresaNosAnos } from '.';

const cliente = (codigo: string, ano: string) => ({ id: codigo + '-' + ano, codigo, nome: 'EMPRESA ' + codigo, nomePasta: codigo + ' - EMPRESA ' + codigo });
const raiz = mapaDaRaiz({ pastaNome: '2026', pastaId: 'p26', anos: [{ nome: '2027', id: 'p27' }, { nome: '2025', id: 'p25' }], clientes: [cliente('1', '2026'), cliente('2', '2026')] });
const novo = mapaDaRaiz({ pastaNome: '2027', pastaId: 'p27', clientes: [cliente('2', '2027'), cliente('3', '2027')] });
const mapa = (ano?: string) => (ano === '2027' ? novo : raiz);

describe('a lista de clientes na virada', () => {
  it('em dezembro só a raiz: o ano anterior, congelado, não traz empresa que já saiu', () => {
    const congelado = mapaDaRaiz({ pastaNome: '2025', pastaId: 'p25', clientes: [cliente('8', '2025')] });
    const m = (ano?: string) => (ano === '2025' ? congelado : raiz);
    expect(outroAnoAoVivo(m, new Date(2026, 11, 31))).toEqual({ ano: '', clientes: [], carregado: true });
    expect(clientesDosAnos(m, new Date(2026, 11, 31))).toBe(raiz.clientes);
  });
  it('em abril, com a raiz já no ano novo, a empresa que só tem pasta no anterior continua', () => {
    const raiz27 = mapaDaRaiz({ pastaNome: '2027', pastaId: 'p27', anos: [{ nome: '2026', id: 'p26' }], clientes: [cliente('2', '2027')] });
    const vivo26 = mapaDaRaiz({ pastaNome: '2026', pastaId: 'p26', varreduraEm: '2027-04-02T06:00:00Z', clientes: [cliente('1', '2026'), cliente('2', '2026')] });
    const m = (ano?: string) => (ano === '2026' ? vivo26 : raiz27);
    const abril = new Date(2027, 3, 2);
    expect(clientesDosAnos(m, abril).map(c => c.id)).toEqual(['2-2027', '1-2026']);
    expect(pastaDaEmpresaNosAnos(m, 1, abril)).toMatchObject({ pasta: { id: '1-2026' }, ano: '2026', carregado: true });
  });
  it('a pasta de uma empresa: a da raiz, a do outro ano, e nenhuma', () => {
    const jan = new Date(2027, 0, 5);
    expect(pastaDaEmpresaNosAnos(mapa, 2, jan)).toMatchObject({ pasta: { id: '2-2026' }, ano: '' });
    expect(pastaDaEmpresaNosAnos(mapa, 3, jan)).toMatchObject({ pasta: { id: '3-2027' }, ano: '2027' });
    expect(pastaDaEmpresaNosAnos(mapa, 4, jan)).toEqual({ pasta: null, ano: '', carregado: true });
    expect(pastaDaEmpresaNosAnos(mapa, null, jan)).toEqual({ pasta: null, ano: '', carregado: true });
    // o mapa do outro ano ainda chegando: espera, não diz que não há pasta
    expect(pastaDaEmpresaNosAnos(ano => (ano ? MAPA_VAZIO : raiz), 3, jan)).toEqual({ pasta: null, ano: '', carregado: false });
  });
  it('em janeiro, entra a empresa que só tem pasta no ano novo; sem repetir a que está nos dois', () => {
    expect(clientesDosAnos(mapa, new Date(2027, 0, 5)).map(c => c.id)).toEqual(['1-2026', '2-2026', '3-2027']);
  });
  it('a pasta do ano novo ainda não existe: segue com a raiz, sem pedir o outro mapa', () => {
    const pedidos: (string | undefined)[] = [];
    const m = (ano?: string) => { pedidos.push(ano); return { ...raiz, anos: [] }; };
    expect(clientesDosAnos(m, new Date(2027, 0, 1))).toBe(raiz.clientes);
    expect(pedidos.filter(Boolean)).toEqual([]);
  });
  it('o aviso do ano sem mapa é reconhecido, e outro erro não', () => {
    expect(ehAnoAindaNaoLido(new Error(anoAindaNaoLido('2027')))).toBe(true);
    expect(ehAnoAindaNaoLido(new Error('sem internet'))).toBe(false);
  });
});
