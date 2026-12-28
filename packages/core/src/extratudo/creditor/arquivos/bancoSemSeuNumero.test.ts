import { describe, expect, it } from 'vitest';
import { avisosDoImpresso } from '../regras/conferencia';
import { soOsTitulosDoMes } from '../regras/automatico';
import { historicoNfCliente } from '../regras/lancamentos';
import { relatorioDosItens } from './banco';

const it_ = (texto: string, x: number, y: number, largura: number) => ({ texto, x, y, largura });
const cabecalho = [
  it_('Sacado', 86, 136, 28), it_('Nosso Número', 181, 136, 57), it_('Seu Número', 263, 136, 47), it_('Vencimento', 423, 136, 45),
  it_('Valor (R$)', 539, 136, 38), it_('Vlr. Mora Vlr. Desc. ', 581, 136, 75), it_('Vlr. Outros', 657, 131, 41), it_('Dt. Liquid.', 709, 136, 39), it_('Vlr. Cobrado', 761, 136, 48),
];
const linha = (y: number, nome: string, nosso: string, seu: string, valor: string) => [
  it_(nome, 31, y, 60), it_(nosso, 215, y, 29), ...(seu ? [it_(seu, 294, y, 31)] : []), it_('10/08/2026', 426, y, 40),
  it_(valor, 547, y, 31), it_('10/08/2026', 708, y, 40), it_(valor, 781, y, 31),
];
const totais = (valor: string, qtd: string) => [
  it_(valor, 764, 260, 50), it_('Total de Valores do grupo:', 583, 260, 118), it_(qtd, 803, 275, 11), it_('Total de Registros do grupo:', 575, 275, 126),
];
const pagina = (passo: number, seu: string) => [
  ...cabecalho, ...linha(161, 'PADARIA ALFA', '10-1', '101', '100,00'), ...linha(161 + passo, 'OFICINA BETA', '11-2', seu, '200,00'),
  ...linha(161 + 2 * passo, 'ACOUGUE GAMA', '12-3', '103', '300,00'), ...totais('600,00', '3'),
];

describe('PDF do Sicoob: título sem número no Seu Número (28/12/2026)', () => {
  it.each([[28, 'AVULSO'], [28, ''], [11, 'AVULSO'], [11, '']])('linhas a %i px, Seu Número "%s": o título entra, sem número inventado', (passo, seu) => {
    const r = relatorioDosItens([pagina(passo as number, seu as string)])!;
    expect(r.grupos.flatMap(g => g.titulos).map(t => [t.sacado, t.nossoNumero, t.nf, t.valor])).toEqual([
      ['PADARIA ALFA', '10-1', '101', 100], ['OFICINA BETA', '11-2', '', 200], ['ACOUGUE GAMA', '12-3', '103', 300],
    ]);
    expect(avisosDoImpresso(r)).toEqual([]);
  });

  it('sem número, o histórico leva só o cliente', () => {
    expect(historicoNfCliente(relatorioDosItens([pagina(28, '')])!.grupos[0].titulos[1])).toBe('OFICINA BETA');
  });

  it('quantidade e total lidos diferentes do impresso: avisa', () => {
    const faltando = pagina(28, '101').filter(i => i.y !== 189);
    const a = avisosDoImpresso(relatorioDosItens([faltando])!);
    expect(a).toHaveLength(1);
    expect(a[0]).toContain('2 de 3');
    expect(a[0]).toContain('400,00');
    expect(a[0]).toContain('600,00');
  });

  it('relatório cortado por mês ou sem total impresso: não avisa', () => {
    const faltando = relatorioDosItens([pagina(28, '101').filter(i => i.y !== 189)])!;
    faltando.grupos[0].titulos[0].liquidacao = '01/07/2026';
    expect(avisosDoImpresso(soOsTitulosDoMes(faltando, '2026-08'))).toEqual([]);
    expect(avisosDoImpresso(relatorioDosItens([pagina(28, '101').filter(i => i.y < 250)])!)).toEqual([]);
  });
});
