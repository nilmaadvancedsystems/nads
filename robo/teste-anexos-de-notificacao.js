// O anexo das notificações no Drive (anexos-de-notificacao.js, 10/12/2026): grava só para o dono da notificação, uma vez,
// em "Anexos do nads/AAAA-MM"; 30 dias depois manda para a lixeira e marca a remoção; nunca tira nada de fora dessa pasta.
// Drive e banco imitados: node teste-anexos-de-notificacao.js
const Module = require('module');
const path = require('path');
const ROBO = __dirname;
const pastas = {}; let nId = 0;
const arquivos = {};
const fakeDA = {
  garantirCaminho: async (drive, partes) => { let pai = 'root'; for (const p of partes) { const k = pai + '/' + p; pastas[k] ??= { id: 'P' + (++nId), pai }; pai = pastas[k].id; } return pai; },
  garantirPasta: async (drive, pai, nome) => { const k = pai + '/' + nome; pastas[k] ??= { id: 'P' + (++nId), pai }; return pastas[k].id; },
  salvarArquivoComId: async (drive, pai, nome) => { const id = 'F' + (++nId) + 'xxxxxxxxxx'; arquivos[id] = { parents: [pai], trashed: false }; return { id, nome, jaEstava: false }; },
  getDrive: () => drive,
};
const orig = Module._load;
Module._load = function (req, parent, isMain) { if (/drive-arquivos/.test(req)) return fakeDA; return orig.apply(this, arguments); };
const drive = { files: {
  get: async ({ fileId }) => { const a = arquivos[fileId]; if (a) return { data: a }; const p = Object.values(pastas).find(x => x.id === fileId); if (p) return { data: { parents: [p.pai] } }; const e = new Error('not found'); e.code = 404; throw e; },
  update: async ({ fileId, requestBody }) => { arquivos[fileId].trashed = requestBody.trashed; },
} };
// banco imitado
const dados = {};
function colecao(nome) {
  return {
    doc: id => ({ get: async () => ({ exists: !!dados[nome + '/' + id], data: () => dados[nome + '/' + id] }),
      set: async v => { dados[nome + '/' + id] = v; },
      update: async v => { const d = dados[nome + '/' + id]; for (const [k, x] of Object.entries(v)) { const p = k.split('.'); let o = d; while (p.length > 1) o = o[p.shift()]; o[p[0]] = x; } },
      delete: async () => { delete dados[nome + '/' + id]; } }),
    where: (c, op, v) => ({ limit: () => ({ get: async () => { const docs = Object.entries(dados).filter(([k, d]) => k.startsWith(nome + '/') && d[c] < v).map(([k, d]) => ({ data: () => d, ref: colecao(nome).doc(k.split('/')[1]) })); return { empty: !docs.length, docs }; } }) }),
  };
}
const db = { collection: colecao };
const A = require(path.join(ROBO, 'anexos-de-notificacao.js'));
const ok = (c, m) => { if (!c) { console.error('FALHOU:', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  dados['nadsAvisos/a1'] = { porUid: 'u1', anexo: { nome: 'x.pdf', noDrive: true } };
  dados['nadsMesa/m1'] = { juniorUid: 'u2', imagemNoDrive: true };
  const c = { buffer: Buffer.from('x'), nome: 'x.pdf', competencia: '2026-12' };
  try { await A.gravarAnexoDeNotificacao(db, drive, { anexoDe: { colecao: 'nadsAvisos', id: 'a1' }, criadoPorUid: 'outro' }, c); ok(false, 'recusa outro dono'); } catch (e) { ok(e.definitivo, 'recusa outro dono: ' + e.message); }
  try { await A.gravarAnexoDeNotificacao(db, drive, { anexoDe: { colecao: 'tarefas', id: 'a1' }, criadoPorUid: 'u1' }, c); ok(false, 'colecao'); } catch (e) { ok(e.definitivo, 'recusa coleção de fora'); }
  const r = await A.gravarAnexoDeNotificacao(db, drive, { anexoDe: { colecao: 'nadsAvisos', id: 'a1' }, criadoPorUid: 'u1', criadoPor: 'Vitor' }, c);
  ok(dados['nadsAvisos/a1'].anexo.fileId === r.fileId, 'fileId no comunicado');
  ok(r.pasta === 'Anexos do nads/2026-12', 'pasta ' + r.pasta);
  ok(await A.ehAnexoDoNads(db, r.fileId), 'registrado');
  try { await A.gravarAnexoDeNotificacao(db, drive, { anexoDe: { colecao: 'nadsAvisos', id: 'a1' }, criadoPorUid: 'u1' }, c); ok(false, 'dobro'); } catch (e) { ok(e.definitivo, 'não grava duas vezes'); }
  const r2 = await A.gravarAnexoDeNotificacao(db, drive, { anexoDe: { colecao: 'nadsMesa', id: 'm1' }, criadoPorUid: 'u2' }, { ...c, nome: 'p.jpg' });
  ok(dados['nadsMesa/m1'].imagemFileId === r2.fileId, 'fileId na chamada');
  // a tarefa: só quem é da tarefa; o fileId entra no anexo da lista
  dados['nadsTarefasDelegadas/t1'] = { pessoas: ['u3'], anexos: [{ id: 'x1', nome: 'a.pdf', noDrive: true }, { id: 'x2', nome: 'b.pdf', partes: 1 }] };
  try { await A.gravarAnexoDeNotificacao(db, drive, { anexoDe: { colecao: 'nadsTarefasDelegadas', id: 't1', anexo: 'x1' }, criadoPorUid: 'u9' }, c); ok(false, 'tarefa de fora'); } catch (e) { ok(e.definitivo, 'tarefa: recusa quem não é da tarefa'); }
  try { await A.gravarAnexoDeNotificacao(db, drive, { anexoDe: { colecao: 'nadsTarefasDelegadas', id: 't1', anexo: 'x2' }, criadoPorUid: 'u3' }, c); ok(false, 'anexo do banco'); } catch (e) { ok(e.definitivo, 'tarefa: recusa anexo que não é do Drive'); }
  const r3 = await A.gravarAnexoDeNotificacao(db, drive, { anexoDe: { colecao: 'nadsTarefasDelegadas', id: 't1', anexo: 'x1' }, criadoPorUid: 'u3' }, c);
  ok(dados['nadsTarefasDelegadas/t1'].anexos[0].fileId === r3.fileId && !dados['nadsTarefasDelegadas/t1'].anexos[1].fileId, 'fileId no anexo da tarefa');
  // um arquivo de fora da pasta, registrado à força: não vai para a lixeira
  arquivos['Fora0000000000'] = { parents: ['outraPasta'], trashed: false };
  pastas['root/outra'] = { id: 'outraPasta', pai: 'root' };
  dados['anexosDoNads/Fora0000000000'] = { fileId: 'Fora0000000000', colecao: 'nadsMesa', id: 'zz', em: '2020-01-01' };
  const log = (...a) => console.log('   log:', ...a);
  ok(await A.limparAnexosVelhos(db, drive, log, Date.now()) === 1, 'só o velho de fora sai do registro');
  ok(arquivos['Fora0000000000'].trashed === false, 'arquivo de fora intocado');
  ok(arquivos[r.fileId].trashed === false, 'novo não apagado');
  const depois = Date.now() + 31 * 864e5;
  ok(await A.limparAnexosVelhos(db, drive, log, depois) === 3, '31 dias depois: três removidos');
  ok(!!dados['nadsTarefasDelegadas/t1'].anexos[0].removidoEm && arquivos[r3.fileId].trashed, 'anexo da tarefa removido');
  ok(arquivos[r.fileId].trashed === true && arquivos[r2.fileId].trashed === true, 'na lixeira');
  ok(!!dados['nadsAvisos/a1'].anexo.removidoEm && !!dados['nadsMesa/m1'].imagemRemovidaEm, 'marcados como removidos');
  ok(!(await A.ehAnexoDoNads(db, r.fileId)), 'registro apagado');
})().catch(e => { console.error(e); process.exitCode = 1; });
