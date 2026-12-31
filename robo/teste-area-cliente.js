// Testes do robô da Área do Cliente (area-cliente-regras.js). Rode antes de publicar:  node teste-area-cliente.js
// Não acessa o banco nem o Drive. Além das regras do robô, confere que o PORTE não se afastou do core: carrega os .ts do
// core que o Node consegue carregar sozinho (guias, chamados, envios, vencimentos) e compara; das rotinas e das listas,
// que o Node não carrega, lê o texto dos arquivos.
const fs = require('fs');
const path = require('path');
const R = require('./area-cliente-regras');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}
const joga = f => { try { f(); return ''; } catch (e) { return e.message; } };

const TOKEN = 'a'.repeat(40);
const OUTRO = 'b'.repeat(40);
const HOJE = new Date(2026, 9, 16, 10, 0, 0); // sexta, 16/10/2026

// ---------- 1. a validação do pedido de chamado ----------
const chamadoOk = { token: TOKEN, tipo: 'duvida', texto: '  Como faço a admissão?  ', criadoEm: '2026-10-16T10:00:00Z' };
igual('chamado bom: passa (texto sem os espaços)', R.validarPedidoDeChamado(chamadoOk).pedido, { token: TOKEN, tipo: 'duvida', texto: 'Como faço a admissão?', titulo: '', chamadoId: '' });
igual('chamado: token que não é 40 hex', R.validarPedidoDeChamado(Object.assign({}, chamadoOk, { token: 'abc' })).erro, 'token inválido');
igual('chamado: token em maiúsculas não vale', R.validarPedidoDeChamado(Object.assign({}, chamadoOk, { token: 'A'.repeat(40) })).erro, 'token inválido');
igual('chamado: assunto fora da lista', R.validarPedidoDeChamado(Object.assign({}, chamadoOk, { tipo: 'hack' })).erro, 'Escolha o assunto.');
igual('chamado: texto vazio', R.validarPedidoDeChamado(Object.assign({}, chamadoOk, { texto: '   ' })).erro, 'Conte o que você precisa.');
igual('chamado: texto que não é texto', R.validarPedidoDeChamado(Object.assign({}, chamadoOk, { texto: 42 })).erro, 'sem texto');
igual('chamado: texto com mais de 4000', R.validarPedidoDeChamado(Object.assign({}, chamadoOk, { texto: 'x'.repeat(4001) })).erro, 'O texto está muito grande. Resuma um pouco.');
igual('chamado: título com mais de 120', R.validarPedidoDeChamado(Object.assign({}, chamadoOk, { titulo: 't'.repeat(121) })).erro, 'título inválido');
igual('chamado: chamadoId com barra (caminho) não passa', R.validarPedidoDeChamado(Object.assign({}, chamadoOk, { chamadoId: '../x' })).erro, 'chamado inválido');
igual('chamado: resposta com chamadoId bom', R.validarPedidoDeChamado(Object.assign({}, chamadoOk, { chamadoId: 'Abc_12-3' })).pedido.chamadoId, 'Abc_12-3');
igual('chamado: pedido vazio', R.validarPedidoDeChamado(null).erro, 'pedido vazio');

// ---------- 1b. o cliente abre o que mandou (28/12/2026) ----------
const recebido = { token: TOKEN, pastaDrive: path.join('2026', '309 - X', 'ÁREA DO CLIENTE', '12'), arquivoDrive: 'nota.zip' };
const DRIVE_T = path.resolve('drive-de-teste');
igual('o recebido deste link: o caminho dentro do Drive', R.caminhoDoRecebido(DRIVE_T, TOKEN, recebido), path.join(DRIVE_T, recebido.pastaDrive, 'nota.zip'));
igual('o recebido de outro link não abre', R.caminhoDoRecebido(DRIVE_T, OUTRO, recebido), '');
igual('o caminho que sai do Drive não abre', R.caminhoDoRecebido(DRIVE_T, TOKEN, Object.assign({}, recebido, { pastaDrive: '..', arquivoDrive: 'x.pdf' })), '');
igual('sem registro, nada', R.caminhoDoRecebido(DRIVE_T, TOKEN, null), '');
igual('o documento mandado passa na lista branca', joga(() => R.conferirListaBranca('documentoMandado', { tipo: 'mandado', id: 'a', nome: 'n', tamanho: 1, partes: 1, atualizadoEm: 'x' })), '');

// ---------- 2. token inexistente: descartado ----------
const vCh = R.validarPedidoDeChamado(chamadoOk);
const ctxCh = { linkExiste: true, contagem: null, dia: '2026-10-16', espelhoExiste: false, chamado: null };
igual('chamado de link que existe: cria', R.decidirChamado(vCh, ctxCh), { acao: 'criar' });
igual('chamado de token inexistente (revogado): descartado', R.decidirChamado(vCh, Object.assign({}, ctxCh, { linkExiste: false })), { acao: 'descartar', motivo: 'o link não existe mais' });
igual('chamado inválido: descartado com o motivo', R.decidirChamado(R.validarPedidoDeChamado({ token: 'x' }), ctxCh).acao, 'descartar');
const vResp = R.validarPedidoDeChamado(Object.assign({}, chamadoOk, { chamadoId: 'c1' }));
igual('resposta num chamado de outro link (não está no espelho deste): descartada', R.decidirChamado(vResp, Object.assign({}, ctxCh, { espelhoExiste: false, chamado: { situacao: 'aberto' } })).acao, 'descartar');
igual('resposta num chamado que sumiu do interno: descartada', R.decidirChamado(vResp, Object.assign({}, ctxCh, { espelhoExiste: true, chamado: null })).acao, 'descartar');
igual('resposta num chamado concluído: descartada', R.decidirChamado(vResp, Object.assign({}, ctxCh, { espelhoExiste: true, chamado: { situacao: 'concluido' } })).motivo, 'o chamado já foi concluído');
igual('resposta num chamado deste link: responde', R.decidirChamado(vResp, Object.assign({}, ctxCh, { espelhoExiste: true, chamado: { situacao: 'respondido' } })), { acao: 'responder' });
igual('o cliente escreveu depois da resposta: volta para aberto', R.situacaoDepoisDoCliente('respondido'), 'aberto');
igual('em andamento continua em andamento', R.situacaoDepoisDoCliente('em andamento'), 'em andamento');

// ---------- 3. o limite por link por dia ----------
let cont = null;
for (let i = 0; i < 20; i++) cont = R.contarNoLimite(cont, '2026-10-16', TOKEN);
igual('20 pedidos no dia: contou 20', cont.porToken[TOKEN], 20);
igual('o 21º pedido do mesmo link no dia: descartado', R.decidirChamado(vCh, Object.assign({}, ctxCh, { contagem: cont })).motivo, 'passou de 20 pedidos hoje');
igual('19 pedidos: o 20º ainda passa', R.cabeNoLimite(R.contarNoLimite(null, '2026-10-16', TOKEN), '2026-10-16', TOKEN, 2), true);
igual('outro link no mesmo dia não é afetado', R.cabeNoLimite(cont, '2026-10-16', OUTRO, 20), true);
igual('no dia seguinte zera', R.cabeNoLimite(cont, '2026-10-17', TOKEN, 20), true);
igual('contar no dia seguinte recomeça do 1', R.contarNoLimite(cont, '2026-10-17', TOKEN), { dia: '2026-10-17', porToken: { [TOKEN]: 1 } });
let contEnv = null;
for (let i = 0; i < 50; i++) contEnv = R.contarNoLimite(contEnv, '2026-10-16', TOKEN);
const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(200, 0x20)]);
const envioDe = (buf, extra) => Object.assign({ token: TOKEN, nome: 'extrato.pdf', tipo: 'extrato', mime: 'application/pdf', tamanho: buf.length, base64: buf.toString('base64'), criadoEm: 'x' }, extra);
igual('envio: o 51º arquivo do dia é descartado', R.decidirEnvio(R.validarPedidoDeEnvio(envioDe(pdf)), { linkExiste: true, contagem: contEnv, dia: '2026-10-16' }).acao, 'descartar');
igual('envio de token inexistente: descartado', R.decidirEnvio(R.validarPedidoDeEnvio(envioDe(pdf)), { linkExiste: false, contagem: null, dia: '2026-10-16' }), { acao: 'descartar', motivo: 'o link não existe mais' });
igual('envio bom de link que existe: guarda', R.decidirEnvio(R.validarPedidoDeEnvio(envioDe(pdf)), { linkExiste: true, contagem: null, dia: '2026-10-16' }), { acao: 'guardar' });

// ---------- 4. o tipo pelos primeiros bytes ----------
const jpg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(100, 1)]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(100, 1)]);
const zip = Buffer.concat([Buffer.from([0x50, 0x4B, 0x03, 0x04]), Buffer.alloc(100, 1)]);
const zipVazio = Buffer.concat([Buffer.from([0x50, 0x4B, 0x05, 0x06]), Buffer.alloc(18, 0)]);
const xml = Buffer.from('﻿  <?xml version="1.0"?><nfeProc></nfeProc>');
const xmlSemDeclaracao = Buffer.from('<nfeProc versao="4.00"><NFe/></nfeProc>');
const exe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(100, 0)]);
igual('PDF pelos bytes', R.tipoPelosBytes(pdf), 'pdf');
igual('JPG pelos bytes', R.tipoPelosBytes(jpg), 'jpg');
igual('PNG pelos bytes', R.tipoPelosBytes(png), 'png');
igual('ZIP pelos bytes', R.tipoPelosBytes(zip), 'zip');
igual('ZIP vazio não serve', R.tipoPelosBytes(zipVazio), '');
igual('XML com BOM e espaços', R.tipoPelosBytes(xml), 'xml');
igual('XML da NF-e sem a declaração', R.tipoPelosBytes(xmlSemDeclaracao), 'xml');
igual('executável (MZ) não é nada', R.tipoPelosBytes(exe), '');
igual('texto solto não é XML', R.tipoPelosBytes(Buffer.from('ola, segue o extrato')), '');
igual('binário com byte zero não vira XML', R.tipoPelosBytes(Buffer.from([0x3C, 0x61, 0x00, 0x62])), '');
igual('envio de PDF bom passa', R.validarPedidoDeEnvio(envioDe(pdf)).envio.ext, 'pdf');
igual('executável com nome .pdf: recusado', R.validarPedidoDeEnvio(envioDe(exe, { nome: 'extrato.pdf' })).erro, 'o arquivo não é PDF, JPG, PNG, XML nem ZIP');
igual('PDF com nome .jpg: recusado', R.validarPedidoDeEnvio(envioDe(pdf, { nome: 'foto.jpg', mime: 'image/jpeg' })).erro, 'o arquivo é PDF, mas o nome diz JPG');
igual('.jpeg é JPG', R.validarPedidoDeEnvio(envioDe(jpg, { nome: 'Foto.JPEG', mime: 'image/jpeg' })).envio.ext, 'jpg');
igual('XML com text/xml (o que o navegador manda) passa', R.validarPedidoDeEnvio(envioDe(xml, { nome: 'nota.xml', mime: 'text/xml', tipo: 'nota' })).envio.mime, 'application/xml');
igual('ZIP do Windows (x-zip-compressed) passa', R.validarPedidoDeEnvio(envioDe(zip, { nome: 'notas.zip', mime: 'application/x-zip-compressed', tipo: 'nota' })).envio.ext, 'zip');
igual('mime que não bate com a extensão: recusado', R.validarPedidoDeEnvio(envioDe(pdf, { mime: 'image/png' })).erro, 'mime não aceito: image/png');
igual('extensão .exe: recusada', R.validarPedidoDeEnvio(envioDe(pdf, { nome: 'virus.exe' })).erro, 'virus.exe: só aceitamos PDF, JPG, PNG, XML e ZIP.');
igual('tamanho declarado diferente do arquivo: recusado', R.validarPedidoDeEnvio(envioDe(pdf, { tamanho: pdf.length + 1 })).erro, 'o tamanho não bate com o arquivo');
igual('acima de 700 KB: recusado', R.validarPedidoDeEnvio(envioDe(pdf, { tamanho: 716801 })).erro, 'extrato.pdf: passa de 700 KB. Mande um arquivo menor.');
igual('base64 com lixo: recusado', R.validarPedidoDeEnvio(envioDe(pdf, { base64: 'JVBER!!' })).erro, 'arquivo ilegível');
igual('tipo de documento fora da lista: recusado', R.validarPedidoDeEnvio(envioDe(pdf, { tipo: 'senha' })).erro, 'tipo de documento inválido');
igual('o nome no Drive: data, o que é e o nome do cliente sem caminho', R.nomeNoDrive({ nome: '..\\..\\Extrato: set?.pdf', tipo: 'extrato', ext: 'pdf' }, HOJE), '2026-10-16 - Extrato - Extrato set.pdf');

// ---------- 5. nenhum campo interno no espelho ----------
const INTERNOS = ['por', 'observacao', 'objecao', 'criadoPor', 'criadoPorUid', 'aviso', 'passos', 'erro', 'tentativas', 'token', 'codigos', 'pastaDrive', 'interna', 'cnpjPortal', 'resultado', 'arquivadaEm', 'liberadoCliente'];
function chaves(v, achadas = new Set()) {
  if (Array.isArray(v)) v.forEach(x => chaves(x, achadas));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { achadas.add(k); chaves(x, achadas); }
  return achadas;
}
const semInternos = (nome, v) => igual(nome, INTERNOS.filter(k => chaves(v).has(k)), []);
const pedidoCompleto = {
  id: 'p1', codigo: '58', empresa: 'TORNEARIA', cnpj: '11222333000181', competencia: '2026-09', status: 'pronto', modo: 'emitir',
  vencimento: '20/10/2026', valor: '1.917,42', numeroGuia: '123', aviso: 'débito antigo', liberadoCliente: true, pdfNome: 'fgts.pdf',
  criadoPor: 'Clara', criadoPorUid: 'u1', passos: [{ n: 1 }], erro: '', tentativas: 1, resultado: 'guia …', arquivadaEm: 'x', fimEm: '2026-10-10T10:00:00Z',
};
const guias = R.guiasDoFgtsDoLink([pedidoCompleto], [58], HOJE);
igual('a guia liberada sai', guias.length, 1);
semInternos('a guia do FGTS não leva campo interno', guias);
igual('a guia passa na lista branca', joga(() => guias.forEach(g => R.conferirListaBranca('guia', g))), '');
igual('com aviso e sem liberar: não sai', R.guiasDoFgtsDoLink([Object.assign({}, pedidoCompleto, { liberadoCliente: false })], [58], HOJE), []);
igual('sem aviso: sai sozinha', R.guiasDoFgtsDoLink([Object.assign({}, pedidoCompleto, { aviso: '', liberadoCliente: undefined })], [58], HOJE).length, 1);
igual('ensaio nunca sai', R.guiasDoFgtsDoLink([Object.assign({}, pedidoCompleto, { modo: 'ensaio' })], [58], HOJE), []);
igual('de outra empresa: não sai neste link', R.guiasDoFgtsDoLink([pedidoCompleto], [59], HOJE), []);
igual('com mais de 12 meses: não sai', R.guiasDoFgtsDoLink([Object.assign({}, pedidoCompleto, { competencia: '2025-09' })], [58], HOJE), []);
igual('reemissão: vale o pedido mais recente', R.guiasDoFgtsDoLink([pedidoCompleto, Object.assign({}, pedidoCompleto, { id: 'p2', numeroGuia: '999', fimEm: '2026-10-12T10:00:00Z' })], [58], HOJE).map(g => g.numero), ['999']);

// os boletos dos honorários (24/11/2026, ficha 50): só os enviados, do contrato da empresa do link, sem "pago"
const boletoHon = {
  id: 'b1', competencia: '2026-10', vencimento: '2026-10-20', valor: 850, linha: '75691.31324 01000.000102 00000.012345 6 00000000085000', contratoId: 'h1',
  partes: 1, tamanho: 100, arquivo: 'boleto.pdf', destinatarios: ['cliente@x.com'], criadoPor: 'Ana', pagoEm: '2026-10-19',
  envio: { status: 'enviado', enviadoEm: '2026-10-10T10:00:00Z', para: ['cliente@x.com'], por: 'Diretor', porUid: 'u1', gmailId: 'g1' },
};
const contratosHon = new Map([['h1', '58'], ['h2', '59']]);
const hon = R.honorariosDoLink([boletoHon], contratosHon, [58], HOJE);
igual('honorários: o enviado sai, com a linha e o PDF, sem pagoEm', hon.map(h => [h.guia.id, h.guia.tipo, h.guia.vencimento, h.guia.valor, !!h.guia.linha, h.guia.temPdf, 'pagoEm' in h.guia, h.boletoId]), [['hon-2026-10-58', 'HON', '20/10/2026', 850, true, true, false, 'b1']]);
semInternos('honorários: nenhum campo interno', hon.map(h => h.guia));
igual('honorários: passa na lista branca', joga(() => hon.forEach(h => R.conferirListaBranca('guia', h.guia))), '');
igual('honorários: ainda na fila ou com erro não sai', ['fila', 'enviando', 'erro', undefined].map(s => R.honorariosDoLink([Object.assign({}, boletoHon, { envio: { status: s } })], contratosHon, [58], HOJE).length), [0, 0, 0, 0]);
igual('honorários: tirado do lote não sai', R.honorariosDoLink([Object.assign({}, boletoHon, { fora: true })], contratosHon, [58], HOJE), []);
igual('honorários: de outra empresa não sai neste link', R.honorariosDoLink([Object.assign({}, boletoHon, { contratoId: 'h2' })], contratosHon, [58], HOJE), []);
igual('honorários: sem contrato não sai', R.honorariosDoLink([Object.assign({}, boletoHon, { contratoId: 'zz' })], contratosHon, [58], HOJE), []);
igual('honorários: com mais de 6 meses não sai', R.honorariosDoLink([Object.assign({}, boletoHon, { competencia: '2026-03' })], contratosHon, [58], HOJE), []);
igual('honorários: refeito, vale o enviado mais recente', R.honorariosDoLink([boletoHon, Object.assign({}, boletoHon, { id: 'b2', valor: 900, envio: { status: 'enviado', enviadoEm: '2026-10-12T10:00:00Z' } })], contratosHon, [58], HOJE).map(h => [h.boletoId, h.guia.valor]), [['b2', 900]]);
const PIX = '00020101021226830014BR.GOV.BCB.PIX2561qrpix.exemplo.com.br/v2/cobv/abc5204000053039865406850.005802BR6304ABCD';
igual('honorários: o Pix do contrato e mês vai junto; o torto não', [R.honorariosDoLink([boletoHon], contratosHon, [58], HOJE, 6, new Map([['h1|2026-10', PIX]]))[0].guia.pix, 'pix' in R.honorariosDoLink([boletoHon], contratosHon, [58], HOJE, 6, new Map([['h1|2026-10', 'pix torto']]))[0].guia, 'pix' in R.honorariosDoLink([boletoHon], contratosHon, [58], HOJE, 6, new Map([['h1|2026-09', PIX]]))[0].guia], [PIX, false, false]);
igual('honorários: sem PDF (no Drive), temPdf false', R.honorariosDoLink([Object.assign({}, boletoHon, { partes: undefined, driveId: 'd1' })], contratosHon, [58], HOJE).map(h => h.guia.temPdf), [false]);

const resumo = R.resumoDoCliente([{ codigo: 58, nome: 'TORNEARIA', cnpj: '11.222.333/0001-81', regime: 'Simples', dp: { obrigacoes: [] }, execucoes: {} }], { whatsapp: '(38) 9138-3638', email: 'x@y.com', senha: 'nunca' }, '2026-10-16T10:00:00Z');
igual('o resumo: só código, nome e CNPJ (só números); o contato só com os campos dele', resumo, { empresas: [{ codigo: 58, nome: 'TORNEARIA', cnpj: '11222333000181' }], escritorio: { email: 'x@y.com', whatsapp: '(38) 9138-3638' }, atualizadoEm: '2026-10-16T10:00:00Z' });
igual('o resumo passa na lista branca', joga(() => R.conferirListaBranca('resumo', resumo)), '');

const interno = {
  token: TOKEN, codigos: [58], empresa: 'TORNEARIA', tipo: 'duvida', titulo: 'Dúvida', situacao: 'respondido', criadoEm: 'x', atualizadoEm: 'y',
  mensagens: [
    { de: 'cliente', autor: 'Cliente', texto: 'oi', em: '2026-10-16T10:00:00Z' },
    { de: 'escritorio', autor: 'Clara Souza', texto: 'olá', em: { toDate: () => new Date('2026-10-16T11:00:00Z') } },
    { de: 'escritorio', autor: 'Clara', texto: 'cliente chato', em: '2026-10-16T11:01:00Z', interna: true },
  ],
};
const vistoPeloCliente = R.chamadoDoCliente(R.chamadoInterno('c1', interno));
igual('o chamado: a nota interna não sai, de quem respondeu só o primeiro nome, a hora vira ISO', vistoPeloCliente, {
  id: 'c1', tipo: 'duvida', titulo: 'Dúvida', situacao: 'respondido',
  mensagens: [{ de: 'cliente', autor: 'Você', texto: 'oi', em: '2026-10-16T10:00:00Z' }, { de: 'escritorio', autor: 'Clara', texto: 'olá', em: '2026-10-16T11:00:00.000Z' }],
});
semInternos('o chamado não leva campo interno', vistoPeloCliente);
igual('o sobrenome de quem respondeu não sai', JSON.stringify(vistoPeloCliente).includes('Souza'), false);
igual('sem nome ou com e-mail, "Escritório"', [R.autorDoEscritorio(''), R.autorDoEscritorio('ana@nilma.com.br'), R.autorDoEscritorio('ANA paula')], ['Escritório', 'Escritório', 'Ana']);
igual('o chamado passa na lista branca', joga(() => R.conferirListaBranca('chamado', vistoPeloCliente)), '');

const recibo = R.reciboDoEnvio({ id: 'e1', nome: 'extrato.pdf', tipo: 'extrato', tamanho: 10, recebidoEm: 'z', pastaDrive: '2026\\58 - X', token: TOKEN, codigo: 58 });
igual('o recibo: só id, nome, tipo, tamanho e hora (a pasta do Drive não sai)', recibo, { id: 'e1', nome: 'extrato.pdf', tipo: 'extrato', tamanho: 10, recebidoEm: 'z' });
igual('a lista branca recusa campo a mais na guia', joga(() => R.conferirListaBranca('guia', Object.assign({}, guias[0], { aviso: 'x' }))), 'espelho: campo aviso não pode sair em guia');
igual('a lista branca recusa campo a mais dentro da mensagem', joga(() => R.conferirListaBranca('chamado', Object.assign({}, vistoPeloCliente, { mensagens: [{ de: 'cliente', autor: 'Você', texto: 'a', em: 'b', interna: false }] }))), 'espelho: campo interna não pode sair em mensagem');
igual('a lista branca recusa campo a mais no item da agenda', joga(() => R.conferirListaBranca('agenda', { mes: '2026-10', itens: [{ id: 'das', nome: 'DAS', vence: '2026-10-20', situacao: 'feito', por: 'Clara' }], atualizadoEm: 'x' })), 'espelho: campo por não pode sair em item');
igual('o hash ignora a hora (mudar só a hora não regrava)', R.hashDoEspelho(Object.assign({}, resumo, { atualizadoEm: 'outra' })), R.hashDoEspelho(resumo));
igual('o hash não depende da ordem das chaves', R.hashDoEspelho({ a: 1, b: { c: 2, d: 3 } }), R.hashDoEspelho({ b: { d: 3, c: 2 }, a: 1 }));
igual('a assinatura do PDF não muda com a situação do dia', R.assinaturaDoPdf(Object.assign({}, guias[0], { situacao: 'vencida' })), R.assinaturaDoPdf(guias[0]));

// ---------- 6. a agenda ----------
const comps = R.competenciasDaAgenda(HOJE);
igual('a agenda olha setembro e outubro em outubro', comps, ['2026-09', '2026-10']);
const exFiscal = { empresa: 'X', codigo: 58, competencia: '2026-09', departamento: 'fiscal', etapas: { 'fiscal-simples': { situacao: 'feita', por: 'Clara', em: '2026-10-05T10:00:00Z', observacao: 'ok' } } };
const simples = { codigo: 58, nome: 'TORNEARIA', regime: 'Simples', dp: { obrigacoes: ['s1299', 'dctfweb'], reinfAutorizada: false }, execucoes: { '2026-09': { fiscal: exFiscal, dp: null }, '2026-10': {} } };
const agenda = R.agendaDoLink([simples], comps);
igual('dois meses de vencimento: outubro e novembro', agenda.map(a => a.mes), ['2026-10', '2026-11']);
igual('outubro: DCTFWeb, eSocial e DAS feito (sem FGTS, que a empresa não tem; sem ICMS, que não é do Simples)', agenda[0].itens, [
  { id: 'dctfweb', nome: 'DCTFWeb (declaração da folha)', vence: '2026-10-15', situacao: 'a fazer' },
  { id: 'esocial', nome: 'Fechamento da folha no eSocial', vence: '2026-10-15', situacao: 'a fazer' },
  { id: 'das', nome: 'DAS do Simples Nacional', vence: '2026-10-20', situacao: 'feito', feitoEm: '2026-10-05T10:00:00Z' },
]);
semInternos('a agenda não leva quem fez nem a observação', agenda);
igual('a agenda passa na lista branca', joga(() => agenda.forEach(a => R.conferirListaBranca('agenda', Object.assign({}, a, { atualizadoEm: 'x' })))), '');
igual('sem regime e sem rotina: o fiscal não entra; sem planilha do DP e sem rotina: o DP não entra', R.agendaDoLink([{ codigo: 1, nome: 'X', regime: '', dp: null, execucoes: {} }], comps).map(a => a.itens.length), [0, 0]);
const presumido = { codigo: 49, nome: 'POSTO', regime: 'Presumido', dp: null, execucoes: {} };
igual('Presumido em setembro (fim do trimestre): IRPJ/CSLL do trimestre entra', R.agendaDoLink([presumido], ['2026-09'])[0].itens.map(i => i.id), ['icms', 'iss', 'pis-cofins', 'irpj-csll']);
igual('Presumido em outubro: sem IRPJ/CSLL do trimestre', R.agendaDoLink([presumido], ['2026-10'])[0].itens.map(i => i.id), ['icms', 'iss', 'pis-cofins']);
igual('a etapa retirada do mês não aparece', R.agendaDoLink([Object.assign({}, presumido, { execucoes: { '2026-10': { fiscal: { competencia: '2026-10', etapas: {}, retiradas: ['fiscal-iss'] } } } })], ['2026-10'])[0].itens.map(i => i.id), ['icms', 'pis-cofins']);
igual('dispensada: "não se aplica"', R.agendaDoLink([Object.assign({}, simples, { execucoes: { '2026-09': { fiscal: { competencia: '2026-09', etapas: { 'fiscal-simples': { situacao: 'dispensada', por: 'x', em: 'y' } } } } } })], ['2026-09'])[0].itens.find(i => i.id === 'das').situacao, 'nao se aplica');
const grupo = R.agendaDoLink([simples, Object.assign({}, simples, { codigo: 59, nome: 'OUTRA' })], ['2026-09']);
igual('link de grupo: o item diz de qual empresa (sem id repetido)', grupo[0].itens.filter(i => i.id.startsWith('das-')).map(i => [i.id, i.nome]), [['das-59', 'DAS do Simples Nacional · OUTRA'], ['das-58', 'DAS do Simples Nacional · TORNEARIA']]);
igual('o regime: o cadastro do nads vale primeiro', R.regimeQueVale({ cadastro: { regime: 'Real' }, entregas: { enquadramento: 'Simples' }, lista: { regime: 'Presumido' } }), 'Real');
igual('o regime: sem cadastro, o enquadramento do Entregas', R.regimeQueVale({ cadastro: {}, entregas: { enquadramento: 'Simples' }, lista: { regime: 'Presumido' } }), 'Simples');
igual('o regime: sem enquadramento, a Receita quando diz MEI', R.regimeQueVale({ entregas: { receita: { mei: true, simples: true } }, lista: { regime: 'Simples' } }), 'MEI');
igual('o regime: a Receita "fora do Simples" não decide; vale a lista', R.regimeQueVale({ entregas: { receita: { simples: false } }, lista: { regime: 'Presumido' } }), 'Presumido');

// ---------- 7. os chamados de um link trocado ----------
const links = new Map([[TOKEN, { codigos: [58, 59] }], [OUTRO, { codigos: [58] }]]);
igual('o chamado vai para o link dele', R.linksDoChamado({ token: OUTRO, codigos: [58] }, links), [OUTRO]);
igual('link trocado (o antigo apagado): vai para o link com as MESMAS empresas', R.linksDoChamado({ token: 'c'.repeat(40), codigos: [59, 58] }, links), [TOKEN]);
igual('link trocado: o de outra composição não recebe', R.linksDoChamado({ token: 'c'.repeat(40), codigos: [59] }, links), []);
const novo = R.chamadoNovo(vCh.pedido, { codigos: [58] }, 'TORNEARIA', '2026-10-16T10:00:00Z');
igual('o chamado interno novo: de quem é, aberto e a primeira mensagem', [novo.token, novo.codigos, novo.situacao, novo.titulo, novo.mensagens.length], [TOKEN, [58], 'aberto', 'Como faço a admissão?', 1]);

// ---------- 8. o PDF em pedaços ----------
const b64 = Buffer.alloc(1500 * 1024, 7).toString('base64');
const pedacos = R.pedacosDoPdf(b64);
igual('o PDF grande vira pedaços de até 700 KB, n de 0', pedacos.map(p => [p.n, p.total, p.base64.length <= 700 * 1024]), [[0, 3, true], [1, 3, true], [2, 3, true]]);
igual('os pedaços juntos são o PDF', pedacos.map(p => p.base64).join(''), b64);
igual('cada pedaço é base64 inteiro (múltiplo de 4)', pedacos.slice(0, -1).every(p => p.base64.length % 4 === 0), true);

// ---------- 9. os dados do core, lidos do arquivo ----------
const CORE = path.join(__dirname, '..', 'packages', 'core', 'src');
const lerCore = arq => fs.readFileSync(path.join(CORE, arq), 'utf8');
const lista = R.lerListaDoCore(lerCore('empresas/lista.ts'));
const dp = R.lerDpDoCore(lerCore('empresas/dp.ts'));
igual('a lista de empresas do core foi lida inteira', lista.size > 150, true);
igual('a lista: a 58 é do Simples', lista.get(58) && lista.get(58).regime, 'Simples');
igual('a lista: nome com apóstrofo', lista.get(493) && lista.get(493).nome, "ANTONIA'S LTDA");
igual('a planilha do DP foi lida inteira', dp.size > 100, true);
igual('o DP: a 51 (sem movimento) só tem S-1299 e DCTFWeb', dp.get(51), { obrigacoes: ['s1299', 'dctfweb'], reinfAutorizada: false });
igual('o DP: a 10 tem tudo e a REINF autorizada', dp.get(10), { obrigacoes: ['recibos', 'folha', 's1200', 's1210', 's1299', 'dctfweb', 'darf', 'fgts'], reinfAutorizada: true });
const ordemDoCore = [...lerCore('empresas/dp.ts').split('export const OBRIGACOES_DP')[1].split('] as const')[0].matchAll(/id: '([a-z0-9]+)'/g)].map(m => m[1]);
igual('a ordem das obrigações do DP é a do core', R.OBRIGACOES_DP, ordemDoCore);
const regimesDoCore = (/export const REGIMES = \[([^\]]*)\]/.exec(lerCore('empresas/cadastro/regras.ts')) || [])[1];
igual('os regimes são os do core', R.REGIMES, regimesDoCore ? [...regimesDoCore.matchAll(/'([^']+)'/g)].map(m => m[1]) : null);

// as restrições das etapas da agenda, conferidas no texto das rotinas do core
function restricoesNoCore(arq) {
  const t = lerCore('tarefas/rotinas/' + arq);
  const partes = t.split(/\n\s*etapa\('/).slice(1);
  const m = new Map();
  for (const p of partes) {
    const id = p.slice(0, p.indexOf("'"));
    const reg = /regimes:\s*\[([^\]]*)\]/.exec(p);
    const mes = /meses:\s*\[([^\]]*)\]/.exec(p);
    const ob = /obrigacaoDp:\s*'([a-z0-9-]+)'/.exec(p);
    m.set(id, Object.assign({ id },
      reg ? { regimes: [...reg[1].matchAll(/'([^']+)'/g)].map(x => x[1]) } : {},
      mes ? { meses: mes[1].split(',').map(Number) } : {},
      ob ? { obrigacaoDp: ob[1] } : {},
      /soQuandoAdicionada:\s*true/.test(p) ? { soQuandoAdicionada: true } : {}));
  }
  return m;
}
const noCore = new Map([...restricoesNoCore('fiscal.ts'), ...restricoesNoCore('dp.ts')]);
for (const dep of ['fiscal', 'dp']) for (const e of R.ROTINAS_DA_AGENDA[dep].etapas) igual('a etapa ' + e.id + ' tem as mesmas restrições do core', e, noCore.get(e.id) || null);
igual('toda etapa da tabela de vencimentos está na agenda do robô', R.VENCIMENTOS.every(v => [...R.ROTINAS_DA_AGENDA.fiscal.etapas, ...R.ROTINAS_DA_AGENDA.dp.etapas].some(e => e.id === v.etapa)), true);

// ---------- 10. o porte é igual ao core (carrega os .ts que o Node consegue) ----------
let C = null;
try {
  C = {
    // os vencimentos pelo pacote gerado do core (17/11/2026, ficha E01): o vencimentos.ts agora importa o calendário único
    // (diasUteis.ts), que o Node não carrega direto; o robo/gerado/danfse.js é o core empacotado
    v: require(path.join(__dirname, 'gerado', 'danfse')),
    g: require(path.join(CORE, 'areaCliente', 'guias.ts')),
    c: require(path.join(CORE, 'areaCliente', 'chamados.ts')),
    e: require(path.join(CORE, 'areaCliente', 'envios.ts')),
  };
} catch (e) { console.log('AVISO: não carreguei o core TypeScript (' + e.message.split('\n')[0] + '); a comparação com o core ficou de fora'); }
if (C) {
  igual('a tabela de vencimentos é a do core', R.VENCIMENTOS, C.v.VENCIMENTOS);
  const competencias = [];
  for (let a = 2026; a <= 2028; a++) for (let m = 1; m <= 12; m++) competencias.push(a + '-' + String(m).padStart(2, '0'));
  igual('os vencimentos de 3 anos são os do core', R.VENCIMENTOS.map(v => competencias.map(c => R.vencimentoNaCompetencia(v, c))), C.v.VENCIMENTOS.map(v => competencias.map(c => C.v.vencimentoNaCompetencia(v, c))));
  const pedidos = [pedidoCompleto, Object.assign({}, pedidoCompleto, { aviso: '' }), Object.assign({}, pedidoCompleto, { valor: 'x' }), Object.assign({}, pedidoCompleto, { vencimento: '31/02/2026', aviso: '' }), Object.assign({}, pedidoCompleto, { numeroGuia: ' ', pdfNome: '', aviso: '' })];
  igual('a guia do FGTS é a do core', pedidos.map(p => [R.guiaDoFgts(p, HOJE), R.guiaDoFgts(p, HOJE, true)]), pedidos.map(p => [C.g.guiaDoFgts(p, HOJE), C.g.guiaDoFgts(p, HOJE, true)]));
  const boletos = [boletoHon, Object.assign({}, boletoHon, { valor: 0 }), Object.assign({}, boletoHon, { vencimento: '2026-02-31' }), Object.assign({}, boletoHon, { linha: 'abc', partes: 0 }), Object.assign({}, boletoHon, { envio: { status: 'fila' } }), Object.assign({}, boletoHon, { valor: 850.555 })];
  igual('o boleto dos honorários é o do core', boletos.map(b => R.guiaDoHonorario(b, 58, HOJE, PIX)), boletos.map(b => C.g.guiaDoHonorario(b, 58, HOJE, PIX)));
  igual('o Pix que vale é o do core', [PIX, 'x', '', '000201' + 'é'.repeat(30), PIX + ' '].map(R.pixValido), [PIX, 'x', '', '000201' + 'é'.repeat(30), PIX + ' '].map(C.g.pixValido));
  igual('a situação da guia é a do core', ['15/10/2026', '16/10/2026', '17/10/2026', 'x'].map(v => R.situacaoDaGuia(v, HOJE)), ['15/10/2026', '16/10/2026', '17/10/2026', 'x'].map(v => C.g.situacaoDaGuia(v, HOJE)));
  const doZap = Object.assign({}, interno, { mensagens: [{ de: 'cliente', autor: 'Cliente', em: '2026-12-23T12:00:00.000Z', texto: 'O cliente quer abrir um MEI.\n\n(pedido pelo WhatsApp)' }] });
  igual('o pedido pelo WhatsApp sai sem o resumo da equipe, igual ao core', R.chamadoDoCliente(R.chamadoInterno('c1', doZap)), C.c.chamadoDoCliente(R.chamadoInterno('c1', doZap)));
  igual('e o texto é só o aviso', R.chamadoDoCliente(R.chamadoInterno('c1', doZap)).mensagens[0].texto, 'Pedido feito pelo WhatsApp.');
  igual('o chamado do cliente é o do core', R.chamadoDoCliente(R.chamadoInterno('c1', interno)), C.c.chamadoDoCliente(R.chamadoInterno('c1', interno)));
  igual('os tipos de chamado são os do core', R.TIPOS_DE_CHAMADO, C.c.TIPOS_DE_CHAMADO);
  const textos = [['duvida', ''], ['x', 'a'], ['outro', 'y'.repeat(4001)], ['ferias', 'Quero marcar\nas férias'], ['admissao', 'z'.repeat(80)]];
  igual('a conferência do chamado é a do core', textos.map(([t, x]) => R.erroDoNovoChamado(t, x)), textos.map(([t, x]) => C.c.erroDoNovoChamado(t, x)));
  igual('o título do chamado é o do core', textos.map(([t, x]) => R.tituloDoChamado(t, x)), textos.map(([t, x]) => C.c.tituloDoChamado(t, x)));
  const arquivos = [{ nome: 'a.pdf', tamanho: 10 }, { nome: 'a.exe', tamanho: 10 }, { nome: 'a.PNG', tamanho: 0 }, { nome: 'a.zip', tamanho: 716801 }, { nome: 'a.xml', tamanho: 716800 }];
  igual('a conferência do envio é a do core', arquivos.map(R.erroDoEnvio), arquivos.map(C.e.erroDoEnvio));
  igual('o teto do envio é o do core', R.MAIOR_ENVIO, C.e.MAIOR_ENVIO);
  igual('o mime de cada extensão é o do core', R.MIME_DO_ENVIO, C.e.MIME_DO_ENVIO);
  igual('as extensões aceitas são as do core', R.EXTENSOES_ACEITAS, C.e.EXTENSOES_ACEITAS);
  igual('o recibo é o do core', R.reciboDoEnvio({ id: 'e1', nome: 'n', tipo: 'hack', tamanho: 1, recebidoEm: 'z', pastaDrive: 'p' }), C.e.reciboDoEnvio({ id: 'e1', nome: 'n', tipo: 'hack', tamanho: 1, recebidoEm: 'z', pastaDrive: 'p' }));
}

// ---------- 11. a guia de DAS/DAE do envios-do-nads.js segue a MESMA lista de campos e os mesmos pedaços ----------
let nads = null;
try { nads = require('./envios-do-nads'); } catch (e) { console.log('AVISO: não carreguei o envios-do-nads.js (' + e.message.split('\n')[0] + ')'); }
if (nads && nads.docDaGuiaDoCliente) {
  const das = nads.docDaGuiaDoCliente({ tipo: 'DAS', vencimento: '20/10/2026', valor: 917.42, codigo: '58', competencia: '2026-09' }, HOJE);
  igual('a guia do DAS (envios-do-nads) passa na lista branca do espelho', joga(() => R.conferirListaBranca('guia', das)), '');
  igual('o id da guia do DAS não se confunde com o do FGTS (id do pedido)', das.id, 'das-2026-09-58');
}
if (nads && nads.pedacosDoPdfCliente) {
  igual('os pedaços do PDF são os mesmos do envios-do-nads', R.pedacosDoPdf(b64), nads.pedacosDoPdfCliente(Buffer.from(b64, 'base64')));
}

// ---------- 12. o módulo carrega ----------
let modulo = null;
try { modulo = require('./area-cliente'); } catch (e) { console.log('AVISO: não carreguei o area-cliente.js (' + e.message.split('\n')[0] + '): rode com as dependências do robô (npm install em robo/)'); }
if (modulo) igual('o area-cliente.js carrega e exporta o iniciar', typeof modulo.iniciarAreaDoCliente, 'function');

// ---------- 13. o espelho do link revogado (ou trocado) sai, com as subcoleções ----------
// um banco de mentira: listDocuments traz os links vivos e os tokens sem documento que ainda têm subcoleções
const semDocs = { get: async () => ({ docs: [] }), where: () => semDocs };
function bancoDeMentira(existem, faltam) {
  const apagados = [];
  const ref = id => ({ id, get: async () => ({ exists: existem.includes(id) }), collection: () => ({ doc: () => ({ get: async () => ({ exists: false }) }), ...semDocs }) });
  return {
    apagados,
    collection: nome => ({ listDocuments: async () => (nome === 'areasCliente' ? [...existem, ...faltam].map(ref) : []), doc: ref }),
    recursiveDelete: async r => { apagados.push(r.id); },
  };
}
const esperar = [];
if (modulo) {
  const VIVO = '1'.repeat(40), REVOGADO = '2'.repeat(40), TROCADO = '3'.repeat(40), RECEM = '4'.repeat(40);
  const logs = [];
  // RECEM existe no banco mas o ouvinte ainda não o viu: não é órfão
  const db1 = bancoDeMentira([VIVO, RECEM], [REVOGADO, TROCADO, 'lixo']);
  esperar.push(modulo.limparEspelhosOrfaos(db1, new Set([VIVO]), (...m) => logs.push(m.join(' ')), { lote: 1, pausaMs: 0 }).then(apagados => {
    igual('órfãos: apaga o espelho do revogado e do link antigo de uma troca', apagados, [REVOGADO, TROCADO]);
    igual('órfãos: o link vivo e o recém-criado ficam', db1.apagados.includes(VIVO) || db1.apagados.includes(RECEM), false);
    igual('órfãos: id que não é token não é tocado', db1.apagados.includes('lixo'), false);
    igual('órfãos: fica no registro', logs.some(l => l.includes('2 link(s) revogado(s)')), true);
  }));
  // a troca do link leva os atendimentos do WhatsApp para o novo, só os da empresa dele
  {
    const NOVO = '5'.repeat(40), docs = new Map(), sairam = [];
    const item = (protocolo, codigo) => ({ protocolo, codigo, empresa: 'X', setor: 'fiscal', quem: '', situacao: 'recebido', abertoEm: '2026-12-2' + protocolo.slice(-1) + 'T12:00:00.000Z', atualizadoEm: '2026-12-28T12:00:00.000Z' });
    docs.set('areasCliente/' + TROCADO + '/resumo/atendimentos', { itens: [item('2026-000001', 58), item('2026-000002', 59), item('2026-000003', 58)] });
    docs.set('areasCliente/' + NOVO + '/resumo/atendimentos', { itens: [Object.assign(item('2026-000003', 58), { situacao: 'concluido' })] });
    docs.set('areasClientePorEmpresa/58', { token: NOVO });
    const doc = caminho => ({ id: caminho.split('/').pop(), get: async () => ({ exists: docs.has(caminho), data: () => docs.get(caminho) }), collection: n => ({ doc: i => doc(caminho + '/' + n + '/' + i), ...semDocs }), gravar: d => docs.set(caminho, d) });
    const db = { collection: n => ({ doc: i => doc(n + '/' + i) }), recursiveDelete: async r => { sairam.push(r.id); }, runTransaction: async f => f({ get: r => r.get(), set: (r, d) => r.gravar(d) }) };
    const erros = [];
    esperar.push(modulo.limparEspelhosOrfaos(db, new Set([NOVO]), (...m) => erros.push(m.join(' ')), { so: [TROCADO], pausaMs: 0 }).then(() => {
      igual('troca de link: os atendimentos da empresa vão para o novo, sem voltar a situação', docs.get('areasCliente/' + NOVO + '/resumo/atendimentos').itens.map(i => [i.protocolo, i.situacao]), [['2026-000003', 'concluido'], ['2026-000001', 'recebido']]);
      igual('troca de link: e o antigo sai', [sairam, erros.filter(e => /não foram/.test(e))], [[TROCADO], []]);
    }));
  }
  {
    const db = bancoDeMentira([VIVO], [REVOGADO]), semBanco = db.collection('areasCliente').doc(REVOGADO);
    semBanco.collection = () => ({ doc: () => ({ get: async () => { throw new Error('UNAVAILABLE'); } }) });
    esperar.push(modulo.limparEspelhosOrfaos({ collection: () => ({ doc: () => semBanco }), recursiveDelete: db.recursiveDelete }, new Set([VIVO]), () => {}, { so: [REVOGADO], pausaMs: 0 }).then(apagados => {
      igual('a cópia dos atendimentos falhou: o antigo não é apagado, fica para o dia seguinte', [apagados, db.apagados], [[], []]);
    }));
  }
  const db2 = bancoDeMentira([VIVO], [REVOGADO]);
  esperar.push(modulo.limparEspelhosOrfaos(db2, new Set([VIVO]), () => {}, { so: [REVOGADO], pausaMs: 0 }).then(apagados => {
    igual('o link que acabou de sumir: só ele sai, na hora', apagados, [REVOGADO]);
  }));
  const db3 = bancoDeMentira([VIVO], []);
  esperar.push(modulo.limparEspelhosOrfaos(db3, new Set(), () => {}, { so: [VIVO], pausaMs: 0 }).then(apagados => {
    igual('o ouvinte atrasado acha que sumiu, mas o link existe: não apaga', apagados, []);
  }));
}

// ---------- o Registro (12/11/2026): o pessoal e os documentos do DP passam na lista branca; o CPF vai mascarado ----------
{
  const G = require('./gerado/danfse');
  const reg = G.registroDasGuias([{ numero: '1', competencia: '2026-10', vencimento: '', emissao: '', total: 0, trabalhadores: [{ nome: 'MARIA SOUZA', cpf: '123.456.789-09', matricula: '1', base: 2000, valor: 160 }] }]);
  const pessoal = { funcionarios: reg.funcionarios, competencia: reg.competencia, total: reg.total, atualizadoEm: '2026-11-12T10:00:00.000Z' };
  igual('o pessoal passa na lista branca', joga(() => R.conferirListaBranca('pessoal', pessoal)), '');
  igual('o CPF do funcionário vai mascarado', reg.funcionarios[0].cpf, '***.456.789-**');
  igual('nada do CPF inteiro no espelho', JSON.stringify(pessoal).includes('12345678909') || JSON.stringify(pessoal).includes('123.456.789-09'), false);
  const doc = { tipo: 'dp', id: 'dp-x', nome: 'Folha.pdf', categoria: G.categoriaDoArquivoDp('Folha de pagamento 10-2026.pdf', 'DEPARTAMENTO PESSOAL/10/FOLHA'), competencia: '2026-10', tamanho: 10, funcionario: '', partes: 1 };
  igual('o documento do DP passa na lista branca', joga(() => R.conferirListaBranca('documentoDp', doc)), '');
  igual('o valor e o vencimento da guia do FGTS passam', joga(() => R.conferirListaBranca('documentoDp', Object.assign({}, doc, { valor: 129.68, vencimento: '19/11/2026' }))), '');
  // o valor da guia do FGTS pelo PDF (28/12/2026)
  const GFD = 'Identificador\n0126102769069591-2\nTag\n59528869572 10/2026 MENSAL\n Pagar este documento até\n19/11/2026\n Valor a recolher\n1.129,68\nGFD - Guia do FGTS Digital\nTotal da Guia:1.129,68\n';
  igual('o valor e o vencimento da guia', R.valorNaGuiaDoFgts(GFD), { valor: '1.129,68', vencimento: '19/11/2026' });
  igual('sem o Valor a recolher, o Total da Guia', R.valorNaGuiaDoFgts('Guia do FGTS Digital\nTotal da Guia:50,00\n'), { valor: '50,00' });
  igual('zero, outro papel e vazio não valem', [GFD.replace(/1\.129,68/g, '0,00'), GFD.replace('Guia do FGTS Digital', 'DARF'), ''].map(R.valorNaGuiaDoFgts), [null, null, null]);
  const pf = { status: 'pronto', modo: 'emitir', pdfNome: 'g.pdf' };
  igual('sem valor: o vazio e o zero, com PDF', [{ ...pf, valor: '0,00' }, { ...pf, valor: '' }, { ...pf, valor: '10,00' }, { ...pf, valor: '', pdfNome: '' }, { ...pf, valor: '', modo: 'ensaio' }].map(R.semValorDoFgts), [true, true, false, false, false]);
  igual('a lista branca recusa a pasta do Drive no documento', joga(() => R.conferirListaBranca('documentoDp', Object.assign({}, doc, { pasta: 'G:/x' }))), 'espelho: campo pasta não pode sair em documentoDp');
  igual('o pedaço do documento passa', joga(() => R.conferirListaBranca('pedacoDp', { base64: 'AAAA', n: 0, total: 1, de: 'dp-x' })), '');
  // a folha de verdade (13/11/2026): o holerite completa o funcionário; o CPF inteiro, as rubricas e o motivo do afastamento não vão
  {
    const h = { empresa: '00999', competencia: '2026-10', matricula: '000001', nome: 'MARIA SOUZA', cpf: '12345678909', cargo: 'VENDEDORA', admissao: '2023-06-15',
      rubricas: [{ codigo: '642', descricao: 'Empréstimo consignado', referencia: '', valor: 100, tipo: 'desconto' }], proventos: 2000, descontos: 100, liquido: 1900,
      salarioBase: 2000, baseInss: 2000, baseFgts: 2000, fgts: 160, baseIrrf: 1800, inss: 0, irrf: 0, feriasVencidas: false,
      afastamentos: [{ de: '2026-10-08', ate: '2026-10-22', motivo: 'Auxílio Doença' }], confere: true };
    const ferias = { empresa: '999', dataBase: '2026-11-30', funcionarios: [{ matricula: '1', nome: 'MARIA SOUZA', admissao: '2023-06-15', periodos: [{ inicio: '2025-06-15', fim: '2026-06-14', faltas: 0, gozados: 0, direito: 30, aGozar: 30, concederAte: '2027-05-15' }] }] };
    const regFolha = G.registroComAFolha(reg, [h], [ferias]);
    const comFolha = { funcionarios: regFolha.funcionarios, competencia: regFolha.competencia, total: regFolha.total, historico: G.historicoComAFolha([], [h]), atualizadoEm: '2026-11-13T10:00:00.000Z' };
    igual('o pessoal com a folha passa na lista branca', joga(() => R.conferirListaBranca('pessoal', comFolha)), '');
    igual('a folha completa o funcionário', [regFolha.funcionarios[0].cargo, regFolha.funcionarios[0].liquido, regFolha.funcionarios[0].periodosDeFerias.length], ['VENDEDORA', 1900, 1]);
    const texto = JSON.stringify(comFolha);
    igual('nada do CPF inteiro, das rubricas nem do motivo do afastamento', ['12345678909', 'consignado', 'Doen'].filter(x => texto.includes(x)), []);
    igual('a lista branca recusa as rubricas no funcionário', joga(() => R.conferirListaBranca('pessoal', Object.assign({}, comFolha, { funcionarios: [Object.assign({}, regFolha.funcionarios[0], { rubricas: [] })] }))), 'espelho: campo rubricas não pode sair em funcionario');
  }
  // o Faturamento (12/11/2026)
  const fat = G.faturamentoDoCliente([{ codigo: 292, nome: 'FITO', regime: 'Simples' }], ['2026-10'], () => ({ codigo: '292', competencia: '2026-10', em: '', series: [{ modelo: '55', serie: '1', numeros: [1], canceladas: [], valor: 500 }] }), new Date(2026, 10, 12));
  igual('o faturamento passa na lista branca', joga(() => R.conferirListaBranca('faturamento', fat)), '');
  igual('o faturamento: o mês do SIEG', fat.empresas[0].meses[0].total, 500);
  igual('o faturamento: o regime (o limite do Simples/MEI)', fat.empresas[0].regime, 'Simples');
  igual('o faturamento: as séries do mês (o detalhamento)', fat.empresas[0].meses[0].series.length, 1);
  {
    // a nota de serviço (27/11/2026: o campo nfse faltava na lista branca e o robô recusava o faturamento de todas as empresas)
    const soServico = G.faturamentoDoCliente([{ codigo: 481, nome: 'B LIMA', regime: 'Presumido' }], ['2026-10'], () => ({ codigo: '481', competencia: '2026-10', em: '', series: [], servicos: { notas: 11, valor: 70480.44 } }), new Date(2026, 10, 27));
    igual('o faturamento só com NFS-e passa na lista branca', joga(() => R.conferirListaBranca('faturamento', soServico)), '');
    igual('o faturamento só com NFS-e: o total e as notas', [soServico.empresas[0].meses[0].total, soServico.empresas[0].meses[0].nfse, soServico.empresas[0].meses[0].notas], [70480.44, 70480.44, 11]);
  }
  {
    // o PGDAS-D do robô do e-CAC (25/11/2026): o total do mês é a receita declarada; o resumo passa na lista branca
    const pg = { codigo: 292, cnpj: '99888777000166', nome: 'FITO', fonte: 'Receita (PGDAS-D)', consultadoEm: '2026-11-26T02:00:00.000Z',
      meses: { '2026-10': { competencia: '2026-10', receita: 650, interno: 650, externo: 0, rbt12: 7000, declaracao: '99888777202610001', transmitidaEm: '2026-11-18T14:05:31', origem: 'extrato', consultadoEm: '2026-11-26T02:00:00.000Z' } } };
    const comReceita = G.faturamentoDoCliente([{ codigo: 292, nome: 'FITO', regime: 'Simples' }], ['2026-10'], () => ({ codigo: '292', competencia: '2026-10', em: '', series: [{ modelo: '55', serie: '1', numeros: [1], canceladas: [], valor: 500 }] }), new Date(2026, 10, 26), undefined, () => G.lerPgdasDaEmpresa(pg));
    igual('o faturamento com a Receita passa na lista branca', joga(() => R.conferirListaBranca('faturamento', comReceita)), '');
    igual('o faturamento com a Receita: o total é a receita declarada, as notas seguem do SIEG', [comReceita.empresas[0].meses[0].total, comReceita.empresas[0].meses[0].nfe, comReceita.empresas[0].meses[0].receita.valor], [650, 500, 650]);
    igual('o faturamento com a Receita: o número da declaração não sai para o cliente', JSON.stringify(comReceita).includes('99888777202610001'), false);
  }
  {
    // o escriturado no Alterdata e o DAS do mês (30/12/2026): os dois passam na lista branca
    const FA = require('./faturamento-alterdata');
    const doc = (codigo, ano, json) => ({ formato: G.FORMATO_DOS_TOTAIS, codigo, ano, json });
    const bons = JSON.stringify({ entradas: [], saidas: [['2026-10', '5102', 900]], duplicatas: [], servicos: [], estoque: [] });
    const lidas = FA.receitasDosDocumentos([doc(292, 2026, bons), doc(58, 2026, 'torto')], G, () => {});
    igual('o Alterdata: a empresa torta fica de fora sozinha', [...lidas.keys()], [292]);
    const esc = G.faturamentoDoCliente([{ codigo: 292, nome: 'FITO', regime: 'Presumido' }], ['2026-10'], () => null, new Date(2026, 11, 30), undefined, undefined, c => lidas.get(c));
    igual('o faturamento escriturado passa na lista branca', joga(() => R.conferirListaBranca('faturamento', esc)), '');
    igual('o faturamento escriturado: o total do mês', [esc.empresas[0].meses[0].total, esc.empresas[0].meses[0].escriturado], [900, true]);
    igual('o DAS do mês passa na lista branca', joga(() => R.conferirListaBranca('faturamento', Object.assign({}, esc, { empresas: [Object.assign({}, esc.empresas[0], { meses: [Object.assign({ das: 10 }, esc.empresas[0].meses[0])] })] }))), '');
  }
  {
    const notas = { codigo: '292', competencia: '2026-10', em: '2026-11-01', pasta: '', arquivos: 1, novos: 0, recebidas: [], emitidas: [
      { tipo: 'NF-e', chave: '3126', numero: '1', serie: '1', data: '05/10/2026', emitente: { doc: '', nome: '' }, destinatario: { doc: '11222333000181', nome: 'LOJA X' }, valor: 500, cfop: '5102' },
    ] };
    const comNotas = G.faturamentoDoCliente([{ codigo: 292, nome: 'FITO', regime: 'Simples' }], ['2026-10'], () => ({ codigo: '292', competencia: '2026-10', em: '', series: [{ modelo: '55', serie: '1', numeros: [1], canceladas: [], valor: 500 }] }), new Date(2026, 10, 12), () => G.notasDoMes(notas));
    igual('o painel do mês passa na lista branca', joga(() => R.conferirListaBranca('faturamento', comNotas)), '');
    igual('o painel do mês: o maior cliente', comNotas.empresas[0].meses[0].notasDoMes.clientes[0].nome, 'LOJA X');
    igual('o painel do mês: o CNPJ de quem comprou não sai', JSON.stringify(comNotas).includes('11222333000181'), false);
    const lista = G.listaDeNotasDoMes(notas);
    igual('o relatório do dia passa na lista branca', joga(() => R.conferirListaBranca('notasLista', { codigo: 292, competencia: '2026-10', notas: lista.notas, cortadas: lista.cortadas, atualizadoEm: 'x' })), '');
    igual('o relatório do dia: o CNPJ de quem comprou não sai', JSON.stringify(lista).includes('11222333000181'), false);
    igual('a logo passa na lista branca', joga(() => R.conferirListaBranca('marca', { logo: 'data:image/png;base64,AA==', atualizadoEm: 'x' })), '');
    igual('a logo: o SVG não vale', G.erroDaLogo('data:image/svg+xml;base64,PHN2Zz4=') !== '', true);
    const chave = '31261011222333000181550010000018421123456789';
    igual('o pedido de DANFE: a chave pela marca', G.chaveDoPedidoDeDanfe({ tipo: 'documento', titulo: 'DANFE', texto: 'danfe:' + chave }), chave);
    igual('o chamado comum não é DANFE', G.chaveDoPedidoDeDanfe({ tipo: 'documento', titulo: 'Certidão', texto: 'preciso da certidão' }), '');
    igual('a DANFE no espelho passa na lista branca', joga(() => R.conferirListaBranca('documentoDanfe', { tipo: 'danfe', id: G.idDaDanfe(chave), nome: 'DANFE 1842.pdf', chave, partes: 1, atualizadoEm: 'x' })), '');
    // a recusa do escritório no recibo e os comunicados (22/11/2026): passam na lista branca, e campo a mais não sai
    const recibo = R.reciboDoEnvio({ id: 'e1', nome: 'x.pdf', tipo: 'extrato', tamanho: 1, recebidoEm: 'x', recusa: { motivo: 'É de outro mês', em: 'y' } });
    igual('o recibo recusado passa na lista branca', joga(() => R.conferirListaBranca('recibo', recibo)), '');
    igual('o recibo recusado leva o motivo', recibo.recusa, { motivo: 'É de outro mês', em: 'y' });
    igual('o recibo comum segue igual', joga(() => R.conferirListaBranca('recibo', R.reciboDoEnvio({ id: 'e2', nome: 'y.pdf', tipo: 'nota', tamanho: 2, recebidoEm: 'x' }))), '');
    const com = { itens: G.comunicadosDoLink([{ id: 'c1', titulo: 'Recesso', texto: 'Fechado de 24/12 a 02/01.', alvo: { todos: true }, publicarEm: '2026-12-01', ate: '2027-01-02', por: 'Vitor', atualizadoEm: 'x' }], [{ codigo: 292 }], '2026-12-10'), atualizadoEm: 'x' };
    igual('os comunicados passam na lista branca', joga(() => R.conferirListaBranca('comunicados', com)), '');
    igual('os comunicados: quem publicou não sai', JSON.stringify(com).includes('Vitor'), false);
    // o passo atual do pedido (23/11/2026): o robô e o core dão o mesmo, passa na lista branca e a nota interna não sai
    const interno = { id: 'c9', tipo: 'admissao', titulo: 'Admissão', situacao: 'em andamento', mensagens: [{ de: 'escritorio', texto: 'nota', em: 'x', interna: true }], passos: { 'Pedido recebido': 'a', 'Documentos conferidos': 'b' } };
    const projetado = R.chamadoDoCliente(interno);
    igual('o passo atual vai ao cliente', projetado.passo, { nome: 'Documentos conferidos', n: 2, total: 4 });
    igual('o passo: o robô igual ao core', projetado.passo, G.passoAtual('admissao', interno.passos));
    igual('o chamado com o passo passa na lista branca', joga(() => R.conferirListaBranca('chamado', projetado)), '');
    igual('o chamado sem passos segue igual', R.chamadoDoCliente(Object.assign({}, interno, { tipo: 'duvida' })).passo, undefined);
  }
}

// ---------- a relação de documentos do mês no espelho (29/12/2026) ----------
{
  const G = require('./gerado/danfse');
  const HOJE_R = new Date(2026, 11, 29);
  // o documento cru do cadastro (cadastro/{slug}), com o que não pode sair: a agência, a conta contábil e o histórico
  const cadastro = {
    nome: 'EMPRESA DE TESTE', codigo: 9999, relacaoNaArea: true, prestaServico: true,
    fiscal: { segmentos: ['comercio'] },
    bancos: [
      { id: 'sicoob-1', marca: 'sicoob', nome: 'Sicoob', agencia: '0001', conta: '123456', contaContabil: '10201' },
      { id: 'poup', marca: 'sicoob', nome: 'Sicoob', conta: '99', tipo: 'poupanca' },
    ],
    relacaoDesmarcados: ['saidas'], relacaoConferidos: ['2026-11:entradas', '2025-01:entradas', 'torto'],
    historico: [{ ts: 'x', por: 'Fulano', acao: 'a', detalhe: 'b' }], contasPadrao: { contas: { caixa: '10101' } },
  };
  const relacao = G.relacaoDoDocumentoDoCadastro(9999, cadastro, HOJE_R);
  igual('a relação sai do cadastro só com o que o checklist usa', relacao, {
    segmentos: ['comercio'], prestaServico: true,
    bancos: [{ id: 'sicoob-1', nome: 'Sicoob', marca: 'sicoob', conta: '123456' }, { id: 'poup', nome: 'Sicoob', marca: 'sicoob', tipo: 'poupanca', conta: '99' }],
    desmarcados: ['saidas'], conferidos: ['2026-11:entradas'],
  });
  igual('a relação passa na lista branca', joga(() => R.conferirListaBranca('relacao', Object.assign({}, relacao, { atualizadoEm: 'x' }))), '');
  igual('a lista branca recusa a conta contábil do banco', joga(() => R.conferirListaBranca('relacao', Object.assign({}, relacao, { bancos: [{ id: 'a', nome: 'A', contaContabil: '10201' }] }))), 'espelho: campo contaContabil não pode sair em bancoDaRelacao');
  igual('a lista branca recusa o histórico do cadastro', joga(() => R.conferirListaBranca('relacao', Object.assign({}, relacao, { historico: [] }))), 'espelho: campo historico não pode sair em relacao');
  igual('empresa com o checklist desligado: não sai nada', G.relacaoDoDocumentoDoCadastro(9999, Object.assign({}, cadastro, { relacaoNaArea: false }), HOJE_R), null);
  igual('sem os bancos gravados no cadastro: vai com os que o nads conhece', G.relacaoDoDocumentoDoCadastro(9999, Object.assign({}, cadastro, { bancos: undefined }), HOJE_R).bancos, []);
  igual('empresa sem cadastro: vai a lista de sempre', G.relacaoDoDocumentoDoCadastro(9999, null, HOJE_R).desmarcados, []);
  // o teto do dia: a empresa com o checklist manda o mês inteiro em pacotes
  const cheio = { dia: '2026-12-29', porToken: { [TOKEN]: 50 } };
  const pedidoBom = { envio: { token: TOKEN } };
  igual('sem o checklist, o 51º arquivo do dia é descartado', R.decidirEnvio(pedidoBom, { linkExiste: true, contagem: cheio, dia: '2026-12-29' }), { acao: 'descartar', motivo: 'passou de 50 arquivos hoje' });
  igual('com o checklist ligado, o 51º entra', R.decidirEnvio(pedidoBom, { linkExiste: true, contagem: cheio, dia: '2026-12-29', comRelacao: true }), { acao: 'guardar' });
  igual('com o checklist, o teto é ' + R.LIMITE_ENVIOS_COM_RELACAO, R.decidirEnvio(pedidoBom, { linkExiste: true, contagem: { dia: '2026-12-29', porToken: { [TOKEN]: R.LIMITE_ENVIOS_COM_RELACAO } }, dia: '2026-12-29', comRelacao: true }).acao, 'descartar');
  igual('mudar só o visto muda o hash (o espelho regrava)', R.hashDoEspelho(relacao) === R.hashDoEspelho(Object.assign({}, relacao, { conferidos: [] })), false);
}

Promise.all(esperar).then(() => {
console.log(falhas ? '\n' + falhas + ' de ' + total + ' testes FALHARAM' : total + ' testes, todos passaram');
process.exit(falhas ? 1 : 0);
});
