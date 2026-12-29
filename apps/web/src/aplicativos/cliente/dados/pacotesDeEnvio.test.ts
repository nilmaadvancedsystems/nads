// @vitest-environment node
// O teste de stress do envio em massa (29/12/2026: "queria que vc fizesse um teste de stress de muitos arquivos de uma vez").
import { areaCliente as ac } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { base64DosBytes, pedidoDeEnvio } from './espelho';
import { emPacotes, entradasDosArquivos } from './pacotesDeEnvio';
import { dentroDoZip } from './zip';

const TOKEN = 'a'.repeat(40);
const enc = new TextEncoder();
/** uma nota de ~4,5 KB, com miolo que não se repete (para o .zip não ficar pequeno de mentira) */
function xml(i: number): Uint8Array {
  let s = i * 2654435761 >>> 0;
  const acaso = () => { s = (s * 1664525 + 1013904223) >>> 0; return s.toString(36); };
  let itens = '';
  for (let k = 0; k < 12; k++) itens += '<det nItem="' + (k + 1) + '"><prod><cProd>' + acaso() + '</cProd><xProd>PRODUTO ' + acaso() + acaso() + '</xProd><NCM>' + acaso() + '</NCM><CFOP>5102</CFOP><qCom>' + acaso() + '</qCom><vProd>' + acaso() + '</vProd></prod><imposto><ICMS><ICMSSN102><orig>0</orig><CSOSN>102</CSOSN></ICMSSN102></ICMS></imposto></det>';
  return enc.encode('<?xml version="1.0" encoding="UTF-8"?><nfeProc versao="4.00"><NFe><infNFe Id="NFe' + String(i).padStart(44, '3') + '"><ide><nNF>' + i + '</nNF></ide>' + itens + '<Signature><SignatureValue>' + Array.from({ length: 60 }, acaso).join('') + '</SignatureValue></Signature></infNFe></NFe></nfeProc>');
}
const entrada = (i: number) => ({ nome: 'NFe' + String(i).padStart(44, '3') + '-nfe.xml', ler: async () => xml(i) });

describe('muitos arquivos de uma vez', () => {
  it('10 mil XMLs viram poucos pacotes, cada um do tamanho que o envio aceita, sem perder nenhum', async () => {
    const entradas = Array.from({ length: 10000 }, (_, i) => entrada(i + 1));
    const { pacotes, grandes } = await emPacotes(entradas, ac.MAIOR_ENVIO);
    expect(grandes).toEqual([]);
    expect(pacotes.reduce((s, p) => s + p.arquivos, 0)).toBe(10000);
    expect(pacotes.length).toBeLessThan(100);
    let dentro = 0;
    for (const [n, p] of pacotes.entries()) {
      expect(p.bytes.length).toBeLessThanOrEqual(ac.MAIOR_ENVIO);
      // o pedido que vai para o banco passa na conferência de sempre
      const nome = ac.nomeComPrefixo(ac.prefixoDaRelacao('saidas', '2026-11'), ac.nomeDoPacote(10000, n + 1, pacotes.length));
      expect(pedidoDeEnvio(TOKEN, 'nota', { nome, tamanho: p.bytes.length }, base64DosBytes(p.bytes))).toHaveProperty('pedido');
      const lista = await dentroDoZip(new Blob([p.bytes as BlobPart]));
      expect(lista?.length).toBe(p.arquivos);
      dentro += lista?.length ?? 0;
    }
    expect(dentro).toBe(10000);
    // uma nota do meio abre igual ao que entrou
    const primeiro = await dentroDoZip(new Blob([pacotes[0].bytes as BlobPart]));
    const nota = primeiro!.find(a => a.nome === entrada(7).nome)!;
    expect(new Uint8Array(await (await nota.abrir()).arrayBuffer())).toEqual(xml(7));
  }, 120_000);

  it('nome repetido ganha número; o que não cabe nem comprimido fica de fora, com o nome', async () => {
    const duro = new Uint8Array(900 * 1024);
    for (let i = 0; i < duro.length; i += 65536) crypto.getRandomValues(duro.subarray(i, i + 65536));
    const { pacotes, grandes } = await emPacotes([entrada(1), entrada(1), { nome: 'extrato-gigante.pdf', ler: async () => duro }], ac.MAIOR_ENVIO);
    expect(grandes).toEqual(['extrato-gigante.pdf']);
    expect((await dentroDoZip(new Blob([pacotes[0].bytes as BlobPart])))!.map(a => a.nome).sort()).toEqual([entrada(1).nome, entrada(1).nome.replace('.xml', ' (2).xml')].sort());
  });

  it('o .zip grande do cliente é aberto e refeito em pacotes; o que é de outro tipo fica de fora', async () => {
    const { pacotes: um } = await emPacotes([...Array.from({ length: 1500 }, (_, i) => entrada(i + 1)), { nome: 'Thumbs.txt', ler: async () => enc.encode('x') }], 50 * 1024 * 1024);
    const zipao = new File([um[0].bytes as BlobPart], 'xmls-do-mes.zip');
    expect(zipao.size).toBeGreaterThan(ac.MAIOR_ENVIO);
    const { entradas, fora } = await entradasDosArquivos([zipao, new File(['a'], 'foto.jpg')], n => !ac.foraDaRelacao(n));
    expect([entradas.length, fora]).toEqual([1500, 2]);
    const { pacotes } = await emPacotes(entradas, ac.MAIOR_ENVIO);
    expect(pacotes.length).toBeGreaterThan(1);
    expect(pacotes.every(p => p.bytes.length <= ac.MAIOR_ENVIO)).toBe(true);
    expect(pacotes.reduce((s, p) => s + p.arquivos, 0)).toBe(1500);
  });
});
