// Teste do revezamento (16/12/2026, Vitor: "quando eles estiverem carregando, vai na outra aplicação e resolve logo"). Sem o
// Alterdata: um roteiro de mentira que solta a tela, espera o "sistema" e pede a tela de volta. Prova que:
//   1. nunca dois mexem na tela ao mesmo tempo;
//   2. com um só esperando, começa o primeiro da fila que é de outro programa (e não o do mesmo programa);
//   3. da mesma empresa, o Contábil não anda junto com a exportação do Fiscal para o Contábil;
//   4. quem pede a tela de volta recebe antes de começar outro, e o prazo não conta enquanto espera;
//   5. o Parar para os dois; sem revezar, é um de cada vez.
// Rodar: node robo/teste-alterdata-revezar.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { criarFilaAlterdata, cabeJunto } = require('./alterdata-fila');

const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-revezar-'));
const espera = ms => new Promise(r => setTimeout(r, ms));

function montar(opcoes = {}) {
  const pedidos = new Map();
  const banco = {
    async ler(id) { await espera(1); const p = pedidos.get(id); return p ? { ...p } : null; },
    async pegar(id) { const p = pedidos.get(id); if (!p || p.status !== 'pendente') return null; pedidos.set(id, { ...p, status: 'trabalhando' }); await espera(1); return { ...p }; },
    async atualizar(id, campos) { await espera(1); pedidos.set(id, { ...pedidos.get(id), ...campos }); },
    async gravarArquivo() { return { partes: 1 }; },
    async prontoIgual() { return null; },
  };
  const linha = [];        // o que aconteceu, na ordem
  const comTela = new Set();
  let juntos = 0;
  const entra = c => { comTela.add(c); assert.strictEqual(comTela.size, 1, 'dois mexendo na tela: ' + [...comTela]); };
  // o roteiro de mentira: a empresa diz quem é; "solta" = quanto tempo espera o sistema sem a tela; "usa" = quanto mexe
  const jeito = new Map();   // chave → {usa, solta}
  async function rodar(rel, a, passo, sinal, clique, extra = {}) {
    const chave = rel + ' ' + a.codigo;
    const { usa = 30, solta = 0 } = jeito.get(chave) || {};
    const parou = new Promise(r => sinal.addEventListener('abort', r));
    const dorme = ms => Promise.race([espera(ms), parou]);
    linha.push('começa ' + chave); juntos++; entra(chave);
    await passo('abrindo');
    await dorme(usa);
    if (solta) {
      comTela.delete(chave); extra.soltou(); linha.push('solta ' + chave);
      await dorme(solta);
      await Promise.race([new Promise(r => extra.querer(r)), parou]);
      if (!sinal.aborted) { entra(chave); linha.push('volta ' + chave); await dorme(20); }
    }
    comTela.delete(chave); juntos--;
    linha.push('fim ' + chave);
    return sinal.aborted ? { ok: false, erro: 'parado' } : { ok: true, leu: true, mensagem: 'ok' };
  }
  const fila = criarFilaAlterdata({ banco, rodar, pastaDoPedido: id => path.join(BASE, id), limiteMs: 250, cancelarVerificarMs: 10, ...opcoes });
  let n = 0;
  const pedir = (tipo, codigo, extra = {}) => {
    const id = 'p' + (++n);
    pedidos.set(id, { status: 'pendente', tipo, codigo, competencia: '2026-10', ate: '2026-10', criadoEm: '2026-12-16T10:00:' + String(n).padStart(2, '0'), ...extra });
    fila.chegou(id, { criadoEm: pedidos.get(id).criadoEm });
    return id;
  };
  const exportar = codigo => pedir('integracaoContabil', codigo, { acao: 'importar', relatorio: 'saidas', lote: 'SAIDAS 10/2026' });
  const contabil = codigo => pedir('substituirContas', codigo, { de: '10101', para: '10102' });
  return { fila, pedidos, linha, jeito, pedir, exportar, contabil, juntos: () => juntos };
}

const antes = (linha, a, b) => { const i = linha.indexOf(a), j = linha.indexOf(b); assert.ok(i >= 0 && j >= 0 && i < j, '"' + a + '" antes de "' + b + '": ' + linha.join(' | ')); };

(async () => {
  // o que cabe junto
  const v = (tipo, codigo, programas) => ({ tipo, codigo, programas });
  const exp = v('integracaoContabil', 429, ['fiscal']);
  assert.ok(cabeJunto(exp, v('razaoConta', 450, ['contabil'])), 'outra empresa no Contábil');
  assert.ok(!cabeJunto(exp, v('razaoConta', 429, ['contabil'])), 'a mesma empresa que o Fiscal está exportando');
  assert.ok(cabeJunto(exp, v('folhaDp', 429, ['dp'])), 'o DP da mesma empresa');
  assert.ok(cabeJunto(v('fiscal', 429, ['fiscal']), v('razaoConta', 429, ['contabil'])), 'só puxando as notas');
  assert.ok(!cabeJunto(exp, v('fiscal', 450, ['fiscal'])), 'o mesmo programa');
  assert.ok(!cabeJunto(exp, v('olhar', 450, null)), 'o que não tem programa roda sozinho');

  // a exportação de 3× o limite (espera o sistema sem a tela) enquanto o Contábil de outra empresa trabalha
  const t = montar();
  t.jeito.set('integracaoContabil 429', { usa: 30, solta: 200 });
  t.jeito.set('substituirContas 450', { usa: 400 });   // segura a tela muito depois de a exportação pedir de volta
  const a = t.exportar(429);
  const b = t.contabil(429);
  const c = t.contabil(450);
  const d = t.exportar(450);
  // o passo de cada um zera o prazo; o 450 anda um passo só e passa do limite: fica sem prazo curto para este teste
  t.jeito.set('substituirContas 450', { usa: 220 });
  await t.fila.ocioso();
  antes(t.linha, 'solta integracaoContabil 429', 'começa substituirContas 450');
  antes(t.linha, 'fim substituirContas 450', 'volta integracaoContabil 429');
  antes(t.linha, 'volta integracaoContabil 429', 'fim integracaoContabil 429');
  antes(t.linha, 'fim integracaoContabil 429', 'começa substituirContas 429');
  antes(t.linha, 'fim integracaoContabil 429', 'começa integracaoContabil 450');
  for (const id of [a, b, c, d]) assert.strictEqual(t.pedidos.get(id).status, 'pronto', id + ' ' + t.pedidos.get(id).erro);

  // o Parar para os dois em andamento
  const p = montar();
  p.jeito.set('integracaoContabil 429', { usa: 10, solta: 5000 });
  p.jeito.set('substituirContas 450', { usa: 5000 });
  const e = p.exportar(429), f = p.contabil(450);
  for (let i = 0; i < 100 && p.juntos() < 2; i++) await espera(10);   // até 1 s: no PC lento, 80 ms não bastavam
  assert.strictEqual(p.juntos(), 2);
  assert.ok(p.fila.podeParar() && p.fila.ocupado());
  assert.ok(await p.fila.pararAtual());
  await p.fila.ocioso();
  assert.strictEqual(p.pedidos.get(e).status, 'cancelado');
  assert.notStrictEqual(p.pedidos.get(f).status, 'trabalhando');   // parado (este tipo grava o erro)

  // sem revezar: o soltar não muda nada, um de cada vez
  const s = montar({ revezar: false });
  s.jeito.set('integracaoContabil 429', { usa: 10, solta: 60 });
  const extraTela = s.exportar(429); s.contabil(450);
  await s.fila.ocioso().catch(() => {});
  antes(s.linha, 'fim integracaoContabil 429', 'começa substituirContas 450');
  assert.strictEqual(s.pedidos.get(extraTela).status, 'pronto');

  fs.rmSync(BASE, { recursive: true, force: true });
  console.log('ok: o revezamento só com um na tela, o programa e a empresa certos, a tela devolvida, o Parar nos dois');
})().catch(err => { console.error('FALHOU:', err.message); process.exit(1); });
