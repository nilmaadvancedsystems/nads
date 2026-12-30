// Reprocessa NÃO IDENTIFICADOS pelas regras de agora (23/10/2026). SIMULAÇÃO por padrão; --aplicar arquiva o que se
// resolveu (o executor de sempre: rename no G:, o manifesto) e anota no índice da subpasta quem mudou de motivo.
//   node reprocessar-ni.js [--aplicar] [--saida <pasta>] [--lote 200] [--apenas <filtro>|*] [--ultimo-recurso]
// --ultimo-recurso (22/12/2026): o que continua sem tipo, com o cliente certo pela pasta de origem, vai para CONTÁBIL\OUTROS DOCUMENTOS\ANO.
// Grava <saida>\reprocesso.jsonl (um documento por linha: o motivo de antes e o resultado de agora) e o resumo.
'use strict';
if (!process.env.UV_THREADPOOL_SIZE) process.env.UV_THREADPOOL_SIZE = '24';
const fs = require('fs');
const path = require('path');
const A = require('./arquivador-novo');
const R = require('./arquivador-regras');
const K = require('./arquivador-chaves');
const T = require('./arquivador-conteudos');
const D = require('./reprocesso-decididos');

const arg = (n, padrao) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : padrao; };
const APLICAR = process.argv.includes('--aplicar');
const ORIGEM = arg('--origem', 'G:\\Meu Drive\\Claudio Secretario');
const SAIDA = arg('--saida', path.join(A.CONTROLE, 'reprocesso-ni'));
const LOTE = +arg('--lote', 150);
const ULTIMO = process.argv.includes('--ultimo-recurso');
const log = (...m) => console.log(new Date().toLocaleTimeString('pt-BR'), ...m);
// (09/11/2026) o reprocesso de 07/11 caiu em 1050/1339 por uma rejeição não tratada dentro do tesseract.js: como os outros
// processos longos do robô (arquivador.js, robo-modulo.js), a rejeição solta vira uma linha no log e a rodada segue
const curto = e => (e && e.stack ? e.stack.split(/\r?\n/).slice(0, 3).join(' | ') : String(e));
process.on('unhandledRejection', e => log('erro não tratado (segui rodando):', curto(e)));

(async () => {
  fs.mkdirSync(SAIDA, { recursive: true });
  const pastaNi = path.join(ORIGEM, 'NÃO IDENTIFICADOS');
  // --apenas <texto>: só os arquivos com o texto no caminho (ex.: "EXTRATOS")
  const apenas = arg('--apenas', null);
  // vários filtros separados por vírgula: qualquer um vale (05/11/2026: o reprocesso automático dos últimos dias)
  const filtros = apenas ? String(apenas).split(',').map(x => x.trim().toUpperCase()).filter(Boolean) : [];
  // o G: ainda não montou: sair com erro, senão a rodada vazia conta como feita (reprocesso-pedido.js tenta de novo)
  try { fs.readdirSync(pastaNi); } catch (e) { log('não consegui ler ' + pastaNi + ': ' + e.message); process.exit(3); }
  const naPasta = A.arquivosDosNaoIdentificados(pastaNi);
  const todos = naPasta.filter(r => !filtros.length || filtros.some(f => f === '*' || r.toUpperCase().includes(f)));
  log('em NÃO IDENTIFICADOS: ' + todos.length + ' arquivos · ' + (APLICAR ? 'PRODUÇÃO' : 'simulação'));
  // 07/11/2026: o que já foi decidido com as MESMAS regras (e não mudou) não é olhado de novo (reprocesso-decididos.js); --forcar reprocessa tudo
  const versao = A.versaoDasRegras();
  const arqDecididos = path.join(A.CONTROLE, 'reprocesso-ni-decididos.json');
  const reg = D.ler(arqDecididos, versao);
  const FORCAR = process.argv.includes('--forcar');
  const statDe = async rel => { try { return await fs.promises.stat(path.join(pastaNi, rel)); } catch (e) { return null; } };
  const fila = [];
  let puladosN = 0;
  if (!FORCAR && Object.keys(reg.itens).length) {
    for (let i = 0; i < todos.length; i += 50) {
      const sts = await Promise.all(todos.slice(i, i + 50).map(statDe));
      todos.slice(i, i + 50).forEach((rel, j) => { if (D.jaDecidido(reg, rel, sts[j], undefined, ULTIMO)) puladosN++; else fila.push(rel); });
    }
  } else fila.push(...todos);
  if (puladosN) log('pulei ' + puladosN + ' já decidido(s) com as regras ' + versao + ' (sem mudança no arquivo); reprocesso ' + fila.length);
  D.podar(reg, naPasta);
  const manifestoAntigo = path.join(process.env.ARQUIVO_RAIZ || 'C:\\Users\\DPTO FISCAL 004\\GUSTAVO\\claudio', '_CONTROLE', 'MANIFESTO', 'manifesto.jsonl');
  const cadastro = A.carregarCadastro({});
  const chaves = K.carregar({ controle: A.CONTROLE, manifestoAntigo, raiz: R.RAIZ_CLIENTES });
  const conteudos = T.carregar({ controle: A.CONTROLE, manifestoAntigo });
  if (!APLICAR) { chaves.arquivo = null; conteudos.arquivo = null; }
  const base = { modo: APLICAR ? 'PRODUCAO' : 'SIMULACAO', confirmo: true, origem: ORIGEM, cadastro, chaves, conteudos, manifesto: A.indiceDoManifesto(manifestoAntigo), manifestoAntigo, contas: A.lerContas(A.CONTROLE), ultimoRecurso: ULTIMO, registrar: false, log: () => {} };
  const saida = fs.createWriteStream(path.join(SAIDA, 'reprocesso.jsonl'));
  const conta = {};
  const t0 = Date.now();
  for (let i = 0; i < fila.length; i += LOTE) {
    // o lote que falha inteiro fica onde está (nada foi movido) e a rodada segue no próximo (09/11/2026)
    let res;
    try { res = await A.reprocessarNaoIdentificados(Object.assign({}, base, { arquivos: fila.slice(i, i + LOTE) })); }
    catch (e) { log('lote ' + (i + 1) + '–' + Math.min(i + LOTE, fila.length) + ' falhou (fica para a próxima rodada): ' + curto(e)); conta['(lote com erro)'] = (conta['(lote com erro)'] || 0) + Math.min(LOTE, fila.length - i); continue; }
    const docs = A.planos(res).filter(y => y.acao !== 'CONTEINER');
    if (APLICAR) {
      const sts = new Map();
      for (const rel of new Set(docs.map(y => y.dentroDe || y.rel))) { const st = await statDe(rel); if (st) sts.set(rel, st); }
      D.anotar(reg, docs, sts, undefined, ULTIMO); D.gravar(arqDecididos, reg);
    }
    for (const x of docs) {
      const k = (x.motivoAntes || '?') + ' → ' + (x.acao === 'NAO_IDENTIFICADO' || x.acao === 'FICA' ? x.motivo : x.acao) + (x.erro ? ' (erro)' : '');
      conta[k] = (conta[k] || 0) + 1;
      saida.write(JSON.stringify({ rel: x.rel, dentroDe: x.dentroDe || null, antes: x.motivoAntes, acao: x.acao, motivo: x.motivo || null, tipo: x.tipo, cliente: x.cliente || null, ano: x.anoRaiz || null, onde: x.onde || null, erro: x.erro || null, evidencia: (x.evidencias || []).slice(-2).join(' · ').slice(0, 300) }) + '\n');
    }
    log(Math.min(i + LOTE, fila.length) + '/' + fila.length);
  }
  await new Promise(r => saida.end(r));   // (05/11/2026) o process.exit do fim cortava o que ainda não tinha sido gravado
  const resumo = { em: new Date().toISOString(), arquivos: todos.length, pulados: puladosN, versaoRegras: versao, modo: base.modo, segundos: Math.round((Date.now() - t0) / 1000), transicoes: Object.fromEntries(Object.entries(conta).sort((a, b) => b[1] - a[1])) };
  fs.writeFileSync(path.join(SAIDA, 'resumo.json'), JSON.stringify(resumo, null, 1));
  log('fim: ' + JSON.stringify(resumo).slice(0, 2000));
  try { await A.encerrarOcr(); } catch (e) { /* segue */ }
  process.exit(0);
})().catch(e => { console.log('erro:', e.stack); process.exit(1); });
