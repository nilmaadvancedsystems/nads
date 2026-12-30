// Testes da leitura direta pelo Google (leitura-pelo-google.js), com um Drive de mentira. Rode:  node teste-leitura-pelo-google.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const L = require('./leitura-pelo-google');
const C = require('./arquivador-continuo');
const R = require('./arquivador-regras');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}
const PASTA = 'application/vnd.google-apps.folder';

/** O Drive de mentira espelha a pasta do disco; `mexer` muda o que ele responde. */
function driveDe(raiz, mexer = {}) {
  const n = { list: 0, get: 0 };
  const id = p => Buffer.from(p).toString('hex'), cam = i => Buffer.from(i, 'hex').toString();
  return { n, id, files: {
    list: async ({ q }) => {
      n.list++; if (mexer.lista) mexer.lista();
      const d = cam(/'([^']+)' in parents/.exec(q)[1]);
      let files = fs.readdirSync(d).map(nome => { const p = path.join(d, nome), st = fs.statSync(p); return st.isDirectory() ? { id: id(p), name: nome, mimeType: PASTA }
        : { id: id(p), name: nome, size: String(st.size), md5Checksum: crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex'), mimeType: 'x', modifiedTime: st.mtime.toISOString() }; });
      if (mexer.files) files = mexer.files(files);
      return { data: { files } };
    },
    get: async ({ fileId }) => { n.get++; if (mexer.get) await mexer.get(); const b = fs.readFileSync(cam(fileId)); return { data: mexer.dados ? mexer.dados(b) : b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; },
  } };
}

(async () => {
  const sb = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-leitura-'));
  let k = 0;
  const montar = (mexer, extra) => {
    const raiz = path.join(sb, 'r' + ++k); fs.mkdirSync(path.join(raiz, 'EMPRESA', 'AÇÃO'), { recursive: true });
    const a = path.join(raiz, 'EMPRESA', 'AÇÃO', 'nota.xml'); fs.writeFileSync(a, 'conteúdo da nota'); fs.writeFileSync(path.join(raiz, 'solto.txt'), 'solto');
    const drive = driveDe(raiz, mexer), logs = [];
    return { raiz, a, drive, logs, l: L.criar(Object.assign({ raiz, drive, raizId: () => drive.id(raiz), log: m => logs.push(m) }, extra)) };
  };
  try {
    { const t = montar(); const x = await t.l.ler(t.a);
      igual('lê pelo Google, com a data do arquivo', [x.b.toString(), x.mtime.getTime() === fs.statSync(t.a).mtime.getTime(), t.l.contar()], ['conteúdo da nota', true, { google: 1, g: 0 }]);
      igual('na raiz também', [(await t.l.ler(path.join(t.raiz, 'solto.txt'))).b.toString(), t.l.contar()], ['solto', { google: 1, g: 0 }]);
      const antes = t.drive.n.list; await t.l.ler(t.a); igual('a lista da pasta serve para os próximos', t.drive.n.list, antes);
      igual('o que não existe mais dá ENOENT', await t.l.ler(path.join(t.raiz, 'EMPRESA', 'sumiu.xml')).catch(e => e.code), 'ENOENT');
      const fora = path.join(sb, 'fora.txt'); fs.writeFileSync(fora, 'fora'); t.l.contar(); igual('fora da pasta: pelo disco', [(await t.l.ler(fora)).b.toString(), t.l.contar()], ['fora', { google: 0, g: 1 }]); }
    { const t = montar({ dados: b => Buffer.concat([b.subarray(1), Buffer.from('X')]) });
      igual('conteúdo que não bate com o md5: pelo G:', [(await t.l.ler(t.a)).b.toString(), t.l.contar()], ['conteúdo da nota', { google: 0, g: 1 }]); }
    { const t = montar({ files: f => f.concat(f.filter(x => x.name === 'nota.xml')) });
      igual('nome repetido na pasta do Google: pelo G:', [(await t.l.ler(t.a)).b.toString(), t.l.contar(), t.drive.n.get], ['conteúdo da nota', { google: 0, g: 1 }, 0]); }
    { const t = montar(); igual('leitura adiantada guarda', [await t.l.adiantar(t.a), t.l._guardados.size], [true, 1]);
      await t.l.ler(t.a); igual('e o lote usa sem baixar de novo', [t.drive.n.get, t.l._guardados.size, t.l.contar()], [1, 0, { google: 1, g: 0 }]);
      await t.l.adiantar(t.a); fs.writeFileSync(t.a, 'CONTEÚDO DA NOTA'); fs.utimesSync(t.a, new Date(), new Date(Date.now() + 9000));
      igual('mudou depois da leitura adiantada, com o mesmo tamanho: vale o novo', [(await t.l.ler(t.a)).b.toString(), t.l.contar()], ['CONTEÚDO DA NOTA', { google: 0, g: 1 }]);
      await t.l.adiantar(path.join(t.raiz, 'solto.txt')); fs.unlinkSync(path.join(t.raiz, 'solto.txt'));
      igual('sumiu depois da leitura adiantada: ENOENT', await t.l.ler(path.join(t.raiz, 'solto.txt')).catch(e => e.code), 'ENOENT'); }
    { let recusa = true; const t = montar({ get: async () => { if (recusa) throw Object.assign(new Error('rate limit'), { code: 429 }); } }, { pausaMs: 120 });
      await t.l.ler(t.a); await t.l.ler(t.a);
      igual('o Google pediu para ir devagar: lê pelo G:, não insiste e avisa uma vez', [t.l.contar(), t.drive.n.get, t.logs.length, t.l.ativo()], [{ google: 0, g: 2 }, 1, 1, false]);
      recusa = false; await new Promise(r => setTimeout(r, 150)); await t.l.ler(t.a); igual('depois da pausa volta ao Google', t.l.contar(), { google: 1, g: 0 }); }
    { let cai = true; const t = montar({ lista: () => { if (cai) throw new Error('sem rede'); } }, { pausaMs: 1 });
      await t.l.ler(t.a); cai = false; await new Promise(r => setTimeout(r, 10)); await t.l.ler(t.a);
      igual('a lista que falhou não fica guardada', t.l.contar(), { google: 1, g: 1 }); }
    { const t = montar({}, { maxGuardados: 1, guardaMs: 60 }); await t.l.adiantar(t.a); const cheio = t.l.cabe(); await new Promise(r => setTimeout(r, 80));
      igual('a memória da leitura adiantada tem limite, e o que ninguém buscou sai', [cheio, t.l.cabe(), t.l._guardados.size], [false, true, 0]); }
    { let recusa = false, juntas = 0, pico = 0; const t = montar({ get: async () => { juntas++; pico = Math.max(pico, juntas); await new Promise(r => setTimeout(r, 2)); juntas--; if (recusa) throw Object.assign(new Error('rate limit'), { code: 403 }); } }, { pausaMs: 40 });
      await Promise.all(Array.from({ length: 250 }, () => t.l.ler(t.a))); const alto = t.l._limite();
      igual('sobe enquanto dá certo, sem passar do limite', [alto, pico <= alto, pico >= 32, t.l.contar()], [40, true, true, { google: 250, g: 0 }]);
      recusa = true; await Promise.all(Array.from({ length: 60 }, () => t.l.ler(t.a)));
      igual('muitas recusas juntas: um recuo só, pela metade, e tudo é lido', [t.l._limite(), t.logs.length, t.l.contar()], [20, 1, { google: 0, g: 60 }]);
      recusa = false; await new Promise(r => setTimeout(r, 60)); await t.l.ler(t.a); igual('volta com o limite menor', [t.l._limite(), t.l.contar()], [20, { google: 1, g: 0 }]); }
    { const aj = C.ajustarDestinos, bom = (e, vazao, erros = 0, movidos = 100) => aj(e, { movidos, erros, vazao });
      let e = { agora: 16, antes: null, espera: 0 }; const passos = [];
      for (const v of [300, 420, 500, 510, 510, 510]) { e = bom(e, v); passos.push(e.agora); }
      igual('destinos: sobem enquanto rendem, até 48', passos, [24, 32, 40, 48, 48, 48]);
      igual('destinos: subiu e rendeu menos, volta', (({ agora, espera }) => [agora, espera])(bom({ agora: 32, antes: { juntos: 24, vazao: 500 }, espera: 0 }, 400)), [24, 6]);
      igual('destinos: a vazão despencou (o Drive freou), metade', bom({ agora: 48, antes: { juntos: 48, vazao: 500 }, espera: 0 }, 90).agora, 24);
      igual('destinos: erros, metade; nunca menos de 4', [bom({ agora: 16, antes: null, espera: 0 }, 500, 10).agora, bom({ agora: 5, antes: null, espera: 0 }, 500, 10).agora], [8, 4]);
      e = { agora: 24, antes: null, espera: 6 }; const calma = []; for (let i = 0; i < 7; i++) { e = bom(e, 300); calma.push(e.agora); }
      igual('destinos: depois de recuar espera seis lotes para subir', calma, [24, 24, 24, 24, 24, 24, 32]); }
    // a passada do arquivador: o mesmo resultado com e sem a leitura direta
    { const rodar = async (nome, comLeitor) => {
        const origem = path.join(sb, 'orig-' + nome), controle = path.join(sb, 'ctl-' + nome); fs.mkdirSync(path.join(origem, 'EMPRESA'), { recursive: true }); fs.mkdirSync(path.join(controle, 'continuo'), { recursive: true });
        const velho = new Date(Date.now() - 3600000);
        for (let i = 0; i < 130; i++) { const p = path.join(origem, 'EMPRESA', 'papel ' + String(i).padStart(3, '0') + '.txt'); fs.writeFileSync(p, 'documento ' + i); fs.utimesSync(p, velho, velho); }
        fs.writeFileSync(path.join(controle, 'config.json'), JSON.stringify({ modo: 'producao', tiposProducao: 'todos', moverNaoIdentificados: true, estavelMs: 0 }));
        const drive = driveDe(origem), logs = [], ler = fs.promises.readFile; let doDisco = 0;
        fs.promises.readFile = function (p, ...r) { if (String(p).startsWith(origem) && !String(p).includes('NÃO IDENTIFICADOS')) doDisco++; return ler.call(fs.promises, p, ...r); };
        try {
          const v = C.iniciar({ origem, controle, controleAntigo: path.join(sb, 'sem-rotina'), cadastro: R.montarCadastro([], []), painel: null, umaVez: true, log: (...m) => logs.push(m.join(' ')), leitor: comLeitor ? L.criar({ raiz: origem, drive, raizId: drive.id(origem) }) : null });
          let decididos = 0; for (let i = 0; i < 3; i++) decididos += (await v.ciclo()).decididos; v.parar();
          const sobrou = []; const anda = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) anda(p); else sobrou.push(path.relative(origem, p).replace(/\d{8}-NOVO/, 'DIA') + '=' + fs.readFileSync(p, 'utf8').length); } }; anda(origem);
          return { decididos, sobrou: sobrou.sort(), doDisco, get: drive.n.get, linha: logs.filter(x => /lote de/.test(x)).join(' ') };
        } finally { fs.promises.readFile = ler; }
      };
      const a = await rodar('sem', false), b = await rodar('com', true);
      igual('a passada: mesmo resultado com a leitura direta, movendo de verdade', [b.decididos, JSON.stringify(b.sobrou) === JSON.stringify(a.sobrou), a.sobrou.filter(x => /NÃO IDENTIFICADOS.*papel/.test(x)).length], [a.decididos, true, 130]);
      igual('a origem que o robô usa existe para ligar a leitura', typeof C.ORIGEM, 'string');
      igual('a passada: cada arquivo baixado uma vez, nenhum pelo G:', [b.get, b.doDisco, /pelo Google, 0 pelo G:/.test(b.linha)], [130, 0, true]);
    }
  } finally { fs.rmSync(sb, { recursive: true, force: true }); }
  console.log((falhas ? falhas + ' FALHA(S) em ' : 'ok: ') + total + ' testes');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('FALHOU com erro:', e.stack); process.exit(1); });
