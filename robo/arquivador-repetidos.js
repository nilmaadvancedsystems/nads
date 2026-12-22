// OS PDFs REPETIDOS que já ficaram arquivados (22/12/2026: "quero que voce resolva os problemas do arquivador"). As causas foram
// corrigidas (fgts-extensao.js, arquivador-novo.js, arquivador-pdf-igual.js); isto acha o que ficou para trás e monta o PLANO para o
// MESMO executor (arquivador-correcao.js, etapa "duplicados": confere o conteúdo de novo, leva o repetido para a quarentena do G:,
// não apaga nada, confere cada lote, manifesto e diário com o --desfazer).
//
// Dois casos, sempre dentro da MESMA pasta:
//   guias do FGTS   …\DEPARTAMENTO PESSOAL\<MM>\FGTS com os mesmos bytes em dois nomes. Fica a que tem o número da guia (a que o
//                   robô do FGTS gravou e o pedido aponta); sai a "FGTS 10-2026.pdf".
//   nome numerado   "X (2).pdf" igual a "X.pdf" ou a outro "X (N).pdf" em tudo menos na hora em que o PDF foi gerado (a DANFE do
//                   SIEG baixada de novo). Fica o de número menor. O "(N)" com outro conteúdo é outro documento: fica.
//
// SÓ LEITURA. Lista as pastas e só abre os candidatos (mesmo nome sem o número, tamanho quase igual). Pula as pastas de XML.
//
// Uso (no NILMA-SERVER, onde está o G:):
//   node arquivador-repetidos.js [--drive "G:\Meu Drive"] [--anos 2026] [--saida <pasta>]
//     grava <saida>\plano-repetidos.jsonl e resumo.json (padrão: <controle>\repetidos\<data-hora>)
//   node arquivador-correcao.js --plano <saida>\plano-repetidos.jsonl --etapas duplicados                     (simulação)
//   node arquivador-correcao.js --plano <saida>\plano-repetidos.jsonl --etapas duplicados --producao --confirmo
// Ou sozinho, uma vez, na madrugada (criarLimpezaDaMadrugada, ligada no arquivador.js).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const R = require('./arquivador-regras');
const { conteudoPdf } = require('./arquivador-pdf-igual');

const W = path.win32;
const N = s => R.norm(s).trim();
const dois = n => String(n).padStart(2, '0');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const FOLGA = 512;   // a data comprimida muda o tamanho em poucos bytes

/** "X (2).pdf" → { base: 'x.pdf', n: 2 }; "X.pdf" → { base: 'x.pdf', n: 0 }. */
function numerado(nome) {
  const m = /^(.*) \((\d{1,3})\)(\.pdf)$/i.exec(nome);
  return m ? { base: (m[1] + m[3]).toLowerCase(), n: +m[2] } : { base: nome.toLowerCase(), n: 0 };
}
const temNumeroDaGuia = nome => /\d{16}-\d/.test(nome);

/**
 * Os repetidos de uma pasta: [{ de, igualA, peloConteudo, porque, tamanho }]. nomes: os PDFs dela; ler(p) → Buffer; tamanho(p) → bytes.
 */
async function repetidosDaPasta(pasta, nomes, ler, tamanho) {
  const out = [], tam = new Map(), lidos = new Map(), saem = new Set();
  const t = async n => { if (!tam.has(n)) tam.set(n, await tamanho(W.join(pasta, n))); return tam.get(n); };
  const conteudo = async n => { if (!lidos.has(n)) { const b = await ler(W.join(pasta, n)); lidos.set(n, { sha: sha(b), igual: conteudoPdf(b) }); } return lidos.get(n); };
  const sai = async (n, fica, peloConteudo, porque) => { saem.add(n); out.push({ de: W.join(pasta, n), igualA: W.join(pasta, fica), peloConteudo, porque, tamanho: await t(n) }); };
  const p = pasta.split('\\');
  if (N(p[p.length - 1]) === 'FGTS' && /^\d{2}$/.test(p[p.length - 2] || '') && N(p[p.length - 3] || '') === 'DEPARTAMENTO PESSOAL') {
    const ordem = nomes.slice().sort((a, b) => temNumeroDaGuia(b) - temNumeroDaGuia(a) || numerado(a).n - numerado(b).n || a.localeCompare(b));
    for (let i = 1; i < ordem.length; i++) for (const fica of ordem.slice(0, i)) {
      if (saem.has(fica) || (await t(fica)) !== (await t(ordem[i])) || (await conteudo(fica)).sha !== (await conteudo(ordem[i])).sha) continue;
      await sai(ordem[i], fica, false, 'a mesma guia do FGTS já está em "' + fica + '"');
      break;
    }
  }
  const grupos = new Map();
  for (const n of nomes) { if (saem.has(n)) continue; const x = numerado(n); (grupos.get(x.base) || grupos.set(x.base, []).get(x.base)).push({ nome: n, n: x.n }); }
  for (const g of grupos.values()) {
    if (g.length < 2) continue;
    g.sort((a, b) => a.n - b.n);
    for (let i = 1; i < g.length; i++) for (const fica of g.slice(0, i)) {
      if (saem.has(fica.nome) || Math.abs((await t(fica.nome)) - (await t(g[i].nome))) > FOLGA) continue;
      const a = await conteudo(fica.nome), b = await conteudo(g[i].nome);
      if (a.sha !== b.sha && !(a.igual && a.igual === b.igual)) continue;
      await sai(g[i].nome, fica.nome, a.sha !== b.sha, 'o mesmo documento já está em "' + fica.nome + '"' + (a.sha !== b.sha ? ' (só muda a hora em que o PDF foi gerado)' : ''));
      break;
    }
  }
  return out;
}

/**
 * O plano das raízes [{ ano, raiz }]. o: { ler, tamanho, listar } (os do disco por padrão) e log. A pasta que não abre fica de fora.
 * Assíncrono, 8 clientes por vez: quem chama é o arquivador, que segue respondendo.
 */
async function planejar(raizes, o = {}) {
  const listar = o.listar || (p => fs.promises.readdir(p, { withFileTypes: true }).then(l => l.map(e => ({ nome: e.name, pasta: e.isDirectory() }))));
  const ler = o.ler || (p => fs.promises.readFile(p));
  const tamanho = o.tamanho || (p => fs.promises.stat(p).then(s => s.size));
  const plano = [], erros = [];
  let pastas = 0;
  for (const { ano, raiz } of raizes) {
    const clientes = (await listar(raiz)).filter(x => x.pasta && /^\d+ - /.test(x.nome)).map(x => x.nome);
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(8, clientes.length) }, async () => {
      while (i < clientes.length) {
        const cliente = clientes[i++], pilha = [W.join(raiz, cliente)];
        while (pilha.length) {
          const p = pilha.pop();
          try {
            const itens = await listar(p);
            pastas++;
            for (const x of itens) if (x.pasta && !/^\d+\.\s*XML$/i.test(x.nome.trim())) pilha.push(W.join(p, x.nome));
            const pdfs = itens.filter(x => !x.pasta && /\.pdf$/i.test(x.nome)).map(x => x.nome);
            if (pdfs.length < 2) continue;
            for (const r of await repetidosDaPasta(p, pdfs, ler, tamanho)) plano.push({ ordem: 5, etapa: 'duplicados', gravidade: 'DUPLICADO', acao: 'QUARENTENA', de: r.de, para: null, igualA: r.igualA, peloConteudo: r.peloConteudo, confianca: 1, automatico: true, porque: r.porque, tamanho: r.tamanho, ano, cliente });
          } catch (e) { erros.push({ p, erro: e.message }); }
        }
      }
    }));
  }
  plano.sort((a, b) => a.de.localeCompare(b.de));
  return { plano, erros, pastas };
}
const resumir = r => ({ pastas: r.pastas, repetidos: r.plano.length, fgts: r.plano.filter(p => /guia do FGTS/.test(p.porque)).length, clientes: new Set(r.plano.map(p => p.ano + '\\' + p.cliente)).size, pastasQueNaoAbriram: r.erros.length });

function gravarPlano(saida, r, extra) {
  fs.mkdirSync(saida, { recursive: true });
  const arq = path.join(saida, 'plano-repetidos.jsonl');
  fs.writeFileSync(arq, r.plano.map(p => JSON.stringify(p)).join('\n') + (r.plano.length ? '\n' : ''));
  fs.writeFileSync(path.join(saida, 'resumo.json'), JSON.stringify(Object.assign({}, resumir(r), { erros: r.erros.slice(0, 50) }, extra || {}), null, 1));
  return arq;
}
const carimbo = d => d.getFullYear() + dois(d.getMonth() + 1) + dois(d.getDate()) + '-' + dois(d.getHours()) + dois(d.getMinutes()) + dois(d.getSeconds());

/**
 * Sozinho, uma vez só, entre 1h e 5h, como o fiscal por mês: o plano e o executor em produção num processo à parte, com o "ocupado"
 * segurando o contínuo. Terminou: grava feito.json. Deu erro ou parou às 6h: a próxima madrugada continua do que sobrou.
 * o: { log, painel, ocupado, ocupar, desocupar, controle, drive, anos, agora, planejar, rodarExecutor(arqPlano, ate) }. Outra mudança de uma noite só (a das GTAs,
 * arquivador-gta-outros.js) usa o mesmo relógio, com: pasta (no controle), raizes(), resumir, gravarPlano e textos.
 */
const TEXTOS = { fazendo: 'Procurando os PDFs repetidos dos clientes', feito: 'Tirou os PDFs repetidos das pastas dos clientes', erro: 'A limpeza dos PDFs repetidos parou',
  resumo: r => r.plano.length + ' PDF(s) repetido(s) para a quarentena, ' + resumir(r).fgts + ' deles guias do FGTS' };
function criarLimpezaDaMadrugada(o) {
  const log = o.log || (() => {}), agora = o.agora || (() => new Date()), pasta = o.pasta || 'repetidos', textos = o.textos || TEXTOS, base = path.join(o.controle, pasta), feito = path.join(base, 'feito.json');
  let rodando = false;
  async function tique() {
    const d = agora();
    if (rodando || d.getHours() < 1 || d.getHours() >= 5) return 'fora da hora';
    if (fs.existsSync(feito)) return 'nada a fazer';
    if (o.ocupado && o.ocupado()) return 'o arquivador está ocupado';
    const raizes = o.raizes ? o.raizes() : (o.anos || [2026]).map(ano => ({ ano, raiz: path.join(o.drive, String(ano)) })).filter(x => fs.existsSync(x.raiz));
    if (!raizes.length) return 'sem a raiz';
    rodando = true;
    if (o.ocupar) o.ocupar();
    if (o.painel) o.painel.fazendo(pasta, textos.fazendo);
    try {
      const r = await (o.planejar || planejar)(raizes);
      // raiz que lista vazia (o G: montando) não vale como "feito"
      if (!r.pastas) throw new Error('nenhuma pasta de cliente abriu');
      const saida = path.join(base, carimbo(d)), arq = (o.gravarPlano || gravarPlano)(saida, r);
      const ate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 6, 0, 0).getTime();
      const exec = r.plano.length ? await o.rodarExecutor(arq, ate) : { ok: true, saida: null };
      if (!exec.ok) throw new Error(exec.erro || 'o executor parou');
      if (exec.saida && exec.saida.parouPelaHora) { log(pasta + ': parei às 6h; o resto na próxima madrugada (' + saida + ')'); return 'continua'; }
      fs.writeFileSync(feito, JSON.stringify(Object.assign({ em: new Date().toISOString(), pasta: saida, executor: exec.saida }, (o.resumir || resumir)(r)), null, 1));
      const texto = textos.resumo(r);
      log(pasta + ': pronto - ' + texto + ' (' + saida + ')');
      if (o.painel) o.painel.atividade('arquivamento', textos.feito, texto);
      return 'feito';
    } catch (err) {
      log(pasta + ': parou - ' + err.message + ' (tenta de novo na próxima madrugada)');
      if (o.painel) o.painel.erro('arquivamento', textos.erro, err.message + ': tenta de novo na próxima madrugada');
      return 'erro';
    } finally {
      rodando = false;
      if (o.painel) o.painel.fazendo(pasta, null);
      if (o.desocupar) o.desocupar();
    }
  }
  return { tique };
}

module.exports = { planejar, repetidosDaPasta, resumir, numerado, criarLimpezaDaMadrugada };

if (require.main === module) {
  const a = process.argv.slice(2);
  const valor = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  (async () => {
    const drive = valor('--drive') || W.dirname(R.RAIZ_CLIENTES), anos = String(valor('--anos') || '2026').split('-').map(Number);
    const raizes = [];
    for (let ano = anos[0]; ano <= anos[anos.length - 1]; ano++) { const raiz = path.join(drive, String(ano)); if (fs.existsSync(raiz)) raizes.push({ ano, raiz }); }
    if (!raizes.length) throw new Error('nenhuma raiz de ano em ' + drive);
    const r = await planejar(raizes);
    const saida = valor('--saida') || path.join(process.env.ARQ_NOVO_CONTROLE || require('./pastas-locais').CONTROLE, 'repetidos', carimbo(new Date()));
    const arq = gravarPlano(saida, r);
    console.log(JSON.stringify(resumir(r), null, 1) + '\n\nnada foi mexido. Simulação do executor:\n  node arquivador-correcao.js --plano "' + arq + '" --etapas duplicados');
  })().catch(e => { console.error('PAREI: ' + e.message); process.exitCode = 1; });
}
