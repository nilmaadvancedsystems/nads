// Testes do portal do SIEG quando um tipo de nota falha (01/12/2026, a 450 de 11/2026: "as notas de serviço do SIEG não
// vieram"). Um tipo com erro derrubava o portal inteiro e o mês ia todo pela API, que não entrega a NFS-e recebida. Agora o
// que o portal trouxe fica e só o tipo que falhou vai pela API. Rode:  node teste-sieg-portal-parcial.js   (sem rede e sem banco)
'use strict';
const sp = require('./sieg-portal');
const S = require('./sieg');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(obtido), '\n  esperado:', JSON.stringify(esperado)); }
}

const CLIENTE = '43090616000103';
const chave = (modelo, n) => '31' + '2611' + '11111111000111' + modelo.padStart(2, '0') + '001' + String(n).padStart(9, '0') + '1' + '12345678' + '0';
const nfe = (modelo, n) => '<NFe><infNFe Id="NFe' + chave(modelo, n) + '"><ide><mod>' + modelo + '</mod><serie>1</serie><nNF>' + n + '</nNF><dhEmi>2026-11-05T10:00:00-03:00</dhEmi></ide>'
  + '<emit><CNPJ>11111111000111</CNPJ><xNome>FORNECEDOR</xNome></emit><dest><CNPJ>' + CLIENTE + '</CNPJ><xNome>ACO FORTE</xNome></dest><total><ICMSTot><vNF>10.00</vNF></ICMSTot></total></infNFe></NFe>';
const nfse = (n, prestador) => '<NFSe><infNFSe Id="NFS' + n + '"><nNFSe>' + n + '</nNFSe><dhProc>2026-11-17T10:00:00-03:00</dhProc><emit><CNPJ>' + prestador + '</CNPJ><xNome>PRESTADOR</xNome></emit>'
  + '<DPS><infDPS><toma><CNPJ>' + CLIENTE + '</CNPJ><xNome>ACO FORTE</xNome></toma><serv><cServ><xDescServ>Servicos contabeis</xDescServ></cServ></serv><valores><vServPrest><vServ>950.00</vServ></vServPrest></valores></infDPS></DPS></infNFSe></NFSe>';
const ZIPS = { 10: [nfe('55', 1), nfe('55', 2)], 60: [nfse(45, '27872981000113'), nfse(2373, '47774631000121')], 30: [nfe('65', 7)] };
const lerZip = z => ZIPS[z] || [];

/** O portal de mentira: falha(tipo, vez) devolve o erro da chamada (ou nada); o resto responde o .zip do tipo ou 204 (null). */
function portal(falha) {
  const vezes = {};
  const renovou = [];
  return {
    renovou, vezes,
    opcoes: {
      esperas: [0, 0, 0],
      cookies: async (renovar) => { if (renovar) renovou.push(true); return renovar ? 'nova' : 'velha'; },
      zipDoPeriodo: async (cookie, doc, tipo) => {
        vezes[tipo] = (vezes[tipo] || 0) + 1;
        const err = falha && falha(tipo, vezes[tipo], cookie);
        if (err) throw err;
        return ZIPS[tipo] ? tipo : null;
      },
    },
  };
}
const notas = r => ({ emitidas: r.resumo.emitidas.map(n => n.tipo + ' ' + n.numero), recebidas: r.resumo.recebidas.map(n => n.tipo + ' ' + n.numero) });

(async () => {
  // 1) o NFC-e falha sempre (500): o NF-e e as duas NFS-e recebidas ficam, e o NFC-e sai como "não deu"
  let p = portal(tipo => (tipo === 30 ? new Error('o portal do SIEG respondeu 500') : null));
  let r = await sp.xmlsPeloPortal(CLIENTE, '2026-11', null, lerZip, null, null, null, p.opcoes);
  igual('um tipo falhou: o resto do portal fica', notas(r), { emitidas: [], recebidas: ['NF-e 1', 'NF-e 2', 'NFS-e 45', 'NFS-e 2373'] });
  igual('um tipo falhou: ele sai em tiposQueFalharam', r.tiposQueFalharam, ['NFC-e']);
  igual('um tipo falhou: o motivo vai junto', r.falhasDoPortal, ['NFC-e: o portal do SIEG respondeu 500']);
  igual('o 500 tenta de novo (4 vezes no total) antes de desistir', p.vezes[30], 4);
  igual('a contagem tem as NFS-e recebidas', r.contagem.recebidas.NFSe, 2);

  // 2) a API traz o que faltou e tudo vira um resumo só
  const junto = S.juntarComApi(CLIENTE, r, { arquivos: [{ nome: 'x', xml: nfe('65', 7) }] });
  igual('portal + API: as notas de todos os tipos', notas(junto), { emitidas: [], recebidas: ['NF-e 1', 'NF-e 2', 'NFS-e 45', 'NFS-e 2373', 'NFC-e 7'] });
  igual('portal + API: nada mais faltando', junto.tiposQueFalharam, []);
  igual('portal + API: quais vieram pela API', junto.pelaApi, ['NFC-e']);
  igual('portal + API: a contagem refeita', [junto.contagem.recebidas.NFe, junto.contagem.recebidas.NFCe, junto.contagem.recebidas.NFSe], [2, 1, 2]);
  igual('portal + API: os arquivos', junto.arquivos.length, 5);

  // 3) o 500 uma vez só e depois o .zip: nada falta
  p = portal((tipo, vez) => (tipo === 30 && vez === 1 ? new Error('o portal do SIEG respondeu 503') : null));
  r = await sp.xmlsPeloPortal(CLIENTE, '2026-11', null, lerZip, null, null, null, p.opcoes);
  igual('o 503 de um instante: tentou de novo e veio', [r.tiposQueFalharam, notas(r).recebidas.includes('NFC-e 7')], [[], true]);

  // 4) a resposta sem o .zip também tenta de novo
  p = portal((tipo, vez) => (tipo === 60 && vez < 3 ? new Error(sp.SEM_NADA + ' (text/html, 10 bytes)') : null));
  r = await sp.xmlsPeloPortal(CLIENTE, '2026-11', null, lerZip, null, null, null, p.opcoes);
  igual('sem o .zip duas vezes, na terceira veio a NFS-e', [r.tiposQueFalharam, notas(r).recebidas.filter(n => n.startsWith('NFS-e')).length], [[], 2]);

  // 5) a sessão venceu: pega outra e segue
  p = portal((tipo, vez, cookie) => (cookie === 'velha' ? new Error(sp.SEM_LOGIN) : null));
  r = await sp.xmlsPeloPortal(CLIENTE, '2026-11', null, lerZip, null, null, null, p.opcoes);
  igual('sessão vencida: renovou e trouxe tudo', [r.tiposQueFalharam, r.arquivos.length, p.renovou.length > 0], [[], 5, true]);

  // 6) nenhum tipo deu (o 404 do cliente fora do portal): o erro sobe, como antes, e o sieg.js vai pela API
  p = portal(() => new Error('o portal do SIEG respondeu 404'));
  let erro = '';
  try { await sp.xmlsPeloPortal(CLIENTE, '2026-11', null, lerZip, null, null, null, p.opcoes); } catch (e) { erro = e.message; }
  igual('nenhum tipo deu: o erro sobe', erro, 'o portal do SIEG respondeu 404');
  igual('o 404 não tenta de novo', p.vezes[10], 1);

  // 7) só os tipos pedidos (as saídas: NF-e e NFC-e) precisam vir todos: o que falhou vira erro (tudoDoPortal)
  p = portal(tipo => (tipo === 30 ? new Error('o portal do SIEG respondeu 500') : null));
  r = await sp.xmlsPeloPortal(CLIENTE, '2026-11', null, lerZip, ['NF-e', 'NFC-e'], null, null, p.opcoes);
  erro = '';
  try { S.tudoDoPortal(r); } catch (e) { erro = e.message; }
  igual('as saídas sem o NFC-e: erro, como antes', erro, 'o portal não deu NFC-e: o portal do SIEG respondeu 500');
  igual('tudo veio: passa', S.tudoDoPortal({ tiposQueFalharam: [], arquivos: [] }).arquivos, []);

  // 8) o log de tempos (16/12/2026: o 292 ficou 12 min com a barra parada e o log não dizia nada)
  const linhasDoLog = [];
  const logOriginal = console.log;
  console.log = (...a) => { linhasDoLog.push(a.join(' ')); };
  try {
    const lento = { cookies: async () => 'c', esperas: [0], lentoS: 0.05, marcosS: [1], totalS: 0,
      zipDoPeriodo: async (c, d, tipo, comp, sinal, tempos) => {
        if (tipo === 10) { await new Promise(r => setTimeout(r, 1300)); tempos.montou = 1.1; tempos.baixou = 0.2; tempos.bytes = 2048; return 10; }
        if (tipo === 30) throw new Error('o portal do SIEG respondeu 500');
        return null;
      } };
    await sp.xmlsPeloPortal(CLIENTE, '2026-11', null, lerZip, null, null, null, lento);
  } finally { console.log = logOriginal; }
  const todas = linhasDoLog.join('\n');
  igual('log: tem a marca [sieg] (o espelho do painel reconhece)', linhasDoLog.every(l => l.includes('[sieg] SIEG portal:')), true);
  igual('log: o aviso de "ainda baixando" do NF-e aparece uma vez', linhasDoLog.filter(l => l.includes('NF-e 2026-11 ainda baixando')).length, 1);
  igual('log: o resumo traz o tempo do NF-e (montou, baixou, KB, XMLs) e a falha do NFC-e', [/NF-e: 1,\d s \(o portal montou o \.zip em 1,1 s, baixar levou 0,2 s, 2 KB\) - 2 XMLs/.test(todas), /NFC-e: .* - FALHOU: o portal do SIEG respondeu 500/.test(todas), todas.includes('2026-11 em ')], [true, true, true]);
  igual('log: o tipo rápido e sem erro (NFS-e, 204) fica de fora', todas.includes('NFS-e:'), false);
  // o texto da barra ganha o tempo quando o pedido demora (>= 1 min): aqui, com o relógio adiantado
  const textos = [];
  const agoraReal = Date.now;
  let adiantado = 0;
  Date.now = () => agoraReal() + adiantado;
  try {
    const devagar = { cookies: async () => 'c', esperas: [0], zipDoPeriodo: async () => { adiantado = 95000; await new Promise(r => setTimeout(r, 1100)); return null; } };
    await sp.xmlsPeloPortal(CLIENTE, '2026-11', (t) => textos.push(t), lerZip, ['NF-e'], null, null, devagar);
  } finally { Date.now = agoraReal; }
  igual('barra: com o pedido demorando, o texto traz "está demorando: há 1 min 30 s"', textos.some(t => /Baixando NF-e do portal · o portal do SIEG está demorando: há 1 min 30 s/.test(t)), true);
  igual('barra: o pedido rápido não ganha o texto', (await (async () => { const out = []; await sp.xmlsPeloPortal(CLIENTE, '2026-11', t => out.push(t), lerZip, null, null, null, portal().opcoes); return out; })()).some(t => /demorando/.test(t)), false);
  // a barra não pula quando o portal falha (16/12/2026: o tipo que falhava contava como baixado e a barra ia a 70%)
  const fracoes = [];
  const tudoFalha = { cookies: async () => 'c', esperas: [0], zipDoPeriodo: async () => { throw new Error('o portal do SIEG respondeu 404'); } };
  console.log = () => {};
  try { await sp.xmlsPeloPortal(CLIENTE, '2026-11', (t, f) => fracoes.push(f), lerZip, null, null, null, tudoFalha); } catch (_) { /* esperado: nenhum tipo deu */ } finally { console.log = logOriginal; }
  igual('barra: com todos os tipos falhando, a fração não chega perto do fim', Math.max(...fracoes) < 0.5, true);
  // sem tipo lento, sem falha e rápido: nada no log
  linhasDoLog.length = 0;
  console.log = (...a) => { linhasDoLog.push(a.join(' ')); };
  try { await sp.xmlsPeloPortal(CLIENTE, '2026-11', null, lerZip, null, null, null, portal().opcoes); } finally { console.log = logOriginal; }
  igual('log: o pedido rápido e sem falha não escreve nada (a madrugada baixa centenas de clientes)', linhasDoLog, []);

  console.log(falhas ? falhas + ' FALHA(S) em ' + total + ' verificações' : 'OK - ' + total + ' verificações');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
