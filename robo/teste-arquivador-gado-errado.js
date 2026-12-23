// As notas guardadas como GADO que não são de gado (23/12/2026): o plano, o executor de verdade e o desfazer, em pastas de teste.
//   node teste-arquivador-gado-errado.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gado-errado-'));
process.env.ARQUIVO_RAIZ = tmp;
process.env.ARQ_NOVO_CONTROLE = path.join(tmp, 'controle');
fs.mkdirSync(path.join(tmp, 'controle', 'MANIFESTO'), { recursive: true });
const R = require('./arquivador-regras'), K = require('./arquivador-chaves'), G = require('./arquivador-gado-errado'), { raizesDoDrive } = require('./arquivador-gta-outros');
let total = 0, falhas = 0;
const igual = (nome, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(a), '\n  esperado:', JSON.stringify(b)); } };
const grava = (p, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
const todos = p => fs.existsSync(p) ? fs.readdirSync(p, { withFileTypes: true }).flatMap(e => e.isDirectory() ? todos(path.join(p, e.name)) : [path.join(p, e.name)]) : [];
const comDv = s => { for (let d = 0; d < 10; d++) if (K.chaveValida(s + d)) return s + d; throw new Error('chave'); };
(async () => {
  try {
    const drive = path.join(tmp, 'drive'), A = '921 - PRODUTOR EXEMPLO ALFA', B = '931 - CRIADOR MODELO BETA', C = '940 - LOJA EXEMPLO LTDA';
    const linhas = [{ codigo: 921, razao: 'PRODUTOR EXEMPLO ALFA', doc: '52998224725', regime: 'Física' }, { codigo: 931, razao: 'CRIADOR MODELO BETA', doc: '11144477735', regime: 'Física' }, { codigo: 940, razao: 'LOJA EXEMPLO LTDA', doc: '11222333000181', regime: 'Simples Nacional' }];
    const cad = R.montarCadastro(linhas, [A, B, C]);
    const docs = (c, reg, ...p) => path.join(drive, '2026', c, 'FISCAL', reg, '01. DOCUMENTOS FISCAIS', ...p), gado = ['ESPECÍFICOS', 'AGRO', 'GADO'];
    const loja = (...p) => docs(C, 'SIMPLES NACIONAL', ...p), xml = (c, n) => path.join(drive, '2026', c, 'FISCAL', 'PESSOA FISICA', '06. XML', 'NF-e', '12', n);
    const carne = 'RETALHO CARNE BOVINO KG 02013000 060 5.405 KG 1,04 29,90', boi = 'GADO BOVINO PARA RECRIA 01022190 040 5.101 CB 8,00 6.250,00';
    const chA = comDv('3126' + '12' + '11444777000161' + '55' + '891' + '054000001' + '1' + '12345678');
    const avulsa = 'NF-e\nRECEBEMOS DE PRODUTOR EXEMPLO ALFA OS PRODUTOS E/OU SERVIÇOS CONSTANTES NA NOTA FISCAL ELETRÔNICA INDICADA ABAIXO.\nIDENTIFICAÇÃO DO EMITENTE\nPRODUTOR EXEMPLO ALFA\nDANFE\nDOCUMENTO AUXILIAR DA NOTA FISCAL ELETRÔNICA\nCHAVE DE ACESSO\n' + chA.replace(/(\d{4})(?=\d)/g, '$1 ')
      + '\nPROTOCOLO DE AUTORIZAÇÃO\n131268174753260 - 07/12/2026 11:09:35\nCNPJ / CPF\n529.982.247-25\nDESTINATÁRIO / REMETENTE\nCRIADOR MODELO BETA\n111.444.777-35\nDATA DE EMISSÃO\n07/12/2026\nDADOS DOS PRODUTOS / SERVIÇOS\n' + boi;
    grava(loja('11', 'RECEBIDOS', ...gado, '10-11-2026 - NF-e GADO 1 - FRIGORIFICO EXEMPLO.pdf'), carne);
    grava(loja('11', 'RECEBIDOS', ...gado, '11-11-2026 - NF-e GADO 2 - FRIGORIFICO EXEMPLO.pdf'), carne + ' dois');
    grava(loja('11', 'RECEBIDOS', 'NF-e', '11-11-2026 - NF-e 2 - FRIGORIFICO EXEMPLO.pdf'), 'outra nota com o mesmo nome');
    grava(loja('11', 'RECEBIDOS', ...gado, '12-11-2026 - NF-e GADO 3 - CURRAL EXEMPLO.pdf'), boi);
    grava(loja('11', 'RECEBIDOS', ...gado, '13-11-2026 - NF-e GADO 4 - SEM TABELA.pdf'), 'nota ilegível');
    grava(loja('11', 'RECEBIDOS', ...gado, '14-11-2026 - NF-e GADO 5 - TRANSPORTE.pdf'), 'DACTE CONHECIMENTO\n' + carne);
    grava(loja('11', 'RECEBIDOS', ...gado, '15-11-2026 - NF-e GADO 6 - CODIGO TROCADO.pdf'), 'VACA GORDA 05040011 040 5.101 CB 4,00 GTA 123');
    grava(loja('03', 'EMITIDOS', ...gado, '02-03-2026 - NF-e GADO 7 - LOJA EXEMPLO.pdf'), 'SUPLEMENTO 21069030 102 5.102 UN 1,00');
    grava(xml(A, '12-2026_NF-e_54000001.pdf'), avulsa); grava(xml(B, '12-2026_NF-e_54000001.pdf'), avulsa);
    grava(xml(A, '12-2026_NF-e_54000002.pdf'), avulsa.replace(boi, 'BANANA 08039000 040 5.101 KG 10,00'));
    grava(xml(A, '12-2026_NF-e_48.pdf'), avulsa);
    const antes = todos(drive).sort(), op = { cadastro: cad, texto: async p => fs.readFileSync(p, 'utf8') };
    const r = await G.planejar(raizesDoDrive(drive), op);
    igual('o plano: a carne, o suplemento e a avulsa de gado dos dois lados', r.plano.map(p => p.para).sort(), [
      loja('11', 'RECEBIDOS', 'NF-e', '10-11-2026 - NF-e 1 - FRIGORIFICO EXEMPLO.pdf'), loja('11', 'RECEBIDOS', 'NF-e', '11-11-2026 - NF-e 2 - FRIGORIFICO EXEMPLO.pdf'), loja('03', 'EMITIDOS', '02-03-2026 - NF-e 7 - LOJA EXEMPLO.pdf'),
      docs(A, 'PESSOA FISICA', '12', 'EMITIDOS', ...gado, '07-12-2026 - NF-e GADO 54000001 - PRODUTOR EXEMPLO ALFA.pdf'), docs(B, 'PESSOA FISICA', '12', 'RECEBIDOS', ...gado, '07-12-2026 - NF-e GADO 54000001 - PRODUTOR EXEMPLO ALFA.pdf')].sort());
    igual('na dúvida fica, com o porquê; o gado vivo nem aparece', r.ficam.map(f => [/GADO (\d)/.exec(f.de)[1], f.porque]).sort(), [['4', 'os códigos dos produtos não foram lidos'], ['5', 'tem um conhecimento de transporte junto: conferir'], ['6', 'tem sinal de animal vivo: conferir']]);
    igual('planejar não mexe em nada e tudo abriu', [todos(drive).sort(), r.erros], [antes, []]);
    igual('só as avulsas de 8 dígitos são abertas na pasta do XML', r.abertas, 10);
    const rodar = (...a) => { const s = execFileSync(process.execPath, [path.join(__dirname, 'arquivador-correcao.js'), ...a, '--producao', '--confirmo'], { env: Object.assign({}, process.env, { ARQ_CORRECAO_DRIVE: drive, ARQUIVO_RAIZ: tmp }), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); return JSON.parse(s.slice(s.lastIndexOf('\n{') + 1)); };
    let hora = 12, ocupado = false; const avisos = [];
    const m = G.criarMudancaDaMadrugada({ controle: path.join(tmp, 'ctl'), drive, agora: () => new Date(2026, 11, 24, hora), ocupado: () => ocupado, ocupar: () => { ocupado = true; }, desocupar: () => { ocupado = false; },
      painel: { fazendo() {}, atividade: (a, b, c) => avisos.push(c), erro: (a, b, c) => avisos.push('ERRO ' + c) }, planejar: x => G.planejar(x, op), rodarExecutor: async arq => ({ ok: true, saida: rodar('--plano', arq, '--etapas', 'pasta') }) });
    igual('de dia não roda', await m.tique(), 'fora da hora');
    hora = 2;
    igual('de madrugada muda, uma vez só, e solta o arquivador', [await m.tique(), await m.tique(), ocupado], ['feito', 'nada a fazer', false]);
    igual('o aviso', avisos, ['3 nota(s) que não eram de gado e 2 avulsa(s) de gado mudaram de pasta, em 3 cliente(s); 3 ficaram para conferir']);
    igual('a nota de mesmo nome não foi sobrescrita', fs.readdirSync(loja('11', 'RECEBIDOS', 'NF-e')).sort(), ['10-11-2026 - NF-e 1 - FRIGORIFICO EXEMPLO.pdf', '11-11-2026 - NF-e 2 - FRIGORIFICO EXEMPLO (1).pdf', '11-11-2026 - NF-e 2 - FRIGORIFICO EXEMPLO.pdf']);
    igual('o gado vivo continua em GADO', fs.readdirSync(loja('11', 'RECEBIDOS', ...gado)).length, 4);
    rodar('--desfazer', todos(tmp).find(p => /[\\/]correcao-[^\\/]*\.jsonl$/.test(p)));
    igual('o desfazer devolve tudo ao lugar', todos(drive).sort(), antes);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(falhas ? falhas + ' de ' + total + ' falharam' : 'ok: ' + total + ' testes');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
