// Os papéis da GTA que caíram em OUTROS DOCUMENTOS (22/12/2026): o plano, o executor de verdade e o desfazer, em pastas de teste.
//   node teste-arquivador-gta-outros.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gta-outros-'));
process.env.ARQUIVO_RAIZ = tmp;
process.env.ARQ_NOVO_CONTROLE = path.join(tmp, 'controle');
fs.mkdirSync(path.join(tmp, 'controle', 'MANIFESTO'), { recursive: true });
const R = require('./arquivador-regras'), G = require('./arquivador-gta-outros');
let total = 0, falhas = 0;
const igual = (nome, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(a), '\n  esperado:', JSON.stringify(b)); } };
const grava = (p, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
const todos = p => fs.existsSync(p) ? fs.readdirSync(p, { withFileTypes: true }).flatMap(e => e.isDirectory() ? todos(path.join(p, e.name)) : [path.join(p, e.name)]) : [];
(async () => {
  try {
    const drive = path.join(tmp, 'drive'), A = '921 - PRODUTOR EXEMPLO ALFA', B = '940 - LOJA EXEMPLO LTDA', outros = (ano, c, ...n) => path.join(drive, String(ano), c, 'CONTÁBIL', 'OUTROS DOCUMENTOS', String(ano), ...n);
    const cad = R.montarCadastro([{ codigo: 921, razao: 'PRODUTOR EXEMPLO ALFA', doc: '52998224725', regime: 'Física' }, { codigo: 940, razao: 'LOJA EXEMPLO LTDA', doc: '11222333000181', regime: 'Simples Nacional' }], [A, B]);
    R.comAnosEMapa(cad, new Map([[2025, [A]]]), null);
    for (const n of ['GTA U-1.pdf', 'REQUERIMENTO DE GTA (1).pdf', 'TAXA REF. GTA U-1.pdf', 'TAXA REF. GTA U-2.pdf', 'COMPROVANTE TAXA GTA.pdf', 'Papel.pdf']) grava(outros(2026, A, n), n);
    grava(outros(2025, A, 'Requerimento GTA - Novo.docx'), 'docx');
    grava(path.join(drive, '2026', A, 'SOCIETÁRIO', 'RURAL', 'GTA', '2026', 'GTA U-1.pdf'), 'outra guia com o mesmo nome');
    grava(outros(2026, B, 'Papel.pdf'), 'x');
    const antes = todos(drive).sort();
    const op = { cadastro: cad, texto: async p => (/U-1/.test(p) ? 'Mês/Ano de Referência\n6/2026\n' : 'ilegível') };
    const r = await G.planejar(G.raizesDoDrive(drive), op);
    igual('o plano: a guia, o requerimento e a taxa com o mês; o resto não', r.plano.map(p => path.relative(drive, p.para)).sort(), [
      path.join('2025', A, 'SOCIETÁRIO\\RURAL\\GTA\\2025\\Requerimento GTA - Novo.docx'), path.join('2026', A, 'FISCAL\\PESSOA FISICA\\03. DAE\\06\\TAXA REF. GTA U-1.pdf'),
      path.join('2026', A, 'SOCIETÁRIO\\RURAL\\GTA\\2026\\GTA U-1.pdf'), path.join('2026', A, 'SOCIETÁRIO\\RURAL\\GTA\\2026\\REQUERIMENTO DE GTA (1).pdf')].sort());
    igual('a taxa sem o mês fica, com o porquê', r.ficam.map(f => [f.nome, f.porque]), [['TAXA REF. GTA U-2.pdf', 'o mês da taxa não foi lido']]);
    igual('planejar não mexe em nada', todos(drive).sort(), antes);
    const rodar = (...a) => { const s = execFileSync(process.execPath, [path.join(__dirname, 'arquivador-correcao.js'), ...a, '--producao', '--confirmo'], { env: Object.assign({}, process.env, { ARQ_CORRECAO_DRIVE: drive, ARQUIVO_RAIZ: tmp }), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); return JSON.parse(s.slice(s.lastIndexOf('\n{') + 1)); };
    let hora = 12, ocupado = false, avisos = [];
    const m = G.criarMudancaDaMadrugada({ controle: path.join(tmp, 'ctl'), drive, agora: () => new Date(2026, 11, 23, hora), ocupado: () => ocupado, ocupar: () => { ocupado = true; }, desocupar: () => { ocupado = false; },
      painel: { fazendo() {}, atividade: (a, b, c) => avisos.push(c), erro: (a, b, c) => avisos.push('ERRO ' + c) }, planejar: x => G.planejar(x, op), rodarExecutor: async arq => ({ ok: true, saida: rodar('--plano', arq, '--etapas', 'pasta') }) });
    igual('de dia não roda', await m.tique(), 'fora da hora');
    hora = 2;
    igual('de madrugada muda, uma vez só, e solta o arquivador', [await m.tique(), await m.tique(), ocupado], ['feito', 'nada a fazer', false]);
    igual('o aviso', avisos, ['4 arquivo(s) saíram de OUTROS DOCUMENTOS: 1 guia(s), 2 requerimento(s) e 1 taxa(s); 1 ficaram']);
    igual('em OUTROS DOCUMENTOS ficou só o que devia', fs.readdirSync(outros(2026, A)).sort(), ['COMPROVANTE TAXA GTA.pdf', 'Papel.pdf', 'TAXA REF. GTA U-2.pdf']);
    igual('a guia de mesmo nome não foi sobrescrita', fs.readdirSync(path.join(drive, '2026', A, 'SOCIETÁRIO', 'RURAL', 'GTA', '2026')).sort(), ['GTA U-1 (1).pdf', 'GTA U-1.pdf', 'REQUERIMENTO DE GTA (1).pdf']);
    const diario = todos(tmp).find(p => /[\\/]correcao-[^\\/]*\.jsonl$/.test(p));
    rodar('--desfazer', diario);
    igual('o desfazer devolve tudo ao lugar', todos(drive).sort(), antes);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(falhas ? falhas + ' de ' + total + ' falharam' : 'ok: ' + total + ' testes');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
