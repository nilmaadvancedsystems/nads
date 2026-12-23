// A cédula de crédito longa (23/12/2026): a data e o CNPJ do emitente só estão nas últimas páginas. node teste-arquivador-cedula.js
'use strict';
const R = require('./arquivador-regras'), A = require('./arquivador-novo');
let total = 0, falhas = 0;
const igual = (nome, obtido, esperado) => { total++; if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(obtido), '\n  esperado:', JSON.stringify(esperado)); } };
const c = (codigo, razao, doc) => ({ codigo, razao, doc, regime: 'Simples Nacional', bancos: ['BANCO DO BRASIL'] });
const linhas = [c(10, 'HAVANA EXEMPLO LTDA', '11222333000181'), c(23, 'MERCADO VINTE E TRES LTDA', '11444777000161')];
const cad = R.montarCadastro(linhas, linhas.map(l => l.codigo + ' - ' + l.razao));
const ctx = { cadastro: cad, hoje: new Date(2026, 11, 23), contas: {} };

/** Um PDF de texto simples, uma página por item. */
function pdf(paginas) {
  let s = '%PDF-1.4\n'; const offs = [], n = paginas.length;
  const obj = t => { offs.push(s.length); s += offs.length + ' 0 obj\n' + t + '\nendobj\n'; };
  obj('<< /Type /Catalog /Pages 2 0 R >>');
  obj('<< /Type /Pages /Count ' + n + ' /Kids [' + paginas.map((_, i) => (4 + 2 * i) + ' 0 R').join(' ') + '] >>');
  obj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');
  paginas.forEach((p, i) => {
    obj('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ' + (5 + 2 * i) + ' 0 R >>');
    const t = 'BT /F1 9 Tf 40 800 Td 12 TL ' + p.split('\n').map(l => '(' + l.replace(/[()\\]/g, '\\$&') + ") '").join(' ') + ' ET';
    obj('<< /Length ' + t.length + ' >>\nstream\n' + t + '\nendstream');
  });
  const x = s.length;
  s += 'xref\n0 ' + (offs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer << /Size ' + (offs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF';
  return Buffer.from(s, 'latin1');
}
const abre = 'CEDULA DE CREDITO BANCARIO\n\nNr.270.999.111\nVencimento em 15 de abril de 2031\nR$300.000,00\nA 15 de abril de 2031 , pagarei(mos) por esta CEDULA DE CREDITO BANCARIO , ao BANCO DO BRASIL S.A.,\nCNPJ 00.000.000/0001-91, com recursos do BNDES/FINAME';
const meio = 'Continuacao da CEDULA DE CREDITO BANCARIO nr. 270.999.111, com vencimento final em 15/04/2031.\nCertidao emitida em 04/12/2025.';
const assina = (data, doc) => 'TAIOBEIRAS-MG, ' + data + '.\nEMITENTE(S): HAVANA EXEMPLO LTDA, sediado(a) em TAIOBEIRAS-MG, CEP 39.550-000\ne inscrito(a) no CNPJ sob o nr ' + doc + '.';
const aval = 'Por aval ao emitente:\nMERCADO VINTE E TRES LTDA, inscrito(a) no CNPJ/MF sob o n. 11.444.777/0001-61';
const longa = fim => [abre, ...Array(9).fill(meio), ...fim, meio];
const decide = async (paginas, nome) => {
  const e = await A.montarEntrada(nome || 'CEDULA DE CREDITO.pdf', 'N\\20261104-NOVO\\' + (nome || 'CEDULA DE CREDITO.pdf'), pdf(paginas));
  return { e, d: R.decidir(e, ctx) };
};
(async () => {
  const a = await decide(longa([assina('07 de abril de 2026', '11.222.333/0001-81'), aval, assina('07 de abril de 2026', '11.222.333/0001-81')]));
  igual('do fim vêm só a data e o CNPJ do emitente (nunca o do avalista)', [a.e.texto.length, a.e.texto[2].split('\n').slice(-2).join('\n')], [3, 'EMITENTE: 11.222.333/0001-81\nDATA EMISSAO: 07/04/2026']);
  igual('a cédula vai para o cliente que emitiu, no ano da emissão', [a.d.acao, a.d.cliente, (a.d.caminho || []).join('\\'), a.d.nomeFinal], ['ARQUIVAR', 10, 'CONTÁBIL\\OPERAÇÕES DE CRÉDITO\\2026\\FINANCIAMENTO\\BANCO DO BRASIL\\270-999-111', 'CONTRATO.pdf']);
  const b = await decide(longa([assina('07 de abril de 2026', '11.222.333/0001-81'), assina('09 de maio de 2025', '11.444.777/0001-61')]));
  igual('duas datas e dois emitentes: não escolhe', [/EMITENTE|DATA EMISSAO/.test(b.e.texto.join('\n')), b.d.acao], [false, 'NAO_IDENTIFICADO']);
  const s = await decide([abre.replace('CEDULA DE CREDITO BANCARIO\n', 'RELATORIO QUALQUER\n').replace('CEDULA DE CREDITO', 'DOCUMENTO'), ...Array(9).fill('nada'), assina('07 de abril de 2026', '11.222.333/0001-81')], 'relatorio.pdf');
  igual('o que não abre como cédula continua com as 3 primeiras páginas', [s.e.texto.length, /EMITENTE|DATA EMISSAO/.test(s.e.texto.join('\n'))], [3, false]);
  igual('as páginas a mais: as 8 últimas, sem repetir as lidas', [R.paginasDoFimDaCedula([abre, '', ''], 48), R.paginasDoFimDaCedula([abre, '', ''], 5), R.paginasDoFimDaCedula([abre], 1)], [[41, 42, 43, 44, 45, 46, 47, 48], [4, 5], []]);
  console.log(falhas ? falhas + ' de ' + total + ' falharam' : 'ok: ' + total + ' testes');
  process.exit(falhas ? 1 : 0);
})();
