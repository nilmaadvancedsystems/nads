// Testes da auditoria que roda sozinha (arquivador-auditoria-semanal.js), com o plano dos repetidos e o executor de verdade numa
// pasta temporária no lugar do G:. Rode: node robo/teste-arquivador-auditoria-semanal.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const TMP = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'auditoria-semanal-'));
const DRIVE = path.join(TMP, 'Meu Drive'), CONTROLE = path.join(TMP, 'controle');
Object.assign(process.env, { ARQ_CORRECAO_DRIVE: DRIVE, ARQ_NOVO_CONTROLE: CONTROLE, ARQUIVO_RAIZ: path.join(TMP, 'rotina') });
const S = require('./arquivador-auditoria-semanal');
const RP = require('./arquivador-repetidos');
const FM = require('./arquivador-fiscal-por-mes');
let total = 0, falhas = 0;
const igual = (n, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU', n, '\n   veio    ', JSON.stringify(a), '\n   esperado', JSON.stringify(b)); } };
const X = '58 - EXEMPLO LTDA', FGTS = X + '\\DEPARTAMENTO PESSOAL\\10\\FGTS\\';
const em = p => path.join(DRIVE, '2026', p);
const grava = (p, t) => { fs.mkdirSync(path.dirname(em(p)), { recursive: true }); fs.writeFileSync(em(p), t); };
const existe = p => fs.existsSync(em(p));
const passo = (etapa, de, para, automatico, extra) => Object.assign({ etapa, acao: etapa === 'renomes' ? 'RENOMEAR' : 'MOVER', gravidade: etapa, de: em(de), para: para && em(para), automatico, porque: 'teste' }, extra);

(async () => {
  try {
    fs.mkdirSync(path.join(CONTROLE, 'MANIFESTO'), { recursive: true });   // no servidor já existe
    let hora = new Date(2026, 11, 23, 0, 50), corrige = false, ocupado = false, plano = [], falhaDaAuditoria = null, auditorias = 0;
    const painel = [], etapas = [];
    const novo = extra => S.criarAuditoriaSemanal(Object.assign({
      controle: CONTROLE, drive: DRIVE, agora: () => hora, corrigir: () => corrige, esperar: async () => { ocupado = false; },
      ocupado: () => ocupado, ocupar: () => { ocupado = true; }, desocupar: () => { ocupado = false; },
      painel: { fazendo() {}, atividade: (m, t, d) => painel.push('ok: ' + t + ' | ' + d), erro: (m, t) => painel.push('erro: ' + t) },
      auditar: async (raiz, saida) => { auditorias++; if (falhaDaAuditoria) return { ok: false, erro: falhaDaAuditoria }; fs.mkdirSync(saida, { recursive: true }); fs.writeFileSync(path.join(saida, 'plano-simulado.jsonl'), plano.map(p => JSON.stringify(p)).join('\n') + '\n'); return { ok: true }; },
      planejarRepetidos: r => RP.planejar(r),
      rodarExecutor: (arq, ate, e) => { etapas.push(e); return FM.rodarExecutorNumProcesso(arq, null, Date.now() + 36e5, e, 'teste'); },
    }, extra));
    const a = novo();

    // o caso do print, a guia diferente, e um passo de cada tipo da auditoria
    grava(FGTS + 'FGTS 10-2026.pdf', '%PDF a mesma guia'); grava(FGTS + 'FGTS 10-2026 0126110971678661-6.pdf', '%PDF a mesma guia');
    grava(FGTS + 'FGTS 10-2026 (1).pdf', '%PDF a rescisoria');
    grava(X + '\\ERRADA\\a.pdf', '%PDF a'); grava(X + '\\nome ruim.pdf', '%PDF b'); grava(X + '\\DE OUTRO\\c.pdf', '%PDF c'); grava(X + '\\DUVIDA\\d.pdf', '%PDF d');
    plano = [passo('pasta', X + '\\ERRADA\\a.pdf', X + '\\CERTA\\a.pdf', true), passo('renomes', X + '\\nome ruim.pdf', X + '\\10-2026.pdf', true),
      passo('cliente', X + '\\DE OUTRO\\c.pdf', '59 - OUTRA\\c.pdf', true), passo('pasta', X + '\\DUVIDA\\d.pdf', X + '\\TALVEZ\\d.pdf', false), passo('pasta', X + '\\z.pdf', X + '\\y.pdf', true, { excluido: 'x' })];
    igual('a contagem: o cliente e a dúvida para revisar, o excluído fora', S.contar(plano), { corrigiveis: 2, revisar: 2, porEtapa: { pasta: { sozinho: 1, revisar: 1 }, renomes: { sozinho: 1, revisar: 0 }, cliente: { sozinho: 0, revisar: 1 } } });

    igual('fora da madrugada não roda', await a.tique(), 'fora da hora');
    hora = new Date(2026, 11, 23, 1, 10); ocupado = true;
    igual('com o arquivador ocupado não começa', [await a.tique(), auditorias], ['o arquivador está ocupado', 0]);
    ocupado = false;
    igual('a primeira: roda e solta o arquivador', [await a.tique(), ocupado], ['feito', false]);
    igual('... a guia sem o número sai; a numerada e a rescisória ficam', [existe(FGTS + 'FGTS 10-2026.pdf'), existe(FGTS + 'FGTS 10-2026 0126110971678661-6.pdf'), existe(FGTS + 'FGTS 10-2026 (1).pdf')], [false, true, true]);
    igual('... com a chave desligada nada mais é mexido', [etapas, existe(X + '\\ERRADA\\a.pdf'), existe(X + '\\nome ruim.pdf')], [['duplicados'], true, true]);
    igual('... e a Central mostra as contagens', painel, ['ok: Auditoria da semana nas pastas dos clientes | 1 repetido(s) para a quarentena; cliente errado 1, pasta errada 2, nome fora do padrão 1; 2 dá para corrigir sozinho (desligado); 2 para revisar']);
    igual('na mesma noite não repete', await a.tique(), 'já tentou hoje');
    hora = new Date(2026, 11, 29, 2, 0);
    igual('antes de 7 dias não repete', await a.tique(), 'nada a fazer');

    // a semana seguinte, com a chave ligada
    corrige = true; etapas.length = painel.length = 0; hora = new Date(2026, 11, 30, 1, 0);
    igual('7 dias depois, com a chave ligada', [await novo().tique(), etapas], ['feito', ['ano,pasta,renomes']]);
    igual('... a pasta e o nome são corrigidos', [existe(X + '\\CERTA\\a.pdf'), existe(X + '\\10-2026.pdf'), existe(X + '\\ERRADA\\a.pdf')], [true, true, false]);
    igual('... o cliente e a dúvida nunca', [existe(X + '\\DE OUTRO\\c.pdf'), existe(X + '\\DUVIDA\\d.pdf')], [true, true]);

    // o problema voltando
    plano = []; painel.length = 0; hora = new Date(2027, 0, 6, 1, 0);
    for (let i = 0; i < 10; i++) { grava('7' + i + ' - Y\\DEPARTAMENTO PESSOAL\\12\\FGTS\\FGTS 12-2026.pdf', 'g' + i); grava('7' + i + ' - Y\\DEPARTAMENTO PESSOAL\\12\\FGTS\\FGTS 12-2026 012612097836856' + i + '-8.pdf', 'g' + i); }
    igual('muitos repetidos de novo: limpa e avisa que há causa nova', [await a.tique(), painel.filter(p => /^erro/.test(p))], ['feito', ['erro: Voltaram a aparecer arquivos repetidos']]);

    // as falhas
    falhaDaAuditoria = 'caiu'; painel.length = 0; hora = new Date(2027, 0, 13, 1, 0);
    igual('a auditoria que falha avisa, solta o arquivador e não insiste na mesma noite', [await a.tique(), painel, ocupado, await a.tique()], ['erro', ['erro: A auditoria da semana parou'], false, 'já tentou hoje']);
    falhaDaAuditoria = null; hora = new Date(2027, 0, 14, 1, 0);
    igual('... e tenta na noite seguinte', await a.tique(), 'feito');
    hora = new Date(2027, 0, 21, 1, 0);
    igual('o executor que para vira erro e solta o arquivador', [await (grava('80 - Z\\a.pdf', 'z'), grava('80 - Z\\a (1).pdf', 'z'), novo({ rodarExecutor: async () => ({ ok: false, erro: 'parou' }) })).tique(), ocupado], ['erro', false]);
    // a virada do ano com o robô ligado: 2027 entra sozinha, e 2026 continua (recebe papel de competência antiga)
    const olhadas = [], virada = novo({ auditar: async (raiz, saida) => { olhadas.push(path.basename(raiz)); fs.mkdirSync(saida, { recursive: true }); fs.writeFileSync(path.join(saida, 'plano-simulado.jsonl'), '\n'); return { ok: true }; } });
    fs.mkdirSync(path.join(DRIVE, '2027'), { recursive: true });
    hora = new Date(2026, 11, 31, 1, 0); fs.rmSync(path.join(CONTROLE, 'auditoria-semanal', 'estado.json'));
    igual('em 2026, só a pasta de 2026', [await virada.tique(), olhadas.splice(0)], ['feito', ['2026']]);
    hora = new Date(2027, 0, 7, 1, 0);
    igual('em 2027, as duas pastas, mesmo com a nova vazia', [await virada.tique(), olhadas], ['feito', ['2026', '2027']]);
    hora = new Date(2027, 0, 21, 1, 0); fs.rmSync(path.join(DRIVE, '2027'), { recursive: true }); fs.writeFileSync(path.join(CONTROLE, 'auditoria-semanal', 'estado.json'), JSON.stringify({ noite: '2027-01-21' }));
    let parado = false;
    hora = new Date(2027, 0, 22, 1, 0);
    igual('o arquivador que ficou ocupado durante a auditoria: espera ele acabar', [await novo({ auditar: async (r, s) => { ocupado = true; fs.mkdirSync(s, { recursive: true }); fs.writeFileSync(path.join(s, 'plano-simulado.jsonl'), '\n'); return { ok: true }; }, esperar: async () => { parado = true; ocupado = false; } }).tique(), parado, ocupado], ['feito', true, false]);
    igual('o processo da auditoria que não começa direito devolve o erro', (r => [r.ok, /--saida/.test(r.erro)])(await S.auditarNumProcesso(path.join(DRIVE, '2026'), path.join(TMP, 'saida'), Date.now() + 60000)), [false, true]);
  } finally { fs.rmSync(TMP, { recursive: true, force: true }); }
  console.log(falhas ? falhas + ' de ' + total + ' FALHARAM' : 'ok: ' + total + ' testes');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('erro:', e.stack); process.exit(1); });
