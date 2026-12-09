import { describe, expect, it } from 'vitest';
import { arquivoAntigo, conversaComMensagem, midiaDaMensagem, previaDoLink } from './whatsappAtendimento';
import { conteudoDoEspecial, lerEspecial, pixParaCopiar, textoDoEspecial, type PixDaConversa } from './whatsappEspecial';

describe('a enquete, o evento e o contato da conversa', () => {
  it('a enquete: tira as opções vazias e pede duas', () => {
    const e = lerEspecial({ tipo: 'enquete', pergunta: ' Qual dia? ', opcoes: ['Seg', '', 'Ter '], varias: false });
    expect(conteudoDoEspecial(e)).toEqual({ poll: { name: 'Qual dia?', values: ['Seg', 'Ter'], selectableCount: 1 } });
    expect(textoDoEspecial(e)).toBe('📊 Qual dia?\n○ Seg\n○ Ter');
    expect(() => lerEspecial({ tipo: 'enquete', pergunta: 'x', opcoes: ['a', 'a'] })).toThrow('iguais');
    expect(() => lerEspecial({ tipo: 'enquete', pergunta: 'x', opcoes: ['a'] })).toThrow('duas opções');
    expect(() => lerEspecial({ tipo: 'enquete', opcoes: ['a', 'b'] })).toThrow('pergunta');
  });
  it('o evento: a hora é a de Brasília e o fim vem depois do começo', () => {
    const e = lerEspecial({ tipo: 'evento', nome: 'Reunião', inicio: '2026-12-09T21:00:00.000Z', fim: '2026-12-09T22:00:00.000Z', local: 'Escritório', ligacao: true });
    expect(textoDoEspecial(e)).toBe('📅 Reunião\n09/12/2026, 18:00 a 19:00\nEscritório');
    expect(conteudoDoEspecial(e)).toMatchObject({ event: { name: 'Reunião', startDate: new Date('2026-12-09T21:00:00.000Z'), call: 'video', location: { name: 'Escritório' } } });
    expect(() => lerEspecial({ tipo: 'evento', nome: 'x', inicio: '' })).toThrow('data');
    expect(() => lerEspecial({ tipo: 'evento', nome: 'x', inicio: '2026-12-09T21:00:00Z', fim: '2026-12-09T20:00:00Z' })).toThrow('antes');
  });
  it('o Pix: a chave confere com o tipo, e copia do jeito que o banco aceita', () => {
    const pix = (forma: string, chave: string) => lerEspecial({ tipo: 'pix', forma, chave, nome: 'Maria Exemplo' }) as PixDaConversa;
    expect(conteudoDoEspecial(pix('celular', '+55 (38) 99999-0000'))).toEqual({ text: '*Chave Pix*\nMaria Exemplo\nCelular: 38 99999-0000' });
    expect([pix('celular', '38999990000'), pix('cpf', '111.444.777-35'), pix('cnpj', '11222333000181'), pix('email', 'a@b.com')].map(pixParaCopiar)).toEqual(['+5538999990000', '11144477735', '11222333000181', 'a@b.com']);
    for (const [f, c] of [['celular', '3899'], ['cpf', '123'], ['cnpj', '1'], ['email', 'x'], ['aleatoria', 'abc']]) expect(() => pix(f, c)).toThrow('não confere');
    expect(() => pix('outra', '1')).toThrow('tipo');
  });
  it('o contato: o cartão com o número', () => {
    const e = lerEspecial({ tipo: 'contato', nome: 'João\nda Padaria', numero: '(38) 99999-0000' });
    expect(JSON.stringify(conteudoDoEspecial(e))).toContain('FN:João da Padaria\\nTEL;type=CELL;type=VOICE;waid=5538999990000:+5538999990000');
    expect(() => lerEspecial({ tipo: 'contato', nome: 'x', numero: '1' })).toThrow('número');
    expect(() => lerEspecial(null)).toThrow('não existe');
  });
});

describe('a miniatura da mídia', () => {
  it('a leve entra; a conversa grande demais perde as miniaturas das mais velhas', () => {
    const foto = (b: string) => midiaDaMensagem({ key: { id: 'F1', remoteJid: '5538999990000@s.whatsapp.net' }, message: { imageMessage: { directPath: '/v/x', mediaKey: 'QQ==', mimetype: 'image/jpeg', jpegThumbnail: b } } });
    expect(foto('QUJD')?.miniatura).toBe('data:image/jpeg;base64,QUJD');
    expect(foto('A'.repeat(10000))?.miniatura).toBeUndefined();
    const m = (i: number) => ({ de: 'cliente' as const, texto: 'foto', em: '2026-12-09T10:' + String(i).padStart(2, '0') + ':00.000Z', midia: { ...foto('QUJD')!, id: 'F' + i, miniatura: 'data:image/jpeg;base64,' + 'A'.repeat(8990) } });
    const c = Array.from({ length: 99 }, (_, i) => m(i)).reduce<Record<string, unknown> | null>((x, y) => conversaComMensagem(x, '5538999990000', y), null);
    const lista = (c?.mensagens || []) as { midia?: { miniatura?: string } }[];
    expect(JSON.stringify(lista).length).toBeLessThan(820000);
    expect([lista[0].midia?.miniatura, lista[98].midia?.miniatura?.length]).toEqual([undefined, 8990 + 23]);
  });
});

describe('a prévia do link', () => {
  it('vem com o título, o texto e a foto pequena; sem título, não', () => {
    const m = (ext: object) => ({ key: { id: 'x', remoteJid: '5538999990000@s.whatsapp.net' }, message: { extendedTextMessage: { text: 'olha https://a.com/x', ...ext } } });
    expect(previaDoLink(m({ matchedText: 'https://a.com/x', title: 'Título', description: 'Texto', jpegThumbnail: 'QUJD' }))).toEqual({ url: 'https://a.com/x', titulo: 'Título', descricao: 'Texto', foto: 'data:image/jpeg;base64,QUJD' });
    expect(previaDoLink(m({ matchedText: 'https://a.com/x' }))).toBeUndefined();
    expect(previaDoLink(m({ matchedText: 'https://a.com/x', title: 'T', jpegThumbnail: 'A'.repeat(20000) }))?.foto).toBeUndefined();
  });
});

describe('o arquivo que ficou na conversa só pelo nome', () => {
  it('o documento, a foto e o áudio dão para pedir; o texto e o que já tem o arquivo, não', () => {
    const de = (texto: string, mais = {}) => arquivoAntigo({ de: 'cliente', em: '2026-11-16T19:34:00.000Z', texto, ...mais });
    expect(de('mandou um PDF (Extrato.pdf)')).toEqual({ id: 'antiga|2026-11-16T19:34:00.000Z|mandou um PDF (Extrato.pdf)', nome: 'Extrato.pdf', tipo: 'document' });
    expect(['mandou uma foto: olha', 'mandou um áudio', 'mandou um vídeo', '🎤 Áudio', 'Figurinha', '📎 nota.xlsx\nsegue'].map(x => de(x)?.tipo)).toEqual(['image', 'audio', 'video', 'audio', 'sticker', 'document']);
    expect([de('Segue o extrato'), de('mandou uma fotografia'), de('mandou um PDF (a.pdf)', { apagada: true })]).toEqual([null, null, null]);
  });
});
