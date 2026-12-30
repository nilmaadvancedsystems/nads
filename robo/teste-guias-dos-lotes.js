// Testes das guias dos lotes na Área do Cliente (plano do Acessórias, 17/11/2026, ficha todas-as-guias; frase do dono:
// "Todas as guias (robô)"). Rode antes de publicar:  node teste-guias-dos-lotes.js
// Não acessa o banco nem o Drive: um banco de mentira em memória. As dependências de fora (pdf-parse, firebase-admin…)
// que faltarem nesta máquina viram um módulo vazio só aqui, porque estas funções não as usam.
const Module = require('module');
const fs = require('fs');
const path = require('path');
const carregar = Module._load;
Module._load = function (pedido, pai, ...resto) {
  try { return carregar.call(this, pedido, pai, ...resto); } catch (e) {
    if (e && e.code === 'MODULE_NOT_FOUND' && !pedido.startsWith('.')) return new Proxy({}, { get: () => () => ({}) });
    throw e;
  }
};
const N = require('./envios-do-nads');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}

// um banco de mentira: areasClientePorEmpresa/{codigo} e areasCliente/{token}/guias/{id}/pdf/{n}
function bancoDeMentira(links) {
  const docs = new Map(); // caminho -> dados
  const colecao = (base) => ({
    doc: id => {
      const caminho = base + '/' + id;
      return {
        caminho,
        get: async () => ({ exists: docs.has(caminho), data: () => docs.get(caminho) }),
        set: async d => { docs.set(caminho, d); },
        collection: nome => colecao(caminho + '/' + nome),
      };
    },
    get: async () => ({ docs: [...docs.keys()].filter(k => k.startsWith(base + '/') && !k.slice(base.length + 1).includes('/')).map(k => ({ id: k.split('/').pop(), ref: { delete: async () => docs.delete(k) } })) }),
  });
  for (const [codigo, tokens] of Object.entries(links)) docs.set('areasClientePorEmpresa/' + codigo, { tokens });
  return { collection: nome => colecao(nome), docs };
}

const nada = () => {};
const pdf = Buffer.from('%PDF-1.4 guia');

(async () => {
  // ---------- 1. o id e a guia do item do lote ----------
  igual('o id do DAS é o mesmo do envio pelo nads', N.idDaGuiaDoCliente({ tipo: 'DAS', competencia: '2026-10', codigo: '58' }), 'das-2026-10-58');
  igual('o id da DARF leva o tributo', N.idDaGuiaDoCliente({ tipo: 'DARF', tributo: 'INSS', competencia: '2026-10', codigo: '58' }), 'darf-inss-2026-10-58');
  igual('o tributo com barra vira hífen', N.idDaGuiaDoCliente({ tipo: 'DARF', tributo: 'PIS/COFINS', competencia: '2026-10', codigo: 58 }), 'darf-pis-cofins-2026-10-58');
  const vai = (extra) => Object.assign({ tipo: 'DARF', tributo: 'irrf', valor: 120.5, competencia: '2026-10', codigo: 58, nome: '10-2026 - DARF IRRF.pdf' }, extra || {});
  igual('a DARF do lote', N.guiaDoLote(vai(), { vencimento: '19/11/2026' }),
    { tipo: 'DARF', tributo: 'IRRF', vencimento: '19/11/2026', valor: 120.5, competencia: '2026-10', codigo: '58' });
  igual('o DAS não leva tributo', N.guiaDoLote(vai({ tipo: 'DAS', tributo: 'x' }), { vencimento: '23/11/2026' }).tributo, undefined);
  igual('o valor em texto também serve', N.guiaDoLote(vai({ valor: 'R$ 1.234,56' }), { vencimento: '19/11/2026' }).valor, 1234.56);
  igual('sem vencimento lido: não vai', N.guiaDoLote(vai(), {}), null);
  igual('vencimento torto: não vai', N.guiaDoLote(vai(), { vencimento: '31/02/2026' }), null);
  igual('sem valor: não vai', N.guiaDoLote(vai({ valor: null }), { vencimento: '19/11/2026' }), null);
  igual('o FGTS não é guia do lote para a Área', N.guiaDoLote(vai({ tipo: 'FGTS' }), { vencimento: '19/11/2026' }), null);
  igual('holerite não é guia', N.guiaDoLote(vai({ tipo: 'HOLERITE' }), { vencimento: '19/11/2026' }), null);

  // ---------- 2. a gravação no espelho ----------
  const db = bancoDeMentira({ 58: ['tokenA', 'tokenB'] });
  const itens = [
    { vai: vai(), leitura: { vencimento: '19/11/2026' } },
    { vai: vai({ tributo: 'INSS', valor: 900 }), leitura: { vencimento: '19/11/2026' } },
    { vai: vai({ tipo: 'FGTS', nome: 'FGTS.pdf' }), leitura: { vencimento: '20/11/2026' } },
    { vai: vai({ tipo: 'DAS', nome: 'DAS.pdf' }), leitura: {} },
  ];
  const r = await N.guiasDoLoteNaArea(db, itens, itens.map(() => pdf), nada);
  igual('grava as duas DARFs, uma ao lado da outra', r.gravadas, 2);
  igual('o DAS sem vencimento fica anotado', r.semArea, ['DAS.pdf: sem vencimento ou valor lido']);
  igual('a guia nos dois links da empresa', ['tokenA', 'tokenB'].map(t => db.docs.has('areasCliente/' + t + '/guias/darf-irrf-2026-10-58')), [true, true]);
  igual('o documento da guia (lista branca, com o tributo)', db.docs.get('areasCliente/tokenA/guias/darf-inss-2026-10-58'),
    { id: 'darf-inss-2026-10-58', tipo: 'DARF', competencia: '2026-10', vencimento: '19/11/2026', valor: 900, tributo: 'INSS', situacao: db.docs.get('areasCliente/tokenA/guias/darf-inss-2026-10-58').situacao, temPdf: true });
  igual('o PDF em pedaços', db.docs.get('areasCliente/tokenA/guias/darf-inss-2026-10-58/pdf/0').total, 1);
  igual('o FGTS do lote não vai (já vem do pedidosFgts)', [...db.docs.keys()].some(k => k.includes('/guias/fgts')), false);

  // o lote do DP: só a DARF
  const db2 = bancoDeMentira({ 58: ['tokenC'] });
  const r2 = await N.guiasDoLoteNaArea(db2, [{ vai: vai({ tipo: 'DAS', nome: 'DAS.pdf' }), leitura: { vencimento: '23/11/2026' } }, ...itens.slice(0, 1)], [pdf, pdf], nada, ['DARF']);
  igual('o lote do DP só grava a DARF', [r2.gravadas, [...db2.docs.keys()].filter(k => /\/guias\/[^/]+$/.test(k))], [1, ['areasCliente/tokenC/guias/darf-irrf-2026-10-58']]);

  // sem link: nada grava e nada quebra
  const r3 = await N.guiasDoLoteNaArea(bancoDeMentira({}), itens.slice(0, 1), [pdf], nada);
  igual('empresa sem Área do Cliente: nada', r3, { gravadas: 0, semArea: [] });

  // erro no banco não derruba
  const quebrado = { collection: () => { throw new Error('banco fora'); } };
  const r4 = await N.guiasDoLoteNaArea(quebrado, itens.slice(0, 1), [pdf], nada);
  igual('erro no banco vira anotação, não exceção', r4.semArea, ['10-2026 - DARF IRRF.pdf: banco fora']);

  // ---------- 2b. o vencimento como o leitor devolve ("20-01-2027") e duas guias do mesmo mês ----------
  const R = require('./arquivador-regras');
  const F = require('./lote-fiscal');
  const texto = 'Documento de Arrecadação do Simples Nacional\nPeríodo de Apuração\n12/2026\nPagar este documento até\n20/01/2027\nValor Total do Documento\n1.234,56';
  const lidoFiscal = F.camposDaGuiaFiscal('DAS', R.norm(texto));
  const doDas = { tipo: 'DAS', vencimento: '20/01/2027', valor: 1234.56, competencia: '2026-12', codigo: '58' };
  igual('a saída real do leitor do Fiscal entra na Área', N.guiaDoLote({ tipo: 'DAS', valor: 1234.56, competencia: '2026-12', codigo: 58 }, lidoFiscal), doDas);
  igual('a saída real do leitor do DP também', N.guiaDoLote({ tipo: 'DAS', valor: 1234.56, competencia: '2026-12', codigo: 58 }, R.camposDaGuia(R.norm(texto))), doDas);
  igual('data impossível com hífen continua fora', N.guiaDoLote(vai(), { vencimento: '31-02-2027' }), null);
  const leitura = F.leituraDaGuia({ tipo: 'DAS', cliente: 58, acao: 'ARQUIVAR' }, F.camposDaGuiaFiscal('DAS', R.norm('DAS de Parcelamento\n' + texto)), { texto: ['x'] }, 'sn');
  igual('a parcela do Simples não toma o lugar do DAS do mês', N.idDaGuiaDoCliente(N.guiaDoLote({ tipo: 'DAS', valor: 300, competencia: '2026-12', codigo: 58 }, leitura)), 'das-parcelamento-2026-12-58');

  const guiasDe = banco => [...banco.docs.entries()].filter(([k]) => /\/guias\/[^/]+$/.test(k)).map(([k, d]) => [k.split('/').pop(), d.id, d.valor]).sort();
  const das = (valor, vencimento) => ({ vai: { tipo: 'DAS', valor, competencia: '2026-12', codigo: 58, nome: 'DAS ' + valor + '.pdf' }, leitura: { vencimento } });
  const mandar = (banco, ...x) => N.guiasDoLoteNaArea(banco, x, x.map(() => pdf), nada);
  const db5 = bancoDeMentira({ 58: ['tokenD'] });
  igual('dois DAS do mesmo mês no lote: os dois gravados', await mandar(db5, das(100, '10-01-2027'), das(200, '10-01-2027')), { gravadas: 2, semArea: [] });
  const lado = [['das-2-2026-12-58', 'das-2-2026-12-58', 200], ['das-2026-12-58', 'das-2026-12-58', 100]];
  igual('dois DAS do mesmo mês ficam lado a lado', guiasDe(db5), lado);
  igual('os mesmos de novo, em outra ordem: nada dobra e nada troca', [await mandar(db5, das(200, '10-01-2027'), das(100, '10-01-2027')), guiasDe(db5)], [{ gravadas: 2, semArea: [] }, lado]);
  const db6 = bancoDeMentira({ 58: ['tokenE'] });
  await mandar(db6, das(100, '10-01-2027'));
  igual('a refeita, em outro lote, substitui a velha e avisa', [await mandar(db6, das(110.5, '15-01-2027')), guiasDe(db6)],
    [{ gravadas: 1, semArea: [], avisos: ['DAS 110.5.pdf: substituiu a guia de R$ 100,00 (vence 10/01/2027) do mesmo mês'] }, [['das-2026-12-58', 'das-2026-12-58', 110.5]]]);
  igual('a que já estava e uma nova no mesmo lote: a que estava fica', [(await mandar(db6, das(50, '20-01-2027'), das(110.5, '15-01-2027'))).avisos, guiasDe(db6).map(x => x[2])], [undefined, [50, 110.5]]);
  igual('com duas no lugar, só sai a de mesmo vencimento', [(await mandar(db6, das(55, '20-01-2027'))).avisos.length, guiasDe(db6).map(x => x[2])], [1, [55, 110.5]]);
  igual('com duas no lugar e outro vencimento, nenhuma some', [(await mandar(db6, das(70, '30-01-2027'))).avisos.length, guiasDe(db6).map(x => x[2]).sort((a, b) => a - b)], [1, [55, 70, 110.5]]);
  // duas no lugar e duas novas (30/12/2026): a refeita toma o lugar da de mesmo vencimento e a que não foi refeita fica
  for (const ordem of [[0, 1], [1, 0]]) {
    const db8 = bancoDeMentira({ 58: ['tokenG'] });
    await mandar(db8, das(300, '08-01-2027'), das(400, '22-01-2027'));
    const novas = [das(60, '29-01-2027'), das(310, '08-01-2027')];
    await mandar(db8, ...ordem.map(i => novas[i]));
    igual('duas no lugar e duas novas: a de 400 continua', guiasDe(db8).map(x => x[2]).sort((a, b) => a - b), [60, 310, 400]);
  }
  const ex = (id, valor, vencimento) => ({ id, valor, vencimento });
  const nova = (valor, vencimento) => ({ tipo: 'DAS', competencia: '2026-12', codigo: '58', valor, vencimento });
  const ids = (novas, existentes) => N.idsDasGuiasDoMes(novas, existentes).map(x => x.id);
  igual('duas no lugar com o mesmo vencimento: na dúvida, ao lado', ids([nova(3, '10/01/2027')], [ex('das-2026-12-58', 1, '10/01/2027'), ex('das-2-2026-12-58', 2, '10/01/2027')]), ['das-3-2026-12-58']);
  igual('uma no lugar e duas novas de outro vencimento: as duas ao lado', ids([nova(3, '15/01/2027'), nova(4, '20/01/2027')], [ex('das-2026-12-58', 1, '10/01/2027')]), ['das-2-2026-12-58', 'das-3-2026-12-58']);
  igual('a repetida no próprio lote não dobra', ids([nova(3, '15/01/2027'), nova(3, '15/01/2027')], [ex('das-2026-12-58', 1, '10/01/2027')]), ['das-2026-12-58', 'das-2026-12-58']);
  // o DAE e o DAM (30/12/2026, decisão do dono): em envios separados ficam os dois, com o aviso de que um pode ser a refeita
  for (const tipo of ['DAE', 'DAM']) {
    const T = tipo.toLowerCase();
    const g = (valor, vencimento) => ({ vai: { tipo, valor, competencia: '2026-12', codigo: 58, nome: tipo + ' ' + valor + '.pdf' }, leitura: { vencimento } });
    const bd = bancoDeMentira({ 58: ['tokenH'] });
    await mandar(bd, g(100, '10-01-2027'));
    igual(tipo + ' em outro envio: fica ao lado, com aviso claro', await mandar(bd, g(200, '10-01-2027')), { gravadas: 1, semArea: [],
      avisos: [tipo + ' 200.pdf: ficou ao lado da de R$ 100,00 (vence 10/01/2027) do mesmo mês, e o cliente vê todas. Se esta é a refeita, a antiga precisa sair da Área: avise o cliente para não pagar as duas'] });
    const os2 = [[T + '-2-2026-12-58', T + '-2-2026-12-58', 200], [T + '-2026-12-58', T + '-2026-12-58', 100]];
    igual(tipo + ': os dois na Área', guiasDe(bd), os2);
    igual(tipo + ': o mesmo de novo não dobra nem avisa', [await mandar(bd, g(200, '10-01-2027')), await mandar(bd, g(100, '10-01-2027')), guiasDe(bd)], [{ gravadas: 1, semArea: [] }, { gravadas: 1, semArea: [] }, os2]);
    igual(tipo + ': com dois no lugar, o aviso diz os dois', / ao lado das de R\$ 100,00 .* e R\$ 200,00 /.test((await mandar(bd, g(300, '20-01-2027'))).avisos[0]), true);
    // a antiga tirada deixa um buraco na numeração: a que ficou não aparece duas vezes
    bd.docs.delete('areasCliente/tokenH/guias/' + T + '-2026-12-58');
    await mandar(bd, g(200, '10-01-2027'));
    igual(tipo + ': tirada a antiga, a outra não dobra', guiasDe(bd).map(x => x[2]), [200, 300]);
    // duas gravações ao mesmo tempo: nenhuma apaga a outra
    const junto = bancoDeMentira({ 58: ['tokenI'] });
    const avisos = [];
    const direto = valor => N.gravarGuiaNaArea(junto, { tipo, valor, competencia: '2026-12', codigo: '58', vencimento: '10/01/2027' }, pdf, nada, avisos);
    await Promise.all([direto(10), direto(20)]);
    igual(tipo + ': duas ao mesmo tempo, as duas ficam e quem mandou recebe o aviso', [guiasDe(junto).map(x => x[2]).sort(), avisos.length, N.respostaDoImposto({ tipo, vencimento: '10/01/2027', valor: 20 }, 1, avisos).avisoDaGuia === avisos[0]], [[10, 20], 1, true]);
  }
  // o DAE mandado pela etapa "Subir a guia" (a tela leu): quem mandou também recebe o aviso
  {
    const daTela = bancoDeMentira({ 58: ['tokenJ'] });
    const avisos = [];
    for (const valor of ['100,00', '200,00']) await N.guiaNaAreaDoCliente(daTela, { guia: 'DAE', vencimento: '10/01/2027', valor, codigo: 58, competencia: '2026-12' }, pdf, nada, avisos);
    igual('o DAE da etapa: os dois na Área, com o aviso', [guiasDe(daTela).map(x => x[2]), avisos.length], [[200, 100], 1]);
  }
  // a parcela que já estava com o id do DAS do mês não aparece duas vezes
  const db7 = bancoDeMentira({ 58: ['tokenF'] });
  const parcela = { tipo: 'DAS', vencimento: '29/01/2027', valor: 300, competencia: '2026-12', codigo: '58' };
  await N.gravarGuiaNaArea(db7, parcela, pdf, nada);
  await N.gravarGuiaNaArea(db7, Object.assign({ parcelamento: true }, parcela), pdf, nada);
  igual('a parcela de antes fica onde está', guiasDe(db7), [['das-2026-12-58', 'das-2026-12-58', 300]]);

  // ---------- 3. os lotes chamam antes de apagar os pedaços ----------
  const fiscal = fs.readFileSync(path.join(__dirname, 'lote-fiscal.js'), 'utf8');
  const dpTexto = fs.readFileSync(path.join(__dirname, 'lote-dp.js'), 'utf8');
  const antesDeApagar = (texto, chamada) => {
    const blocos = texto.split('apagarPartes(i.ref)');
    return blocos.slice(0, -1).every(b => b.lastIndexOf(chamada) > b.lastIndexOf('enviados++'));
  };
  igual('o lote do Fiscal grava a guia antes de apagar os pedaços, nas duas saídas', [fiscal.split('apagarPartes(i.ref)').length - 1, antesDeApagar(fiscal, 'naAreaDoCliente(itens')], [2, true]);
  igual('o lote do DP grava a DARF antes de apagar os pedaços', antesDeApagar(dpTexto, "guiasDoLoteNaArea(db, itens, anexos.map(a => a.buffer), log, ['DARF'])"), true);

  console.log(falhas ? falhas + ' de ' + total + ' testes FALHARAM' : total + ' testes, todos passaram');
  process.exitCode = falhas ? 1 : 0;
})();
