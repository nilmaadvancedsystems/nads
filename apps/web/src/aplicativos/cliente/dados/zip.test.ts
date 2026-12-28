import { tarefas } from '@nads/core';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { juntarIguais, nomeDoEnviado, type ItemDaBiblioteca } from './biblioteca';
import { dentroDoZip, textoDoArquivo } from './zip';

const bytes = (t: string) => new TextEncoder().encode(t);
const blob = (b: Uint8Array) => new Blob([b as BlobPart]);

describe('a prévia do .zip', () => {
  it('lista por pasta e nome, sem o lixo do Mac e do Windows, e abre o arquivo com o tipo certo', async () => {
    const l = await dentroDoZip(blob(tarefas.zipSemCompressao([
      { nome: 'Notas/nota 10.xml', bytes: bytes('<a><b/></a>') }, { nome: 'Notas/nota 2.xml', bytes: bytes('x') }, { nome: 'Férias.pdf', bytes: bytes('%PDF') },
      { nome: '__MACOSX/._Férias.pdf', bytes: bytes('x') }, { nome: 'Notas/Thumbs.db', bytes: bytes('x') },
    ])));
    expect(l!.map(a => a.pasta + '|' + a.nome)).toEqual(['|Férias.pdf', 'Notas|nota 2.xml', 'Notas|nota 10.xml']);
    const pdf = await l![0].abrir();
    expect(pdf.type).toBe('application/pdf');
    expect(await pdf.text()).toBe('%PDF');
    expect(await textoDoArquivo('nota 10.xml', await l![2].abrir())).toBe('<a>\n<b/>\n</a>');
  });
  it('abre o comprimido, com o nome na página do Windows', async () => {
    const dentro = bytes('folha '.repeat(200)), comp = new Uint8Array(deflateRawSync(dentro));
    // o mesmo .zip sem compressão, com o miolo trocado pelo comprimido, o método 8 e o "ã" da página 850 (0xC6)
    const z = tarefas.zipSemCompressao([{ nome: 'p?o.txt', bytes: comp }]);
    const v = new DataView(z.buffer, z.byteOffset, z.byteLength);
    const central = v.getUint32(z.length - 6, true);
    v.setUint16(central + 10, 8, true); v.setUint32(central + 24, dentro.length, true);
    z[central + 46 + 1] = 0xc6;
    const l = await dentroDoZip(blob(z));
    expect(l![0]).toMatchObject({ nome: 'pão.txt', tamanho: 1200 });
    expect(await (await l![0].abrir()).text()).toBe('folha '.repeat(200));
  });
  it('avisa do arquivo com senha e devolve null no que não é .zip', async () => {
    const z = tarefas.zipSemCompressao([{ nome: 'a.pdf', bytes: bytes('x') }]);
    const v = new DataView(z.buffer, z.byteOffset, z.byteLength);
    const central = v.getUint32(z.length - 6, true);
    v.setUint16(central + 8, v.getUint16(central + 8, true) | 1, true);
    await expect((await dentroDoZip(blob(z)))![0].abrir()).rejects.toThrow('tem senha');
    expect(await dentroDoZip(blob(bytes('não é um zip, é só um texto qualquer')))).toBeNull();
  });
});

describe('os documentos iguais numa linha só', () => {
  const item = (nome: string, mais: Partial<ItemDaBiblioteca> = {}): ItemDaBiblioteca =>
    ({ chave: nome, pasta: 'enviados', nome, detalhe: '', mes: '2026-10', data: '2026-10-01', formato: 'PDF', novo: false, abre: true, origem: { tipo: 'escritorio', id: nome }, ...mais });
  const resumo = (l: ItemDaBiblioteca[]) => juntarIguais(l).map(x => ('itens' in x ? x.nome + ' x' + x.itens.length : x.nome));
  it('a data do nome fica legível', () => {
    expect(nomeDoEnviado('Fatura_20260101.pdf')).toBe('Fatura 01/01/2026');
    expect(nomeDoEnviado('9682-9687.zip')).toBe('9682-9687');
    expect(nomeDoEnviado('Nota 20269999.pdf')).toBe('Nota 20269999');
  });
  it('junta três ou mais em que só muda o número, no lugar do primeiro', () => {
    expect(resumo([item('Contrato'), item('Fatura 01/02/2026'), item('Recibo 5'), item('Fatura 01/01/2026'), item('Fatura 01/03/2026')])).toEqual(['Contrato', 'Fatura x3', 'Recibo 5']);
    expect(resumo([item('DANFE 1'), item('DANFE 2')])).toEqual(['DANFE 1', 'DANFE 2']);
  });
  it('não junta guia, formato diferente, só número, nem o que não abre', () => {
    const tres = (f: (n: number) => ItemDaBiblioteca) => resumo([1, 2, 3].map(f)).length;
    expect(tres(n => item('Guia DARF 1' + n + '/2026', { pasta: 'guias' }))).toBe(3);
    expect(tres(n => item('Fatura ' + n, { formato: (['PDF', 'XLSX', 'XML'] as const)[n - 1] }))).toBe(3);
    expect(tres(n => item('968' + n + '-9687'))).toBe(3);
    expect(tres(n => item('Fatura ' + n, { abre: false }))).toBe(3);
    expect(tres(n => item('Cartão de ponto - ' + ['Ana', 'Beto', 'Caio'][n - 1]))).toBe(3);
  });
});
