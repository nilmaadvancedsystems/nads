// AS NOTAS GUARDADAS COMO GADO QUE NÃO SÃO GADO (23/12/2026). Até 22/12 a palavra "bovino" bastava: a carne do frigorífico, a compra de
// mercado e o suplemento foram para ESPECÍFICOS\AGRO\GADO com "GADO" no nome. A regra foi corrigida (arquivador-regras.js, ehGadoVivo); isto
// acha o que ficou para trás e monta o PLANO para o MESMO executor (arquivador-correcao.js, etapa "pasta": só rename no G:, nunca
// sobrescreve, confere cada lote, diário com o --desfazer; o mesmo conteúdo já no destino vai para a quarentena).
//   a nota que não é de gado  → …\RECEBIDOS\NF-e ou …\EMITIDOS, sem "GADO" no nome
//   a avulsa (série 890-899) de gado guardada na pasta do XML ("MM-AAAA_NF-e_<8 dígitos>.pdf") → o lugar que a regra de hoje dá NESTE cliente
//
// SÓ LEITURA: abre as notas dessas pastas. Na dúvida a nota FICA (ficam.csv): sem o código dos produtos, com sinal de animal (código 01…,
// GTA, garrote, "CB" de cabeça), de carvão ou café, ou com o conhecimento de transporte junto.
//
//   node arquivador-gado-errado.js [--drive "G:\Meu Drive"] [--saida <pasta>]
//   node arquivador-correcao.js --plano <saida>\plano-gado-errado.jsonl --etapas pasta [--producao --confirmo]
// Ou sozinho, uma vez, na madrugada (criarMudancaDaMadrugada, ligada no arquivador.js).
'use strict';
const fs = require('fs');
const path = require('path');
const R = require('./arquivador-regras');
const { raizesDoDrive } = require('./arquivador-gta-outros');

const W = path.win32;
const N = s => R.norm(s).trim();
const listarDoDisco = p => fs.promises.readdir(p, { withFileTypes: true }).then(l => l.map(e => ({ nome: e.name, pasta: e.isDirectory() })), e => { if (e.code === 'ENOENT') return []; throw e; });
async function textoDoDisco(p) {
  const e = await require('./arquivador-novo').montarEntrada(W.basename(p), p, await fs.promises.readFile(p));
  return [].concat(e.texto || []).join('\n');
}

/** Por que a nota fica em GADO; null quando os códigos dos produtos dizem que não há animal vivo nela. */
function porqueFica(texto) {
  const u = R.norm(texto);
  if (/\bDACTE\b/.test(u)) return 'tem um conhecimento de transporte junto: conferir';
  if (R.ehGadoVivo(u)) return 'é gado vivo';
  const ncms = R.ncmsDaNota(u);
  if (!ncms.length) return 'os códigos dos produtos não foram lidos';
  if (ncms.some(n => n.startsWith('01')) || /\bGTA\b|\bTRANSITO ANIMAL\b|\bGARROTES?\b|\bCB \d/.test(u)) return 'tem sinal de animal vivo: conferir';
  if (/\bCARVAO\b|\bCAFE (EM GRAO|CRU|BENEFICIADO|ARABICA|CONILON)/.test(u)) return 'é de carvão ou café: conferir';
  return null;
}

/** O plano das raízes [{ ano, raiz }]. o: { cadastro, listar(p), texto(p) }. → { plano, ficam, erros, pastas, abertas } */
async function planejar(raizes, o = {}) {
  const listar = o.listar || listarDoDisco, texto = o.texto || textoDoDisco;
  const cadastro = o.cadastro || require('./arquivador-novo').carregarCadastro({});
  const plano = [], ficam = [], erros = [];
  let pastas = 0, abertas = 0;
  for (const { ano, raiz } of raizes) {
    const clientes = (await listar(raiz)).filter(x => x.pasta && /^\d+ - /.test(x.nome)).map(x => x.nome);
    let i = 0;
    const umCliente = async cliente => {
      pastas++;
      const fica = (de, porque) => ficam.push({ de, porque });
      const mover = (de, para, papel, porque) => plano.push({ ordem: 3, etapa: 'pasta', gravidade: 'ERRADO-PASTA', acao: 'MOVER', automatico: true, confianca: 1, ano, cliente, papel, de, para, porque });
      const ler = async de => { abertas++; try { return await texto(de); } catch (e) { fica(de, 'a nota não abriu: ' + e.message); return null; } };
      const deGado = async (dir, lado) => {
        for (const x of await listar(dir)) {
          if (x.pasta || !/ - NF-e GADO \d+ - .*\.pdf$/i.test(x.nome)) continue;
          const de = W.join(dir, x.nome), t = await ler(de);
          if (t == null) continue;
          const porque = porqueFica(t);
          if (porque) { if (porque !== 'é gado vivo') fica(de, porque); continue; }
          const pastaDoLado = W.dirname(W.dirname(W.dirname(dir)));
          mover(de, W.join(pastaDoLado, ...(lado === 'RECEBIDOS' ? [R.SUB_RECEBIDOS['NF-e']] : []), x.nome.replace(' - NF-e GADO ', ' - NF-e ')), 'NAO-E-GADO', 'a nota não é de gado vivo e estava em AGRO\\GADO (23/12/2026)');
        }
      };
      const doXml = async dir => {
        for (const x of await listar(dir)) {
          if (x.pasta) { if (/^\d{2}$/.test(x.nome)) await doXml(W.join(dir, x.nome)); continue; }
          if (!/^\d{2}-\d{4}_NF-e_\d{8}( \(\d+\))?\.pdf$/i.test(x.nome)) continue;
          const de = W.join(dir, x.nome), t = await ler(de);
          if (t == null || !R.ehGadoVivo(R.norm(t))) continue;   // as outras avulsas: ao lado do XML, a regra de 27/10/2026
          const d = R.decidir({ nome: x.nome, rel: x.nome, texto: [t] }, { cadastro, hoje: new Date() });
          const lugar = d.acao === 'ARQUIVAR' ? [d].concat(d.copias || []).find(l => String(l.destinoRelativo || '').startsWith(cliente + '\\')) : null;
          if (!lugar || d.anoRaiz !== ano || !/\\AGRO\\GADO$/.test(lugar.destinoRelativo)) { fica(de, 'avulsa de gado sem destino certo neste cliente (' + (d.motivo || d.destinoRelativo) + ')'); continue; }
          mover(de, W.join(raiz, lugar.destinoRelativo, d.nomeFinal), 'AVULSA', 'a nota avulsa de gado estava na pasta do XML (23/12/2026)');
        }
      };
      const pFiscal = W.join(raiz, cliente, 'FISCAL');
      for (const reg of (await listar(pFiscal)).filter(x => x.pasta)) for (const topo of (await listar(W.join(pFiscal, reg.nome))).filter(x => x.pasta)) {
        const p = W.join(pFiscal, reg.nome, topo.nome);
        if (/^\d+\.\s*XML$/i.test(topo.nome.trim())) await doXml(W.join(p, 'NF-e'));
        if (!/DOCUMENTOS FISCAIS$/.test(N(topo.nome))) continue;
        for (const mes of ['', ...(await listar(p)).filter(x => x.pasta && /^\d{2}$/.test(x.nome)).map(x => x.nome)])
          for (const lado of ['EMITIDOS', 'RECEBIDOS']) await deGado(W.join(p, mes, lado, 'ESPECÍFICOS', 'AGRO', 'GADO'), lado);
      }
    };
    await Promise.all(Array.from({ length: Math.min(8, clientes.length) }, async () => { while (i < clientes.length) { const c = clientes[i++]; try { await umCliente(c); } catch (e) { erros.push({ p: W.join(raiz, c), erro: e.message }); } } }));
  }
  plano.sort((a, b) => a.de.localeCompare(b.de));
  return { plano, ficam, erros, pastas, abertas };
}
const conta = (r, p) => r.plano.filter(x => x.papel === p).length;
const resumir = r => ({ clientesOlhados: r.pastas, notasAbertas: r.abertas, mover: r.plano.length, naoEramGado: conta(r, 'NAO-E-GADO'), avulsas: conta(r, 'AVULSA'), clientes: new Set(r.plano.map(p => p.cliente)).size, ficam: r.ficam.length, naoAbriram: r.erros.length });

function gravarPlano(saida, r) {
  fs.mkdirSync(saida, { recursive: true });
  const arq = path.join(saida, 'plano-gado-errado.jsonl'), csv = s => '"' + String(s).replace(/"/g, '""') + '"';
  fs.writeFileSync(arq, r.plano.map(p => JSON.stringify(p)).join('\n') + (r.plano.length ? '\n' : ''));
  fs.writeFileSync(path.join(saida, 'ficam.csv'), '\uFEFFcaminho;por que\n' + r.ficam.map(f => csv(f.de) + ';' + csv(f.porque)).join('\n') + '\n');
  fs.writeFileSync(path.join(saida, 'resumo.json'), JSON.stringify(Object.assign({}, resumir(r), { erros: r.erros.slice(0, 50) }), null, 1));
  return arq;
}

/** Sozinho, uma vez só, entre 1h e 5h: o mesmo relógio e as mesmas travas da limpeza dos repetidos. */
const criarMudancaDaMadrugada = o => require('./arquivador-repetidos').criarLimpezaDaMadrugada(Object.assign({ planejar, resumir, gravarPlano, raizes: () => raizesDoDrive(o.drive), pasta: 'gado-errado', textos: {
  fazendo: 'Conferindo as notas guardadas como gado', feito: 'Tirou da pasta GADO as notas que não são de gado', erro: 'A conferência das notas de gado parou',
  resumo: r => { const s = resumir(r); return s.naoEramGado + ' nota(s) que não eram de gado e ' + s.avulsas + ' avulsa(s) de gado mudaram de pasta, em ' + s.clientes + ' cliente(s)' + (s.ficam ? '; ' + s.ficam + ' ficaram para conferir' : ''); },
} }, o));

module.exports = { planejar, porqueFica, resumir, gravarPlano, criarMudancaDaMadrugada };

if (require.main === module) {
  const a = process.argv.slice(2), valor = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  (async () => {
    const r = await planejar(raizesDoDrive(valor('--drive') || W.dirname(R.RAIZ_CLIENTES)));
    const saida = valor('--saida') || path.join(process.env.ARQ_NOVO_CONTROLE || require('./pastas-locais').CONTROLE, 'gado-errado', new Date().toISOString().replace(/\D/g, '').slice(0, 14));
    const arq = gravarPlano(saida, r);
    console.log(JSON.stringify(resumir(r), null, 1) + '\n\nnada foi mexido. Simulação do executor:\n  node arquivador-correcao.js --plano "' + arq + '" --etapas pasta');
    await require('./arquivador-novo').encerrarOcr();
  })().catch(e => { console.error('PAREI: ' + e.message); process.exitCode = 1; });
}
