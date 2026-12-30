// Teste da fila do robô do Alterdata (04/11/2026: "tambem preciso que ele aguente requisições simultaneas, um não pode
// atrapalhar o outro"). Sem o Contábil: um banco em memória e um roteiro de mentira que escreve no arquivo de quem pediu.
// Prova que, com vários pedidos chegando juntos:
//   1. nunca roda mais de um roteiro ao mesmo tempo (o Contábil é uma tela só);
//   2. cada pedido recebe só os próprios arquivos (o conteúdo diz de quem é), em pastas diferentes;
//   3. o pedido repetido (mesma empresa e mês) não roda de novo: aponta para o primeiro (mesmoQue);
//   4. o pedido que trava estoura o prazo, vira erro com o motivo e não segura a fila;
//   5. o cancelado antes da vez não roda; o mesmo id avisado duas vezes roda uma vez só;
//   6. o balancete da Conferência (tipo 'balancete') segue funcionando na mesma fila.
// Rodar: node robo/teste-alterdata-fila.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { criarFilaAlterdata, periodo, segurarClique } = require('./alterdata-fila');

const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-alterdata-'));
const espera = ms => new Promise(r => setTimeout(r, ms));

// ── o banco em memória (o mesmo contrato do Firestore no alterdata.js)
const pedidos = new Map();
const partes = new Map();   // id → { relatorio: buffer }
const banco = {
  async ler(id) { await espera(1); const p = pedidos.get(id); return p ? { ...p } : null; },
  // a transação do Firestore: só um pega (o que já saiu de pendente não volta)
  async pegar(id) { const p = pedidos.get(id); if (!p || p.status !== 'pendente') return null; pedidos.set(id, { ...p, status: 'trabalhando' }); await espera(1); return { ...p }; },
  async atualizar(id, campos) { await espera(1); pedidos.set(id, { ...pedidos.get(id), ...campos }); },
  async gravarArquivo(id, rel, buf) { await espera(2); partes.set(id, { ...(partes.get(id) || {}), [rel]: Buffer.from(buf) }); return { partes: 1 }; },
  async prontoIgual(id, p) {
    for (const [oid, o] of pedidos) {
      if (oid !== id && o.tipo === 'mensal' && o.codigo === p.codigo && o.competencia === p.competencia && o.status === 'pronto' && !o.mesmoQue && o.fimEm >= p.criadoEm) return { id: oid, arquivos: o.arquivos };
    }
    return null;
  },
};

// ── o roteiro de mentira: conta quantos rodam juntos; escreve quem pediu no arquivo; a empresa 999 trava até o sinal
let rodando = 0, maximo = 0;
const chamadas = [];
async function rodar(rel, a, passo, sinal, clique, extra = {}) {
  rodando++; maximo = Math.max(maximo, rodando);
  chamadas.push(rel + ' ' + a.codigo + ' ' + a.inicio);
  try {
    await passo('abrindo ' + rel);
    if (a.codigo === 998) {     // anda devagar, mas anda: passa do limite no total e não é parado (09/12/2026)
      for (let i = 0; i < 7; i++) {
        if (sinal.aborted) return { ok: false, erro: 'parado' };
        await espera(60); await passo('andando ' + i);
      }
    }
    // o razão grande (09/12/2026): sem passo nenhum, só "vivo" (o Contábil trabalhando); passa do teto de 3 × limiteMs. O 997 pede
    // mais tempo (PRAZO:) e termina; o 996 não pede e é parado no teto
    if (a.codigo === 997 || a.codigo === 996) {
      if (a.codigo === 997 && extra.prazo) extra.prazo(1);
      for (let i = 0; i < 12; i++) {
        // o sinal para na hora (no robô, ele mata o Python)
        await Promise.race([espera(100), new Promise(r => sinal.addEventListener('abort', r))]);
        if (sinal.aborted) return { ok: false, erro: 'parado' };
        if (extra.vivo) extra.vivo();
      }
    }
    if (a.codigo === 999) {
      await new Promise(resolve => sinal.addEventListener('abort', resolve));
      return { ok: false, erro: 'parado' };
    }
    await espera(10 + Math.floor(Math.random() * 30));
    if (fs.readdirSync(a.pasta).length) return { ok: false, erro: 'a pasta não estava vazia' };
    fs.writeFileSync(a.destino, rel + '|' + a.codigo + '|' + a.inicio + '|' + a.fim);
    return { ok: true };
  } finally { rodando--; }
}

const fila = criarFilaAlterdata({ banco, rodar, limiteMs: 300, apagarPasta: false, pastaDoPedido: id => path.join(BASE, id) });

function novo(id, tipo, codigo, competencia) {
  pedidos.set(id, { status: 'pendente', tipo, codigo, competencia, criadoEm: new Date().toISOString(), criadoPor: 'teste' });
}

(async () => {
  // dez pedidos chegando ao mesmo tempo, de empresas e pessoas diferentes
  novo('a', 'mensal', 101, '2026-09');
  novo('b', 'mensal', 102, '2026-09');
  novo('trava', 'mensal', 999, '2026-09');
  novo('anda', 'mensal', 998, '2026-09');
  novo('grande', 'mensal', 997, '2026-09');
  novo('grandeSemPrazo', 'mensal', 996, '2026-09');
  novo('c', 'mensal', 101, '2026-08');
  novo('dup1', 'mensal', 103, '2026-09');
  novo('dup2', 'mensal', 103, '2026-09');      // o mesmo mês da 103, por outra pessoa
  novo('cancela', 'mensal', 104, '2026-09');
  novo('conf', 'balancete', 105, '2026-09');   // o da Conferência
  novo('d', 'mensal', 106, '2026-02');
  novo('ruim', 'mensal', 107, '2026-13');      // competência inválida
  for (const id of ['a', 'b', 'trava', 'anda', 'grande', 'grandeSemPrazo', 'c', 'dup1', 'dup2', 'cancela', 'conf', 'd', 'ruim']) fila.chegou(id);
  fila.chegou('a'); fila.chegou('b');           // avisado de novo (o ouvinte do banco repete): não entra duas vezes
  pedidos.set('cancela', { ...pedidos.get('cancela'), status: 'cancelado' });   // cancelado antes da vez
  await espera(5);
  await fila.ocioso();

  const st = id => pedidos.get(id).status;
  // 1. um por vez
  assert.strictEqual(maximo, 1, 'rodou mais de um roteiro ao mesmo tempo: ' + maximo);
  // 2. cada um com os próprios arquivos, cada um na sua pasta
  for (const [id, cod, comp] of [['a', 101, '2026-09'], ['b', 102, '2026-09'], ['c', 101, '2026-08'], ['dup1', 103, '2026-09'], ['d', 106, '2026-02']]) {
    assert.strictEqual(st(id), 'pronto', id + ' não ficou pronto: ' + JSON.stringify(pedidos.get(id)));
    const [ini, fim] = periodo(comp);
    for (const rel of ['balancete', 'razao']) {
      assert.strictEqual(partes.get(id)[rel].toString(), (rel === 'balancete' ? 'dinamico' : rel) + '|' + cod + '|' + ini + '|' + fim, id + ' recebeu o ' + rel + ' de outro');
      assert.strictEqual(pedidos.get(id).arquivos[rel].status, 'pronto');
    }
  }
  assert.strictEqual(new Set(['a', 'b', 'c', 'dup1', 'd'].map(id => pedidos.get(id).arquivadoEm)).size, 5, 'dois pedidos na mesma pasta');
  // 3. o repetido aponta para o primeiro e não rodou
  assert.strictEqual(st('dup2'), 'pronto');
  assert.strictEqual(pedidos.get('dup2').mesmoQue, 'dup1');
  assert.strictEqual(chamadas.filter(c => c.startsWith('dinamico 103 ')).length, 1, 'o mês repetido rodou duas vezes');
  // 4. o travado virou erro com o motivo, e a fila seguiu (os de depois dele ficaram prontos, acima)
  assert.strictEqual(st('trava'), 'erro');
  assert.strictEqual(st('anda'), 'pronto', 'o pedido que anda devagar foi parado: ' + JSON.stringify(pedidos.get('anda')));
  assert.match(pedidos.get('trava').erro, /passou de .* min sem (terminar|andar)/);
  // o razão grande: vivo e com o prazo maior, termina; vivo sem pedir prazo, para no teto (e não no "sem andar")
  assert.strictEqual(st('grande'), 'pronto', 'o razão grande foi parado: ' + JSON.stringify(pedidos.get('grande')));
  assert.strictEqual(st('grandeSemPrazo'), 'erro');
  assert.match(JSON.stringify(pedidos.get('grandeSemPrazo')), /sem terminar/);
  // 5. o cancelado não rodou; o avisado duas vezes rodou uma vez; a competência inválida virou erro
  assert.strictEqual(st('cancela'), 'cancelado');
  assert.ok(!chamadas.some(c => c.includes(' 104 ')), 'o cancelado rodou');
  assert.strictEqual(chamadas.filter(c => c.startsWith('dinamico 101 01/09')).length, 1, 'o pedido avisado duas vezes rodou duas');
  assert.strictEqual(st('ruim'), 'erro');
  // 6. o balancete da Conferência: só o balancete
  assert.strictEqual(st('conf'), 'pronto');
  assert.ok(partes.get('conf').balancete && !partes.get('conf').razao);
  assert.ok(pedidos.get('conf').arquivoNome.startsWith('Balancete 105 2026-09'));

  // ── uma segunda leva chegando enquanto a fila trabalha
  novo('e', 'mensal', 108, '2026-09');
  fila.chegou('e');
  await espera(15);
  novo('f', 'mensal', 109, '2026-09');
  novo('g', 'mensal', 108, '2026-09');   // o mesmo da 'e', pedido quando a 'e' já estava com o robô
  fila.chegou('f'); fila.chegou('g');
  await espera(5);
  await fila.ocioso();
  assert.strictEqual(maximo, 1);
  for (const id of ['e', 'f', 'g']) assert.strictEqual(st(id), 'pronto', id);
  assert.strictEqual(pedidos.get('g').mesmoQue, 'e');
  assert.strictEqual(partes.get('f').razao.toString().split('|')[1], '109');

  // ── a Central dos robôs: pausada, ninguém novo começa; ao retomar, o passado na frente é o primeiro
  {
    let pausada = true;
    const ordem = [];
    const f2 = criarFilaAlterdata({ banco, limiteMs: 300, pausado: () => pausada, pastaDoPedido: id => path.join(BASE, 'pausa', id),
      rodar: async (rel, a2) => { ordem.push(a2.codigo); fs.writeFileSync(a2.destino, 'x'); return { ok: true }; } });
    novo('p1', 'balancete', 201, '2026-07'); novo('p2', 'balancete', 202, '2026-07'); novo('p3', 'balancete', 203, '2026-07');
    for (const id of ['p1', 'p2', 'p3']) f2.chegou(id);
    await espera(30);
    assert.deepStrictEqual(ordem, [], 'pausada: nada roda');
    assert.strictEqual(st('p1'), 'pendente', 'pausada: o pedido continua pendente');
    f2.naFrente('p3');
    pausada = false;
    f2.retomar();
    await espera(5);
    await f2.ocioso();
    assert.strictEqual(ordem[0], 203, 'o passado na frente foi o primeiro');
    assert.strictEqual(ordem.length, 3);
  }

  // ── duas máquinas (o servidor e o PC) ouvindo a mesma fila do banco: cada pedido roda numa só
  const porMaquina = { s: [], p: [] };
  const filaDe = m => criarFilaAlterdata({ banco, limiteMs: 300, pastaDoPedido: id => path.join(BASE, m, id),
    rodar: async (rel, a2, passo2) => { porMaquina[m].push(rel + ' ' + a2.codigo); await espera(5 + Math.floor(Math.random() * 10)); fs.writeFileSync(a2.destino, m); return { ok: true }; } });
  const servidor = filaDe('s'), pc = filaDe('p');
  const ids = [];
  for (let i = 0; i < 12; i++) { const id = 'm' + i; ids.push(id); novo(id, 'mensal', 200 + i, '2026-09'); }
  for (const id of ids) { servidor.chegou(id); pc.chegou(id); }
  await espera(5);
  await Promise.all([servidor.ocioso(), pc.ocioso()]);
  const rodados = [...porMaquina.s, ...porMaquina.p].filter(c => c.startsWith('dinamico'));
  assert.strictEqual(rodados.length, 12, 'algum pedido rodou nas duas máquinas: ' + rodados.length);
  assert.strictEqual(new Set(rodados).size, 12);
  for (const id of ids) assert.strictEqual(st(id), 'pronto', id);

  // ── as notas do Alterdata Fiscal (16/11/2026): o relatório e o período vão para o roteiro; a planilha sobe em fiscal;
  // o login que não deu para os próximos pedidos do Fiscal (uma tentativa só)
  {
    const recebidos = [];
    let recusar = false;
    const f3 = criarFilaAlterdata({ banco, limiteMs: 300, pastaDoPedido: id => path.join(BASE, 'fiscal', id), copiarPara: path.join(BASE, 'copias'),
      rodar: async (rel, a3) => {
        recebidos.push([rel, a3.relatorio, a3.codigo, a3.inicio, a3.fim].join(' '));
        if (recusar) return { ok: false, login: true, erro: 'o login do robô no Fiscal não deu: senha' };
        const arq = a3.destino.replace(/\.xls$/, '.xlsx');   // o Fiscal pode salvar com outra extensão
        fs.writeFileSync(arq, 'planilha ' + a3.relatorio);
        return { ok: true, arquivo: arq };
      } });
    const fiscal = (id, relatorio, competencia, ate) => { pedidos.set(id, { status: 'pendente', tipo: 'fiscal', relatorio, codigo: 301, competencia, ate, criadoEm: new Date().toISOString() }); f3.chegou(id); };
    fiscal('fe', 'entradas', '2026-01', '2026-03');
    fiscal('ft', 'tomados', '2026-02');
    fiscal('fx', 'xmls', '2026-02');
    fiscal('fl', 'saidas', '2025-01', '2026-03');
    await espera(5);
    await f3.ocioso();
    assert.deepStrictEqual(recebidos, ['fiscal entradas 301 01/01/2026 31/03/2026', 'fiscal tomados 301 01/02/2026 28/02/2026']);
    assert.strictEqual(st('fe'), 'pronto');
    assert.strictEqual(pedidos.get('fe').arquivos.fiscal.nome, '301 Entradas 2026-01 a 2026-03.xlsx');
    assert.strictEqual(fs.readFileSync(path.join(BASE, 'copias', '301 Entradas 2026-01 a 2026-03.xlsx'), 'utf8'), 'planilha entradas', 'a cópia na pasta da máquina');
    assert.strictEqual(partes.get('fe').fiscal.toString(), 'planilha entradas');
    assert.strictEqual(pedidos.get('ft').arquivos.fiscal.nome, '301 Tomados 2026-02.xlsx');
    assert.strictEqual(st('fx'), 'erro');
    assert.match(pedidos.get('fl').erro, /passa de 12 meses/);
    recusar = true;
    fiscal('fr1', 'saidas', '2026-02');
    await espera(5); await f3.ocioso();
    fiscal('fr2', 'saidas', '2026-03');
    await espera(5); await f3.ocioso();
    assert.strictEqual(recebidos.length, 3, 'depois do login recusado, o Fiscal não tenta de novo');
    assert.match(pedidos.get('fr2').erro, /login do robô no Alterdata Fiscal não deu/);
  }

  // ── o Cancelar do nads (17/11/2026): o pedido cancelado no meio para o roteiro e a tela é limpa
  {
    let limpou = 0, parou = false;
    const f4 = criarFilaAlterdata({ banco, limiteMs: 5000, cancelarVerificarMs: 20, pastaDoPedido: id => path.join(BASE, 'cancela', id), limparTela: async () => { limpou++; },
      rodar: async (rel, a4, passo4, sinal) => { await new Promise(resolve => sinal.addEventListener('abort', resolve)); parou = true; return { ok: false, erro: 'parado' }; } });
    pedidos.set('fc', { status: 'pendente', tipo: 'razaoConta', codigo: 401, conta: '10503', competencia: '2026-08', ate: '2026-08', criadoEm: new Date().toISOString() });
    f4.chegou('fc');
    await espera(60);
    pedidos.set('fc', { ...pedidos.get('fc'), status: 'cancelado' });
    await espera(5);
    await f4.ocioso();
    assert.ok(parou, 'o roteiro não parou com o cancelar');
    assert.strictEqual(limpou, 1, 'a tela não foi limpa depois de cancelar');
    assert.strictEqual(pedidos.get('fc').status, 'cancelado');
  }

  // ── o consumo do banco (30/12/2026): o Cancelar chega pelo aviso do banco, sem perguntar; o aviso que cai volta a perguntar
  {
    const novo = () => ({ status: 'pendente', tipo: 'razaoConta', codigo: 404, conta: '10503', competencia: '2026-08', ate: '2026-08', criadoEm: new Date().toISOString() });
    const ate = async (cond, ms = 2000) => { const t = Date.now(); while (!cond() && Date.now() - t < ms) await espera(5); return cond(); };
    let avisar = null, falhar = null, ouvindo = 0, lidas = 0, dentro = false;
    const bancoQueAvisa = { ...banco, ler: id => { if (dentro) lidas++; return banco.ler(id); }, ouvirPedido: (id, chegou, falhou) => { ouvindo++; avisar = chegou; falhar = falhou; return () => { ouvindo--; }; } };
    const f = criarFilaAlterdata({ banco: bancoQueAvisa, limiteMs: 5000, cancelarVerificarMs: 10, pastaDoPedido: id => path.join(BASE, 'aviso', id), limparTela: async () => {},
      rodar: async (rel, a, passo, sinal) => { dentro = true; await new Promise(resolve => sinal.addEventListener('abort', resolve)); dentro = false; return { ok: false, erro: 'parado' }; } });
    pedidos.set('av1', novo()); f.chegou('av1');
    assert.ok(await ate(() => dentro), 'o roteiro não começou');
    await espera(80);
    assert.strictEqual(lidas, 0, 'com o aviso do banco, o robô não pergunta');
    avisar({ status: 'trabalhando' }); await espera(10); assert.ok(dentro, 'outro aviso não para o roteiro');
    pedidos.set('av1', { ...pedidos.get('av1'), status: 'cancelado' }); avisar(pedidos.get('av1'));
    await f.ocioso();
    assert.strictEqual(pedidos.get('av1').status, 'cancelado'); assert.strictEqual(ouvindo, 0, 'parou de ouvir no fim');
    pedidos.set('av2', novo()); f.chegou('av2');
    assert.ok(await ate(() => dentro)); falhar(new Error('caiu'));
    pedidos.set('av2', { ...pedidos.get('av2'), status: 'cancelado' });
    await f.ocioso();
    assert.ok(lidas > 0, 'o aviso caiu: volta a perguntar'); assert.strictEqual(ouvindo, 0);
    const depois = lidas; falhar(new Error('tarde')); await espera(50); assert.strictEqual(lidas, depois, 'depois do fim, não pergunta mais');
  }
  // o clique: no máximo um a cada 10 s, menos os que decidem se pode ter gravado (aoReligar)
  assert.ok(segurarClique('campo Empresa', 1000, 9000)); assert.ok(!segurarClique('campo Empresa', 1000, 11000));
  assert.ok(!segurarClique('Concluir', 1000, 1001)); assert.ok(!segurarClique('Gravar', 1000, 1001));

  // ── alguém mexendo no PC (09/12/2026): o pedido só começa quando ninguém mexe
  {
    let olhadas = 0, comecou = 0;
    const fg = criarFilaAlterdata({ banco, limiteMs: 5000, genteNoPcMs: 20, pastaDoPedido: id => path.join(BASE, 'gente', id), limparTela: async () => {},
      genteNoPc: async () => ++olhadas <= 3,
      rodar: async (rel, ag) => { comecou = olhadas; fs.writeFileSync(ag.destino, 'x'); return { ok: true, arquivo: ag.destino }; } });
    pedidos.set('gente1', { status: 'pendente', tipo: 'razaoConta', codigo: 403, conta: '21304', competencia: '2026-09', ate: '2026-09', criadoEm: new Date().toISOString() });
    fg.chegou('gente1');
    await espera(30);
    assert.strictEqual(comecou, 0, 'o pedido começou com alguém mexendo no PC');
    await fg.ocioso();
    assert.strictEqual(pedidos.get('gente1').status, 'pronto', 'o pedido não andou depois que pararam de mexer: ' + JSON.stringify(pedidos.get('gente1')));
    assert.ok(comecou >= 4, 'começou antes de pararem de mexer (' + comecou + ')');
  }

  // ── o razão da conta até o último dia do mês seguinte (18/11/2026); sem movimento nele, de novo só até o mês pedido
  {
    const fins = [];
    const f5 = criarFilaAlterdata({ banco, limiteMs: 5000, pastaDoPedido: id => path.join(BASE, 'seguinte', id), limparTela: async () => {},
      rodar: async (rel, a5) => { fins.push(a5.inicio + '-' + a5.fim); if (fins.length === 1 && a5.fim === '31/12/2026') return { ok: false, semMovimento: true, erro: 'Movimento 12/2026 não importado' }; fs.writeFileSync(a5.destino, 'x'); return { ok: true, arquivo: a5.destino }; } });
    pedidos.set('rs1', { status: 'pendente', tipo: 'razaoConta', codigo: 402, conta: '21304', competencia: '2026-01', ate: '2026-09', criadoEm: new Date().toISOString() });
    f5.chegou('rs1');
    await f5.ocioso();
    assert.deepStrictEqual(fins, ['01/01/2026-31/10/2026'], 'o razão não foi até o fim do mês seguinte: ' + fins.join(', '));
    fins.length = 0;
    pedidos.set('rs2', { status: 'pendente', tipo: 'razaoConta', codigo: 402, conta: '21304', competencia: '2026-11', ate: '2026-11', criadoEm: new Date().toISOString() });
    f5.chegou('rs2');
    await f5.ocioso();
    assert.deepStrictEqual(fins, ['01/11/2026-31/12/2026', '01/11/2026-30/11/2026'], 'sem movimento no mês seguinte, não puxou de novo até o pedido: ' + fins.join(', '));
  }

  // ── bugou, tenta outro caminho (07/12/2026): limpa a tela e roda mais uma vez; o que grava e o lançamento aberto da pessoa, não
  {
    const vezes = []; let limpas = 0, erro = 'a conta 31113 não entrou';
    const f13 = criarFilaAlterdata({ banco, limiteMs: 5000, pastaDoPedido: id => path.join(BASE, 'caminho', id), limparTela: async () => { limpas++; },
      rodar: async (rel, a) => { vezes.push(a.caminho || 1); if (!a.caminho) return { ok: false, erro, diag: ['x'] }; fs.writeFileSync(a.destino, 'x'); return { ok: true, arquivo: a.destino }; } });
    const base13 = { status: 'pendente', tipo: 'razaoConta', codigo: 403, conta: '31113', competencia: '2026-01', ate: '2026-10', criadoEm: new Date().toISOString() };
    const roda = async (id, mais) => { vezes.length = 0; limpas = 0; pedidos.set(id, { ...base13, ...mais }); f13.chegou(id); await f13.ocioso(); return vezes.join(); };
    assert.strictEqual(await roda('cm1', {}), '1,2');
    assert.strictEqual(pedidos.get('cm1').status, 'pronto');
    assert.strictEqual(limpas, 1);
    assert.strictEqual(await roda('cm2', { soConsultar: true }), '1', 'o que fica na tela ou grava não roda duas vezes');
    erro = 'há um lançamento aberto no Contábil: feche ou grave antes; não mexi';
    assert.strictEqual(await roda('cm3', {}), '1');
    assert.strictEqual(limpas, 0, 'não fecha o lançamento que a pessoa deixou aberto');
  }

  // ── os lançamentos do SCI (27/11/2026): a empresa e a competência do SCI (MM/AAAA) vão para o roteiro; a planilha sobe em
  // fiscal; a competência fora do jeito do SCI e o erro do roteiro viram erro, sem limpar a tela do Alterdata
  {
    const recebidos = [];
    let limpou = 0;
    const f6 = criarFilaAlterdata({ banco, limiteMs: 5000, pastaDoPedido: id => path.join(BASE, 'sci', id), limparTela: async () => { limpou++; },
      rodar: async (rel, a6, passo6) => {
        recebidos.push([rel, a6.codigo, a6.competenciaSci].join(' '));
        await passo6('empresa: ' + a6.codigo);
        if (a6.codigo === 604) return { ok: false, erro: 'a consulta continuou filtrada' };
        fs.mkdirSync(path.join(BASE, 'sci-saida'), { recursive: true });
        const arq = path.join(BASE, 'sci-saida', 'lancamentos-' + a6.codigo + '-' + a6.competenciaSci.replace('/', '-') + '.xls');
        fs.writeFileSync(arq, 'consulta ' + a6.codigo);
        return { ok: true, arquivo: arq };
      } });
    const sci = (id, codigo, competencia) => { pedidos.set(id, { status: 'pendente', tipo: 'sciLancamentos', codigo, competencia, criadoEm: new Date().toISOString() }); f6.chegou(id); };
    sci('s1', 590, '00/2026');
    sci('s2', 604, '02/2026');
    sci('s3', 590, '2026-02');
    sci('s4', 590, '13/2026');
    // o balancete do SCI (27/11/2026): o mesmo caminho, o roteiro sciBalancete
    pedidos.set('s5', { status: 'pendente', tipo: 'sciBalancete', codigo: 583, competencia: '00/2026', criadoEm: new Date().toISOString() }); f6.chegou('s5');
    await espera(5);
    await f6.ocioso();
    assert.deepStrictEqual(recebidos, ['sciLancamentos 590 00/2026', 'sciLancamentos 604 02/2026', 'sciBalancete 583 00/2026']);
    assert.strictEqual(st('s5'), 'pronto');
    assert.strictEqual(pedidos.get('s5').arquivos.fiscal.nome, 'lancamentos-583-00-2026.xls');
    assert.strictEqual(st('s1'), 'pronto');
    assert.strictEqual(pedidos.get('s1').arquivos.fiscal.nome, 'lancamentos-590-00-2026.xls');
    assert.strictEqual(partes.get('s1').fiscal.toString(), 'consulta 590');
    assert.strictEqual(st('s2'), 'erro');
    assert.match(pedidos.get('s2').erro, /continuou filtrada/);
    assert.match(pedidos.get('s3').erro, /competência do SCI inválida/);
    assert.match(pedidos.get('s4').erro, /competência do SCI inválida/);
    assert.strictEqual(limpou, 0, 'o erro do SCI não mexe na tela do Alterdata');
  }

  // ── excluir no SCI (27/11/2026): a chave vai para a lixeira verde, o lote sozinho para a vermelha; lote de fora do minimum, de
  // outra empresa ou chave de outro lote viram erro sem rodar o roteiro
  {
    const recebidos = [];
    let limpou = 0;
    const f7 = criarFilaAlterdata({ banco, limiteMs: 5000, pastaDoPedido: id => path.join(BASE, 'sciex', id), limparTela: async () => { limpou++; },
      rodar: async (rel, a7, passo7) => {
        recebidos.push([rel, a7.codigo, a7.lote, a7.chave].join(' ') + (a7.ano ? ' ' + a7.ano : ''));
        await passo7('empresa: ' + a7.codigo);
        if (a7.lote === 'M583ZZZ') return { ok: false, erro: 'a consulta não filtrou por M583ZZZ' };
        return { ok: true, mensagem: (a7.chave ? 'lançamento ' + a7.chave : 'lote ' + a7.lote) + ' excluído da empresa ' + a7.codigo };
      } });
    const ex = (id, codigo, lote, chave) => { pedidos.set(id, { status: 'pendente', tipo: 'sciExcluir', codigo, lote, chave, criadoEm: new Date().toISOString() }); f7.chegou(id); };
    ex('x1', 583, 'M583EDT', 'M583EDT002');
    ex('x2', 583, 'M583EDT', '');
    ex('x3', 583, 'M00583BR6W', '');
    ex('x4', 583, 'M583ZZZ', '');
    ex('x5', 583, 'M58', '');
    ex('x6', 584, 'M583EDT', '');
    ex('x7', 583, 'M583EDT', 'M583ABC001');
    ex('x8', 583, 'M00583BR6W', 'M00583BR6W');
    // o de agora (empresa + lote + ano): M + 6 algarismos, o ano vai junto; ano fora de AAAA vira erro
    pedidos.set('x9', { status: 'pendente', tipo: 'sciExcluir', codigo: 590, lote: 'M000001', chave: 'M000001002', ano: '2026', criadoEm: new Date().toISOString() }); f7.chegou('x9');
    pedidos.set('x10', { status: 'pendente', tipo: 'sciExcluir', codigo: 590, lote: 'M000001', chave: '', ano: '26', criadoEm: new Date().toISOString() }); f7.chegou('x10');
    await espera(5);
    await f7.ocioso();
    assert.deepStrictEqual(recebidos, ['sciExcluir 583 M583EDT M583EDT002', 'sciExcluir 583 M583EDT ', 'sciExcluir 583 M00583BR6W ', 'sciExcluir 583 M583ZZZ ', 'sciExcluir 590 M000001 M000001002 2026']);
    assert.strictEqual(st('x9'), 'pronto');
    assert.match(pedidos.get('x10').erro, /não é AAAA/);
    assert.strictEqual(st('x1'), 'pronto');
    assert.match(pedidos.get('x1').resultado, /lançamento M583EDT002 excluído/);
    assert.strictEqual(st('x2'), 'pronto');
    assert.strictEqual(st('x3'), 'pronto');
    assert.match(pedidos.get('x4').erro, /não filtrou/);
    assert.match(pedidos.get('x5').erro, /não é um lote do minimum/);
    assert.match(pedidos.get('x6').erro, /é da empresa 583, não da 584/);
    assert.match(pedidos.get('x7').erro, /não é de um lançamento do lote/);
    assert.match(pedidos.get('x8').erro, /não é de um lançamento do lote/);
    assert.strictEqual(limpou, 0, 'o SCI não mexe na tela do Alterdata');
  }

  // ── importar no SCI (07/12/2026): a planilha do pedido vira o .xlsx na pasta, o roteiro recebe o nome da empresa para conferir;
  // o que não é lote do minimum, o ano torto e a planilha que não é .xlsx nem rodam; cancelado no meio, o resultado fica escrito
  {
    const recebidos = [];
    const fi = criarFilaAlterdata({ banco, limiteMs: 5000, apagarPasta: true, pastaDoPedido: id => path.join(BASE, 'sciimp', id), limparTela: async () => {},
      rodar: async (rel, a, passoI) => {
        recebidos.push([rel, a.codigo, path.basename(a.destino), a.nomeDaEmpresa, fs.readFileSync(a.destino).length].join('|'));
        if (a.codigo === 591) return { ok: false, erro: 'não vi o nome da empresa 591' };
        await passoI('cliquei no ✔');
        if (a.codigo === 592) return { ok: false, erro: 'o SCI listou inconsistências: linha 3' };
        if (a.codigo === 593) pedidos.get('i4').status = 'cancelado';
        return { ok: true, mensagem: 'Registros importados: 2' };
      } });
    const planilha = Buffer.concat([Buffer.from('PK'), Buffer.alloc(998)]).toString('base64');
    const imp = (id, codigo, mais = {}) => { pedidos.set(id, { status: 'pendente', tipo: 'sciImportar', codigo, empresa: 'PADARIA "DO ZE"', lote: 'M000012', ano: '2026', planilha, linhas: 2, criadoEm: new Date().toISOString(), ...mais }); fi.chegou(id); };
    imp('i1', 590);
    imp('i2', 591);
    imp('i3', 592);
    imp('i4', 593);
    imp('i5', 590, { lote: 'MOVIMENTO' });
    imp('i6', 590, { ano: '26' });
    imp('i7', 590, { planilha: Buffer.alloc(1000).toString('base64') });
    imp('i8', 590, { empresa: '' });
    await espera(5);
    await fi.ocioso();
    assert.deepStrictEqual(recebidos, [590, 591, 592, 593].map(c => 'sciImportar|' + c + '|Lote M000012 - ' + c + '.xlsx|PADARIA  DO ZE|1000'));
    assert.strictEqual(st('i1'), 'pronto');
    assert.match(pedidos.get('i1').resultado, /Registros importados: 2/);
    assert.ok(!fs.existsSync(path.join(BASE, 'sciimp', 'i1')), 'a pasta da importação não foi apagada');
    assert.strictEqual(st('i2'), 'erro');
    assert.strictEqual(pedidos.get('i2').comecou, false);
    assert.strictEqual(pedidos.get('i3').comecou, true);
    assert.strictEqual(st('i4'), 'pronto', 'cancelar no meio não esconde o que foi importado');
    assert.match(pedidos.get('i5').erro, /não é um lote do minimum/);
    assert.match(pedidos.get('i6').erro, /não é AAAA/);
    assert.match(pedidos.get('i7').erro, /não é \.xlsx/);
    assert.match(pedidos.get('i8').erro, /sem o nome da empresa/);
  }

  // ── a fila dos dois sistemas (02/12/2026, Vitor: "tem vez que vai puxar do minimum e tem vez que vai puxar do Tarefa"): os
  // pedidos do Alterdata (Tarefa) e do SCI (minimum) chegam embaralhados (o robô reiniciou: o ouvinte manda na ordem dos ids);
  // rodam um de cada vez, o "passar na frente" primeiro e depois pelo criadoEm; o pedido que não pôde começar (o Contábil
  // assentando) volta para o lugar dele, não para o fim
  {
    const rodou = [];
    let juntos = 0, maxJuntos = 0, pausada = true, adiou = false;
    let f8 = null;
    const banco8 = { ...banco, async pegar(id) {
      // a primeira vez do ta1: o Contábil ainda assentando (alterdata.js põe de volta na fila depois)
      if (id === 'ta1' && !adiou) { adiou = true; return null; }
      return banco.pegar(id);
    } };
    f8 = criarFilaAlterdata({ banco: banco8, limiteMs: 5000, pausado: () => pausada, pastaDoPedido: id => path.join(BASE, 'dois', id),
      rodar: async (rel, a8) => {
        juntos++; maxJuntos = Math.max(maxJuntos, juntos);
        rodou.push(rel);
        // o ta1 volta à fila enquanto o primeiro do SCI depois dele roda
        if (rel === 'sciLancamentos') f8.chegou('ta1');
        await espera(10);
        juntos--;
        if (rel === 'sciExcluir') return { ok: true, mensagem: 'lote excluído' };
        const arq = a8.destino || path.join(BASE, 'dois-' + rel + '.xls');
        fs.mkdirSync(path.dirname(arq), { recursive: true });
        fs.writeFileSync(arq, rel);
        return { ok: true, arquivo: arq };
      } });
    const em = s => '2026-12-02T10:00:0' + s + '.000Z';
    const pedidosDoTeste = {
      ta1: { tipo: 'fiscal', relatorio: 'entradas', codigo: 501, competencia: '2026-11', criadoEm: em(1) },
      mi1: { tipo: 'sciLancamentos', codigo: 590, competencia: '11/2026', criadoEm: em(2) },
      ta2: { tipo: 'razaoConta', codigo: 501, conta: '10503', competencia: '2026-11', ate: '2026-11', criadoEm: em(3) },
      mi2: { tipo: 'sciExcluir', codigo: 590, lote: 'M000001', chave: '', ano: '2026', criadoEm: em(4) },
      mi3: { tipo: 'sciBalancete', codigo: 590, competencia: '00/2026', criadoEm: em(5), naFrenteEm: em(6) },
    };
    for (const id of ['mi2', 'ta2', 'mi3', 'ta1', 'mi1']) {
      const p = pedidosDoTeste[id];
      pedidos.set(id, { status: 'pendente', ...p });
      f8.chegou(id, { criadoEm: p.criadoEm, naFrente: !!p.naFrenteEm });
    }
    assert.deepStrictEqual(f8.emOrdem(), ['mi3', 'ta1', 'mi1', 'ta2', 'mi2'], 'a fila não ficou na ordem (na frente, depois o criadoEm)');
    pausada = false;
    f8.retomar();
    await espera(5);
    await f8.ocioso();
    assert.strictEqual(maxJuntos, 1, 'o Alterdata e o SCI rodaram juntos: ' + maxJuntos);
    assert.deepStrictEqual(rodou, ['sciBalancete', 'sciLancamentos', 'fiscal', 'razaoConta', 'sciExcluir'], 'a ordem dos dois sistemas: ' + rodou.join(', '));
    for (const id of Object.keys(pedidosDoTeste)) assert.strictEqual(st(id), 'pronto', id + ': ' + JSON.stringify(pedidos.get(id).erro));
    // o mesmo pedido avisado de novo, sem a informação, não perde o lugar
    pausada = true;
    pedidos.set('o1', { status: 'pendente', tipo: 'sciLancamentos', codigo: 1, competencia: '01/2026', criadoEm: em(1) });
    pedidos.set('o2', { status: 'pendente', tipo: 'sciLancamentos', codigo: 2, competencia: '01/2026', criadoEm: em(2) });
    f8.chegou('o2', { criadoEm: em(2) }); f8.chegou('o1', { criadoEm: em(1) }); f8.chegou('o1'); f8.naFrente('o2');
    assert.deepStrictEqual(f8.emOrdem(), ['o2', 'o1']);
    f8.saiu('o1'); f8.saiu('o2');
    assert.deepStrictEqual(f8.emOrdem(), []);
  }

  // ── olhar a tela (02/12/2026): só a foto e a árvore; os dois sobem em pedaços e o pedido fica pronto
  {
    const f9 = criarFilaAlterdata({ banco, limiteMs: 5000, pastaDoPedido: id => path.join(BASE, 'olhar', id),
      rodar: async (rel, a9) => {
        assert.strictEqual(rel, 'olhar');
        const foto = path.join(a9.pasta, 'tela.png'), arvore = path.join(a9.pasta, 'tela.txt');
        fs.writeFileSync(foto, 'png'); fs.writeFileSync(arvore, 'TfrmPrincipal | "Contábil"');
        return { ok: true, foto, arvore };
      } });
    pedidos.set('ol1', { status: 'pendente', tipo: 'olhar', criadoEm: new Date().toISOString() });
    f9.chegou('ol1');
    await espera(5); await f9.ocioso();
    assert.strictEqual(st('ol1'), 'pronto', JSON.stringify(pedidos.get('ol1')));
    assert.strictEqual(partes.get('ol1').arvore.toString(), 'TfrmPrincipal | "Contábil"');
    assert.strictEqual(partes.get('ol1').foto.toString(), 'png');
    // 'deixarDigitado' (23/12/2026): o login preenchido sem entrar, e a foto de como ficou; o olhar comum não chama isso
    let vezes = 0;
    const f9b = criarFilaAlterdata({ banco, limiteMs: 5000, pastaDoPedido: id => path.join(BASE, 'digitado', id), deixarDigitado: async () => { vezes++; return { ok: true, digitado: true, usuarioCompleto: true, senhaCompleta: false }; },
      rodar: async (rel, a9) => { const foto = path.join(a9.pasta, 'tela.png'), arvore = path.join(a9.pasta, 'tela.txt'); fs.writeFileSync(foto, 'png'); fs.writeFileSync(arvore, 'TfrmLogin'); return { ok: true, foto, arvore }; } });
    pedidos.set('ol2', { status: 'pendente', tipo: 'olhar', criadoEm: new Date().toISOString() });
    pedidos.set('ol3', { status: 'pendente', tipo: 'olhar', programa: 'deixarDigitado', criadoEm: new Date().toISOString() });
    for (const id of ['ol2', 'ol3']) { f9b.chegou(id); await espera(5); await f9b.ocioso(); }
    assert.deepStrictEqual([vezes, st('ol2'), st('ol3'), pedidos.get('ol2').resultado, pedidos.get('ol3').resultado], [1, 'pronto', 'pronto', undefined, 'digitei e não entrei · usuário completo · senha NÃO conferiu']);
  }

  // ── as notas do Fiscal para o Contábil (07/12/2026): sem o nome do lote não importa; o desmarcar não leva lote; o resultado volta
  {
    const pedidosFeitos = [];
    const f10 = criarFilaAlterdata({ banco, limiteMs: 5000, pastaDoPedido: id => path.join(BASE, 'integracao', id),
      rodar: async (rel, a) => { pedidosFeitos.push([rel, a.acao, a.relatorio, a.inicio, a.fim, a.lote, a.simular]); return { ok: true, leu: true, semMovimento: a.acao === 'desmarcar', log: 'log' }; } });
    const base10 = { status: 'pendente', tipo: 'integracaoContabil', codigo: 287, competencia: '2026-10', ate: '2026-10', criadoEm: new Date().toISOString() };
    pedidos.set('ic1', { ...base10, acao: 'importar', relatorio: 'entradas' });
    pedidos.set('ic2', { ...base10, acao: 'importar', relatorio: 'entradas', lote: 'ENTRADAS 10/2026' });
    pedidos.set('ic3', { ...base10, acao: 'desmarcar', relatorio: 'tomados', lote: 'X Y Z' });
    for (const id of ['ic1', 'ic2', 'ic3']) { f10.chegou(id); await espera(5); await f10.ocioso(); }
    assert.strictEqual(st('ic1'), 'erro');
    assert.deepStrictEqual(pedidosFeitos, [['integracaoContabil', 'importar', 'entradas', '01/10/2026', '31/10/2026', 'ENTRADAS 10/2026', false], ['integracaoContabil', 'desmarcar', 'tomados', '01/10/2026', '31/10/2026', '', false]]);
    assert.ok(/^terminou/.test(pedidos.get('ic2').resultado) && /^sem movimento/.test(pedidos.get('ic3').resultado));
  }

  // ── os lucros no REINF (07/12/2026): um PDF por mês volta no pedido; o período invertido não roda
  {
    const f11 = criarFilaAlterdata({ banco, limiteMs: 5000, pastaDoPedido: id => path.join(BASE, 'lucros', id),
      rodar: async (rel, a) => { assert.strictEqual(rel, 'lucrosReinf'); const arq = path.join(a.pasta, 'x.pdf'); fs.writeFileSync(arq, 'pdf'); return { ok: true, meses: [{ mes: a.de, arquivo: arq, foto: '', aviso: '' }, { mes: a.ate, arquivo: '', foto: '', aviso: 'sem' }] }; } });
    const base11 = { status: 'pendente', tipo: 'lucrosReinf', codigo: 287, criadoEm: new Date().toISOString() };
    pedidos.set('lr1', { ...base11, competencia: '2026-09', ate: '2026-10' });
    pedidos.set('lr2', { ...base11, competencia: '2026-10', ate: '2026-09' });
    for (const id of ['lr1', 'lr2']) { f11.chegou(id); await espera(5); await f11.ocioso(); }
    assert.strictEqual(st('lr1'), 'pronto', JSON.stringify(pedidos.get('lr1')));
    assert.strictEqual(partes.get('lr1').rel202609.toString(), 'pdf');
    assert.strictEqual(st('lr2'), 'erro');
  }

  // ── a barra suspensa do PC (07/12/2026): o Parar corta o roteiro na hora e segura a fila; a importação não para no meio
  {
    let pausada = false;
    const f12 = criarFilaAlterdata({ banco, limiteMs: 5000, cancelarVerificarMs: 60000, pausado: () => pausada, pastaDoPedido: id => path.join(BASE, 'barra', id),
      rodar: async (rel, a, passo, sinal) => {
        if (a.codigo !== 71) return { ok: true, meses: [] };
        await new Promise(r => sinal.addEventListener('abort', r)); return { ok: false, erro: 'parado' };
      } });
    const base12 = { status: 'pendente', tipo: 'lucrosReinf', competencia: '2026-10', ate: '2026-10', criadoEm: new Date().toISOString() };
    pedidos.set('b1', { ...base12, codigo: 71 }); pedidos.set('b2', { ...base12, codigo: 72 });
    assert.strictEqual(await f12.pararAtual(), false, 'nada rodando: não para nada');
    f12.chegou('b1'); f12.chegou('b2');
    await espera(80);
    assert.ok(f12.podeParar() && f12.atual() === 'b1');
    pausada = true;
    const t0 = Date.now();
    assert.strictEqual(await f12.pararAtual(), true);
    await espera(80);
    assert.ok(Date.now() - t0 < 1000);
    assert.strictEqual(st('b1'), 'cancelado', JSON.stringify(pedidos.get('b1')));
    assert.strictEqual(st('b2'), 'pendente', 'pausada: o próximo não começa');
    assert.ok(!f12.podeParar());
    pausada = false; f12.retomar();
    await espera(80);
    assert.notStrictEqual(st('b2'), 'pendente', 'continuar: a fila anda');

    // parado pelo Pausar no meio (08/12/2026): o prazo não conta; voltou a andar, conta de novo
    let parado = true;
    const f13 = criarFilaAlterdata({ banco, limiteMs: 60, parado: () => parado, pastaDoPedido: id => path.join(BASE, 'parado', id),
      rodar: async (rel, a, passo, sinal) => { await new Promise(r => sinal.addEventListener('abort', r)); return { ok: false, erro: 'prazo' }; } });
    pedidos.set('b3', { ...base12, codigo: 73 });
    f13.chegou('b3');
    await espera(300);
    assert.strictEqual(st('b3'), 'trabalhando', 'parado: o prazo não vence');
    parado = false;
    await espera(300);
    assert.strictEqual(st('b3'), 'erro', 'andando: o prazo vence');

    const { ligarPainel, nomeDoPedido, pausaEmDisco } = require('./painel-do-robo');
    assert.strictEqual(nomeDoPedido({ tipo: 'razaoConta', conta: '21403', codigo: 175 }), 'Razão 21403 · 175');
    assert.strictEqual(nomeDoPedido({ tipo: 'olhar' }), 'Olhar a tela');
    const p12 = pausaEmDisco(path.join(BASE, 'x', 'pausado.txt'));
    p12.gravar(true); assert.ok(p12.ler()); p12.gravar(false); assert.ok(!p12.ler());
    // a conversa com a barra: o estado vai, o comando volta (o desconhecido é ignorado)
    const { EventEmitter } = require('events');
    const filho = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), stdin: Object.assign(new EventEmitter(), { escrito: [], write(t) { this.escrito.push(JSON.parse(t)); } }) });
    const feitos = [];
    const controle = { estado: () => ({ rodando: null, fila: ['a'], pausado: false }), marca: 7, parar() { feitos.push(this.marca); }, pausar() {}, continuar() {}, limpar() {} };
    ligarPainel({ python: 'x', controle, log: () => {}, abrir: () => filho, cadaMs: 5 });
    await espera(40);
    assert.deepStrictEqual(filho.stdin.escrito, [{ rodando: null, fila: ['a'], pausado: false }], 'só manda quando muda');
    filho.stdout.emit('data', Buffer.from('{"comando":"par')); filho.stdout.emit('data', Buffer.from('ar"}\n{"comando":"constructor"}\nlixo\n'));
    await espera(5);
    assert.deepStrictEqual(feitos, [7]);
  }

  fs.rmSync(BASE, { recursive: true, force: true });
  console.log('ok: ' + pedidos.size + ' pedidos, ' + chamadas.length + ' roteiros, no máximo ' + maximo + ' ao mesmo tempo; o travado virou erro e a fila seguiu; duas máquinas: ' + porMaquina.s.length / 2 + ' no servidor + ' + porMaquina.p.length / 2 + ' no PC, nenhum repetido');
})().catch(err => { console.error('FALHOU:', err.message); process.exit(1); });
