import { describe, expect, it } from 'vitest';
import { adicionarEnvelopes, montarCaixa, type Caixa, type RascunhoDaCaixa } from './caixas';
import { folhasDoRecibo, htmlDoReciboDeEntrega, type PedidoDoRecibo } from './recibo';

const AGORA = '2026-12-23T12:00:00.000Z';
const caixa = (r: Partial<RascunhoDaCaixa> = {}): Caixa => {
  const c = montarCaixa({ codigo: 565, nome: 'EMPRESA EXEMPLO LTDA', tipo: 'PJ-F', departamento: 'Fiscal', ano: 2022, numero: 1, arquivadaEm: '2022-12-20', local: 'Estante B', observacoes: '', ...r }, 'Ana', AGORA);
  return adicionarEnvelopes(c, [c.ano + '-01', c.ano + '-02', c.ano + '-03'], c.departamento, '', 'Ana', AGORA).caixa;
};
const varias = (n: number, r: Partial<RascunhoDaCaixa> = {}) => Array.from({ length: n }, (_, i) => caixa({ ...r, numero: i + 1 }));
const papel = (caixas: readonly Caixa[], r: Partial<PedidoDoRecibo> = {}) => htmlDoReciboDeEntrega({
  caixas, recebidoPor: 'Pessoa Exemplo', entreguePor: 'Ana', data: '2026-12-23', escritorio: 'Escritório Exemplo',
  logo: { definicao: '<svg id="def-da-logo"></svg>', uso: '<svg class="uso-da-logo"></svg>' }, ...r,
});
const vezes = (html: string, trecho: string) => html.split(trecho).length - 1;

describe('o recibo de entrega ao cliente', () => {
  it('uma caixa: as duas vias na mesma folha', () => {
    const h = papel([caixa()]);
    expect(vezes(h, 'class="pagina"')).toBe(1);
    expect(vezes(h, 'class="via"')).toBe(2);
    expect(vezes(h, 'class="longa"')).toBe(0);
    expect(vezes(h, 'Total: 1 caixa<')).toBe(2);
    expect(vezes(h, 'id="def-da-logo"')).toBe(1);
    expect(vezes(h, 'class="uso-da-logo"')).toBe(2);
    expect(h).toContain('Via do cliente');
    expect(h).toContain('Via do escritório');
    expect(h).toContain('565 · EMPRESA EXEMPLO LTDA');
    expect(h).toContain('Recebi de Escritório Exemplo os documentos relacionados abaixo, que estavam sob a guarda do escritório.');
    expect(h).toContain('A partir desta data a guarda destes documentos fica com o cliente.');
    // nas palavras da casa, a caixa que vai embora é entregue; devolver é quem levou trazer de volta
    expect(h).toContain('<h1>Recibo de entrega de documentos</h1>');
    expect(h).toContain('<title>Recibo de entrega de documentos</title>');
    expect(h).toContain('<td>001</td><td>PJ-F</td><td>2022</td><td>jan–mar</td>');
    expect(h).toContain('Documento:');
    expect(h).toContain('Pessoa Exemplo');
    expect(folhasDoRecibo([caixa()])).toBe(1);
  });

  it('8 caixas ainda cabem numa folha; com 9 cada via começa numa folha', () => {
    expect(vezes(papel(varias(8)), 'class="pagina"')).toBe(1);
    expect(folhasDoRecibo(varias(8))).toBe(1);
    const h = papel(varias(9));
    expect(vezes(h, 'class="pagina"')).toBe(0);
    expect(vezes(h, 'class="longa"')).toBe(2);
    expect(vezes(h, 'Total: 9 caixas')).toBe(2);
    expect(folhasDoRecibo(varias(9))).toBe(2);
    // a via que não cabe numa folha conta as que continuam
    expect(folhasDoRecibo(varias(35))).toBe(2);
    expect(folhasDoRecibo(varias(60))).toBe(4);
  });

  it('a página sem margem e a via com meia folha', () => {
    const h = papel([caixa()]);
    expect(h).toContain('@page{size:A4 portrait;margin:0}');
    expect(h).toContain('.via{height:148.5mm;');
  });

  it('as caixas em ordem de tipo, ano e número', () => {
    const h = papel([caixa({ ano: 2023, numero: 1 }), caixa({ ano: 2022, numero: 3 }), caixa({ tipo: 'PJ-A', ano: 2024, numero: 9 }), caixa({ ano: 2022, numero: 2 })]);
    const linhas = [...h.matchAll(/<tr><td>(\d{3})<\/td><td>([^<]*)<\/td><td>(\d{4})<\/td>/g)].map(m => m.slice(1).join(' '));
    const umaVia = ['009 PJ-A 2024', '002 PJ-F 2022', '003 PJ-F 2022', '001 PJ-F 2023'];
    expect(linhas).toEqual([...umaVia, ...umaVia]);
  });

  it('observações compridas passam para o comprido, para a via não ser cortada', () => {
    const cs = varias(8, { observacoes: 'notas de entrada e saída '.repeat(5) });
    expect(vezes(papel(cs), 'class="longa"')).toBe(2);
    expect(folhasDoRecibo(cs)).toBe(2);
    // em maiúsculas e sem a Calibri, 50 letras já quebram em duas linhas
    const maiusculas = 'DOCUMENTOS DE COMPRAS, VENDAS, GUIAS E COMPROVANTE';
    expect(maiusculas).toHaveLength(50);
    expect(vezes(papel(varias(8, { observacoes: maiusculas })), 'class="longa"')).toBe(2);
  });

  it('duas empresas: um recibo cada, em ordem de código', () => {
    const cs = [caixa({ codigo: 700, nome: 'SEGUNDA EXEMPLO' }), caixa({ codigo: 12, nome: 'PRIMEIRA EXEMPLO' })];
    const h = papel(cs);
    expect(vezes(h, 'class="pagina"')).toBe(2);
    expect(vezes(h, 'Total: 1 caixa<')).toBe(4);
    expect(h.indexOf('12 · PRIMEIRA EXEMPLO')).toBeLessThan(h.indexOf('700 · SEGUNDA EXEMPLO'));
    expect(folhasDoRecibo(cs)).toBe(2);
  });

  it('escapa o que vem de fora', () => {
    const h = papel([caixa({ nome: 'A <B> & CIA', tipo: '<b>', observacoes: '<script> & >' })], { recebidoPor: '<Fulano>', entreguePor: 'A & B', escritorio: 'X <Y> $&' });
    expect(h).toContain('A &lt;B&gt; &amp; CIA');
    expect(h).toContain('&lt;script&gt; &amp; &gt;');
    expect(h).toContain('<td>&lt;b&gt;</td>');
    expect(h).toContain('&lt;Fulano&gt;');
    expect(h).toContain('A &amp; B');
    expect(h).toContain('Recebi de X &lt;Y&gt; $&amp; os documentos');
    expect(h).not.toContain('<script>');
  });

  it('a data por extenso, com 1º no primeiro dia do mês', () => {
    expect(papel([caixa()])).toContain('23 de dezembro de 2026');
    expect(papel([caixa()], { data: '2027-03-01' })).toContain('1º de março de 2027');
    expect(papel([caixa()], { data: '2027-03-09' })).toContain('<p>9 de março de 2027</p>');
    for (const data of ['', '2026-02-31', '2026-02-29', '2026-13-01', '2026-04-00']) {
      expect(papel([caixa()], { data })).toContain('<p>____ de ______________ de ______</p>');
    }
    expect(papel([caixa()], { data: '2028-02-29' })).toContain('29 de fevereiro de 2028');
  });

  it('sem caixa, um documento sem recibo', () => {
    const h = papel([]);
    expect(h).toContain('<!doctype html>');
    expect(h).toContain('</html>');
    expect(h).not.toContain('class="pagina"');
    expect(h).not.toContain('class="longa"');
    expect(h).not.toContain('def-da-logo');
    expect(folhasDoRecibo([])).toBe(0);
  });
});
