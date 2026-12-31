// Um PDF da pasta Downloads do PC do Vitor (31/12/2026, o relatório dos honorários da 389: "ta em downloads do windows"). Só lê, e só
// isto: um .pdf de verdade, pelo nome exato, solto na pasta Downloads. Nunca outra pasta, outro tipo de arquivo, atalho nem lista
// do que há nela.
'use strict';
const fs = require('fs');
const path = require('path');

const NOME = /^[A-Za-zÀ-ú0-9][A-Za-zÀ-ú0-9 ._()-]{0,100}\.pdf$/i;
const MAXIMO = 8 * 1024 * 1024;

/** { nome, dados } do PDF, ou { erro }. */
function pdfDosDownloads(nome, pasta) {
  if (typeof nome !== 'string' || !NOME.test(nome) || nome.includes('..')) return { erro: 'nome de PDF inválido' };
  let achado;
  try { achado = fs.readdirSync(pasta, { withFileTypes: true }).find(a => a.isFile() && a.name.toLowerCase() === nome.toLowerCase()); } catch (e) { return { erro: 'não abri a pasta Downloads' }; }
  if (!achado) return { erro: 'não achei ' + nome + ' na pasta Downloads deste PC' };
  const arq = path.join(pasta, achado.name);
  if (fs.statSync(arq).size > MAXIMO) return { erro: 'o PDF passa de 8 MB' };
  const dados = fs.readFileSync(arq);
  if (dados.subarray(0, 5).toString('latin1') !== '%PDF-') return { erro: 'o arquivo não é um PDF' };
  return { nome: achado.name, dados };
}

module.exports = { pdfDosDownloads };
