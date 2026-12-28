// @vitest-environment jsdom
// A nota lida do XML (17/12/2026, revisão: NB-03, NB-04 e NB-05). CNPJs, nomes e chaves de mentira.
import { describe, expect, it } from 'vitest';
import { lerNotaDoXml, notaDoXml } from './notasDoXml';

const EMPRESA = { nome: 'LOJA EXEMPLO', cnpj: '11222333000181' };
const CHAVE = '31261211222333000181550010000001231000001234';
const xml = (o: { emit?: string; emitNome?: string; dest?: string; tpNF?: string; comId?: boolean } = {}) => `<?xml version="1.0"?>
<nfeProc><NFe><infNFe Id="${o.comId === false ? '' : 'NFe' + CHAVE}" versao="4.00">
<ide><mod>55</mod><nNF>123</nNF><dhEmi>2026-11-10T10:00:00-03:00</dhEmi><tpNF>${o.tpNF ?? '1'}</tpNF></ide>
<emit><CNPJ>${o.emit ?? EMPRESA.cnpj}</CNPJ><xNome>${o.emitNome ?? 'EMPRESA EXEMPLO COMERCIO LTDA'}</xNome></emit>
<dest><CNPJ>${o.dest ?? '99888777000166'}</CNPJ><xNome>CLIENTE TESTE LTDA</xNome></dest>
<total><ICMSTot><vNF>150.00</vNF></ICMSTot></total>
</infNFe></NFe><protNFe><infProt><chNFe>${CHAVE}</chNFe></infProt></protNFe></nfeProc>`;

describe('notaDoXml', () => {
  it('NB-03: traz a chave de acesso (o Id do infNFe ou o chNFe)', () => {
    expect(notaDoXml(xml(), EMPRESA.nome, EMPRESA.cnpj)?.chave).toBe(CHAVE);
    expect(notaDoXml(xml({ comId: false }), EMPRESA.nome, EMPRESA.cnpj)?.chave).toBe(CHAVE);
  });

  it('NB-05: a venda pelo CNPJ do emitente, mesmo com o nome diferente do Cadastro', () => {
    const n = notaDoXml(xml(), EMPRESA.nome, EMPRESA.cnpj);
    expect(n?.tipo).toBe('Venda');
    expect(n?.cnpj).toBe('99888777000166');
    const compra = notaDoXml(xml({ emit: '99888777000166', emitNome: 'FORNECEDOR TESTE', dest: EMPRESA.cnpj }), EMPRESA.nome, EMPRESA.cnpj);
    expect(compra?.tipo).toBe('Compra');
    expect(compra?.cnpj).toBe('99888777000166');
  });

  it('NB-05: a nota de outra empresa (nem emitente nem destinatário) é recusada', () => {
    expect(lerNotaDoXml(xml({ emit: '55444333000122', dest: '99888777000166' }), EMPRESA.nome, EMPRESA.cnpj)).toEqual({ erro: 'outra-empresa' });
    expect(notaDoXml(xml({ emit: '55444333000122', dest: '99888777000166' }), EMPRESA.nome, EMPRESA.cnpj)).toBeNull();
  });

  it('NB-04: a nota de entrada (tpNF 0) emitida pela empresa é compra; a de entrada emitida contra ela, venda', () => {
    const propria = notaDoXml(xml({ tpNF: '0' }), EMPRESA.nome, EMPRESA.cnpj);
    expect(propria?.tipo).toBe('Compra');
    expect(propria?.cnpj).toBe('99888777000166');
    const contra = notaDoXml(xml({ tpNF: '0', emit: '99888777000166', dest: EMPRESA.cnpj }), EMPRESA.nome, EMPRESA.cnpj);
    expect(contra?.tipo).toBe('Venda');
    expect(contra?.cnpj).toBe('99888777000166');
  });

  it('sem o CNPJ no Cadastro, o nome continua valendo', () => {
    expect(notaDoXml(xml({ emitNome: 'LOJA EXEMPLO' }), 'Loja Exemplo', '')?.tipo).toBe('Venda');
  });
});

describe('CNPJ com letras no XML', () => {
  it('a empresa de letras é reconhecida e a chave vem inteira', () => {
    const chave = '31261212ABC34501DE35550010000001231123456782';
    const x = xml({ emit: '12ABC34501DE35' }).replaceAll(CHAVE, chave);
    const n = notaDoXml(x, EMPRESA.nome, '12.ABC.345/01DE-35');
    expect(n?.tipo).toBe('Venda');
    expect(n?.chave).toBe(chave);
    expect(notaDoXml(x, EMPRESA.nome, '12345010000135')).toBeNull();
  });
});
