import { describe, expect, it } from 'vitest';
import { comPdfs } from '../telas/fiscal/sieg/pdfsDoZip';
import { comArquivos, nomeDoZip, notasSemPdf, pastaDoArquivo, rotuloDoBotao, zipDoPeriodo, zipNoFormato, zipSoTomados } from './siegZip';

// um .zip "guardado" (sem compressão), como o robô monta (robo/sieg-xmls.js zipDe), para conferir o que sai
function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; }
  return (c ^ 0xffffffff) >>> 0;
}
function zip(arquivos: [string, string][]) {
  const enc = new TextEncoder();
  const partes: number[] = [], dir: number[] = [];
  const n16 = (a: number[], v: number) => a.push(v & 0xff, (v >>> 8) & 0xff);
  const n32 = (a: number[], v: number) => a.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
  for (const [n, t] of arquivos) {
    const nome = enc.encode(n), dados = enc.encode(t), crc = crc32(dados), pos = partes.length;
    n32(partes, 0x04034b50); n16(partes, 20); n16(partes, 0x0800); n16(partes, 0); n32(partes, 0); n32(partes, crc); n32(partes, dados.length); n32(partes, dados.length); n16(partes, nome.length); n16(partes, 0);
    partes.push(...nome, ...dados);
    n32(dir, 0x02014b50); n16(dir, 20); n16(dir, 20); n16(dir, 0x0800); n16(dir, 0); n32(dir, 0); n32(dir, crc); n32(dir, dados.length); n32(dir, dados.length); n16(dir, nome.length); n16(dir, 0); n16(dir, 0); n16(dir, 0); n16(dir, 0); n32(dir, 0); n32(dir, pos);
    dir.push(...nome);
  }
  const fim: number[] = [];
  n32(fim, 0x06054b50); n16(fim, 0); n16(fim, 0); n16(fim, arquivos.length); n16(fim, arquivos.length); n32(fim, dir.length); n32(fim, partes.length); n16(fim, 0);
  return new Uint8Array([...partes, ...dir, ...fim]);
}
/** lê de volta um .zip guardado: [nome, texto, o CRC confere] de cada arquivo, pelo cabeçalho de cada um */
function abrir(b: Uint8Array) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const dec = new TextDecoder();
  const saida: [string, string, boolean][] = [];
  let i = 0;
  while (i + 30 <= b.length && dv.getUint32(i, true) === 0x04034b50) {
    const tam = dv.getUint32(i + 18, true), n = dv.getUint16(i + 26, true), e = dv.getUint16(i + 28, true);
    const dados = b.subarray(i + 30 + n + e, i + 30 + n + e + tam);
    saida.push([dec.decode(b.subarray(i + 30, i + 30 + n)), dec.decode(dados), crc32(dados) === dv.getUint32(i + 14, true)]);
    i += 30 + n + e + tam;
  }
  return saida;
}

const ORIGINAL = zip([
  ['3126-nfe.xml', '<nfeProc/>'],
  ['3126-evento-110111-1.xml', '<procEventoNFe/>'],
  ['PDF/3126 - FORNECEDOR ÁGUA.pdf', '%PDF-1.4 a'],
  ['PDF/nfse-1-9.pdf', '%PDF-1.4 b'],
]);

describe('o .zip do Baixar do SIEG no formato escolhido', () => {
  it('XML: sem os PDFs', async () => {
    const r = await zipNoFormato(ORIGINAL, 'xml');
    expect(r.arquivos).toBe(2);
    expect(abrir(r.bytes)).toEqual([['NF-e/XML/3126-nfe.xml', '<nfeProc/>', true], ['Outros/3126-evento-110111-1.xml', '<procEventoNFe/>', true]]);
  });
  it('PDF: só os PDFs, na pasta do tipo (sem o "PDF/" no nome), com acento', async () => {
    const r = await zipNoFormato(ORIGINAL, 'pdf');
    expect(r.arquivos).toBe(2);
    expect(abrir(r.bytes)).toEqual([['Outros/3126 - FORNECEDOR ÁGUA.pdf', '%PDF-1.4 a', true], ['NFS-e/DANFSe/nfse-1-9.pdf', '%PDF-1.4 b', true]]);
  });
  it('o .zip refeito é lido de novo pelo índice (outro filtro em cima dele)', async () => {
    const so = await zipNoFormato((await zipNoFormato(ORIGINAL, 'xml')).bytes, 'ambos');
    expect(so.arquivos).toBe(2);
  });
  it('XML e PDF: tudo, com o conteúdo inteiro', async () => {
    const r = await zipNoFormato(ORIGINAL, 'ambos');
    expect(r.arquivos).toBe(4);
    expect(abrir(r.bytes).every(x => x[2])).toBe(true);
  });
  it('as pastas pelo tipo da nota (28/12/2026)', () => {
    const chave = (modelo: string) => '31261211222333000181' + modelo + '001' + '000000001' + '1' + '12345678' + '0';
    const n50 = '3143302' + '2' + '2' + '11222333000181' + '0'.repeat(27);
    expect(n50).toHaveLength(50);
    expect([chave('55') + '-nfe.xml', chave('65') + '-nfe.xml', chave('57') + '-cte.xml', chave('55') + '-evento-110111-1.xml', chave('57') + '-evento-110111-1.xml',
      n50 + '-evento-e101101-1.xml', 'nfse-11222333000181-7.xml', 'PDF/' + chave('55') + ' - FORNECEDOR.pdf', 'PDF/' + chave('65') + '.pdf', 'PDF/nfse-11222333000181-7.pdf',
      'xml-0a1b2c3d4e.xml', 'PDF/LEIA - faltam 3 PDFs.txt'].map(n => pastaDoArquivo(n))).toEqual(['NF-e/XML/', 'NFC-e/XML/', 'CT-e/XML/', 'NF-e/Eventos/', 'CT-e/Eventos/',
      'NFS-e/Eventos/', 'NFS-e/XML/', 'NF-e/DANFE/', 'NFC-e/DANFE/', 'NFS-e/DANFSe/', 'Outros/', '']);
  });
  it('com o documento da empresa, o serviço prestado sai separado do tomado (28/12/2026)', async () => {
    const EU = '11222333000181', OUTRO = '12345678000195';
    const n50 = (doc: string) => '3143302' + '2' + '2' + doc + '0'.repeat(27);
    expect(['nfse-' + EU + '-7.xml', 'PDF/nfse-' + EU + '-7.pdf', 'nfse-' + OUTRO + '-8.xml', 'PDF/nfse-' + OUTRO + '-8.pdf', n50(EU) + '-evento-e101101-1.xml', n50(OUTRO) + '-evento-e101101-1.xml', 'nfse-9.xml'].map(n => pastaDoArquivo(n, EU)))
      .toEqual(['Serviços prestados/XML/', 'Serviços prestados/DANFSe/', 'Serviços tomados/XML/', 'Serviços tomados/DANFSe/', 'Serviços prestados/Eventos/', 'Serviços tomados/Eventos/', 'NFS-e/XML/']);
    expect(abrir((await zipNoFormato(zip([['nfse-' + EU + '-7.xml', '<x/>'], ['PDF/312612' + OUTRO + '57001' + '0'.repeat(19) + '.pdf', 'p']]), 'ambos', EU)).bytes).map(x => x[0]))
      .toEqual(['Serviços prestados/XML/nfse-' + EU + '-7.xml', 'CT-e/DACTE/312612' + OUTRO + '57001' + '0'.repeat(19) + '.pdf']);
  });
  it('sem PDF no .zip (pedido antigo): nenhum arquivo', async () => {
    expect((await zipNoFormato(zip([['a-nfe.xml', '<x/>']]), 'pdf')).arquivos).toBe(0);
  });
  it('o que não é .zip dá erro', async () => {
    await expect(zipNoFormato(new TextEncoder().encode('<html>login</html>'), 'xml')).rejects.toThrow('não é um .zip');
  });
  it('o nome e o botão', async () => {
    expect(nomeDoZip('SIEG 2026-10 - FITO.zip', 'pdf')).toBe('SIEG 2026-10 - FITO (PDFs).zip');
    expect(nomeDoZip('SIEG 2026-10 - FITO.zip', 'xml')).toBe('SIEG 2026-10 - FITO (XMLs).zip');
    expect(nomeDoZip('SIEG 2026-10 - FITO.zip', 'ambos')).toBe('SIEG 2026-10 - FITO.zip');
    expect([rotuloDoBotao('xml'), rotuloDoBotao('pdf'), rotuloDoBotao('ambos')]).toEqual(['Baixar XMLs do SIEG', 'Baixar PDFs do SIEG', 'Baixar XMLs e PDFs do SIEG']);
  });
});

describe('o .zip do período', () => {
  const a = '1'.repeat(44), b = '2'.repeat(44), c = '3'.repeat(44);
  const nfe = (chave: string, dia: string) => `<NFe><infNFe Id="NFe${chave}"><ide><dhEmi>${dia}T10:00:00-03:00</dhEmi></ide></infNFe></NFe>`;
  const evento = (dia: string) => `<evento><dhEvento>${dia}T10:00:00-03:00</dhEvento></evento>`;
  const out = zip([[a + '-nfe.xml', nfe(a, '2026-10-14')], [a + '-evento-110111-1.xml', evento('2026-10-20')], ['PDF/' + a + ' - X.pdf', 'pa'],
    [b + '-nfe.xml', nfe(b, '2026-10-15')], [b + '-evento-110111-1.xml', evento('2026-10-16')], ['PDF/' + b + ' - X.pdf', 'pb']]);
  const nov = zip([[c + '-nfe.xml', nfe(c, '2026-11-03')], [b + '-nfe.xml', nfe(b, '2026-10-15')],
    ['nfse-1-7.xml', '<NFSe><DataEmissao>04/11/2026</DataEmissao></NFSe>'], ['PDF/nfse-1-7.pdf', 'ps'], ['xml-sem.xml', '<x/>']]);
  const nomes = async (f: 'xml' | 'pdf' | 'ambos') => abrir((await zipDoPeriodo([out, nov], '2026-10-15', '2026-11-03', f)).bytes);

  it('junta os meses, só as notas das datas, com o PDF e o evento de cada uma, sem repetir', async () => {
    const r = await nomes('ambos');
    expect(r.every(x => x[2])).toBe(true);
    expect(r.map(x => x[0])).toEqual(['NF-e/XML/' + b + '-nfe.xml', 'Outros/' + b + '-evento-110111-1.xml', 'Outros/' + b + ' - X.pdf', 'NF-e/XML/' + c + '-nfe.xml', 'Outros/xml-sem.xml']);
  });

  it('só XML e só PDF', async () => {
    expect((await nomes('xml')).map(x => x[0])).toEqual(['NF-e/XML/' + b + '-nfe.xml', 'Outros/' + b + '-evento-110111-1.xml', 'NF-e/XML/' + c + '-nfe.xml', 'Outros/xml-sem.xml']);
    expect((await nomes('pdf')).map(x => x[0])).toEqual(['Outros/' + b + ' - X.pdf']);
  });
});

describe('chave com letras no .zip do período', () => {
  it('o PDF acompanha a nota pela chave do Id', async () => {
    const chave = '31261212ABC34501DE35550010000001231123456782';
    const z = zip([['nota-nfe.xml', '<NFe><infNFe Id="NFe' + chave + '"><ide><dhEmi>2026-12-10T10:00:00-03:00</dhEmi></ide></infNFe></NFe>'], ['PDF/' + chave + ' - X.pdf', 'p'],
      ['fora-nfe.xml', '<NFe><infNFe Id="NFe' + '1'.repeat(44) + '"><ide><dhEmi>2026-01-10T10:00:00-03:00</dhEmi></ide></infNFe></NFe>'], ['PDF/' + '1'.repeat(44) + ' - X.pdf', 'q']]);
    const r = abrir((await zipDoPeriodo([z], '2026-12-01', '2026-12-31', 'ambos')).bytes);
    expect(r.map(x => x[0])).toEqual(['NF-e/XML/nota-nfe.xml', 'NF-e/DANFE/' + chave + ' - X.pdf']);
  });
});

describe('o .zip só com os tomados', () => {
  const EU = '11222333000181', OUTRO = '12345678000195';
  const ch = (doc: string, modelo: string, n: string) => '312612' + doc + modelo + '001' + n.padStart(9, '0') + '1' + '12345678' + '0';
  const cte = (chave: string, emit: string, toma: string, resto = '') => `<cteProc><CTe><infCte Id="CTe${chave}"><ide>${toma}</ide><emit><CNPJ>${emit}</CNPJ></emit>${resto}</infCte></CTe></cteProc>`;
  const nfse = (prest: string, toma: string) => `<NFSe><infNFSe><emit><CNPJ>${prest}</CNPJ></emit><DPS><prest><CNPJ>${prest}</CNPJ></prest>${toma && `<toma><CNPJ>${toma}</CNPJ></toma>`}</DPS></infNFSe></NFSe>`;
  const c1 = ch(OUTRO, '57', '1'), c2 = ch(OUTRO, '57', '2'), c3 = ch(EU, '57', '3'), c4 = ch(OUTRO, '57', '4'), n1 = ch(OUTRO, '55', '5');
  const mes = zip([
    [c1 + '-cte.xml', cte(c1, OUTRO, '<toma3><toma>3</toma></toma3>', `<dest><CNPJ>${EU}</CNPJ></dest>`)],
    [c1 + '-evento-110111-1.xml', '<evento/>'],
    [c2 + '-cte.xml', cte(c2, OUTRO, '<toma3><toma>0</toma></toma3>', `<rem><CNPJ>${OUTRO}</CNPJ></rem><dest><CNPJ>${EU}</CNPJ></dest>`)],
    [c2 + '-evento-110111-1.xml', '<evento/>'],
    [c3 + '-cte.xml', cte(c3, EU, `<toma4><toma>4</toma><CNPJ>${OUTRO}</CNPJ></toma4>`)],
    [c4 + '-evento-110111-1.xml', '<evento/>'],
    [n1 + '-nfe.xml', `<NFe><infNFe Id="NFe${n1}"><dest><CNPJ>${EU}</CNPJ></dest></infNFe></NFe>`],
    [n1 + '-evento-110111-1.xml', '<evento/>'],
    ['PDF/' + n1 + ' - X.pdf', 'pn'],
    ['nfse-' + OUTRO + '-7.xml', nfse(OUTRO, EU)], ['PDF/nfse-' + OUTRO + '-7.pdf', 'pt'],
    ['nfse-' + EU + '-8.xml', nfse(EU, OUTRO)], ['PDF/nfse-' + EU + '-8.pdf', 'pp'],
    ['nfse-' + OUTRO + '-9.xml', nfse(OUTRO, '')],
    ['nfse-' + OUTRO + '-10.xml', `<CompNfse><Nfse><InfNfse><PrestadorServico><IdentificacaoPrestador><Cnpj>${OUTRO}</Cnpj></IdentificacaoPrestador></PrestadorServico><TomadorServico><IdentificacaoTomador><CpfCnpj><Cnpj>${EU}</Cnpj></CpfCnpj></IdentificacaoTomador></TomadorServico></InfNfse></Nfse></CompNfse>`],
  ]);
  it('ficam a NFS-e e o CT-e tomados, com o PDF e o evento de cada um', async () => {
    const r = abrir(await zipSoTomados(mes, EU));
    expect(r.every(x => x[2])).toBe(true);
    expect(r.map(x => x[0])).toEqual([c1 + '-cte.xml', c1 + '-evento-110111-1.xml', c4 + '-evento-110111-1.xml',
      'nfse-' + OUTRO + '-7.xml', 'PDF/nfse-' + OUTRO + '-7.pdf', 'nfse-' + OUTRO + '-9.xml', 'nfse-' + OUTRO + '-10.xml']);
  });
  it('o formato em cima dos tomados e o nome do arquivo', async () => {
    expect(abrir((await zipNoFormato(await zipSoTomados(mes, EU), 'pdf')).bytes).map(x => x[0])).toEqual(['NFS-e/DANFSe/nfse-' + OUTRO + '-7.pdf']);
    expect(nomeDoZip('SIEG 2026-10 - FITO.zip', 'xml', 'tomados')).toBe('SIEG 2026-10 - FITO - Tomados (XMLs).zip');
    expect(nomeDoZip('SIEG 2026-10 - FITO.zip', 'ambos', 'tomados')).toBe('SIEG 2026-10 - FITO - Tomados.zip');
  });
  it('o mês sem nada tomado dá um .zip vazio, sem erro', async () => {
    expect((await zipNoFormato(await zipSoTomados(zip([[n1 + '-nfe.xml', '<infNFe Id="NFe' + n1 + '"/>']]), EU), 'ambos')).arquivos).toBe(0);
  });
});

describe('entrada e saída no .zip, e os PDFs feitos na tela (28/12/2026)', () => {
  const EU = '11222333000181', OUTRO = '12345678000195', TRANSP = '11444777000161';
  const ch = (doc: string, modelo: string, n: string) => '312612' + doc + modelo + '001' + n.padStart(9, '0') + '1' + '12345678' + '0';
  const cte = (k: string, rem: string, dest: string) => `<CTe><infCte Id="CTe${k}"><emit><CNPJ>${TRANSP}</CNPJ></emit><rem><CNPJ>${rem}</CNPJ></rem><dest><CNPJ>${dest}</CNPJ></dest></infCte></CTe>`;
  const nfe = (k: string, emit: string, tpNF: string) => `<NFe><infNFe Id="NFe${k}"><ide><tpNF>${tpNF}</tpNF></ide><emit><CNPJ>${emit}</CNPJ></emit></infNFe></NFe>`;
  const venda = ch(TRANSP, '57', '1'), compra = ch(TRANSP, '57', '2'), saida = ch(EU, '55', '3'), entrada = ch(OUTRO, '55', '4'), propria = ch(EU, '55', '5');
  const mes = zip([
    [venda + '-cte.xml', cte(venda, EU, OUTRO)], [compra + '-cte.xml', cte(compra, OUTRO, EU)], [venda + '-evento-110111-1.xml', '<evento/>'], ['PDF/' + venda + '.pdf', 'p'],
    [saida + '-nfe.xml', nfe(saida, EU, '1')], [entrada + '-nfe.xml', nfe(entrada, OUTRO, '1')], [propria + '-nfe.xml', nfe(propria, EU, '0')],
  ]);
  it('o CT-e da venda, o da compra e as NF-e de cada lado em pastas separadas', async () => {
    expect(abrir((await zipNoFormato(mes, 'ambos', EU)).bytes).map(x => x[0])).toEqual([
      'CT-e de saída/XML/' + venda + '-cte.xml', 'CT-e de entrada/XML/' + compra + '-cte.xml', 'CT-e de saída/Eventos/' + venda + '-evento-110111-1.xml', 'CT-e de saída/DACTE/' + venda + '.pdf',
      'NF-e de saída/XML/' + saida + '-nfe.xml', 'NF-e de entrada/XML/' + entrada + '-nfe.xml', 'NF-e de entrada/XML/' + propria + '-nfe.xml']);
  });
  it('acha as notas sem PDF e junta os que a tela fez', async () => {
    expect((await notasSemPdf(mes)).map(n => n.nome)).toEqual([compra + '-cte.xml', saida + '-nfe.xml', entrada + '-nfe.xml', propria + '-nfe.xml']);
    const r = abrir(comArquivos(mes, [{ nome: 'PDF/' + compra + '.pdf', dados: new TextEncoder().encode('novo') }]));
    expect(r.length).toBe(8);
    expect(r.at(-1)).toEqual(['PDF/' + compra + '.pdf', 'novo', true]);
  });
  it('completa o .zip com o DACTE de verdade, só das notas aceitas', async () => {
    const r = await comPdfs(mes, () => {}, xml => xml.includes(compra));
    expect(r.falhas).toBe(0);
    expect(abrir(r.bytes).at(-1)!.slice(0, 1)).toEqual(['PDF/' + compra + '.pdf']);
    expect(abrir(r.bytes).at(-1)![1]).toMatch(/^%PDF-/);
  });
});
