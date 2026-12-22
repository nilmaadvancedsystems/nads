// O MESMO PDF COM OUTROS BYTES (22/12/2026: ~400 DANFEs arquivadas de novo como "… (1).pdf", "… (5).pdf" em dezembro).
//
// O robô do SIEG desenha a DANFE a cada download: o desenho é idêntico, mas o PDF leva a hora em que foi gerado (CreationDate,
// ModDate, /ID), e o sha256 muda. O arquivador via "outro conteúdo com o mesmo nome" e numerava. Aqui sai a impressão digital do
// PDF sem o que só diz QUANDO ele foi gerado: os blocos comprimidos são abertos (a data fica dentro de um deles), e as datas, os
// identificadores e as tabelas de posição (que mudam junto) não entram na conta. Qualquer outra diferença — um valor, o carimbo de
// CANCELADA, uma página — dá outra impressão. Na dúvida (cifrado, grande demais, bloco que não abre) → null: vale só o sha256.
'use strict';
const crypto = require('crypto');
const zlib = require('zlib');

const MAIOR = 4 * 1024 * 1024;

const semDatas = t => t
  .replace(/\/(?:CreationDate|ModDate)\s*(?:\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]*>)/g, '')
  .replace(/\/ID\s*\[\s*(?:<[0-9A-Fa-f\s]*>|\((?:\\[\s\S]|[^\\)])*\))\s*(?:<[0-9A-Fa-f\s]*>|\((?:\\[\s\S]|[^\\)])*\))\s*\]/g, '')
  .replace(/<(xmp:(?:CreateDate|ModifyDate|MetadataDate)|xmpMM:(?:DocumentID|InstanceID))>[^<]*<\/\1>/g, '')
  .replace(/\b(?:xmp:(?:CreateDate|ModifyDate|MetadataDate)|xmpMM:(?:DocumentID|InstanceID))="[^"]*"/g, '');
/** O texto fora dos blocos: também sem os tamanhos e as posições, que mudam quando a data comprimida muda de tamanho. */
const foraDosBlocos = t => semDatas(t)
  .replace(/\/Length\s+\d+(?!\s+\d+\s+R)/g, '')
  .replace(/\bxref\s+(?:\d+\s+\d+\s+(?:\d{10}\s\d{5}\s[nf]\s*)*)+/g, '')
  .replace(/\bstartxref\s+\d+/g, '');

/** A impressão digital do PDF (sha256 em hexadecimal), ou null quando não dá para garantir. */
function conteudoPdf(buf) {
  if (!buf || !buf.length || buf.length > MAIOR || buf.subarray(0, 5).toString('latin1') !== '%PDF-') return null;
  const t = buf.toString('latin1');
  if (/\/Encrypt\b/.test(t)) return null;
  const h = crypto.createHash('sha256');
  const por = s => { h.update(Buffer.from(s, 'latin1')); h.update('\0'); };
  const re = /\bstream\r?\n/g;
  let pos = 0, m, blocos = 0;
  while ((m = re.exec(t))) {
    const antes = t.slice(pos, m.index), ini = re.lastIndex;
    const dic = antes.slice(Math.max(0, antes.lastIndexOf(' obj')));
    const tam = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dic);
    let fim = tam && /^\s*endstream/.test(t.slice(ini + +tam[1], ini + +tam[1] + 14)) ? ini + +tam[1] : -1;
    if (fim < 0) { fim = t.indexOf('endstream', ini); if (fim < 0) return null; }
    const xref = /\/Type\s*\/XRef\b/.test(dic);
    // a tabela de posições comprimida: não entra, mas o resto do que está antes dela entra
    por(foraDosBlocos(xref ? antes.slice(0, antes.length - dic.length) : antes));
    if (!xref) {
      let dados = buf.subarray(ini, fim);
      if (/\/Filter\s*(?:\[\s*)?\/FlateDecode\s*(?:\]|\/(?!\w+Decode)|>>)/.test(dic) && !/\/DecodeParms\b/.test(dic)) {
        try { dados = zlib.inflateSync(dados); } catch (e) { return null; }
        let s = dados.toString('latin1');
        // o bloco de objetos começa com as posições de cada um (mudam com o tamanho da data): só os números dos objetos entram
        const primeiro = /\/Type\s*\/ObjStm\b/.test(dic) ? /\/First\s+(\d+)/.exec(dic) : null;
        if (primeiro) s = s.slice(0, +primeiro[1]).trim().split(/\s+/).filter((_, i) => i % 2 === 0).join(' ') + '\n' + s.slice(+primeiro[1]);
        por(semDatas(s));
      } else por(semDatas(dados.toString('latin1')));
    }
    blocos++;
    re.lastIndex = pos = fim + 'endstream'.length;
  }
  if (!blocos) return null;
  por(foraDosBlocos(t.slice(pos)));
  return h.digest('hex');
}

module.exports = { conteudoPdf };
