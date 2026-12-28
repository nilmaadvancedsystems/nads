import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { desenharDacte, modeloDoDacte } from './dactePdf';

const CH = '31261211222333000181570010000001231123456780';
const NF = '31261211444777000161550010000004561123456780';
const parte = (g: string, e: string, nome: string, cnpj: string) => `<${g}><CNPJ>${cnpj}</CNPJ><IE>123</IE><xNome>${nome}</xNome><${e}><xLgr>RUA A</xLgr><nro>1</nro><xCpl>****</xCpl><xBairro>CENTRO</xBairro><xMun>TAIOBEIRAS</xMun><CEP>39550000</CEP><UF>MG</UF></${e}></${g}>`;
const cte = (docs = 1, toma = '<toma3><toma>3</toma></toma3>', icms = '<ICMS00><CST>00</CST><vBC>100.00</vBC><pICMS>12.00</pICMS><vICMS>12.00</vICMS></ICMS00>') => `<cteProc><CTe><infCte versao="4.00" Id="CTe${CH}"><ide><CFOP>6353</CFOP><natOp>TRANSPORTE</natOp><mod>57</mod><serie>1</serie><nCT>123</nCT><dhEmi>2026-12-05T10:00:00-03:00</dhEmi><tpAmb>1</tpAmb><tpCTe>0</tpCTe><modal>01</modal><tpServ>0</tpServ><xMunIni>SAO PAULO</xMunIni><UFIni>SP</UFIni><xMunFim>TAIOBEIRAS</xMunFim><UFFim>MG</UFFim>${toma}</ide>`
  + `<compl><xObs>OBS A</xObs><ObsCont xCampo="1"><xTexto>OBS A</xTexto></ObsCont><ObsCont xCampo="2"><xTexto>OBS B</xTexto></ObsCont></compl>`
  + parte('emit', 'enderEmit', 'TRANSPORTADORA EXEMPLO', '11222333000181') + parte('rem', 'enderReme', 'REMETENTE EXEMPLO', '11444777000161') + parte('dest', 'enderDest', 'DESTINO & CIA EXEMPLO'.replace('&', '&amp;'), '12345678000195')
  + `<vPrest><vTPrest>100.00</vTPrest><vRec>90.00</vRec><Comp><xNome>FRETE</xNome><vComp>100.00</vComp></Comp></vPrest><imp><ICMS>${icms}</ICMS></imp>`
  + `<infCTeNorm><infCarga><vCarga>1500.5</vCarga><proPred>PAPEL</proPred><infQ><cUnid>01</cUnid><tpMed>PESO REAL</tpMed><qCarga>25.0000</qCarga></infQ></infCarga><infDoc>${`<infNFe><chave>${NF}</chave></infNFe>`.repeat(docs)}</infDoc><infModal><rodo><RNTRC>999</RNTRC></rodo></infModal></infCTeNorm>`
  + `</infCte><infCTeSupl><qrCodCTe>https://exemplo.test/qr?chCTe=${CH}&amp;tpAmb=1</qrCodCTe></infCTeSupl></CTe><protCTe><infProt><dhRecbto>2026-12-05T10:00:01-03:00</dhRecbto><nProt>777</nProt></infProt></protCTe></cteProc>`;

describe('o DACTE do XML do CT-e (28/12/2026)', () => {
  it('o que ele mostra', () => {
    expect(modeloDoDacte(cte())).toMatchObject({
      chave: CH, numero: '123', emissao: '05/12/2026 10:00:00', modal: 'Rodoviário', papel: 'Destinatário', cfop: '6353 - TRANSPORTE', protocolo: '777 - 05/12/2026 10:00:01',
      inicio: 'SAO PAULO - SP', tomador: { nome: 'DESTINO & CIA EXEMPLO', doc: '12.345.678/0001-95', rua: 'RUA A, 1', cidade: 'TAIOBEIRAS - MG' },
      valorDaCarga: '1.500,50', medidas: [{ nome: 'PESO REAL', quanto: '25 KG' }], componentes: [{ nome: 'FRETE', valor: '100,00' }], total: '100,00', receber: '90,00',
      icms: { situacao: '00 - Tributação normal ICMS', base: '100,00', aliquota: '12,00', valor: '12,00' }, docs: [['NF-e', NF, '001/000000456']], obs: 'OBS A | OBS B', rntrc: '999',
    });
  });
  it('o tomador que é outra pessoa, e o ICMS de outro estado', () => {
    const m = modeloDoDacte(cte(1, '<toma4><toma>4</toma><CNPJ>11444777000161</CNPJ><xNome>QUEM PAGA</xNome></toma4>', '<ICMSOutraUF><CST>90</CST><vBCOutraUF>50.00</vBCOutraUF><pICMSOutraUF>18.00</pICMSOutraUF><vICMSOutraUF>9.00</vICMSOutraUF></ICMSOutraUF>'))!;
    expect([m.papel, m.tomador.nome, m.icms.base, m.icms.valor]).toEqual(['Outro', 'QUEM PAGA', '50,00', '9,00']);
  });
  it('desenha uma folha, e outra quando os documentos não cabem', async () => {
    const folhas = async (n: number) => (await PDFDocument.load(await desenharDacte(cte(n)))).getPageCount();
    expect([await folhas(1), await folhas(200)]).toEqual([1, 3]);
  });
  it('o que não é CT-e dá erro', async () => {
    await expect(desenharDacte('<NFe/>')).rejects.toThrow('não é CT-e');
  });
});
