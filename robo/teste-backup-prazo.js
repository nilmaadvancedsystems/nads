// Testes do prazo do backup (09/12/2026: "Backup do dia falhou — Duas tentativas hoje. passou do prazo de 120 min").
// A descoberta das subcoleções perguntava a cada documento, um atrás do outro, e a máquina nos EUA leva ~0,16 s por
// pergunta ao banco em São Paulo: com mais de 45 mil documentos, não cabia em 2 h. Aqui, com um banco falso em que cada
// pergunta demora, confere que as perguntas da página vão juntas (o mesmo retrato, as mesmas leituras, bem mais rápido),
// que a 2ª tentativa usa o mapa antigo, e que o que uma tentativa interrompida deixa não fica no disco nem vai ao Drive.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { escreverColecao, mapaValido, emParalelo, limparParciais, DESCOBRIR_A_CADA_MS } = require('./backup-firestore');
const { rodarFilho, argsDaTentativa, tentativasDoDia, devolverInterrompida, retratosParaApagar, limparRetratosAntigos, MAX_INTERRUPCOES } = require('./backup-diario');
const { espelharPasta, enviarArquivoRetomavel, cabecalho } = require('./drive-arquivos');
let total = 0, falhas = 0;
const igual = (nome, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU ', nome, JSON.stringify(a), '≠', JSON.stringify(b)); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bkp-'));
const dormir = ms => new Promise(r => setTimeout(r, ms));

// Banco falso: 250 rotinas (3 páginas de 100), um terço com eventos; cada pergunta "que subcoleções?" demora ATRASO ms.
const ATRASO = 20;
function bancoFalso() {
  const dados = {};
  for (let i = 0; i < 250; i++) {
    const id = 'r' + String(i).padStart(3, '0');
    dados['rotinas/' + id] = { n: i };
    if (i % 3 === 0) dados['rotinas/' + id + '/eventos/e1'] = { t: 'x' + i };
  }
  const medidas = { perguntas: 0, aoMesmoTempo: 0, maximo: 0, consultas: 0 };
  const colecao = caminho => {
    let depois = null;
    const q = {
      id: caminho.split('/').pop(),
      orderBy() { return q; }, limit() { return q; },
      startAfter(doc) { const c = colecao(caminho); c._depois = doc.id; return c; },
      async get() {
        medidas.consultas++;
        const docs = Object.keys(dados).filter(k => k.startsWith(caminho + '/') && k.slice(caminho.length + 1).indexOf('/') < 0).sort()
          .map(k => ({ id: k.split('/').pop(), data: () => dados[k], ref: documento(k) }))
          .filter(d => !q._depois || d.id > q._depois).slice(0, 100);
        return { docs };
      },
    };
    q._depois = depois;
    return q;
  };
  const documento = caminho => ({
    collection: nome => colecao(caminho + '/' + nome),
    async listCollections() {
      medidas.perguntas++;
      medidas.aoMesmoTempo++; medidas.maximo = Math.max(medidas.maximo, medidas.aoMesmoTempo);
      await dormir(ATRASO);
      medidas.aoMesmoTempo--;
      return [...new Set(Object.keys(dados).filter(k => k.startsWith(caminho + '/')).map(k => k.slice(caminho.length + 1).split('/')[0]))].map(n => colecao(caminho + '/' + n));
    },
  });
  return { colecao, medidas };
}

async function retrato(paralelo, mapa, janela) {
  const banco = bancoFalso();
  const ctx = { contador: { docs: 0 }, destino: tmp, resumoProvas: { novas: 0, jaExistiam: 0, bytesNovos: 0 },
    descobrindo: !mapa, mapa: mapa || null, mapaNovo: {}, paralelo, janela };
  let txt = '';
  const t0 = Date.now();
  await escreverColecao(banco.colecao('rotinas'), ctx, false, x => { txt += x; }, '');
  return { txt, ms: Date.now() - t0, medidas: banco.medidas, ctx };
}

(async () => {
  // emParalelo: na ordem dos itens, nunca mais que o limite ao mesmo tempo
  {
    let agora = 0, maximo = 0;
    const r = await emParalelo([5, 1, 4, 2, 3], 2, async x => { agora++; maximo = Math.max(maximo, agora); await dormir(x * 3); agora--; return x * 10; });
    igual('emParalelo: resultados na ordem', r, [50, 10, 40, 20, 30]);
    igual('emParalelo: respeita o limite', maximo, 2);
    igual('emParalelo: lista vazia', await emParalelo([], 5, async x => x), []);
  }

  // a descoberta: uma atrás da outra (como era) × a página junta (como ficou)
  {
    const umaPorVez = await retrato(1, null, 1);   // como era: uma pergunta e uma subcoleção de cada vez
    const juntas = await retrato(25, null, 10);    // como ficou: 25 perguntas juntas e as subcoleções dos próximos 10 adiantadas
    igual('descoberta junta: o mesmo retrato, byte a byte', juntas.txt, umaPorVez.txt);
    igual('descoberta junta: as mesmas leituras (perguntas e consultas)', [juntas.medidas.perguntas, juntas.medidas.consultas], [umaPorVez.medidas.perguntas, umaPorVez.medidas.consultas]);
    igual('descoberta junta: o mesmo mapa', juntas.ctx.mapaNovo, umaPorVez.ctx.mapaNovo);
    igual('descoberta junta: os mesmos documentos', juntas.ctx.contador.docs, 250 + 84);
    igual('descoberta junta: até 25 perguntas ao mesmo tempo', juntas.medidas.maximo >= 25, true);
    igual('descoberta junta: nunca mais que 25 + 10 janelas de 25', juntas.medidas.maximo <= 25 + 10 * 25, true);
    igual('uma por vez: nunca duas juntas (era o que estourava o prazo)', umaPorVez.medidas.maximo, 1);
    // 250 rotinas + 84 eventos = 334 perguntas de 20 ms: ~6,7 s uma a uma; juntas, bem menos de um quinto disso
    igual('descoberta junta: pelo menos 5x mais rápida (' + umaPorVez.ms + ' ms → ' + juntas.ms + ' ms)', juntas.ms * 5 < umaPorVez.ms, true);

    console.log('descoberta de 334 documentos com ' + ATRASO + ' ms por ida e volta: uma por vez ' + umaPorVez.ms + ' ms, juntas ' + juntas.ms + ' ms');

    // pelo mapa (o dia sem descoberta): nenhuma pergunta e o mesmo retrato
    const pelo = await retrato(25, umaPorVez.ctx.mapaNovo, 10);
    igual('pelo mapa: nenhuma pergunta, o mesmo retrato', [pelo.medidas.perguntas, pelo.txt === umaPorVez.txt], [0, true]);
  }

  // a 2ª tentativa do dia não descobre de novo: aceita o mapa antigo (se houver)
  {
    const agora = Date.parse('2026-12-09T15:29:00Z');
    const velho = { descobertoEm: '2026-11-24T17:15:00Z', porColecao: { rotinas: ['eventos'] } };
    igual('1ª tentativa: o mapa de 15 dias vence (descobre)', mapaValido(velho, agora, false, false), false);
    igual('2ª tentativa (--sem-descobrir): o mapa de 15 dias vale', mapaValido(velho, agora, false, true), true);
    igual('2ª tentativa sem mapa nenhum: descobre assim mesmo', mapaValido(null, agora, false, true), false);
    igual('--descobrir manda mais que --sem-descobrir', mapaValido(velho, agora, true, true), false);
    igual('o mapa novo continua valendo 7 dias', mapaValido({ descobertoEm: new Date(agora - DESCOBRIR_A_CADA_MS + 60000).toISOString(), porColecao: {} }, agora, false, false), true);
    igual('argumentos: 1ª tentativa normal, 2ª com o mapa antigo', [argsDaTentativa(1), argsDaTentativa(2)], [[], ['--sem-descobrir']]);
  }

  // o que a tentativa interrompida deixa: o .parcial sai; retratos, mapa e provas ficam
  {
    const pasta = path.join(tmp, 'banco');
    fs.mkdirSync(path.join(pasta, 'provas', '2026-11'), { recursive: true });
    const ficam = ['banco-2026-12-01.json', 'subcolecoes.json', 'outro.parcial', 'banco-2026-12-01.json.bak'];
    for (const n of ficam) fs.writeFileSync(path.join(pasta, n), '{}');
    fs.writeFileSync(path.join(pasta, 'provas', '2026-11', 'e1_foto.jpg'), 'x');
    fs.writeFileSync(path.join(pasta, 'banco-2026-12-08.json.parcial'), '{"pela metade');
    fs.writeFileSync(path.join(pasta, 'banco-2026-12-09.json.parcial'), '{"pela metade');
    igual('limparParciais: só os banco-*.json.parcial', limparParciais(pasta).sort(), ['banco-2026-12-08.json.parcial', 'banco-2026-12-09.json.parcial']);
    igual('limparParciais: o resto fica', fs.readdirSync(pasta).sort(), [...ficam, 'provas'].sort());
    igual('limparParciais: pasta que não existe não quebra', limparParciais(path.join(tmp, 'nao-existe')), []);

    // e o espelho do Drive não manda um .parcial, mesmo que sobre um
    fs.writeFileSync(path.join(pasta, 'banco-2026-12-09.json.parcial'), '{"pela metade');
    const enviados = [];
    const driveFalso = {
      files: {
        list: async () => ({ data: { files: [] } }),
        create: async req => { enviados.push(req.requestBody.name); return { data: { id: 'id-' + req.requestBody.name } }; },
      },
    };
    await espelharPasta(driveFalso, pasta, 'P', null, async (l, p, n) => { enviados.push(n); });
    igual('Drive: o .parcial do backup não sobe', enviados.filter(n => /\.json\.parcial$/.test(n)), []);
    igual('Drive: o retrato do dia sobe', enviados.includes('banco-2026-12-01.json'), true);
  }

  // o prazo diz onde parou; o desligamento do robô diz que foi o desligamento
  {
    const lento = path.join(tmp, 'lento.js');
    fs.writeFileSync(lento, 'process.stderr.write("lendo controleTributos... ");setInterval(()=>{},1000)');
    const r = await rodarFilho(lento, { prazoMs: 1500 });
    igual('prazo: falha, com o ponto onde parou', [r.ok, r.prazo, /parou em: lendo controleTributos/.test(r.resumo)], [false, true, true]);
    const morto = path.join(tmp, 'morto.js');
    fs.writeFileSync(morto, 'process.stderr.write("lendo clientes... ");setTimeout(()=>process.kill(process.pid,"SIGTERM"),200);setInterval(()=>{},1000)');
    const rm = await rodarFilho(morto, { prazoMs: 10000 });
    if (process.platform === 'win32') {
      // no Windows não há sinal de verdade (o processo sai com código), então só confere que falhou
      igual('desligado por fora: falha', rm.ok, false);
    } else {
      igual('desligado por fora: falha e diz que foi o SIGTERM', [rm.ok, rm.sinal, /SIGTERM/.test(rm.resumo)], [false, 'SIGTERM', true]);
    }
  }

  // o envio retomável ao Drive com a biblioteca de hoje (10/12/2026): os cabeçalhos vêm como Headers do fetch, não objeto.
  // Lido do jeito antigo, o endereço da sessão vinha vazio e o retrato nunca subia ("o Drive não devolveu o endereço").
  {
    igual('cabeçalho: Headers do fetch', [cabecalho(new Headers({ Location: 'https://u/1' }), 'location'), cabecalho(new Headers({ range: 'bytes=0-9' }), 'range')], ['https://u/1', 'bytes=0-9']);
    igual('cabeçalho: objeto (a biblioteca antiga), qualquer caixa', [cabecalho({ Location: 'a' }, 'location'), cabecalho({ range: 'b' }, 'range'), cabecalho(undefined, 'range')], ['a', 'b', '']);
    const arq = path.join(tmp, 'banco-grande.json'); fs.writeFileSync(arq, 'abcdefghijklmnopqrstuvwxy');
    const f = { criou: 0, recebido: 0 };
    f.request = async req => {
      if (req.method === 'POST') { f.criou++; return { status: 200, headers: new Headers({ location: 'https://upload/s9' }), data: {} }; }
      const cr = req.headers['Content-Range'];
      if (cr.startsWith('bytes */')) return { status: 308, headers: new Headers(f.recebido ? { range: 'bytes=0-' + (f.recebido - 1) } : {}) };
      const m = /bytes (\d+)-(\d+)\/(\d+)/.exec(cr);
      if (Number(m[1]) !== f.recebido) throw new Error('mandou fora de ordem: ' + cr);
      f.recebido = Number(m[2]) + 1;
      return f.recebido >= 25 ? { status: 200, headers: new Headers(), data: { id: 'x' } } : { status: 308, headers: new Headers({ range: 'bytes=0-' + m[2] }) };
    };
    let erro = '';
    try { await enviarArquivoRetomavel({ cliente: f, caminho: arq, pastaId: 'P', nome: 'banco.json', sessoesArquivo: path.join(tmp, 'sessoes9.json'), tamanhoParte: 10, espera: async () => {} }); } catch (e) { erro = e.message; }
    igual('Drive com Headers: abre a sessão e manda tudo, em ordem', [erro, f.criou, f.recebido], ['', 1, 25]);
  }

  // 11/12/2026: a atualização no meio do backup não gasta tentativa (em 10/12 foram 6 atualizações urgentes, várias na
  // janela do retrato). O prazo e o erro do backup continuam contando; as interrupções voltam até MAX_INTERRUPCOES.
  {
    const d = '2026-12-17';
    igual('tentativas: o dia novo começa sem nada em curso', tentativasDoDia({ backupTentativas: { dia: '2026-12-16', backup: 2, emCurso: true, interrompidas: 3 } }, d), { dia: d, backup: 0, planilha: 0, drive: 0, interrompidas: 0, emCurso: false, avisado: {} });
    const t = tentativasDoDia({ backupTentativas: { dia: d, backup: 1, emCurso: true } }, d);
    igual('interrompida no meio: volta (a 1ª de novo, ainda com a descoberta)', [devolverInterrompida(t), t.backup, t.interrompidas, t.emCurso, argsDaTentativa(t.backup + 1)], [true, 0, 1, false, []]);
    igual('sem nada em curso: não mexe', [devolverInterrompida(t), t.backup, t.interrompidas], [false, 0, 1]);
    // o robô atualizado no meio de toda tentativa: só MAX_INTERRUPCOES voltam; as leituras completas do dia têm teto
    const u = tentativasDoDia({}, d);
    let leituras = 0;
    for (let i = 0; i < 20 && u.backup < 2; i++) { u.backup++; u.emCurso = true; leituras++; devolverInterrompida(u); }
    igual('interrompida sempre: no máximo 2 + ' + MAX_INTERRUPCOES + ' leituras no dia, e depois conta', [leituras, u.backup, u.interrompidas, u.emCurso], [2 + MAX_INTERRUPCOES, 2, MAX_INTERRUPCOES, false]);
  }

  // 11/12/2026: o disco da máquina (20 GB) não enche. Depois do envio bom ao Drive, ficam os 2 retratos mais novos; os
  // velhos saem, mas só se o Drive tem o arquivo. O mapa, o .parcial e o que não é retrato ficam.
  {
    const nomes = ['banco-2026-11-15.json', 'planilha-2026-11-15.xlsx', 'banco-2026-11-16.json', 'banco-2026-12-03.json', 'planilha-2026-12-03.xlsx',
      'banco-2026-12-10.json', 'planilha-2026-12-10.xlsx', 'banco-2026-12-17.json.parcial', 'subcolecoes.json', 'outro.txt'];
    const tudo = new Set(nomes);
    igual('disco: os velhos que o Drive tem saem; ficam os 2 mais novos', retratosParaApagar(nomes, tudo, 2), ['banco-2026-11-15.json', 'banco-2026-11-16.json', 'planilha-2026-11-15.xlsx']);
    igual('disco: o que o Drive não confirmou fica', retratosParaApagar(nomes, new Set(['banco-2026-11-16.json']), 2), ['banco-2026-11-16.json']);
    igual('disco: sem a lista do Drive, nada sai', retratosParaApagar(nomes, null, 2), []);
    igual('disco: com 2 retratos ou menos, nada sai', retratosParaApagar(['banco-2026-12-03.json', 'banco-2026-12-10.json', 'planilha-2026-12-03.xlsx'], tudo, 2), []);
    const pasta = path.join(tmp, 'disco'); fs.mkdirSync(pasta);
    for (const n of nomes) fs.writeFileSync(path.join(pasta, n), 'x'.repeat(10));
    const l = limparRetratosAntigos(pasta, tudo, 2);
    igual('disco: apaga de verdade e conta os bytes', [l.apagados.length, l.bytes, fs.readdirSync(pasta).sort()], [3, 30,
      ['banco-2026-12-03.json', 'banco-2026-12-10.json', 'banco-2026-12-17.json.parcial', 'outro.txt', 'planilha-2026-12-03.xlsx', 'planilha-2026-12-10.xlsx', 'subcolecoes.json']]);
    // o espelho do Drive diz o que está lá ao fim: o que já estava e o que subiu; não o .parcial, nem o que está numa subpasta
    const esp = path.join(tmp, 'espelho'); fs.mkdirSync(path.join(esp, 'sub'), { recursive: true });
    for (const n of ['banco-2026-12-03.json', 'banco-2026-12-10.json', 'x.json.parcial', 'sub/banco-2026-01-01.json']) fs.writeFileSync(path.join(esp, n), 'y');
    const criados = [];
    const driveFalso = { files: {
      list: async q => ({ data: { files: /'P'/.test(q.q) ? [{ id: 'a', name: 'banco-2026-12-03.json' }, { id: 's', name: 'sub', mimeType: 'application/vnd.google-apps.folder' }] : [] } }),
      create: async r => { criados.push(r.requestBody.name); return { data: { id: 'n' } }; },
    } };
    const e = await espelharPasta(driveFalso, esp, 'P');
    igual('espelho: a lista do que está no Drive', [[...e.noDrive].sort(), e.jaEstavam, e.enviados, criados.sort(), '_dentro' in e], [['banco-2026-12-03.json', 'banco-2026-12-10.json'], 1, 2, ['banco-2026-01-01.json', 'banco-2026-12-10.json'], false]);
  }

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log((falhas ? falhas + ' FALHA(S) em ' : 'ok: ') + total + ' testes');
  process.exit(falhas ? 1 : 0);
})();
