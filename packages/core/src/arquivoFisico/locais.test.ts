import { describe, expect, it } from 'vitest';
import {
  adicionarEnvelopes, buscar, codigoDoLugar, FILTRO_VAZIO, htmlDasEtiquetasDasFileiras, htmlDasPlacasDasPrateleiras, lerLugar, linkDoLugar, lugares, montarCaixa,
  quantidadeDeLugares, rotuloDoLugar,
} from './index';

describe('os lugares do arquivo', () => {
  it('6 prateleiras de 6 fileiras, em ordem', () => {
    const ls = lugares(6, 6);
    expect(ls).toHaveLength(36);
    expect(ls[0]).toEqual({ prateleira: 1, fileira: 1 });
    expect(ls[6]).toEqual({ prateleira: 2, fileira: 1 });
    expect(ls[35]).toEqual({ prateleira: 6, fileira: 6 });
  });

  it('o rótulo, o código e a leitura de volta', () => {
    const l = { prateleira: 3, fileira: 2 };
    expect(rotuloDoLugar(l)).toBe('Prateleira 3 · Fileira 2');
    expect(codigoDoLugar(l)).toBe('P3-F2');
    expect(lerLugar('Prateleira 3 · Fileira 2')).toEqual(l);
    expect(lerLugar('prateleira 3, fileira 2')).toEqual(l);
    expect(lerLugar(' p3-f2 ')).toEqual(l);
    expect(lerLugar('Estante B')).toBeNull();
    expect(lerLugar('Prateleira 0 · Fileira 2')).toBeNull();
  });

  it('as quantidades da tela, de 1 ao teto', () => {
    expect(quantidadeDeLugares('8', 6, 30)).toBe(8);
    expect(quantidadeDeLugares('', 6, 30)).toBe(6);
    expect(quantidadeDeLugares(0, 6, 30)).toBe(6);
    expect(quantidadeDeLugares(99, 6, 30)).toBe(30);
  });

  it('o QR da fileira abre a lista das caixas daquele lugar', () => {
    expect(linkDoLugar('https://nads.exemplo/', { prateleira: 1, fileira: 3 })).toBe('https://nads.exemplo/tarefas/arquivo-fisico/caixas?local=Prateleira%201%20%C2%B7%20Fileira%203');
  });

  it('a busca pelo lugar exato (a Fileira 1 não pega a Fileira 10)', () => {
    const base = { codigo: 1, nome: 'A EXEMPLO', tipo: 'PJ-F', departamento: 'Fiscal' as const, ano: 2026, arquivadaEm: '2026-11-19', observacoes: '' };
    const em = (numero: number, local: string) => adicionarEnvelopes(montarCaixa({ ...base, numero, local }, 'x', 'agora'), ['2026-01'], 'Fiscal', '', 'x', 'agora').caixa;
    const cs = [em(1, 'Prateleira 1 · Fileira 1'), em(2, 'Prateleira 1 · Fileira 10'), em(3, 'prateleira 1 · fileira 1'), em(4, 'P1-F1'), em(5, 'Prateleira 1, Fileira 1')];
    expect(buscar(cs, { ...FILTRO_VAZIO, local: 'Prateleira 1 · Fileira 1' }).map(a => a.caixa.numero)).toEqual([1, 3, 4, 5]);
  });
});

describe('a impressão das prateleiras', () => {
  it('uma placa por folha', () => {
    const html = htmlDasPlacasDasPrateleiras({ prateleiras: [1, 2, 3], fileiras: 6, logo: { definicao: '<svg id="d"></svg>', uso: '<svg id="u"></svg>' } });
    expect(html.match(/<section class="pagina">/g)).toHaveLength(3);
    expect(html).toContain('<div class="pl-num">3</div>');
    expect(html).toContain('Fileiras 1 a 6');
    // a folha em pé, com a placa girada nela (a impressora do escritório ignora a folha deitada)
    expect(html).toContain('size:A4 portrait;margin:0');
    expect(html).toContain('transform:rotate(90deg)');
    expect(html).not.toContain('landscape');
  });

  it('oito fileiras por folha, com o QR de cada uma', () => {
    const ls = lugares(6, 6);
    const html = htmlDasEtiquetasDasFileiras({ lugares: ls, qr: { 'P2-F4': '<svg id="q24"></svg>' } });
    expect(html.match(/<section class="pagina">/g)).toHaveLength(5);
    expect(html.match(/class="fi"/g)).toHaveLength(36);
    expect(html).toContain('<svg id="q24"></svg>');
    expect(html).toContain('PRATELEIRA 6');
    expect(html).toContain('P6-F6');
  });

  it('as fileiras sem margem no papel (senão o Chrome imprime a data e o endereço), com a grade no mesmo lugar', () => {
    const html = htmlDasEtiquetasDasFileiras({ lugares: lugares(2, 8), qr: {} });
    expect(html).toContain('@page{size:A4 portrait;margin:0}');
    expect(html).toContain('*{box-sizing:border-box}');
    const pagina = /\.pagina\{width:(\d+)mm;height:(\d+)mm;padding:(\d+)mm;overflow:hidden\}/.exec(html);
    const grade = /\.grade\{display:grid;grid-template-columns:(\d+)mm (\d+)mm;grid-auto-rows:(\d+)mm;gap:(\d+)mm (\d+)mm\}/.exec(html);
    const [largura, altura, beira] = (pagina || []).slice(1).map(Number);
    const [col1, col2, linha, entreLinhas, entreColunas] = (grade || []).slice(1).map(Number);
    // as medidas de antes: a 8 mm da beira, 2 colunas de 94 com 6 entre elas, linhas de 66 com 5 entre elas
    expect([largura, altura, beira]).toEqual([210, 297, 8]);
    expect([col1, col2, linha, entreLinhas, entreColunas]).toEqual([94, 94, 66, 5, 6]);
    // a largura fecha certa e as 4 linhas cabem na folha
    expect(col1 + entreColunas + col2).toBe(largura - 2 * beira);
    expect(4 * linha + 3 * entreLinhas).toBeLessThanOrEqual(altura - 2 * beira);
    // a última folha não quebra (não sai uma em branco)
    expect(html.match(/<section class="pagina">/g)).toHaveLength(2);
    expect(html).toContain('.pagina:last-child{break-after:auto;page-break-after:auto}');
  });
});

describe('a grade da caixa', () => {
  it('os 12 meses, o que falta e os outros envelopes', async () => {
    const { gradeDaCaixa } = await import('./index');
    const base = { codigo: 1, nome: 'A EXEMPLO', tipo: 'PJ-F', departamento: 'Fiscal' as const, ano: 2026, numero: 1, arquivadaEm: '2026-11-19', local: '', observacoes: '' };
    let c = montarCaixa(base, 'x', 'agora');
    c = adicionarEnvelopes(c, ['2026-01', '2026-03'], 'Fiscal', '', 'x', 'agora').caixa;
    c = adicionarEnvelopes(c, ['2026-03', '2026', '2025-12'], 'Fiscal', 'Notas', 'x', 'agora').caixa;
    const g = gradeDaCaixa(c);
    expect(g.meses).toHaveLength(12);
    expect(g.meses[0].envelope?.competencia).toBe('2026-01');
    expect(g.meses[1].envelope).toBeNull();
    // o de março sem observação fica na grade; o "Notas" de março vai para os outros
    expect(g.meses[2].envelope?.observacao).toBe('');
    expect(g.faltam).toBe(10);
    expect(g.outros.map(e => e.competencia + ':' + e.observacao)).toEqual(['2025-12:Notas', '2026:Notas', '2026-03:Notas']);
  });
});
