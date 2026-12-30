// Testes do mover direto no Google (mover-pelo-google.js), com um Drive de mentira na memória. Rode:  node teste-mover-pelo-google.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const L = require('./leitura-pelo-google');
const M = require('./mover-pelo-google');
const C = require('./arquivador-continuo');
const R = require('./arquivador-regras');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}
const PASTA = 'application/vnd.google-apps.folder', md5 = b => crypto.createHash('md5').update(b).digest('hex');

/** O Drive na memória, montado do disco. espelhar: a mudança aparece no disco (o G:) depois de `atraso` ms, como no Drive de verdade. */
function driveDe(raizG, x = {}) {
  const nos = new Map(); let seq = 0; const n = { update: 0, get: 0, proibidas: 0 };
  const disco = no => (no.id === 'root' ? raizG : path.join(disco(nos.get(no.pai)), no.name));
  const carregar = (dir, pai) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name), id = 'n' + ++seq;
    if (e.isDirectory()) { nos.set(id, { id, name: e.name, pai, mimeType: PASTA }); carregar(p, id); } else { const b = fs.readFileSync(p); nos.set(id, { id, name: e.name, pai, mimeType: 'x', b, size: String(b.length), md5Checksum: md5(b), modifiedTime: fs.statSync(p).mtime.toISOString() }); } } };
  nos.set('root', { id: 'root', name: '', pai: null, mimeType: PASTA }); carregar(raizG, 'root');
  const proibida = async () => { n.proibidas++; throw new Error('proibido'); };
  return { n, nos, achar: nome => [...nos.values()].filter(f => f.name === nome), files: {
    list: async ({ q }) => { const pai = /'([^']+)' in parents/.exec(q)[1]; return { data: { files: [...nos.values()].filter(f => f.pai === pai && !f.lixo).map(({ b, ...f }) => ({ ...f })) } }; },
    get: async ({ fileId, alt }) => { const f = nos.get(fileId); if (alt) return { data: f.b }; n.get++; if (x.get) x.get(); return { data: { id: f.id, name: f.name, parents: [f.pai] } }; },
    update: async p => { n.update++;
      if (Object.keys(p.requestBody).some(k => !['name', 'trashed'].includes(k)) || p.media) n.proibidas++;
      if (x.antes) x.antes(p);
      const f = nos.get(p.fileId), de = disco(f);
      if (p.requestBody.trashed) f.lixo = true; else { if (f.pai !== p.removeParents) throw Object.assign(new Error('pai errado'), { code: 400 }); f.pai = p.addParents; f.name = p.requestBody.name; }
      setTimeout(() => { try { if (f.lixo) fs.unlinkSync(de); else fs.renameSync(de, disco(f)); } catch (e) { /* o teste já acabou */ } }, x.atraso || 0);
      if (x.depois) x.depois(p);
      return { data: { id: f.id } }; },
    delete: proibida, create: proibida, copy: proibida,
  } };
}

(async () => {
  const sb = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-mover-')); let k = 0;
  const montar = async (x, extra) => {
    const raiz = path.join(sb, 'g' + ++k), origem = path.join(raiz, 'Entrada'), cli = path.join(raiz, '2026', '10 - EMPRESA', 'FISCAL');
    fs.mkdirSync(path.join(origem, 'SUB'), { recursive: true }); fs.mkdirSync(cli, { recursive: true });
    const a = path.join(origem, 'SUB', 'nota.xml'), b = path.join(origem, 'SUB', 'outra.xml'); fs.writeFileSync(a, 'nota'); fs.writeFileSync(b, 'outra'); fs.writeFileSync(path.join(cli, 'ja existe.xml'), 'velho');
    const drive = driveDe(raiz, x), idOrigem = drive.achar('Entrada')[0].id, logs = [];
    const leitor = L.criar({ raiz: origem, drive, raizId: idOrigem }), m = M.criar(Object.assign({ drive, leitor, origem, raiz, log: t => logs.push(t), esperaMs: 1, pausaMs: 50 }, extra));
    await leitor.ler(a); await leitor.ler(b);
    const onde = nome => { const f = drive.achar(nome)[0]; return f ? drive.nos.get(f.pai).name : null; };
    return { raiz, origem, cli, a, b, drive, leitor, m, logs, onde };
  };
  const erro = p => p.then(v => v, e => 'ERRO ' + e.message.slice(0, 30));
  try {
    { const t = await montar({ atraso: 60 });
      igual('move e renomeia numa chamada só', [await t.m.mover(t.a, path.join(t.cli, '07-2021 - nota.xml')), t.onde('07-2021 - nota.xml'), t.drive.n], [true, 'FISCAL', { update: 1, get: 0, proibidas: 0 }]);
      igual('o G: ainda mostra o arquivo, e lê-lo de novo diz que saiu', [fs.existsSync(t.a), await t.leitor.ler(t.a).catch(e => e.code)], [true, 'ENOENT']);
      igual('e ele não vai para a lixeira por engano', [await t.m.tirar(t.a), t.drive.achar('07-2021 - nota.xml')[0].lixo], [false, undefined]);
      igual('outro com o mesmo nome no destino: não vai', await erro(t.m.mover(t.b, path.join(t.cli, '07-2021 - NOTA.xml'))), 'ERRO o destino apareceu no meio da ');
      igual('o nome que já existia no destino também não', [await erro(t.m.mover(t.b, path.join(t.cli, 'ja existe.xml'))), t.drive.n.update], ['ERRO o destino apareceu no meio da ', 1]);
      await new Promise(r => setTimeout(r, 90)); const novo = path.join(t.origem, 'SUB', 'nota.xml'); fs.writeFileSync(novo, 'nota nova, maior');
      igual('um arquivo NOVO com o mesmo nome é lido normalmente', (await t.leitor.ler(novo)).b.toString(), 'nota nova, maior'); }
    { const t = await montar(); igual('o repetido vai para a lixeira (não é apagado)', [await t.m.tirar(t.a), t.drive.achar('nota.xml')[0].lixo, t.drive.n.proibidas], [true, true, 0]);
      igual('pasta que o Google ainda não tem: pelo G:', [await t.m.mover(t.b, path.join(t.raiz, '2026', '11 - NOVA', 'x.xml')), t.drive.n.update], [false, 1]);
      igual('fora do Drive: pelo disco', await t.m.mover(t.b, path.join(sb, 'x.xml')), false);
      igual('o que não foi lido pelo Google: pelo G:', await t.m.mover(path.join(t.origem, 'outro.xml'), path.join(t.cli, 'y.xml')), false); }
    { let n = 0; const t = await montar({ antes: () => { if (!n++) throw Object.assign(new Error('User rate limit exceeded'), { code: 403 }); } });
      igual('na pausa curta espera e segue pelo Google', [await t.m.mover(t.a, path.join(t.cli, 'a.xml')), await t.m.mover(t.b, path.join(t.cli, 'b.xml')), t.onde('b.xml')], [false, true, 'FISCAL']); }
    { const t = await montar({ antes: () => { throw Object.assign(new Error('User rate limit exceeded'), { code: 403 }); } }, { esperarMs: 0 });
      igual('o Google pediu calma: pelo G:, com metade juntas, e avisa', [await t.m.mover(t.a, path.join(t.cli, 'a.xml')), await t.m.mover(t.b, path.join(t.cli, 'b.xml')), t.drive.n.update, t.m._limite(), t.logs.length, t.onde('nota.xml')], [false, false, 1, 12, 1, 'SUB']); }
    { const t = await montar({ antes: () => { throw Object.assign(new Error('insufficient permissions'), { code: 403 }); } });
      igual('arquivo que ele não pode mexer: pelo G:, sem frear os outros', [await t.m.mover(t.a, path.join(t.cli, 'a.xml')), t.m._limite(), t.logs.length], [false, 24, 0]); }
    { const t = await montar({ depois: () => { throw new Error('timeout'); } });
      igual('sem resposta, mas moveu: vale como movido', [await t.m.mover(t.a, path.join(t.cli, 'a.xml')), t.onde('a.xml'), t.drive.n.update], [true, 'FISCAL', 1]); }
    { const t = await montar({ antes: () => { throw new Error('timeout'); } });
      igual('sem resposta e não moveu: pelo G:', [await t.m.mover(t.a, path.join(t.cli, 'a.xml')), t.onde('nota.xml')], [false, 'SUB']); }
    { const t = await montar({ antes: () => { throw new Error('timeout'); }, get: () => { throw new Error('timeout'); } });
      igual('sem resposta e sem saber: erro, para tentar depois', await erro(t.m.mover(t.a, path.join(t.cli, 'a.xml'))), 'ERRO o Google não confirmou a mudan'); }
    { let tem = false, criou = 0; const logs = [], q = M.quandoLiberar({ log: t => logs.push(t), tem: () => tem, aCadaMs: 20, criar: () => { criou++; return { mover: async () => true, tirar: async () => true, contar: () => ({ google: 1, g: 0 }) }; } });
      const antes = [await q.mover('a', 'b'), await q.tirar('a'), q.contar()]; tem = true; await new Promise(r => setTimeout(r, 30));
      igual('liga sozinho quando o acesso chega', [antes, await q.mover('a', 'b'), await q.tirar('a'), q.contar(), criou, logs.length], [[false, false, null], true, true, { google: 1, g: 0 }, 1, 1]); }
    { const aj = C.ajustarDestinos, g = (e, vazao, erros = 0) => aj(e, { movidos: 100, erros, vazao, peloGoogle: true });
      let e = { agora: 16, antes: null, espera: 0 }; const p = []; for (const v of [475, 235, 107, 150]) { e = g(e, v); p.push(e.agora); }
      igual('pelo Google, o lote mais lento não freia (caso de 30/12: 24 → 12 → 6 sem recusa)', p, [48, 48, 48, 48]);
      e = g(e, 900, 20); const q = [e.agora]; for (let i = 0; i < 7; i++) { e = g(e, 900); q.push(e.agora); }
      igual('pelo Google, com erros cai pela metade e volta depois de seis lotes', q, [24, 24, 24, 24, 24, 24, 24, 48]); }
    // a passada inteira, com o G: atrasado: o mesmo resultado, cada arquivo mudado uma vez só, nada na lixeira além dos repetidos
    { const raiz = path.join(sb, 'p'), origem = path.join(raiz, 'Entrada'), controle = path.join(sb, 'ctl'), velho = new Date(Date.now() - 3600000);
      fs.mkdirSync(path.join(origem, 'EMPRESA'), { recursive: true }); fs.mkdirSync(controle);
      const dia = new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-NOVO'; fs.mkdirSync(path.join(origem, 'NÃO IDENTIFICADOS', dia, 'EMPRESA'), { recursive: true });
      for (let i = 0; i < 130; i++) { const p = path.join(origem, 'EMPRESA', 'papel ' + String(i).padStart(3, '0') + '.txt'); fs.writeFileSync(p, 'documento ' + i); fs.utimesSync(p, velho, velho); }
      fs.writeFileSync(path.join(controle, 'config.json'), JSON.stringify({ modo: 'producao', tiposProducao: 'todos', moverNaoIdentificados: true, estavelMs: 0 }));
      const drive = driveDe(raiz, { atraso: 300 }), logs = [], leitor = L.criar({ raiz: origem, drive, raizId: drive.achar('Entrada')[0].id }), mover = M.criar({ drive, leitor, origem, raiz, esperaMs: 1 });
      const v = C.iniciar({ origem, controle, controleAntigo: path.join(sb, 'sem'), cadastro: R.montarCadastro([], []), painel: null, umaVez: true, log: (...m) => logs.push(m.join(' ')), leitor, mover });
      let decididos = 0, erros = 0; for (let i = 0; i < 3; i++) { const r = await v.ciclo(); decididos += r.decididos; erros += r.erros; } v.parar(); await new Promise(r => setTimeout(r, 400));
      const papeis = [...drive.nos.values()].filter(f => /^papel/.test(f.name));
      igual('a passada: 130 movidos pelo Google, uma vez cada', [decididos, erros, drive.n.update, drive.n.proibidas], [130, 0, 130, 0]);
      igual('a passada: todos no lugar, com o nome certo e nenhum na lixeira', [papeis.filter(f => drive.nos.get(drive.nos.get(f.pai).pai).name === dia).length, papeis.filter(f => f.lixo).length, fs.readdirSync(path.join(origem, 'NÃO IDENTIFICADOS', dia, 'EMPRESA')).filter(n => /^papel \d{3}\.txt$/.test(n)).length], [130, 0, 130]);
      igual('a passada: o registro diz por onde foi', /movidos ou tirados \d+ pelo Google, 0 pelo G:/.test(logs.join('\n')), true); }
  } finally { fs.rmSync(sb, { recursive: true, force: true }); }
  console.log((falhas ? falhas + ' FALHA(S) em ' : 'ok: ') + total + ' testes');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('FALHOU com erro:', e.stack); process.exit(1); });
