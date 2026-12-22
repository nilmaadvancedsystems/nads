// Os repetidos do arquivador (22/12/2026): a DANFE gerada de novo, a guia do FGTS com outro nome, o mesmo arquivo duas vezes no
// lote, as gravações do robô, e a limpeza do que já ficou (o plano e o executor de verdade, numa pasta temporária).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const tmp = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'arq-repetidos-'));
process.env.ARQ_NOVO_CONTROLE = path.join(tmp, 'controle');
process.env.ARQUIVO_DRIVE = path.join(tmp, 'drive');
const A = require('./arquivador-novo'), R = require('./arquivador-regras'), P = require('./arquivador-repetidos');
const { conteudoPdf } = require('./arquivador-pdf-igual');
const { _teste: X, tirarOriginal } = require('./fgts-extensao');
const { _teste: C } = require('./fgts-claude');
let total = 0, falhas = 0;
const igual = (n, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU', n, '\n   veio    ', JSON.stringify(a), '\n   esperado', JSON.stringify(b)); } };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const grava = (p, b) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b); return p; };
const TRANSP = '26030345000181', EMIT = '21012190001613';
const chave = n => {
  const b = '312611' + EMIT + '55' + '001' + String(n).padStart(9, '0') + '1' + '12345678';
  let soma = 0, peso = 2;
  for (let i = b.length - 1; i >= 0; i--) { soma += +b[i] * peso; peso = peso === 9 ? 2 : peso + 1; }
  return b + (soma % 11 < 2 ? 0 : 11 - soma % 11);
};
const nfe = (n, valor, dest = TRANSP) => `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe><infNFe Id="NFe${chave(n)}" versao="4.00"><ide><natOp>VENDA</natOp><mod>55</mod><serie>1</serie><nNF>${n}</nNF><dhEmi>2026-11-06T10:15:00-03:00</dhEmi><tpNF>1</tpNF></ide><emit><CNPJ>${EMIT}</CNPJ><xNome>SERRARIA EXEMPLO LTDA</xNome><enderEmit><xLgr>RUA A</xLgr><nro>10</nro><xBairro>CENTRO</xBairro><xMun>SALINAS</xMun><UF>MG</UF><CEP>39560000</CEP></enderEmit><IE>0011223344</IE></emit><dest><CNPJ>${dest}</CNPJ><xNome>ALTA FLORESTA TRANSPORTES LTDA</xNome><enderDest><xLgr>AV B</xLgr><nro>1</nro><xBairro>B</xBairro><xMun>SALINAS</xMun><UF>MG</UF></enderDest></dest><det nItem="1"><prod><cProd>1</cProd><xProd>TABUA</xProd><NCM>44071100</NCM><CFOP>5102</CFOP><uCom>UN</uCom><qCom>1</qCom><vUnCom>${valor}</vUnCom><vProd>${valor}</vProd></prod></det><total><ICMSTot><vProd>${valor}</vProd><vNF>${valor}</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><dhRecbto>2026-11-06T10:16:00-03:00</dhRecbto><nProt>131260000000001</nProt></infProt></protNFe></nfeProc>`;
const LINHAS = [{ codigo: 265, razao: 'ALTA FLORESTA TRANSPORTES LTDA', doc: '26.030.345/0001-81', regime: 'Simples' }];

(async () => {
  try {
    // ---- a impressão digital do PDF ----
    const g = require('./gerado/danfse');
    const desenha = async (n, v) => Buffer.from(await g.desenharDanfe(nfe(n, v)));
    const d1 = await desenha(513, '435.00');
    await new Promise(r => setTimeout(r, 1100));   // a data do PDF vai até o segundo
    const d2 = await desenha(513, '435.00'), outra = await desenha(513, '436.00');
    igual('a DANFE gerada de novo tem outro sha256 (era o que enganava)', sha(d1) === sha(d2), false);
    igual('... e a mesma impressão digital', [!!conteudoPdf(d1), conteudoPdf(d1) === conteudoPdf(d2)], [true, true]);
    igual('um valor diferente é outro documento', conteudoPdf(d1) === conteudoPdf(outra), false);
    igual('o que não é PDF, o PDF sem bloco e o cifrado: sem impressão (vale o sha256)', [conteudoPdf(Buffer.from('oi')), conteudoPdf(Buffer.from('%PDF-1.4\n%%EOF')), conteudoPdf(Buffer.from('%PDF-1.4\n/Encrypt 1 0 R stream\nx\nendstream'))], [null, null, null]);

    // ---- o destino ----
    const clientes = path.join(tmp, 'drive', '2026'), pastaFgts = '265 - ALTA FLORESTA\\DEPARTAMENTO PESSOAL\\11\\FGTS';
    const guia = Buffer.from('%PDF-1.4 guia do fgts'), GUIA = 'FGTS 11-2026 0126121179324987-3.pdf';
    const ctxNovo = () => ({ clientes, manifesto: new Map(), reservados: new Map(), existe: new Map(), hashes: new Map(), tamanhos: new Map([[sha(guia), guia.length]]) });
    grava(path.join(clientes, pastaFgts, GUIA), guia);
    const c = A.conferirDestino({ destinoRelativo: pastaFgts, nomeFinal: 'FGTS 11-2026.pdf' }, sha(guia), ctxNovo(), false, null);
    igual('a guia que o robô do FGTS já gravou com o número: já arquivada', [c.situacao, c.nomeFinal], ['JA_ARQUIVADO', GUIA]);
    const rescisao = Buffer.from('%PDF-1.4 guia da rescis'), ctx2 = ctxNovo(); ctx2.tamanhos.set(sha(rescisao), rescisao.length);
    igual('outra guia do mês (a da rescisão): entra', A.conferirDestino({ destinoRelativo: pastaFgts, nomeFinal: 'FGTS 11-2026.pdf' }, sha(rescisao), ctx2, false, null).situacao, 'NOVO');

    // ---- a execução inteira: a mesma nota baixada duas vezes, e o mesmo arquivo duas vezes no lote ----
    const origem = path.join(tmp, 'drive', 'Claudio Secretario'), ctl = process.env.ARQ_NOVO_CONTROLE;
    fs.mkdirSync(clientes, { recursive: true });
    const cadastro = R.montarCadastro(LINHAS, ['265 - ALTA FLORESTA']);
    const base = { modo: 'PRODUCAO', confirmo: true, origem, clientes, controle: ctl, cadastro, contas: new Map(), manifestoAntigo: path.join(tmp, 'x.jsonl'), travaAntiga: path.join(tmp, 'y.lock'), moverNaoIdentificados: true, registrar: false, cadastrarBancos: false, manterOcr: true };
    const todos = d => { let o = []; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) o = o.concat(e.isDirectory() ? todos(path.join(d, e.name)) : [path.join(d, e.name)]); } catch (e) { /* não existe */ } return o; };
    const rel = '2026-11\\ALTA FLORESTA TRANSPORTES LTDA\\' + chave(513) + ' - SERRARIA EXEMPLO LTDA.pdf';
    const danfes = () => todos(clientes).filter(f => /NF-e 513/.test(f)).map(f => path.basename(f));
    grava(path.join(origem, rel), d1);
    let r = await A.executar(Object.assign({}, base, { arquivos: [rel, rel.replace('2026-11\\', '2026-11/')] }));
    igual('o mesmo arquivo duas vezes no lote: um item só, arquivado, sem erro', r.itens.map(i => [i.acao, i.motivo, i.erro || null]), [['ARQUIVAR', null, null]]);
    igual('... e a nota está no cliente, não na quarentena', [danfes().length, todos(path.join(ctl, 'QUARENTENA')).length], [1, 0]);
    grava(path.join(origem, rel), d2);
    r = await A.executar(Object.assign({}, base, { arquivos: [rel] }));
    igual('a mesma nota baixada de novo: já arquivada, sem "(1)"', [r.itens[0].acao, danfes().length, fs.existsSync(path.join(origem, rel))], ['JA_ARQUIVADO', 1, false]);
    grava(path.join(origem, rel), outra);
    r = await A.executar(Object.assign({}, base, { arquivos: [rel] }));
    igual('com outro conteúdo: numerada, como sempre', [r.itens[0].acao, danfes().length], ['ARQUIVAR', 2]);

    // ---- as gravações do robô ----
    grava(path.join(origem, 'Gravações do robô', 'ensino-1', 'ensino-1.txt'), 'passo 1');
    grava(path.join(origem, 'solto.txt'), 'x');
    igual('as gravações do robô não entram na varredura', A.varrer(origem, {}), ['solto.txt']);
    igual('só a pasta de primeiro nível com esse nome', ['Gravações do robô\\a\\b.txt', 'GRAVACOES DO ROBO', 'Cliente\\Gravações do robô\\x.txt'].map(A.ehGravacaoDoRobo), [true, true, false]);

    // ---- o robô do FGTS ----
    const baixado = n => grava(path.join(tmp, 'baixados', n), guia);
    const p = { competencia: '2026-10', codigo: 265, empresa: 'ALTA FLORESTA' }, num = '0126110971678661-6';
    const f1 = C.arquivarGuia(baixado(num + '.pdf'), p, num);
    igual('a guia vai para a pasta do mês com o número', path.relative(clientes, f1), '265 - ALTA FLORESTA\\DEPARTAMENTO PESSOAL\\10\\FGTS\\FGTS 10-2026 ' + num + '.pdf');
    fs.renameSync(f1, path.join(path.dirname(f1), 'FGTS 10-2026.pdf'));
    const f2 = C.arquivarGuia(baixado(num + '.pdf'), p, num);
    igual('a mesma guia já lá com outro nome: fica uma só', [path.basename(f2), fs.readdirSync(path.dirname(f1)).length, fs.existsSync(path.join(tmp, 'baixados', num + '.pdf'))], ['FGTS 10-2026.pdf', 1, false]);
    const original = grava(path.join(origem, num + '.pdf'), guia), alheio = grava(path.join(origem, 'outro.pdf'), guia);
    X.originais.set(num + '.pdf', original);
    igual('o original do download sai da Claudio Secretario; o PDF que não é daquele download fica', [tirarOriginal(num + '.pdf', f2), fs.existsSync(original), tirarOriginal('outro.pdf', f2), fs.existsSync(alheio)], [true, false, false, true]);
    grava(original, 'mudou'); X.originais.set(num + '.pdf', original);
    igual('se os bytes mudaram, não mexe', [tirarOriginal(num + '.pdf', f2), fs.existsSync(original)], [false, true]);

    // ---- a limpeza do que já ficou: o plano e o executor de verdade ----
    const drive2 = path.join(tmp, 'drive2'), cli = path.join(drive2, '2026', '62 - CARLOS'), dp = path.join(cli, 'DEPARTAMENTO PESSOAL', '10', 'FGTS'), nf = path.join(cli, 'FISCAL', 'PESSOA FISICA', '01. DOCUMENTOS FISCAIS', '01', 'RECEBIDOS', 'NF-e');
    grava(path.join(dp, 'FGTS 10-2026.pdf'), guia); grava(path.join(dp, 'FGTS 10-2026 ' + num + '.pdf'), guia); grava(path.join(dp, 'FGTS 10-2026 (1).pdf'), rescisao);
    grava(path.join(nf, 'NF-e 1.pdf'), d1); grava(path.join(nf, 'NF-e 1 (1).pdf'), d2); grava(path.join(nf, 'NF-e 1 (2).pdf'), outra); grava(path.join(nf, 'NF-e 1 (3).pdf'), outra);
    grava(path.join(nf, 'NF-e 2.pdf'), d1);
    const plano = await P.planejar([{ ano: 2026, raiz: path.join(drive2, '2026') }]);
    igual('o plano: a guia sem número, a DANFE gerada de novo e a cópia da outra', plano.plano.map(x => [path.basename(x.de), path.basename(x.igualA), x.peloConteudo]),
      [['FGTS 10-2026.pdf', 'FGTS 10-2026 ' + num + '.pdf', false], ['NF-e 1 (1).pdf', 'NF-e 1.pdf', true], ['NF-e 1 (3).pdf', 'NF-e 1 (2).pdf', false]]);
    // um passo falso no plano: o executor confere de novo e não mexe
    plano.plano.push(Object.assign({}, plano.plano[1], { de: path.join(nf, 'NF-e 1 (2).pdf') }));
    let chamado = null;
    const executor = async arq => {
      chamado = arq;
      const linhas = fs.readFileSync(arq, 'utf8');
      const out = execFileSync(process.execPath, [path.join(__dirname, 'arquivador-correcao.js'), '--plano', arq, '--etapas', 'duplicados', '--producao', '--confirmo'], { env: Object.assign({}, process.env, { ARQ_CORRECAO_DRIVE: drive2, ARQUIVO_RAIZ: tmp }), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      return { ok: true, saida: JSON.parse(out.slice(out.lastIndexOf('\n{') + 1)), linhas };
    };
    let hora = 12, ocupado = false;
    const limpeza = P.criarLimpezaDaMadrugada({ controle: ctl, drive: drive2, agora: () => new Date(2026, 11, 23, hora, 0, 0), ocupado: () => ocupado, ocupar: () => { ocupado = true; }, desocupar: () => { ocupado = false; }, planejar: async () => plano, rodarExecutor: executor });
    igual('de dia não roda', [await limpeza.tique(), chamado], ['fora da hora', null]);
    hora = 2; ocupado = true;
    igual('com o arquivador ocupado, espera', await limpeza.tique(), 'o arquivador está ocupado');
    ocupado = false;
    igual('de madrugada limpa, uma vez só, e solta o arquivador', [await limpeza.tique(), await limpeza.tique(), ocupado], ['feito', 'nada a fazer', false]);
    igual('ficou um de cada', [fs.readdirSync(dp).sort(), fs.readdirSync(nf).sort()], [['FGTS 10-2026 (1).pdf', 'FGTS 10-2026 ' + num + '.pdf'].sort(), ['NF-e 1 (2).pdf', 'NF-e 1.pdf', 'NF-e 2.pdf']]);
    igual('os três foram para a quarentena, nada apagado', todos(path.join(drive2, '_QUARENTENA ARQUIVADOR')).length, 3);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(falhas ? falhas + ' de ' + total + ' falharam' : 'ok: ' + total + ' testes');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
