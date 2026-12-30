// O que foi mandado ao cliente por e-mail ou WhatsApp também aparece na Área do Cliente (28/12/2026, o dono: "quero que o que
// for enviado pro cliente no gmail, apareca aqui na area do cliente" e "o que enviado por whatsapp aparece la tambem").
//
// Três entradas:
//   - o robô manda o e-mail (vigia-robo.js › enviar, com dados.naArea { codigos, area }): na hora;
//   - a equipe manda à mão pelo Gmail: na leitura da pasta Enviados (download-attachments.js › lerEnviados);
//   - a equipe manda um arquivo pelo WhatsApp, pelo nads ou pelo celular (whatsapp.js).
// O que já tem caminho próprio não passa por aqui: as guias dos lotes, o boleto e a NFS-e de honorários, os documentos do DP.
//
// A guia lida (DAS, DARF, DAE, DAM) vai para Guias; o resto, para Documentos: areasCliente/{token}/documentos/{id} com o
// tipo 'enviado' (os bytes em {id}~{n}). O tipo é outro que o 'escritorio' porque o robo/area-cliente.js apaga desse o que
// não está na pasta DO ESCRITÓRIO do Drive.
//
// A empresa tem de ser certa: com mais de uma possível (o mesmo e-mail ou número em várias), só vai se o PDF trouxer o CNPJ
// de uma só. Na dúvida não vai, e o log diz. Nada daqui derruba o envio.
const { createHash } = require('crypto');
const { limparDocumento, cnpjsComLetrasNoTexto } = require('./gerado/documento');

const AREAS = ['fiscal', 'dp', 'contabil', 'societario'];
const MAIOR = 5 * 1024 * 1024;
// só documento: foto, áudio e vídeo da conversa não são documento do cliente (e o logo da assinatura vem como imagem)
const EXTENSOES = /\.(pdf|xlsx?|csv|docx?|pptx?|txt|xml|zip|rar|ofx)$/i;
// o e-mail que saiu pelo robô leva esta marca: a leitura dos Enviados não o publica de novo
const CABECALHO_DO_ROBO = 'X-Nilma-Robo';

const ehDocumento = nome => EXTENSOES.test(String(nome || '').trim());
// o que o cliente manda pelo WhatsApp (28/12/2026): a foto do papel também conta
const ehDocumentoOuFoto = nome => ehDocumento(nome) || /\.(jpe?g|png|webp)$/i.test(String(nome || '').trim());

/** A empresa do arquivo: a única possível, ou a única cujo CNPJ está escrito nele. null = não dá para saber. */
function empresaCerta(empresas, texto) {
  const unicas = [...new Map((empresas || []).filter(e => e && /^\d+$/.test(String(e.codigo || ''))).map(e => [String(e.codigo), e])).values()];
  if (unicas.length < 2) return unicas[0] || null;
  // "26.124.295/0001-00" ou só os dígitos; o número maior que contém o CNPJ (um código de barras) não vale
  const achados = new Set((String(texto || '').match(/(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/g) || []).map(limparDocumento));
  for (const x of cnpjsComLetrasNoTexto(texto)) achados.add(x.cnpj);
  const batem = unicas.filter(e => limparDocumento(e.cnpj).length === 14 && achados.has(limparDocumento(e.cnpj)));
  return batem.length === 1 ? batem[0] : null;
}

/** O id pelo conteúdo: o mesmo arquivo pelo e-mail e pelo WhatsApp é um documento só. */
const idDoEnviado = (codigo, buffer) => 'env-' + codigo + '-' + createHash('sha1').update(buffer).digest('hex').slice(0, 24);

async function textoDoArquivo(nome, buffer) {
  if (!/\.pdf$/i.test(nome)) return '';
  try { return ((await require('./arquivador-novo').montarEntrada(nome, nome, buffer)).texto || []).join('\n'); } catch (e) { return ''; }
}

/** extra: { doCliente?, antigo?, canal? } (area-retroativo.js; canal 'whatsapp': o que o cliente mandou por lá). Devolve se gravou em algum link. */
async function gravarDocumento(db, tokens, codigo, area, nome, buffer, em, extra) {
  let gravou = false;
  const N = require('./envios-do-nads');
  const id = idDoEnviado(codigo, buffer);
  const pedacos = N.pedacosDoPdfCliente(buffer);
  const doc = { tipo: 'enviado', id, nome: nome.slice(0, 200), area, enviadoEm: em, tamanho: buffer.length, partes: pedacos.length, ...(extra || {}) };
  for (const token of tokens) {
    const col = db.collection('areasCliente').doc(token).collection('documentos');
    if ((await col.doc(id).get()).exists) continue;   // já está lá: fica com a data do primeiro envio
    // os bytes antes do documento (o documento diz quantos pedaços tem)
    for (const p of pedacos) await col.doc(id + '~' + p.n).set({ base64: p.base64, n: p.n, total: p.total, de: id });
    await col.doc(id).set(doc);
    gravou = true;
  }
  return gravou;
}

/**
 * Publica os arquivos na Área da empresa. empresas: [{ codigo, cnpj? }] possíveis; arquivos: [{ nome, buffer }];
 * area: 'fiscal' | 'dp' | 'contabil' | 'societario'; em: ISO do envio. Nunca joga erro: { publicados, fora: ['nome: porquê'] }.
 */
async function publicarEnviado(db, { empresas, arquivos, area, em, canal }, log = () => {}, partes = {}) {
  const r = { publicados: 0, fora: [] };
  const N = require('./envios-do-nads');
  const lerTexto = partes.lerTexto || textoDoArquivo;
  const lerGuia = partes.lerGuia || N.guiaDoArquivoParaOCliente;
  const daArea = AREAS.includes(area) ? area : 'contabil';
  const possiveis = new Set((empresas || []).map(e => String((e && e.codigo) || '')).filter(Boolean));
  for (const a of arquivos || []) {
    const nome = String((a && a.nome) || '').split(/[\\/]/).pop().trim();
    if (!(partes.aceita || ehDocumento)(nome) || !a.buffer || !a.buffer.length) continue;
    try {
      const empresa = empresaCerta(empresas, possiveis.size > 1 ? await lerTexto(nome, a.buffer) : '');
      if (!empresa) { r.fora.push(nome + ': não dá para saber de qual empresa é'); continue; }
      const codigo = String(empresa.codigo);
      if (partes.so && codigo !== String(partes.so)) { r.fora.push(nome + ': é da ' + codigo); continue; }   // area-retroativo.js
      const tokens = await N.tokensDaEmpresa(db, codigo);
      if (!tokens.length) continue;   // sem Área do Cliente
      const guia = /\.pdf$/i.test(nome) ? await Promise.resolve(lerGuia(db, nome, a.buffer, codigo)).catch(() => null) : null;
      if (guia) await N.gravarGuiaNaArea(db, guia, a.buffer, log);
      else if (a.buffer.length > MAIOR) { r.fora.push(nome + ': passa de 5 MB'); continue; }
      else if (!(await gravarDocumento(db, tokens, codigo, daArea, nome, a.buffer, em || new Date().toISOString(), partes.extra)) && partes.extra) continue;   // o antigo que já estava lá não conta
      r.publicados++;
    } catch (err) { r.fora.push(nome + ': ' + String((err && err.message) || err).slice(0, 160)); }
  }
  if (r.publicados) log('Área do Cliente:', r.publicados, 'arquivo(s) enviado(s) por', canal || 'e-mail', 'publicado(s)');
  if (r.fora.length) log('Área do Cliente: enviado por', canal || 'e-mail', 'e não publicado -', r.fora.join(' · '));
  return r;
}

module.exports = { publicarEnviado, empresaCerta, textoDoArquivo, ehDocumento, ehDocumentoOuFoto, idDoEnviado, CABECALHO_DO_ROBO, MAIOR };
