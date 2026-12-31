// A limpeza da quarentena do arquivador (31/12/2026, o dono: "depois limpa os arquivos do servidor né?"). Cada arquivo arquivado
// deixa uma cópia em <controle>\QUARENTENA\DD-MM-AAAA e nada saía de lá. A cópia sai quando:
//   1. a pasta do dia tem mais de DIAS dias;
//   2. o registro (_quarentena.jsonl) diz para onde o arquivo foi;
//   3. ele está lá agora, na pasta de um ano (G:\Meu Drive\AAAA\…, nunca num lugar de passagem), com o mesmo tamanho.
// Em qualquer dúvida a cópia fica: sem destino escrito (descartes, certificados, compactados), destino movido ou renomeado, tamanho
// diferente, pasta com outro nome (as das correções). O que saiu fica escrito no _apagados.jsonl do dia, antes de apagar.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { anexarJunto } = require('./anexar');
const { lugarNovo } = require('./arquivador-fiscal-por-mes');

const DIAS = 30, DIA_MS = 24 * 3600e3, JUNTOS = 4;
const REGISTRO = '_quarentena.jsonl', APAGADOS = '_apagados.jsonl';
const chave = r => String(r).toLowerCase();
const diaDe = nome => { const m = /^(\d\d)-(\d\d)-(\d{4})$/.exec(nome); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; };
/** O destino como está no registro, sem o " (neste lote)" que a decisão acrescenta. */
const destinoLimpo = d => d ? String(d).replace(/ \(neste lote\)$/, '') : null;
const hashDe = arq => new Promise((ok, erro) => { const h = crypto.createHash('sha256'); fs.createReadStream(arq).on('data', d => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', erro); });

function lerRegistro(texto) {
  const porRel = new Map(), porHash = new Map();
  for (const l of texto.split('\n')) {
    let j; try { j = JSON.parse(l); } catch (e) { continue; }
    const d = destinoLimpo(j.destino_final), k = chave(j.arquivo_original_caminho);
    porRel.set(k, porRel.has(k) ? { repetido: true } : { destino: d });
    if (j.hash_original && d) porHash.set(j.hash_original, (porHash.get(j.hash_original) || new Set()).add(d));
  }
  return { porRel, porHash };
}

/**
 * Onde o arquivo do fiscal foi parar na mudança para as pastas do mês (12/11 e 18/12/2026: quase tudo o que foi arquivado em outubro saiu de
 * NF-e\\ para NF-e\\09\\, com o mesmo nome). A mesma regra que fez a mudança; null = não é com ela.
 */
function lugarDoMes(drive, destino) {
  const p = path.relative(drive, destino).split(/[\\/]/);   // AAAA, cliente, FISCAL, regime, …, nome
  if (p.length < 6 || p[2].toUpperCase() !== 'FISCAL') return null;
  const nome = p[p.length - 1], l = lugarNovo(p.slice(4, -1), nome, +p[0]);
  return l && l.para ? path.join(drive, ...p.slice(0, 4), ...l.para, nome) : null;
}

/** opcoes: { quarentena, raiz: a pasta dos clientes (o Drive tem de estar no ar), apagar: false só conta, dias?, agora?, prazoMs?, parar?(), estado?: { [dia]: … } } */
async function limparQuarentena(o) {
  // null = não existe; outro erro do Drive sobe
  const tamanhoDe = a => fs.promises.stat(a).then(s => s.isFile() ? s.size : -1, e => { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null; throw e; });
  const agora = o.agora || Date.now(), fim = Date.now() + (o.prazoMs || 3600e3), estado = o.estado || {};
  const r = { dias: 0, apagados: 0, bytes: 0, ficaram: 0, bytesFicaram: 0, motivos: {}, acabou: true };
  const noAr = async () => (await fs.promises.readdir(o.raiz)).length > 0;
  if (!(await noAr().catch(() => false))) return { ...r, acabou: false, erro: 'o Drive não está no ar' };
  const velhos = (await fs.promises.readdir(o.quarentena, { withFileTypes: true })).filter(e => e.isDirectory() && diaDe(e.name) && agora - diaDe(e.name) > (o.dias || DIAS) * DIA_MS && !estado[e.name])
    .map(e => e.name).sort((a, b) => diaDe(a) - diaDe(b));
  const drive = path.dirname(path.resolve(o.raiz));
  const naPastaDeUmAno = d => /^20\d\d[\\/]/.test(path.relative(drive, d));
  for (const dia of velhos) {
    const base = path.join(o.quarentena, dia), conta = { apagados: 0, ficaram: 0 };
    let registro; try { registro = lerRegistro(await fs.promises.readFile(path.join(base, REGISTRO), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; registro = lerRegistro(''); }
    const arquivos = [], pastas = [], fila = [base];
    while (fila.length) for (const e of await fs.promises.readdir(fila[0], { withFileTypes: true }).finally(() => pastas.push(fila.shift()))) {
      const c = path.join(e.parentPath || e.path, e.name);
      if (e.isDirectory()) fila.push(c); else if (e.isFile() && !(path.dirname(c) === base && /^_.*\.jsonl$/.test(e.name))) arquivos.push(c);
    }
    let i = 0, cortou = false, duvida = false;
    const fica = (motivo, tam) => { conta.ficaram++; r.ficaram++; r.bytesFicaram += tam; r.motivos[motivo] = (r.motivos[motivo] || 0) + 1; };
    const um = async arq => {
      const tam = (await fs.promises.stat(arq)).size, dono = registro.porRel.get(chave(path.relative(base, arq)));
      // o mesmo caminho chegou mais de uma vez no dia (a cópia ganhou "(2)"): quem é, só pelo conteúdo
      let destinos = dono && !dono.repetido ? [dono.destino].filter(Boolean) : [...(registro.porHash.get(await hashDe(arq)) || [])];
      if (!destinos.length) return fica('sem destino no registro', tam);
      destinos = destinos.filter(naPastaDeUmAno);
      if (!destinos.length) return fica('o destino não é a pasta de um ano', tam);
      let onde = null, outro = false;
      for (const d of destinos) {
        try {
          let s = await tamanhoDe(d), lugar = d;
          if (s === null && (lugar = lugarDoMes(drive, d))) {
            s = await tamanhoDe(lugar);
            // na mudança, o nome que já existia na pasta do mês ganhou "(1)": com os dois lá, não dá para saber qual é este
            const x = path.extname(lugar), sem = lugar.slice(0, lugar.length - x.length);
            if (s === tam) for (const n of [1, 2]) if (await tamanhoDe(sem + ' (' + n + ')' + x) !== null) return fica('há dois com esse nome na pasta do mês', tam);
          }
          if (s === tam) { onde = lugar; break; }
          if (s !== null) outro = true;
        } catch (e) { duvida = true; return fica('não consegui olhar o Drive', tam); }
      }
      if (!onde) return fica(outro ? 'o do Drive tem outro tamanho' : 'não está mais nesse lugar do Drive', tam);
      if (o.apagar) {
        anexarJunto(path.join(base, APAGADOS), JSON.stringify({ em: new Date().toISOString(), arquivo: path.relative(base, arq), destino: onde, bytes: tam }) + '\n');
        await fs.promises.unlink(arq);
      }
      conta.apagados++; r.apagados++; r.bytes += tam;
    };
    await Promise.all(Array.from({ length: o.juntos || JUNTOS }, async () => {
      while (i < arquivos.length) { if (Date.now() > fim || (o.parar && o.parar())) { cortou = true; return; } await um(arquivos[i++]); }
    }));
    // o Drive caiu no meio: tudo pareceu fora do lugar. Este dia volta a ser olhado
    if (!(await noAr().catch(() => false))) duvida = true;
    if (o.apagar) for (const p of pastas.reverse()) if (p !== base) await fs.promises.rmdir(p).catch(() => {});
    if (cortou || duvida) { r.acabou = false; break; }
    r.dias++; if (o.apagar) estado[dia] = conta;
  }
  return r;
}

const texto = r => r.apagados.toLocaleString('pt-BR') + ' cópias (' + (r.bytes / 1e9).toFixed(2).replace('.', ',') + ' GB) já conferidas no Drive; ficaram ' + r.ficaram.toLocaleString('pt-BR') + ' sem essa certeza';

/** A rotina do robô: uma vez por noite (das 22h às 6h), no máximo uma hora. `olhar()` pode ser chamado de hora em hora. */
function criar(o) {
  const arq = path.join(o.controle, 'continuo', 'quarentena-limpa.json');
  let rodando = false, ultima = null;
  async function olhar(agora = new Date()) {
    const h = agora.getHours(), noite = new Date(agora - 6 * 3600e3).toDateString();
    if (rodando || (h >= 6 && h < 22) || ultima === noite || !fs.existsSync(path.join(o.controle, 'QUARENTENA'))) return null;
    rodando = true; ultima = noite;
    try {
      let estado = {}; try { estado = JSON.parse(await fs.promises.readFile(arq, 'utf8')); } catch (e) { /* a primeira vez */ }
      const r = await limparQuarentena({ quarentena: path.join(o.controle, 'QUARENTENA'), raiz: o.raiz, apagar: true, agora: +agora, prazoMs: o.prazoMs, parar: o.parar, estado });
      await fs.promises.writeFile(arq + '.novo', JSON.stringify(estado)); await fs.promises.rename(arq + '.novo', arq);
      if (r.erro) o.log('limpeza da quarentena: ' + r.erro);
      if (r.apagados || r.ficaram) o.log('limpeza da quarentena: apaguei ' + texto(r) + ' ' + JSON.stringify(r.motivos));
      if (r.apagados) o.atividade('Limpou as cópias antigas do servidor', texto(r));
      return r;
    } catch (e) { o.log('limpeza da quarentena: ' + e.message); return null; } finally { rodando = false; }
  }
  return { olhar };
}
module.exports = { criar, limparQuarentena, lugarDoMes, destinoLimpo, DIAS };

// node arquivador-quarentena.js <QUARENTENA> <pasta dos clientes> [dias]: só conta, não apaga
if (require.main === module) limparQuarentena({ quarentena: process.argv[2], raiz: process.argv[3], dias: +process.argv[4] || DIAS, prazoMs: +process.argv[5] || undefined, juntos: 16, apagar: false }).then(r => console.log(JSON.stringify(r)), e => { console.error(e); process.exit(1); });
