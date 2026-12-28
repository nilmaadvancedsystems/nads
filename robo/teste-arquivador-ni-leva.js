// A leva única dos NÃO IDENTIFICADOS (22/12/2026): a data inteira na pasta não é código, o ano futuro no nome do zip não vale, e o
// documento sem tipo com o cliente certo pela pasta vai para CONTÁBIL\OUTROS DOCUMENTOS\ANO. Nomes, códigos e documentos inventados.
//   node teste-arquivador-ni-leva.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const R = require('./arquivador-regras');
const RP = require('./reprocesso-pedido');
let total = 0, falhas = 0;
const igual = (nome, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU:', nome, '\n  obtido:  ', JSON.stringify(a), '\n  esperado:', JSON.stringify(b)); } };
const c = (codigo, razao, documento, enquadramento, ativo) => ({ codigo, razao, cnpj: documento, doc: documento, documento, regime: enquadramento, enquadramento, ativo: ativo !== false });
const linhas = [
  c(10, 'HAVANA EXEMPLO LTDA', '11222333000181', 'Simples Nacional'), c(23, 'MERCADO VINTE E TRES LTDA', '11444777000161', 'Simples Nacional'), c(43, 'QUARENTA MODELO LTDA', '19131243000197', 'Simples Nacional'),
  c(424, 'FULANO TESTE DA ROCHA - FAZENDA', '52998224725', 'Pessoa Física'), c(425, 'FULANO TESTE DA ROCHA - DOMÉSTICA', '52998224725', 'Doméstica'), c(422, 'FULANO TESTE DA ROCHA LTDA', '45997418000153', 'Simples Nacional'),
  c(62, 'BELTRANO MODELO SILVA - FAZ. UM', '11144477735', 'Pessoa Física'), c(226, 'BELTRANO MODELO SILVA - FAZ. DOIS', '11144477735', 'Pessoa Física'),
  c(591, 'AAP EXEMPLO LTDA', '33000167000101', 'Simples Nacional'),
];
const cad = R.montarCadastro(linhas, linhas.map(l => l.codigo + ' - ' + l.razao));
R.comAnosEMapa(cad, new Map([[2025, linhas.map(l => l.codigo + ' - ' + l.razao)]]), require('./arquivador-migracao').carregar({}));
const ctx = { cadastro: cad, hoje: new Date(2026, 11, 22), contas: {}, ultimoRecurso: true };
const ni = (rel, motivo, extra, x) => R.ultimoRecurso(Object.assign({ nome: path.win32.basename(rel), rel, texto: ['texto sem nada conhecido'] }, x || {}), ctx, Object.assign({ acao: 'NAO_IDENTIFICADO', motivo: motivo || 'TIPO_NAO_RECONHECIDO', evidencias: [] }, extra || {}));
const onde = r => r && [r.cliente, r.anoRaiz, r.caminho.join('\\'), r.nomeFinal];
const cod = rel => { const s = R.clienteDaPasta(rel, cad); return s && s.codigo; };

// a data inteira na pasta não é código de cliente; o código de verdade continua
igual('pasta "10-01-2025" não é o cliente 10', cod('PRODUTOR RURAL\\X\\10-01-2025\\a.pdf'), null);
igual('pasta "23.06.2026" não é o cliente 23', cod('PRODUTOR RURAL\\X\\23.06.2026\\a.pdf'), null);
igual('pasta "10 - HAVANA EXEMPLO LTDA" continua o 10', cod('10 - HAVANA EXEMPLO LTDA\\10-01-2025\\a.pdf'), 10);

// o ano que não chegou no nome do zip
const ano = new Date().getFullYear();
igual('ano futuro no nome do zip não vale', R.mesDoNomeDaPasta('MOVIMENTO_X_NOVEMBRO-' + (ano + 2) + '.zip\\a.pdf'), null);
igual('o mês de agora continua valendo', R.mesDoNomeDaPasta('MOVIMENTO_X_NOVEMBRO-2025.zip\\a.pdf'), { mes: 11, ano: 2025 });

// a leva
igual('código e nome conferidos: OUTROS DOCUMENTOS do ano da pasta', onde(ni('20261026-NOVO\\FERNANDO\\10 HAVANA EXEMPLO LTDA\\2025\\Protocolo.pdf')), [10, 2025, 'CONTÁBIL\\OUTROS DOCUMENTOS\\2025', 'Protocolo.pdf']);
igual('nome exato no PRODUTOR RURAL: a fazenda, não a doméstica nem a empresa', onde(ni('20261109-NOVO\\PRODUTOR RURAL\\FULANO TESTE DA ROCHA\\2026\\06\\23.06.2026\\Comprovante_23-06-2026.pdf', 'CLIENTE_AMBIGUO')), [424, 2026, 'CONTÁBIL\\OUTROS DOCUMENTOS\\2026', 'Comprovante_23-06-2026.pdf']);
igual('"NF 43.754" não é o cliente 43', (ni('N\\10 HAVANA EXEMPLO LTDA\\2025\\Boleto NF 43.754.pdf') || {}).cliente, 10);
igual('o código de outro cliente abrindo o nome segura', ni('N\\10 HAVANA EXEMPLO LTDA\\2025\\Empresa 23.pdf'), null);
igual('o nome de outro cliente no arquivo segura', ni('N\\10 HAVANA EXEMPLO LTDA\\2025\\Contrato QUARENTA MODELO.pdf'), null);
// (28/12/2026) as três correções dos que restaram
{
  const L = linhas.concat([c(63, 'CICRANO MODELO SOUZA - FAZ. AZUL', '39053344705', 'Pessoa Física'), c(64, 'CICRANO MODELO SOUZA - FAZ. VERDE', '39053344000100', 'Pessoa Física'), c(65, 'DELTRANO PADRAO ALVES MONTEIRO', '15350946056', 'Pessoa Física'), c(560, 'CAMARA EXEMPLO DE LOJISTAS', '45723174000110', 'Simples Nacional')]);
  L[L.length - 1].fantasia = 'C.D.L.'; L.find(l => l.codigo === 65).ativo = false;   // o caso real é de um produtor inativo: o nome impresso não o acha, só a pasta
  const cad2 = R.montarCadastro(L, L.map(l => l.codigo + ' - ' + l.razao));
  R.comAnosEMapa(cad2, new Map([2024, 2025, 2026].map(a => [a, L.map(l => l.codigo + ' - ' + l.razao)])), require('./arquivador-migracao').carregar({}));
  const ctx2 = { cadastro: cad2, hoje: new Date(2026, 11, 28), contas: new Map(), ultimoRecurso: true };
  const leva = (rel, texto, motivo, tipo) => R.ultimoRecurso({ nome: path.win32.basename(rel), rel, texto: [texto || 'nada'] }, ctx2, { acao: 'NAO_IDENTIFICADO', motivo: motivo || 'TIPO_NAO_RECONHECIDO', tipo, evidencias: [] });
  const tudo = (rel, texto) => R.decidir({ nome: path.win32.basename(rel), rel, texto: [texto], hash: 'h' }, Object.assign({}, ctx2, { ultimoRecurso: false }));
  igual('várias fazendas, papel sem documento: o código com o CPF', (leva('N\\PRODUTOR RURAL\\CICRANO MODELO SOUZA\\2025\\Protocolo.pdf') || {}).cliente, 63);
  igual('a fazenda escrita na pasta vale mais do que o CPF', (leva('N\\PRODUTOR RURAL\\CICRANO MODELO SOUZA\\FAZENDA VERDE\\2025\\Protocolo.pdf') || {}).cliente, 64);
  igual('pasta com o código de um e o nome de outro: o CNPJ do documento, que a pasta cita', (leva('N\\FERNANDO\\10 CDL DE EXEMPLO\\2025\\Nota.pdf', 'tomador 45.723.174/0001-10') || {}).cliente, 560);
  igual('o CNPJ de cliente que a pasta não cita continua segurando', leva('N\\10 HAVANA EXEMPLO LTDA\\2025\\Nota.pdf', 'tomador 45.723.174/0001-10'), null);
  igual('a apuração na trava do banco vai; o extrato não', [!!leva('N\\10 HAVANA EXEMPLO LTDA\\2025\\PIS-COFINS 09.2025.pdf', '', 'BANCO_AUSENTE', 'EXTRATO'), !!leva('N\\10 HAVANA EXEMPLO LTDA\\2025\\EXTRATO 09.2025.pdf', '', 'BANCO_AUSENTE', 'EXTRATO')], [true, false]);
  const taxa = pagador => 'Comprovante de pagamento\nConvênio\nMG DAE ONLINE\nData do pagamento\n26/06/2025\nPagador\nNome/Razão social\n' + pagador + '\nCooperativa\n756-BANCO SICOOB S.A.\n';
  const relTaxa = 'N\\PRODUTOR RURAL\\FULANO TESTE DA ROCHA\\2025\\06\\COMPROVANTE DAE.pdf';
  const a = tudo(relTaxa, taxa('OUTRA PESSOA EXEMPLO')), b = tudo(relTaxa, taxa('FULANO TESTE DA ROCHA'));
  igual('a taxa paga por outra conta vai junto da taxa', [a.acao, a.tipo, a.cliente, a.nomeFinal.endsWith('COMPROVANTE DAE.pdf')], ['ARQUIVAR', 'DAE', 424, true]);
  igual('a taxa paga pelo próprio produtor não passa por aqui', b.tipo === 'DAE', false);
  const sisbb = titular => 'SISBB - Sistema de Informações Banco do Brasil - 01/08/2024 - Autoatendimento BB\nAgência: 1234-7 Conta: 19999-X Cliente: ' + titular + '\nData Movim. Dep. Origem Histórico Documento Valor Saldo\n28/06/2024 Saldo Anterior 20,00 D 20,00 D\n01/07/2024 Ourocap PM 46.301 151,73 D';
  const relBb = 'N\\PRODUTOR RURAL\\DELTRANO PADRAO ALVES MONTEIRO\\2024\\07-2024\\Extratos Bancários\\Banco Brasil - 07-2024.pdf';
  const e1 = tudo(relBb, sisbb('DELTRANO PADRAO ALVES MONTEI')), e2 = tudo(relBb, sisbb('OUTRA PESSOA EXEMPLO'));
  igual('o extrato do SISBB com o titular da pasta: arquiva em BANCÁRIOS e cadastra a conta', [e1.acao, e1.tipo, e1.cliente, !!e1.cadastrarBanco], ['ARQUIVAR', 'EXTRATO', 65, true]);
  igual('o produtor e a empresa de mesmo nome: fica', tudo(relBb.replace('DELTRANO PADRAO ALVES MONTEIRO', 'FULANO TESTE DA ROCHA'), sisbb('FULANO TESTE DA ROCH')).acao, 'NAO_IDENTIFICADO');
  igual('o extrato de outro titular fica', e2.acao, 'NAO_IDENTIFICADO');
}
igual('duas fazendas com o mesmo nome e o papel sem dizer qual: fica', ni('N\\PRODUTOR RURAL\\BELTRANO MODELO SILVA\\2025\\Protocolo.pdf'), null);
igual('o código não confere com o nome da pasta: fica', ni('N\\591 - ZELO EXEMPLO LTDA\\2025\\Folha.pdf'), null);
igual('quem não está no cadastro: fica', ni('N\\PRODUTOR RURAL\\SICRANO SEM CADASTRO\\2025\\Protocolo.pdf'), null);
igual('o CNPJ só de outro cliente no papel: fica', ni('N\\10 HAVANA EXEMPLO LTDA\\2025\\Papel.pdf', null, null, { texto: ['CNPJ 11.444.777/0001-61'] }), null);
igual('extrato fica', ni('N\\10 HAVANA EXEMPLO LTDA\\2025\\Extrato 05.pdf'), null);
igual('dentro da pasta EXTRATOS fica', ni('N\\10 HAVANA EXEMPLO LTDA\\EXTRATOS\\2025\\05.pdf'), null);
igual('banco não cadastrado fica', ni('N\\10 HAVANA EXEMPLO LTDA\\2025\\a.pdf', 'BANCO_NAO_CADASTRADO_NO_CLIENTE'), null);
igual('multa e parcelamento (ficaNi) ficam', ni('N\\10 HAVANA EXEMPLO LTDA\\2025\\Termo.pdf', null, { ficaNi: true }), null);
igual('sem ano nenhum: fica', ni('N\\10 HAVANA EXEMPLO LTDA\\Papel.pdf'), null);
igual('sem ano na pasta: o do arquivo', (ni('N\\10 HAVANA EXEMPLO LTDA\\Papel.pdf', null, null, { dataArquivo: '2025-03-01T00:00:00Z' }) || {}).anoRaiz, 2025);
igual('fora da leva não faz nada', R.ultimoRecurso({ nome: 'a.pdf', rel: 'N\\10 HAVANA EXEMPLO LTDA\\2025\\a.pdf', texto: [''] }, Object.assign({}, ctx, { ultimoRecurso: false }), { acao: 'NAO_IDENTIFICADO', motivo: 'TIPO_NAO_RECONHECIDO' }), null);

// o reprocesso cortado por um reinício volta; o que está andando não
const sb = fs.mkdtempSync(path.join(os.tmpdir(), 'ni-leva-'));
try {
  const ped = path.join(sb, 'reprocessar-ni.pedido'), rod = path.join(sb, 'reprocessar-ni.rodando');
  igual('sem .rodando: nada', RP.interrompido(ped), null);
  fs.writeFileSync(rod, '*\n');
  igual('andando agora: não mexe', [RP.interrompido(ped), fs.existsSync(rod)], [null, true]);
  {
    // 22/12/2026: o servidor reiniciou no meio da releitura; ela retoma sozinha, sem esperar 6 h nem outro reinício
    const vivo = () => true, morto = () => false, min = n => Date.now() + n * 60000, feito = ped.replace(/\.pedido$/, '.interrompido');
    const conteudo = fs.readFileSync(rod, 'utf8'), por = t => { fs.writeFileSync(rod, t); };
    por('PRODUTOR RURAL,CND - \n\npid 4321\nlog ' + rod + '.log\n');
    igual('retomar: o processo vivo (mesmo quieto há 3 h) segura; o pedido novo espera', [RP.liberar(ped, null, min(180), vivo), fs.existsSync(rod), fs.existsSync(ped)], [false, true, false]);
    igual('retomar: o processo morto devolve o filtro na hora', [RP.liberar(ped, null, min(1), morto), fs.readFileSync(ped, 'utf8').trim(), fs.existsSync(rod), fs.existsSync(feito)], [true, 'PRODUTOR RURAL,CND -', false, true]);
    por('PRODUTOR RURAL\npid 4321\n'); fs.writeFileSync(ped, '20261222-NOVO,PRODUTOR RURAL\n');
    igual('retomar: junta com o pedido que já estava lá, sem repetir', [RP.liberar(ped, null, min(1), morto), fs.readFileSync(ped, 'utf8').trim()], [true, '20261222-NOVO,PRODUTOR RURAL']);
    fs.unlinkSync(ped); por('CND - \n');
    const lg = path.join(path.dirname(rod), 'reprocesso-ni-2026-12-22-X.log'); fs.writeFileSync(lg, 'x');
    fs.utimesSync(rod, new Date(Date.now() - 2 * 36e5), new Date(Date.now() - 2 * 36e5));
    igual('retomar: sem o pid (o de antes desta versão): o log de agora diz que está vivo; quieto há 50 min, retoma', [RP.interrompido(ped, null, min(5)), RP.interrompido(ped, null, min(50))], [null, 'CND -']);
    por('\npid 4321\n');
    igual('retomar: o pedido sem filtro volta como todos, mas nunca como "*" (que liga o último recurso)', RP.interrompido(ped, null, min(1), morto), '.');
    fs.unlinkSync(lg); por(conteudo);
  }
  igual('parado há 7 h: o filtro volta e o caminho fica livre', [RP.interrompido(ped, null, Date.now() + 7 * 36e5), fs.existsSync(rod)], ['*', false]);
} finally { fs.rmSync(sb, { recursive: true, force: true }); }
{ // 22/12/2026: a leva geral olha o que uma rodada comum já tinha deixado; depois dela (e na retomada), não olha de novo
  const D = require('./reprocesso-decididos'), st = { size: 10, mtimeMs: 5 }, reg = { versao: 'v', itens: {} };
  const doc = [{ rel: 'a.pdf', acao: 'NAO_IDENTIFICADO', motivo: 'TIPO_NAO_RECONHECIDO' }], ver = u => D.jaDecidido(reg, 'a.pdf', st, undefined, u);
  D.anotar(reg, doc, new Map([['a.pdf', st]]));
  igual('decidido em rodada comum: a comum pula, a geral olha', [ver(false), ver(true)], ['TIPO_NAO_RECONHECIDO', null]);
  D.anotar(reg, doc, new Map([['a.pdf', st]]), undefined, true);
  igual('decidido na geral: as duas pulam', [ver(false), ver(true)], ['TIPO_NAO_RECONHECIDO', 'TIPO_NAO_RECONHECIDO']);
}
// (28/12/2026) o produtor rural que não está no Cadastro: a pasta só deles, com as subpastas de origem
const semCad = (rel, texto, x) => { const r = R.produtorSemCadastro({ nome: path.win32.basename(rel), rel, texto: [texto || 'nada'] }, ctx, Object.assign({ acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', evidencias: [] }, x || {})); return r && r.destinoRelativo + '\\' + r.nomeFinal; };
const PR = 'D-NOVO\\PRODUTOR RURAL\\';
igual('sem cadastro: o nome dele e as mesmas subpastas', semCad(PR + 'SICRANO INVENTADO PEREIRA\\2024\\01-2024\\NFA-1.pdf'), 'SICRANO INVENTADO PEREIRA\\2024\\01-2024\\NFA-1.pdf');
igual('sem cadastro: o que vem depois do " - " não é nome', semCad(PR + 'SICRANO INVENTADO PEREIRA - CLIENTE DO SINDICATO\\a.pdf'), 'SICRANO INVENTADO PEREIRA\\a.pdf');
igual('cliente (ativo ou não) e nome quase igual ao de um cliente: ficam', ['FULANO TESTE DA ROCHA', 'BELTRANO MODELLO SILVA', 'BELTRANO MODELO'].map(n => semCad(PR + n + '\\a.pdf')), [null, null, null]);
igual('fazenda, uma palavra só, arquivo solto e fora de PRODUTOR RURAL: ficam', [PR + 'FAZENDA SOL - ZE\\a.pdf', PR + 'AURORA\\a.pdf', PR + 'a.pdf', 'D-NOVO\\SICRANO INVENTADO PEREIRA\\a.pdf'].map(r => semCad(r)), [null, null, null, null]);
igual('o papel com o documento de um cliente, o que já tem cliente e o que fica por decisão: ficam', [semCad(PR + 'SICRANO INVENTADO PEREIRA\\a.pdf', 'CNPJ 11.222.333/0001-81'), semCad(PR + 'SICRANO INVENTADO PEREIRA\\a.pdf', '', { cliente: 10 }), semCad(PR + 'SICRANO INVENTADO PEREIRA\\a.pdf', '', { ficaNi: true })], [null, null, null]);
{
  // (28/12/2026) o papel rural inteiro, pelas regras de verdade: decidir segura (o produtor não é cliente) e a pasta deles recebe, mesmo citando um cliente
  const dois = (rel, texto) => { const e = { nome: path.win32.basename(rel), rel, texto: [texto] }, d = R.decidir(e, ctx), r = R.produtorSemCadastro(e, ctx, d); return [d.acao, !!d.produtorNaoECliente, r && r.destinoRelativo + '\\' + r.nomeFinal]; };
  const nfa = 'SIARE\nConfirmação de Requerimento de NFA\nProtocolo 202.300.000.001-1 emitido em 10/01/2023', gta = 'REQUERIMENTO PARA EMISSÃO DE GUIA DE TRÂNSITO ANIMAL\nPRODUTOR DE ORIGEM\nNome: SICRANO INVENTADO PEREIRA\nDESTINATÁRIO\nCNPJ: 11.222.333/0001-81\nLOCAL: 10/01/2023';
  igual('protocolo de NFA de quem não é cliente: a pasta dele', dois(PR + 'SICRANO INVENTADO PEREIRA\\2023\\PROTOCOLO REF. NFA-1.pdf', nfa), ['NAO_IDENTIFICADO', true, 'SICRANO INVENTADO PEREIRA\\2023\\PROTOCOLO REF. NFA-1.pdf']);
  igual('requerimento de GTA com o destinatário cliente: a pasta do produtor', dois(PR + 'SICRANO INVENTADO PEREIRA\\2023\\REQUERIMENTO GTA.pdf', gta), ['NAO_IDENTIFICADO', true, 'SICRANO INVENTADO PEREIRA\\2023\\REQUERIMENTO GTA.pdf']);
  igual('protocolo na pasta de nome quase igual ao de um cliente: fica', dois(PR + 'BELTRANO MODELLO SILVA\\2023\\PROTOCOLO REF. NFA-1.pdf', nfa)[2], null);
}
(async () => {
  // mover de verdade, numa pasta temporária: a simulação não mexe; a produção leva para o lado das pastas dos anos
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'teste-sem-cadastro-'));
  try {
    const A = require('./arquivador-novo'), K = require('./arquivador-chaves');
    const pastaNi = path.join(tmp, 'origem', 'NÃO IDENTIFICADOS'), de = path.join(pastaNi, 'D-NOVO', 'PRODUTOR RURAL', 'SICRANO INVENTADO PEREIRA', '2024'), clientes = path.join(tmp, '2026');
    fs.mkdirSync(de, { recursive: true }); fs.mkdirSync(clientes);
    fs.writeFileSync(path.join(de, 'anotacao.txt'), 'texto sem nada conhecido');
    const base = { pastaNi, clientes, controle: path.join(tmp, 'controle'), cadastro: cad, chaves: new K.Indice(path.join(tmp, 'controle', 'chaves.jsonl')), manifestoAntigo: path.join(tmp, 'nada.jsonl'), travaAntiga: path.join(tmp, 'nada.lock'), log: () => {} };
    const alvo = path.join(tmp, 'PRODUTORES SEM CADASTRO', 'SICRANO INVENTADO PEREIRA', '2024', 'anotacao.txt');
    await A.reprocessarNaoIdentificados(Object.assign({}, base, { modo: 'SIMULACAO' }));
    igual('sem cadastro, simulação: nada muda', [fs.existsSync(alvo), fs.readdirSync(de)], [false, ['anotacao.txt']]);
    await A.reprocessarNaoIdentificados(Object.assign({}, base, { modo: 'PRODUCAO', confirmo: true }));
    igual('sem cadastro, produção: mudou de pasta, inteiro, e nada nas pastas de cliente', [fs.existsSync(alvo) && fs.readFileSync(alvo, 'utf8'), fs.existsSync(path.join(de, 'anotacao.txt')), fs.readdirSync(clientes)], ['texto sem nada conhecido', false, []]);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(falhas ? falhas + ' de ' + total + ' falharam' : 'ok: ' + total + ' testes');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('FALHOU:', e.stack); process.exit(1); });
