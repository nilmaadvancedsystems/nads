import { semOutraEmpresa } from './whatsappAtendimento';
import { ehSoCumprimento } from './whatsappAtendimento';
import { describe, expect, it } from 'vitest';
import * as W from './whatsappAtendimento';
import {
  CHAVES_DESLIGADAS, chavesParaGravar, envioMaisRecente, lerChaves, lerMensagemRecebida, mensagemDasGuias, mensagemDoBoleto, mensagemDoMandei,
  numeroDoWhatsapp, numeroFormatado, passoDoAtendimento, pedidoParaCliente, pedidoRespondido, respostaParaGravar, textoDaResposta, textoDosDocumentos, textoSoltoDoProtocolo, VALIDADE_DO_PROTOCOLO_LOCAL_MS,
  desdeDasRespostas, esperaParaResponder, lerRespostaRecebida, linhaComChaves, mudancasDasChaves, respostasDoPedido,
  comHistorico, espera, CONVERSA_NOVA, MENU_DE_NOVO_MS, conversaComMensagem, idDaConversa, lerConversa, MAX_MENSAGENS_DA_CONVERSA, motivoParaNaoTranscrever, pedidoDaEquipe, transcricaoLimpa, mesesCitados, motivoDoFreioDaResposta, comCabecalho, nomeParaOCliente, vencimentoDoNome, avisosDoDia, conversouHaPouco, dataIso, informacoesDaEmpresa, envioDoArquivoRecebido, motivoParaNaoGuardar, nomeDoArquivoRecebido, textoDoArquivoRecebido, idDaTarefaDoWhatsapp, tarefaDoWhatsapp, especieDaGuia, conversaParaOClaude, documentosParaOClaude, historicoCom, MAX_HISTORICO, mesesParaProcurar, registrosDaPasta, respostaDoEscritor, INSTRUCOES_DO_CLAUDE, opcaoDoClaude, passoComOClaude, perguntaAoClaude, vaiAoClaude, vaiAIaQueCuida, A_IA_CUIDA, LIMITE_DA_PERGUNTA, TEXTO_NAO_ENTENDI, TEXTO_DE_ENCERRAR, TEXTO_DE_MAIS_ALGUMA, nomeDaEmpresa, saudacaoDoAtendimento, NOME_DO_ATENDIMENTO, MENU_VALE_MS, NUMERO_DO_ESCRITORIO, RESPOSTA_VALE_MS, TEXTO_DO_ESCRITORIO, TEXTO_FORA_DO_CADASTRO,
  ehFreioDoChip, aindaEspera, ESPERA_NO_FREIO_MS, mensagemDoDp, mesesPorExtenso, legendaDoArquivoDoDp, modeloIndisponivel, MODELOS_DA_TRANSCRICAO, wavMono16, pedidoDeCobranca, textoDaCobrancaDeDocumentos, TIPO_DA_COBRANCA, ehOkOuObrigado, passoDoOk, TEXTO_DE_ATE_LOGO, quandoAEquipeVolta, textoDoEscritorio, textoNaoEntendiEquipe, contarAudio, LIMITE_DE_AUDIOS_POR_DIA, LIMITE_DE_AUDIOS_POR_NUMERO,
  TEXTO_DO_ESCRITORIO_SEM_AVISO, semEquipeAoCliente, semFalarDaEquipe, PREFIXO_DA_RESPOSTA_AO_CLIENTE, ehTarefaDoWhatsapp, respostaAoClienteDaTarefa, textoDaRespostaDaTarefa, avisoDaEquipeAoCliente, acrescimoNaTarefa, descricaoComAcrescimo, avisoNoCelularDaEquipe, podeAvisarQuedaDoChip, avisoDaQuedaDoChip, avisoDoChipQueVoltou, avisoDaNotaBaixa, MAX_ITENS_PARA_A_EQUIPE, INSTRUCOES_DO_ESCRITOR,
  TIPO_DA_SIMULACAO, numeroDaSimulacao, pedidoDeSimulacao, saidaDoConteudo, avisosDaSimulacao, lerResultadoDaSimulacao, MAX_SAIDAS_DA_SIMULACAO,
  pedidoDeChamadoDoWhatsapp, perguntaDaAvaliacao, fotoVelha, notaDaAvaliacao, obrigadoPelaNota, contarNoDia, textoDoResumo, CONTAGEM_VAZIA, GRUPOS_DAS_CHAVES, CURTO_DA_CHAVE, CHAVES_DO_WHATSAPP, PAI_DA_CHAVE, chaveAparece, nivelDaChave,
  type EmpresaDoAtendimento,
} from './whatsappAtendimento';
import { pausaDoLote, tempoDigitando, escolhaPor, assinaturaDaMensagem } from './whatsappVariar';

const AGORA = Date.parse('2026-11-27T15:00:00.000Z');
const PADARIA: EmpresaDoAtendimento = { codigo: '123', nome: 'Padaria Boa', clienteId: 'c1' };
const MERCADO: EmpresaDoAtendimento = { codigo: '456', nome: 'Mercado Bom', clienteId: 'c2' };

describe('as chaves', () => {
  it('tudo desligado quando não tem nada ou vem lixo', () => {
    expect(lerChaves(undefined)).toEqual(CHAVES_DESLIGADAS);
    expect(lerChaves({ guias: 'sim', liberado: 1, empresaDeTeste: 'abc' })).toEqual(CHAVES_DESLIGADAS);
  });
  it('só true liga; a empresa de teste é um código', () => {
    const c = lerChaves({ guias: true, liberado: true, empresaDeTeste: ' 123 ', atualizadoPor: 'Ana' });
    expect(c.guias).toBe(true);
    expect(c.liberado).toBe(true);
    expect(c.boletos).toBe(false);
    expect(c.empresaDeTeste).toBe('123');
  });
  it('grava só os campos conhecidos e recusa código estranho', () => {
    const g = chavesParaGravar({ ...CHAVES_DESLIGADAS, mandei: true, empresaDeTeste: '77' }, 'Ana', '2026-11-27T15:00:00.000Z');
    expect(Object.keys(g).sort()).toEqual(['arquivos', 'atualizadoEm', 'atualizadoPor', 'audio', 'autoatendimento', 'avaliacao', 'avisoBoleto', 'avisoCertificado', 'avisoEnvios', 'avisoGuias', 'avisoPedidos', 'boletos', 'chamados', 'cobranca', 'conversas', 'documentosDp', 'empresaDeTeste', 'enquetes', 'equipe', 'guias', 'ia', 'iaCuida', 'liberado', 'mandei', 'numerosDeTeste', 'pixNasGuias', 'respostas', 'resumoDoDia', 'tarefaDaEquipe']);
    expect(g.mandei).toBe(true);
    expect(() => chavesParaGravar({ ...CHAVES_DESLIGADAS, empresaDeTeste: 'x1' }, 'Ana', '')).toThrow(/código/);
  });
});

describe('o número e a trava', () => {
  it('55 + DDD + número', () => {
    expect(numeroDoWhatsapp('(38) 99999-1234')).toBe('5538999991234');
    expect(numeroDoWhatsapp('123')).toBe('');
    // o 0 da operadora na frente sai (09/12/2026)
    expect(numeroDoWhatsapp('011 4140-7108')).toBe('551141407108');
    expect(numeroDoWhatsapp('0 38 99999-1234')).toBe('5538999991234');
    expect(numeroFormatado(NUMERO_DO_ESCRITORIO)).toBe('(38) 9138-3638');
  });
  it('trava fechada: vai ao escritório como TESTE, dizendo para quem iria', () => {
    const p = pedidoParaCliente({ telefone: '38999991234', cliente: 'Padaria Boa', texto: 'Olá' }, false);
    expect(p).toEqual({ para: NUMERO_DO_ESCRITORIO, texto: '[TESTE: iria para Padaria Boa, (38) 99999-1234]\n\nOlá', teste: true });
  });
  it('trava aberta: vai ao cliente; sem telefone, nada', () => {
    expect(pedidoParaCliente({ telefone: '38999991234', cliente: 'Padaria Boa', texto: 'Olá' }, true)).toEqual({ para: '5538999991234', texto: 'Olá', teste: false });
    expect(pedidoParaCliente({ telefone: '', cliente: 'Padaria Boa', texto: 'Olá' }, true)).toBeNull();
  });
});

describe('as mensagens', () => {
  it('guias: com o menu ligado, ensina a pedir; sem ele, convida a responder', () => {
    const com = mensagemDasGuias({ cliente: 'Padaria Boa', competencia: '2026-10', link: 'https://x/guias' }, true);
    expect(com).toContain('Padaria Boa');
    expect(com).toMatch(/guias de outubro de 2026 .*Área do Cliente: https:\/\/x\/guias/);
    expect(com).toContain('MENU');
    expect(mensagemDasGuias({ cliente: '', competencia: '', link: '' }, false)).toMatch(/por aqui|responda|responder/i);
  });
  it('boleto: mês, valor e vencimento', () => {
    const m = mensagemDoBoleto({ cliente: 'Padaria Boa', competencia: '2026-11', valor: 850.5, vencimento: '2026-12-10' }, false);
    expect(m).toContain('Padaria Boa');
    expect(m).toMatch(/boleto dos honorários( contábeis)? de novembro de 2026, no valor de R\$\s?850,50, com vencimento em 10\/12\/2026\./);
  });
  it('Mandei: o número do pedido e o link', () => {
    const m = mensagemDoMandei({ cliente: 'Padaria Boa', numero: '#0003', link: 'https://cliente/mandei/ABC' }, false);
    expect([m.includes('(pedido #0003)'), m.includes('https://cliente/mandei/ABC'), m.includes('Padaria Boa')]).toEqual([true, true, true]);
  });
});

// mensagens de exemplo como a Baileys entrega no messages.upsert
const msg = (message: unknown, key: Record<string, unknown> = {}) => ({
  key: { remoteJid: '5538999991234@s.whatsapp.net', fromMe: false, id: 'ABC1', ...key }, messageTimestamp: 1795000000, message,
});

describe('a mensagem que chega', () => {
  it('texto simples e texto com link', () => {
    expect(lerMensagemRecebida(msg({ conversation: 'oi' }))).toEqual({ id: 'ABC1', numero: '5538999991234', em: new Date(1795000000 * 1000).toISOString(), tipo: 'texto', texto: 'oi', arquivo: '' });
    expect(lerMensagemRecebida(msg({ extendedTextMessage: { text: 'segue' } }))?.texto).toBe('segue');
  });
  it('PDF, foto e áudio', () => {
    expect(lerMensagemRecebida(msg({ documentMessage: { fileName: 'extrato.pdf', mimetype: 'application/pdf', caption: 'outubro' } }))).toMatchObject({ tipo: 'pdf', arquivo: 'extrato.pdf', texto: 'outubro' });
    expect(lerMensagemRecebida(msg({ documentWithCaptionMessage: { message: { documentMessage: { fileName: 'a.xlsx', mimetype: 'x' } } } }))).toMatchObject({ tipo: 'documento', arquivo: 'a.xlsx' });
    expect(lerMensagemRecebida(msg({ imageMessage: { caption: 'nota' } }))).toMatchObject({ tipo: 'imagem', texto: 'nota' });
    expect(lerMensagemRecebida(msg({ audioMessage: {} }))).toMatchObject({ tipo: 'audio' });
  });
  it('mensagem temporária e contato novo (LID, com o telefone ao lado)', () => {
    expect(lerMensagemRecebida(msg({ ephemeralMessage: { message: { conversation: '1' } } }))?.texto).toBe('1');
    expect(lerMensagemRecebida(msg({ conversation: 'oi' }, { remoteJid: '1234567@lid', remoteJidAlt: '5538988887777@s.whatsapp.net' }))?.numero).toBe('5538988887777');
    expect(lerMensagemRecebida(msg({ conversation: 'oi' }, { remoteJid: '1234567@lid' }))).toBeNull();
  });
  it('não é de cliente: nossa, de grupo, status, reação', () => {
    expect(lerMensagemRecebida(msg({ conversation: 'oi' }, { fromMe: true }))).toBeNull();
    expect(lerMensagemRecebida(msg({ conversation: 'oi' }, { remoteJid: '123-456@g.us' }))).toBeNull();
    expect(lerMensagemRecebida(msg({ conversation: 'oi' }, { remoteJid: 'status@broadcast' }))).toBeNull();
    expect(lerMensagemRecebida(msg({ reactionMessage: { text: '👍' } }))).toBeNull();
    expect(lerMensagemRecebida(null)).toBeNull();
  });
});

describe('as respostas', () => {
  const conversas = {
    '5538999991234': { caminho: 'solicitacoesEmail/p2', em: AGORA - 3600000 },
    '553899991234': { caminho: 'solicitacoesEmail/p1', em: AGORA - 2 * 3600000 },
    '5538988887777': { caminho: 'solicitacoesEmail/velho', em: AGORA - RESPOSTA_VALE_MS - 1 },
  };
  it('a resposta vai para o último pedido mandado ao número (com ou sem o 9)', () => {
    expect(pedidoRespondido(conversas, '553899991234', AGORA)).toBe('solicitacoesEmail/p2');
    expect(pedidoRespondido(conversas, '5538988887777', AGORA)).toBeNull();
    expect(pedidoRespondido(conversas, '5511911112222', AGORA)).toBeNull();
  });
  it('grava curto e mostra em poucas palavras', () => {
    const r = respostaParaGravar({ id: 'x', numero: '1', em: '', tipo: 'pdf', texto: ' ' + 'a'.repeat(2000), arquivo: 'extrato.pdf' }, '2026-11-27T15:00:00.000Z');
    expect(r.em).toBe('2026-11-27T15:00:00.000Z');
    expect(r.texto.length).toBe(1000);
    expect(textoDaResposta({ tipo: 'pdf', arquivo: 'extrato.pdf', texto: '' })).toBe('mandou um PDF (extrato.pdf)');
    expect(textoDaResposta({ tipo: 'texto', texto: 'ok, mando amanhã' })).toBe('ok, mando amanhã');
  });
});

describe('o autoatendimento', () => {
  it('número fora do cadastro: o robô não responde nada (30/11/2026)', () => {
    const p = passoDoAtendimento(null, 'oi', [], AGORA);
    expect([p.responder, p.acao]).toEqual(['', null]);
    expect(passoDoAtendimento(p.conversa, 'menu', [], AGORA + 86400000).responder).toBe('');
    expect(TEXTO_FORA_DO_CADASTRO).toBeTruthy();
  });
  it('uma empresa: menu, opção e o pedido ao robô', () => {
    const p1 = passoDoAtendimento(null, 'Bom dia!', [PADARIA], AGORA);
    expect(p1.responder).toContain('1️⃣ Guias do mês');
    expect(p1.conversa.etapa).toBe('menu');
    const p2 = passoDoAtendimento(p1.conversa, ' 2 ', [PADARIA], AGORA + 60000);
    expect(p2.acao).toEqual({ tipo: 'boleto', empresa: PADARIA });
    expect(p2.responder).toBe('');
    // depois de atender, outro número da lista vale direto (sem repetir o menu)
    // o 4 é o Fiscal (10/12/2026, um número só): o robô abre o protocolo e manda ele mesmo o texto
    const p3 = passoDoAtendimento(p2.conversa, '4', [PADARIA], AGORA + 120000);
    expect(p3.acao).toEqual({ tipo: 'escritorio', empresa: PADARIA, setor: 'fiscal' });
    expect(p3.responder).toBe('');
  });
  it('falar com o escritório responde e avisa a equipe', () => {
    const p1 = passoDoAtendimento(null, 'menu', [PADARIA], AGORA);
    // os três setores: 4 Fiscal, 5 Contábil, 6 DP (10/12/2026)
    expect(['4', '5', '6'].map(n => passoDoAtendimento(p1.conversa, n, [PADARIA], AGORA + 1000).acao?.setor)).toEqual(['fiscal', 'contabil', 'dp']);
    const p2 = passoDoAtendimento(p1.conversa, '5', [PADARIA], AGORA + 1000);
    expect(p2.responder).toBe('');
    expect(p2.acao?.tipo).toBe('escritorio');
    expect(passoDoAtendimento(p1.conversa, '7', [PADARIA], AGORA + 1000).acao).toBeNull();
  });
  it('mais de uma empresa: pergunta qual antes do menu', () => {
    const p1 = passoDoAtendimento(null, 'oi', [PADARIA, MERCADO], AGORA);
    expect(p1.responder).toContain('2️⃣ Mercado Bom');
    expect(p1.conversa.etapa).toBe('empresa');
    const p2 = passoDoAtendimento(p1.conversa, '2', [PADARIA, MERCADO], AGORA + 1000);
    expect(p2.responder).toContain('atendimento de *Mercado Bom*');
    const p3 = passoDoAtendimento(p2.conversa, '1', [PADARIA, MERCADO], AGORA + 2000);
    expect(p3.acao).toEqual({ tipo: 'guias', empresa: MERCADO });
  });
  it('opção fora da lista mostra o menu de novo; depois de 30 min, o número reabre o menu', () => {
    const p1 = passoDoAtendimento(null, 'oi', [PADARIA], AGORA);
    expect(passoDoAtendimento(p1.conversa, '9', [PADARIA], AGORA + 1000).acao).toBeNull();
    const tarde = passoDoAtendimento(p1.conversa, '1', [PADARIA], AGORA + MENU_VALE_MS + 1);
    expect(tarde.acao).toBeNull();
    expect(tarde.responder).toContain('Escolha uma opção');
  });
  it('texto solto depois de atender não repete o menu nem atrapalha quem responde a uma mensagem do robô', () => {
    const p1 = passoDoAtendimento(null, 'oi', [PADARIA], AGORA);
    const p2 = passoDoAtendimento(p1.conversa, '1', [PADARIA], AGORA + 30000);
    expect(passoDoAtendimento(p2.conversa, 'obrigado', [PADARIA], AGORA + 60000).responder).toBe('');
    expect(passoDoAtendimento(p2.conversa, 'obrigado', [PADARIA], AGORA + 30000 + MENU_DE_NOVO_MS + 1).responder).toContain('Escolha uma opção');
    expect(passoDoAtendimento({ ...CONVERSA_NOVA }, 'mando amanhã', [PADARIA], AGORA, AGORA - 3600000).responder).toBe('');
    // "menu" sempre abre
    expect(passoDoAtendimento({ ...CONVERSA_NOVA }, 'MENU', [PADARIA], AGORA, AGORA - 60000).responder).toContain('Escolha uma opção');
  });
  it('depois de uma opção, o texto solto: quieto sem o Claude; o "não entendi" quando o Claude não respondeu (18/12/2026)', () => {
    const p1 = passoDoAtendimento(null, 'menu', [PADARIA], AGORA, AGORA - 60000);
    const p2 = passoDoAtendimento(p1.conversa, '1', [PADARIA], AGORA + 30000, AGORA - 60000);
    // sem o Claude: segue quieto, como antes ("vou conferir" depois do documento não puxa o menu)
    expect(passoDoAtendimento(p2.conversa, 'vou conferir e te falo', [PADARIA], AGORA + 60000, AGORA - 60000).responder).toBe('');
    // o texto foi ao Claude e ele não respondeu (o PC desligado): o "não entendi" com o menu, sem contar para chamar a equipe
    const solto = passoDoAtendimento(p2.conversa, 'torra torra?', [PADARIA], AGORA + 60000, AGORA - 60000, { comClaude: true, claudeCalou: true });
    expect(solto.responder.startsWith(TEXTO_NAO_ENTENDI)).toBe(true);
    expect(solto.responder).toContain('Padaria Boa');
    expect(solto.conversa.invalidas).toBe(0);
    // o "obrigado" continua sem resposta, mesmo com o Claude calado
    expect(passoDoAtendimento(p2.conversa, 'obrigado', [PADARIA], AGORA + 60000, AGORA - 60000, { claudeCalou: true }).responder).toBe('');
  });
  it('com o protocolo aberto, o texto solto fica com quem cuida dele: sem "não entendi" (19/12/2026)', () => {
    const p1 = passoDoAtendimento(null, 'menu', [PADARIA], AGORA, AGORA - 60000);
    const p2 = passoDoAtendimento(p1.conversa, '5', [PADARIA], AGORA + 30000, AGORA - 60000);
    const aberto = { ...p2.conversa, protocolo: { numero: '2026-000001', em: AGORA } };
    const solto = passoDoAtendimento(aberto, 'é sobre a nota 123', [PADARIA], AGORA + 60000, AGORA - 60000, { comClaude: true, claudeCalou: true });
    // o passo em si não conhece o protocolo: quem corta antes é o textoSoltoDoProtocolo (um caminho só)
    expect(solto.responder).toContain('Escolha');
    expect(textoSoltoDoProtocolo(aberto, 'é sobre a nota 123', AGORA + 60000)).toBe(true);
    // menu e agradecimento seguem o caminho de sempre; sem protocolo, nada muda
    // 19/12/2026: a resposta só com número fica com quem cuida (era o menu ou a opção 3, os documentos do DP)
    for (const so of ['3', '1', '1.500,00', '12345678000190', '??']) expect(textoSoltoDoProtocolo(aberto, so, AGORA + 864e5)).toBe(true);
    // o número escolhe a opção só se o cliente pediu o menu depois do protocolo, e dentro da validade do menu
    const comMenu = { ...aberto, menuEm: AGORA + 120000 };
    expect(textoSoltoDoProtocolo(comMenu, '1', AGORA + 180000)).toBe(false);
    expect(textoSoltoDoProtocolo(comMenu, '1', AGORA + 120000 + MENU_VALE_MS)).toBe(true);
    expect(textoSoltoDoProtocolo(comMenu, 'é sobre a nota 123', AGORA + 180000)).toBe(true);
    // 19/12/2026: o receber renova o `em` a cada mensagem; o menu pedido com "oi" depois da abertura continua valendo
    const renovado = { ...aberto, protocolo: { numero: '2026-000001', em: AGORA + 180000, abertoEm: AGORA }, menuEm: AGORA + 120000 };
    expect(textoSoltoDoProtocolo(renovado, '1', AGORA + 180000)).toBe(false);
    // o menu de antes da abertura não vale: o número fica com quem cuida
    expect(textoSoltoDoProtocolo({ ...renovado, menuEm: AGORA - 1000 }, '1', AGORA + 180000)).toBe(true);
    expect(textoSoltoDoProtocolo(aberto, '', AGORA + 60000)).toBe(false);
    expect(textoSoltoDoProtocolo(aberto, 'menu', AGORA + 60000)).toBe(false);
    expect(textoSoltoDoProtocolo(aberto, 'obrigado', AGORA + 60000)).toBe(false);
    expect(textoSoltoDoProtocolo(p2.conversa, 'é sobre a nota 123', AGORA + 60000)).toBe(false);
    // passados 3 dias, o protocolo guardado deixa de valer
    expect(textoSoltoDoProtocolo(aberto, 'é sobre a nota 123', AGORA + VALIDADE_DO_PROTOCOLO_LOCAL_MS + 1)).toBe(false);
  });
  it('não entendeu: pede de novo sem culpar e, na 2ª vez, chama a equipe', () => {
    const p1 = passoDoAtendimento(null, 'oi', [PADARIA], AGORA);
    const p2 = passoDoAtendimento(p1.conversa, 'quero a guia do das', [PADARIA], AGORA + 10000);
    expect(p2.responder.startsWith(TEXTO_NAO_ENTENDI)).toBe(true);
    expect(p2.responder).toContain('1️⃣ Guias do mês');
    expect(p2.acao).toBeNull();
    const p3 = passoDoAtendimento(p2.conversa, '9', [PADARIA], AGORA + 20000);
    expect(p3.responder).toBe('');
    expect(p3.acao).toEqual({ tipo: 'escritorio', empresa: PADARIA, naoEntendi: true });
    // um número certo depois de um errado zera a conta
    const p4 = passoDoAtendimento(p2.conversa, '2', [PADARIA], AGORA + 20000);
    expect(p4.acao?.tipo).toBe('boleto');
    expect(p4.conversa.invalidas).toBe(0);
  });
  it('o 0 encerra', () => {
    const p1 = passoDoAtendimento(null, 'oi', [PADARIA], AGORA);
    const p2 = passoDoAtendimento(p1.conversa, '0', [PADARIA], AGORA + 10000);
    expect(p2.responder).toBe(TEXTO_DE_ENCERRAR);
    expect(p2.conversa.etapa).toBe('');
    expect(passoDoAtendimento(p2.conversa, 'valeu', [PADARIA], AGORA + 20000).responder).toBe('');
  });
});

describe('o jeito do menu', () => {
  it('o nome, a saudação pela hora de Brasília e o nome da empresa sem tudo em maiúsculas', () => {
    expect(NOME_DO_ATENDIMENTO).toBe('Sona');
    expect(saudacaoDoAtendimento(Date.parse('2026-11-27T11:00:00.000Z'))).toBe('Bom dia');     // 8h
    expect(saudacaoDoAtendimento(Date.parse('2026-11-27T18:00:00.000Z'))).toBe('Boa tarde');   // 15h
    expect(saudacaoDoAtendimento(Date.parse('2026-11-27T23:30:00.000Z'))).toBe('Boa noite');   // 20h30
    expect(nomeDaEmpresa('TORIBA TECNOLOGIA E GESTAO EMPRESARIAL LTDA')).toBe('Toriba Tecnologia e Gestao Empresarial LTDA');
    expect(nomeDaEmpresa('padaria do joão me')).toBe('Padaria do João ME');
  });
  it('o menu: título em negrito, opções com emoji, o 0 e o lembrete do menu', () => {
    const m = passoDoAtendimento(null, 'oi', [PADARIA], Date.parse('2026-11-27T13:00:00.000Z')).responder;
    expect(m.startsWith('*Sona*\n\nBom dia! 👋 Você está no atendimento de *Padaria Boa*.')).toBe(true);
    expect(m).toContain('*Escolha uma opção* e responda só com o número:');
    expect(m).toContain('3️⃣ Documentos dos funcionários _(folha, holerites, férias)_\n4️⃣ Falar sobre notas fiscais _(impostos, guias, certidões)_\n5️⃣ Falar sobre balancete _(balanço, extratos, contabilidade)_\n6️⃣ Falar sobre funcionários _(admissão, férias, rescisão)_\n\n0️⃣ Encerrar');
    expect(m).toContain('digite *menu*');
    expect(m).not.toContain('Se preferir, escreva');
  });
  it('com o Claude ligado, o menu tem a dica de escrever (30/11/2026)', () => {
    const m = passoDoAtendimento(null, 'oi', [PADARIA], Date.parse('2026-11-27T13:00:00.000Z'), 0, { comClaude: true }).responder;
    expect(m).toContain('✍️ Se preferir, escreva o que precisa');
    expect(m.endsWith('_A qualquer momento, digite *menu* para voltar aqui._')).toBe(true);
  });
});

describe('os documentos do autoatendimento', () => {
  it('o envio mais recente com arquivo, até 5', () => {
    const r = envioMaisRecente([
      { competencia: '2026-09', enviadoEm: '2026-10-05', arquivos: [{ nome: 'a', id: '1' }] },
      { competencia: '2026-10', enviadoEm: '2026-11-05', arquivos: [] },
      { competencia: '2026-10', enviadoEm: '2026-11-04', arquivos: Array.from({ length: 7 }, (_, i) => ({ nome: 'g' + i, id: String(i) })) },
    ]);
    expect(r?.competencia).toBe('2026-10');
    expect(r?.arquivos.length).toBe(5);
    expect(envioMaisRecente([])).toBeNull();
  });
  it('o texto antes dos arquivos e o "não achei"', () => {
    expect(textoDosDocumentos('guias', PADARIA, { competencia: '2026-10', enviadoEm: '', arquivos: [{ nome: 'a', id: '1' }, { nome: 'b', id: '2' }] }))
      .toBe('Seguem as guias de Padaria Boa (outubro de 2026), 2 arquivos.\n\n' + TEXTO_DE_MAIS_ALGUMA);
    expect(textoDosDocumentos('boleto', PADARIA, { competencia: '2026-11', enviadoEm: '', arquivos: [{ nome: 'a', id: '1' }] })).toBe('Segue o boleto de honorários de Padaria Boa (novembro de 2026).\n\n' + TEXTO_DE_MAIS_ALGUMA);
    expect(textoDosDocumentos('dp', PADARIA, null)).toMatch(/^Não achamos os documentos do DP de Padaria Boa/);
    // 19/12/2026: o número da opção do setor que cuida do documento
    expect(textoDosDocumentos('guias', PADARIA, null)).toContain('responda *4* para falar com a nossa equipe');
    expect(textoDosDocumentos('boleto', PADARIA, null)).toContain('responda *6* para falar com a nossa equipe');
    expect(textoDosDocumentos('dp', PADARIA, null)).toContain('responda *6* para falar com a nossa equipe');
  });
});

describe('as respostas na tela', () => {
  it('o mapa r1, r2... em ordem, sem lixo', () => {
    const r = respostasDoPedido({ r10: { em: 'c', tipo: 'texto', texto: 'dez' }, r2: { em: 'b', tipo: 'pdf', texto: '', arquivo: 'x.pdf' }, r1: { em: 'a', tipo: 'xx', texto: 'um' }, outro: { em: 'z' } });
    expect(r.map(x => x.em)).toEqual(['a', 'b', 'c']);
    expect(r[0].tipo).toBe('outro');
    expect(r[1].arquivo).toBe('x.pdf');
    expect(respostasDoPedido(null)).toEqual([]);
  });
  it('o pedido respondido e o pedido para falar com o escritório', () => {
    const boleto = lerRespostaRecebida('p1', { tipo: 'whatsapp', origem: 'boleto', clienteNome: 'Padaria Boa', teste: true, respondidoEm: '2026-11-27T15:00:00.000Z', ultimaResposta: 'pago', respostas: { r1: { em: 'x', tipo: 'texto', texto: 'pago' } } });
    expect([boleto.empresa, boleto.origem, boleto.teste, boleto.ultima, boleto.numero]).toEqual(['Padaria Boa', 'Boleto de honorários', true, 'pago', '']);
    const extratos = lerRespostaRecebida('p2', { tipo: 'whatsapp', clienteNome: 'Mercado', respostas: { r1: { tipo: 'pdf', arquivo: 'extrato.pdf' } } });
    expect([extratos.origem, extratos.ultima]).toEqual(['Pedir extratos', 'mandou um PDF (extrato.pdf)']);
    const esc = lerRespostaRecebida('p3', { tipo: 'whatsapp-recebida', origem: 'autoatendimento', pedeEscritorio: true, empresa: 'Padaria Boa', numero: '5538999991234', ultimaResposta: 'pediu para falar com o escritório' });
    expect([esc.origem, esc.pedeEscritorio, esc.numero]).toEqual(['Autoatendimento', true, '(38) 99999-1234']);
  });
  it('lê os últimos 7 dias', () => {
    expect(desdeDasRespostas(new Date(AGORA))).toBe('2026-11-20T15:00:00.000Z');
  });
});

describe('a confirmação das chaves', () => {
  it('só o que mudou, de → para', () => {
    expect(mudancasDasChaves(CHAVES_DESLIGADAS, { ...CHAVES_DESLIGADAS, liberado: true, empresaDeTeste: '123' }))
      .toEqual(['Liberar para clientes: desligada → ligada', 'Empresa de teste: nenhuma → 123']);
    expect(mudancasDasChaves(CHAVES_DESLIGADAS, CHAVES_DESLIGADAS)).toEqual([]);
  });
});

describe('os números de teste a mais (no banco, não no código)', () => {
  it('só telefone válido, sem repetir (com ou sem o 9), até 5', () => {
    expect(lerChaves({ numerosDeTeste: ['(38) 98888-7777', '3888887777', 'abc', 5] }).numerosDeTeste).toEqual(['5538988887777']);
    expect(() => chavesParaGravar({ ...CHAVES_DESLIGADAS, numerosDeTeste: ['123'] }, 'Ana', '')).toThrow(/inválido/);
  });
  it('com a trava fechada, o telefone do cadastro que é de teste recebe direto', () => {
    expect(pedidoParaCliente({ telefone: '38988887777', cliente: 'Empresa de teste', texto: 'Olá' }, false, ['5538988887777']))
      .toEqual({ para: '5538988887777', texto: 'Olá', teste: true });
  });
  it('aparece na confirmação', () => {
    expect(mudancasDasChaves(CHAVES_DESLIGADAS, { ...CHAVES_DESLIGADAS, numerosDeTeste: ['5538988887777'] })).toEqual(['Números de teste a mais: nenhum → (38) 98888-7777']);
  });
});

describe('a espera do autoatendimento e o registro', () => {
  it('responde a quem escreveu em 3 a 8 segundos', () => {
    expect(esperaParaResponder(0, AGORA, 0.5)).toBe(0);
    expect(esperaParaResponder(AGORA, AGORA, 0)).toBe(1500);
    expect(esperaParaResponder(AGORA, AGORA, 1)).toBe(4000);
    expect(esperaParaResponder(AGORA - 60000, AGORA, 1)).toBe(0);
  });
  it('engole só as linhas com as chaves da criptografia', () => {
    expect(linhaComChaves('Closing session:')).toBe(true);
    expect(linhaComChaves('Opening session:')).toBe(true);
    expect(linhaComChaves('Session error:Error: Bad MAC')).toBe(true);
    expect(linhaComChaves('whatsapp: conectado')).toBe(false);
    expect(linhaComChaves({ a: 1 })).toBe(false);
  });
});

describe('o Claude do escritório entendendo o cliente', () => {
  it('só o texto livre vai ao Claude', () => {
    expect(vaiAoClaude('me manda o DAS de outubro')).toBe(true);
    expect(vaiAoClaude('2')).toBe(false);
    expect(vaiAoClaude('menu')).toBe(false);
    expect(vaiAoClaude('Bom dia')).toBe(false);
    expect(vaiAoClaude('👍')).toBe(false);
  });
  it('a pergunta nunca passa do limite do PC, e a mensagem nova nunca é cortada (21/12/2026)', () => {
    const longa = 'x'.repeat(390);
    const historico = Array.from({ length: 8 }, (_, i) => ({ de: i % 2 ? 'robo' as const : 'cliente' as const, texto: longa }));
    const documentos = Array.from({ length: 40 }, (_, i) => ({ id: 'i' + i, codigo: 'D' + (i + 1), tipo: 'guia' as const, nome: 'DAS Novembro 2026 - Uma Empresa Com Nome Comprido LTDA ' + i + '.pdf', competencia: '2026-11' }));
    const p = conversaParaOClaude({ empresa: 'X', agora: Date.now(), documentos, historico, recebido: 'preciso do balancete de novembro', informacoes: Array(20).fill(longa), cuidaDeTudo: true });
    expect(p.length).toBeLessThanOrEqual(LIMITE_DA_PERGUNTA);
    expect(p.endsWith('<<<\npreciso do balancete de novembro\n>>>')).toBe(true);
    // a curta continua inteira, com o jeito de escrever
    expect(conversaParaOClaude({ empresa: 'X', agora: Date.now(), documentos: [], historico: [], recebido: 'oi' })).toContain('JEITO DE ESCREVER');
  });
  it('com a IA cuidando (iaCuida), o cumprimento também vai a ela; o menu e o número não', () => {
    expect(['Bom dia', 'oi', 'preciso de um balancete', 'menu', 'Menu', '2', '👍'].map(t => vaiAIaQueCuida(t))).toEqual([true, true, true, false, false, false, false]);
    expect(conversaParaOClaude({ empresa: 'X', agora: Date.now(), documentos: [], historico: [], recebido: 'oi', cuidaDeTudo: true })).toContain(A_IA_CUIDA);
    expect(conversaParaOClaude({ empresa: 'X', agora: Date.now(), documentos: [], historico: [], recebido: 'oi' })).not.toContain(A_IA_CUIDA);
  });
  it('a pergunta leva a empresa e o texto, sem números longos', () => {
    const p = perguntaAoClaude('meu cpf é 12345678901, cadê o boleto?', 'PADARIA BOA LTDA');
    expect(p).toContain('Empresa: Padaria Boa LTDA');
    expect(p).toContain('meu cpf é [número], cadê o boleto?');
    expect(INSTRUCOES_DO_CLAUDE).toContain('2 = Boleto de honorários');
  });
  it('a resposta do Claude vira a opção; o resto é null', () => {
    expect(opcaoDoClaude('{"opcao": 1}')).toBe(1);
    expect(opcaoDoClaude('Claro! {"opcao":3}')).toBe(3);
    expect(opcaoDoClaude('{"opcao": 0}')).toBe(0);
    expect(opcaoDoClaude('{"opcao": null}')).toBeNull();
    expect(opcaoDoClaude('{"opcao": 9}')).toBeNull();
    expect(opcaoDoClaude('não sei')).toBeNull();
  });
  it('a opção do Claude é atendida como o número digitado', () => {
    const p = passoComOClaude(null, 1, [PADARIA], AGORA);
    expect(p?.acao).toEqual({ tipo: 'guias', empresa: PADARIA });
    expect(passoComOClaude(null, 5, [PADARIA], AGORA)?.acao).toEqual({ tipo: 'escritorio', empresa: PADARIA, setor: 'contabil' });
    // o "obrigado" (0) com a conversa aberta não responde; sem conversa, abre o menu
    const aberto = passoDoAtendimento(null, 'oi', [PADARIA], AGORA).conversa;
    expect(passoComOClaude(aberto, 0, [PADARIA], AGORA + 60000)?.responder).toBe('');
    expect(passoComOClaude(null, 0, [PADARIA], AGORA)?.responder).toContain('Escolha uma opção');
    // com mais de uma empresa e nenhuma escolhida, o Claude não decide
    expect(passoComOClaude(null, 1, [PADARIA, MERCADO], AGORA)).toBeNull();
  });
});

describe('os documentos da pasta do Drive', () => {
  it('os meses a olhar, do atual para trás', () => {
    expect(mesesParaProcurar(Date.parse('2026-01-15T12:00:00Z'))).toEqual(['2026-01', '2025-12', '2025-11']);
  });
  it('a lista do mês vira registro; o que o DP tirou não vai', () => {
    const doc = { clientes: { '123': { arquivos: [{ i: 'a1', n: 'HOLERITE.pdf' }, { i: 'a2', n: 'FGTS.pdf' }, { n: 'sem id' }] }, '456': { arquivos: [{ i: 'x', n: 'outro' }] } } };
    const fora = { clientes: { '123': { arquivos: ['a2'] } } };
    expect(registrosDaPasta([{ competencia: '2026-11', doc, fora }], '123')).toEqual([{ competencia: '2026-11', enviadoEm: '', arquivos: [{ nome: 'HOLERITE.pdf', id: 'a1' }] }]);
    expect(registrosDaPasta([{ competencia: '2026-11', doc, fora: { clientes: { '123': { tudo: true } } } }], '123')).toEqual([]);
    expect(registrosDaPasta([{ competencia: '2026-11', doc: null }], '123')).toEqual([]);
  });
  it('no mesmo mês, o já enviado ganha da pasta', () => {
    const r = envioMaisRecente([
      { competencia: '2026-11', enviadoEm: '', arquivos: [{ nome: 'da pasta', id: 'p' }] },
      { competencia: '2026-11', enviadoEm: '2026-12-01', arquivos: [{ nome: 'enviado', id: 'e' }] },
    ]);
    expect(r?.arquivos[0].nome).toBe('enviado');
  });
});

describe('o Claude escrevendo a resposta', () => {
  const docs = documentosParaOClaude([
    { tipo: 'guia', registros: [
      { competencia: '2026-10', enviadoEm: '', arquivos: [{ nome: '10-2026.pdf', id: 'das10' }, { nome: '10-2026 - DAE ICMS - VALOR R$344,12.pdf', id: 'dae10' }] },
      { competencia: '2026-11', enviadoEm: '', arquivos: [{ nome: '11-2026.pdf', id: 'das11' }] },
    ] },
    { tipo: 'boleto', registros: [{ competencia: '2026-11', enviadoEm: 'x', arquivos: [{ nome: 'Boleto.pdf', id: 'b1' }] }] },
  ]);
  it('a lista com os códigos, do mês mais novo, sem o id', () => {
    expect(docs.map(d => d.codigo + ':' + d.id)).toEqual(['D1:das11', 'D2:das10', 'D3:dae10', 'D4:b1']);
    const p = conversaParaOClaude({ empresa: 'DORNAS HAVANA LTDA - ME', agora: AGORA, documentos: docs, historico: [{ de: 'cliente', texto: 'oi' }, { de: 'robo', texto: 'Olá!' }], recebido: 'quero o das, meu cpf 12345678901' });
    expect(p).toContain('Empresa: Dornas Havana LTDA - ME');
    expect(p).toContain('D3 | Guia DAE ICMS | outubro de 2026 | 10-2026 - DAE ICMS - VALOR R$344,12.pdf');
    expect(p).toContain('D1 | Guia DAS | novembro de 2026 | 11-2026.pdf');
    expect(especieDaGuia('10-2026 - DARF INSS - VALOR R$10,00 - VENCIMENTO 20-11-2026.pdf')).toBe('DARF INSS');
    expect(especieDaGuia('extrato.pdf')).toBe('');
    expect(p).toContain('Cliente: oi\nAtendimento: Olá!');
    expect(p).toContain('quero o das, meu cpf [número]');
    expect(p).not.toContain('das11');
    const comValor = conversaParaOClaude({ empresa: 'X', agora: AGORA, documentos: [{ ...docs[0], valor: 'R$1.234,56', vencimento: '20/12/2026' }], historico: [], recebido: 'que dia vence' });
    expect(comValor).toContain('D1 | Guia DAS | novembro de 2026 | 11-2026.pdf | valor R$1.234,56 | vence 20/12/2026');
  });
  it('a resposta: o texto e só os documentos que existem', () => {
    const r = respostaDoEscritor('{"resposta": "Segue o DAS de novembro!", "documentos": ["D1", "D9", "d1"], "equipe": false}', docs);
    expect(r?.resposta).toBe('Segue o DAS de novembro!');
    expect(r?.documentos.map(d => d.id)).toEqual(['das11']);
    expect(respostaDoEscritor('Claro! {"resposta": "A equipe vai ver.", "documentos": [], "equipe": true}', docs)?.equipe).toBe(true);
    expect(respostaDoEscritor('{"resposta": ""}', docs)).toBeNull();
    expect(respostaDoEscritor('não é json', docs)).toBeNull();
  });
  it('o histórico guarda só as últimas falas', () => {
    let h: { de: 'cliente' | 'robo'; texto: string }[] = [];
    for (let i = 0; i < MAX_HISTORICO + 4; i++) h = historicoCom(h, { de: 'cliente', texto: 'f' + i });
    expect(h.length).toBe(MAX_HISTORICO);
    expect(h[0].texto).toBe('f4');
  });
});

describe('a tarefa para a equipe', () => {
  it('uma por empresa por dia, com o motivo e as falas', () => {
    expect(idDaTarefaDoWhatsapp('590', Date.parse('2026-11-27T23:30:00Z'))).toBe('whatsapp-590-20261127');
    const t = tarefaDoWhatsapp(
      { empresa: { codigo: '590', nome: 'TORIBA TECNOLOGIA LTDA', clienteId: 'c' }, motivo: 'o valor do DAS está errado', historico: [{ de: 'cliente', texto: 'oi' }, { de: 'robo', texto: 'Olá!' }], numero: '5538991717962' },
      { uid: 'u1', nome: 'Vitor' }, { numero: 7, em: '2026-11-27T20:00:00.000Z', agora: Date.parse('2026-11-27T20:00:00Z') },
    );
    expect([t.titulo, t.prioridade, t.prazo, t.numero, t.clientes[0].codigo]).toEqual(['WhatsApp: Toriba Tecnologia LTDA — pediu atendimento', 'alta', '2026-11-27', 7, 590]);
    expect(t.descricao).toContain('Pedido: o valor do DAS está errado');
    expect(t.descricao).toContain('Cliente: oi\nRobô: Olá!');
  });
});

describe('os arquivos que o cliente manda', () => {
  const AGORA2 = Date.parse('2026-11-27T22:30:15Z');
  it('o nome: o do cliente, limpo; a foto ganha data e hora', () => {
    expect(nomeDoArquivoRecebido({ tipo: 'pdf', arquivo: 'C:\\pasta/Extrato Sicoob 10-2026.pdf' }, 'application/pdf', AGORA2)).toBe('Extrato Sicoob 10-2026.pdf');
    expect(nomeDoArquivoRecebido({ tipo: 'documento', arquivo: 'planilha: <nov>' }, 'text/csv', AGORA2)).toBe('planilha nov.csv');
    expect(nomeDoArquivoRecebido({ tipo: 'imagem', arquivo: '' }, 'image/jpeg', AGORA2)).toBe('Foto WhatsApp 27-11-2026 19-30-15.jpg');
  });
  it('o envio como o do formulário do Mandei', () => {
    const e = envioDoArquivoRecebido({ empresa: PADARIA, nome: 'a.pdf', tamanho: 1500 * 1024, agora: AGORA2 });
    expect([e.status, e.partes, e.competencia, e.codigo, e.cliente, e.criadoPorUid, e.ticket]).toEqual(['enviando', 3, '2026-11', '123', 'Padaria Boa', 'whatsapp', undefined]);
    const m = envioDoArquivoRecebido({ empresa: PADARIA, nome: 'a.pdf', tamanho: 10, agora: AGORA2, ticketDoMandei: 'ABC123' });
    expect([m.criadoPorUid, m.ticket, m.nome]).toEqual(['mandei', 'ABC123', 'Mandei (WhatsApp) - a.pdf']);
  });
  it('o que não vai e a confirmação', () => {
    expect(motivoParaNaoGuardar('audio', 10)).toMatch(/só PDF/);
    expect(motivoParaNaoGuardar('pdf', 26 * 1024 * 1024)).toMatch(/25 MB/);
    expect(motivoParaNaoGuardar('imagem', 10)).toBe('');
    expect(textoDoArquivoRecebido('a.pdf', true)).toContain('entrou no seu pedido');
  });
});

describe('as informações da empresa para o Claude', () => {
  it('certidões, o que falta e os honorários, em linhas curtas', () => {
    const l = informacoesDaEmpresa({
      agora: Date.parse('2026-11-27T15:00:00Z'),
      certidoes: { fgts: { vence: '2026-12-10', negativa: true }, municipal: { vence: '2026-11-01', negativa: true }, trabalhista: { vence: '2027-01-01', negativa: false }, codigo: '123' },
      faltando: [{ label: 'Extrato Bancário' }, { label: 'Comprovante' }], competenciaDasPendencias: '2026-10',
      honorarios: [
        { competencia: '2026-10', status: 'pago', valor: 850, vencimento: '2026-11-10', pagoEm: '2026-11-08' },
        { competencia: '2026-11', status: 'emitido', valor: 850, vencimento: '2026-12-10', link: 'https://efi/x' },
      ],
    });
    expect(l).toEqual([
      'Certidão Municipal: negativa (sem pendência), VENCIDA em 01/11/2026',
      'Certidão FGTS: negativa (sem pendência), válida até 10/12/2026',
      'Certidão Trabalhista: positiva (com pendência), válida até 01/01/2027',
      'Documentos de outubro de 2026 que o cliente ainda não mandou: Extrato Bancário; Comprovante',
      expect.stringMatching(/^Honorários de novembro de 2026 de R\$\s?850,00, vence 10\/12\/2026: em aberto \(2ª via: https:\/\/efi\/x\)$/),
      expect.stringMatching(/^Honorários de outubro de 2026 de R\$\s?850,00, vence 10\/11\/2026: PAGO em 08\/11\/2026$/),
    ]);
    expect(informacoesDaEmpresa({ agora: 0, faltando: [], competenciaDasPendencias: '2026-10' })).toEqual(['Documentos de outubro de 2026: o escritório já recebeu tudo.']);
  });
  it('as informações vão na pergunta ao Claude', () => {
    const p = conversaParaOClaude({ empresa: 'X', agora: AGORA, documentos: [], historico: [], recebido: 'oi', informacoes: ['Certidão FGTS: negativa'] });
    expect(p).toContain('INFORMAÇÕES DA EMPRESA:\nCertidão FGTS: negativa');
  });
});

describe('os avisos que o robô manda sozinho', () => {
  const HOJE = Date.parse('2026-11-18T13:00:00Z');   // 10h de Brasília, 18/11
  const todos = { avisoGuias: true, avisoCertificado: true, avisoBoleto: true };
  const dados = [{
    empresa: PADARIA,
    guias: [{ nome: '10-2026.pdf', competencia: '2026-10', valor: 'R$1234,56', vencimento: '20-11-2026' }, { nome: '10-2026 - DAE ICMS - VALOR R$2,55.pdf', competencia: '2026-10', vencimento: '25-11-2026' }],
    certificado: '2026-12-03',
    boletos: [{ competencia: '2026-10', status: 'emitido', valor: 850, vencimento: '2026-11-17', link: 'https://efi/x' }, { competencia: '2026-09', status: 'pago', vencimento: '2026-11-17' }],
  }];
  it('a guia a 2 dias, o certificado a 15 e o boleto vencido ontem', () => {
    const a = avisosDoDia(dados, todos, HOJE, new Set());
    expect(a.map(x => x.tipo)).toEqual(['avisoGuias', 'avisoCertificado', 'avisoBoleto']);
    expect(a[0].texto).toContain('a guia DAS de outubro de 2026, no valor de R$1234,56, vence em 20/11/2026 (depois de amanhã)');
    expect(a[1].texto).toContain('vence em 03/12/2026 (em 15 dias)');
    expect(a[2].texto).toContain('A 2ª via: https://efi/x');
  });
  it('só as chaves ligadas, e uma vez só', () => {
    expect(avisosDoDia(dados, { ...todos, avisoGuias: false, avisoBoleto: false }, HOJE, new Set()).map(x => x.tipo)).toEqual(['avisoCertificado']);
    const ja = new Set(avisosDoDia(dados, todos, HOJE, new Set()).map(x => x.chave));
    expect(avisosDoDia(dados, todos, HOJE, ja)).toEqual([]);
  });
  it('as datas e quem pode receber', () => {
    expect(dataIso('20-11-2026')).toBe('2026-11-20');
    expect(dataIso('20/11/2026')).toBe('2026-11-20');
    expect(dataIso('2026-11-20')).toBe('2026-11-20');
    expect(dataIso('x')).toBe('');
    expect(conversouHaPouco(HOJE - 10 * 864e5, HOJE)).toBe(true);
    expect(conversouHaPouco(HOJE - 90 * 864e5, HOJE)).toBe(false);
    expect(conversouHaPouco(undefined, HOJE)).toBe(false);
  });
});

describe('o nome em toda mensagem e o nome dos arquivos', () => {
  it('Sona na frente, uma vez só; o TESTE da trava antes', () => {
    expect(comCabecalho('Olá!')).toBe('*Sona*\n\nOlá!');
    expect(comCabecalho(comCabecalho('Olá!'))).toBe(comCabecalho('Olá!'));
    expect(comCabecalho('[TESTE: iria para X, (38) 9999-0000]\n\nOlá!')).toBe('[TESTE: iria para X, (38) 9999-0000]\n\n*Sona*\n\nOlá!');
    expect(comCabecalho('  ')).toBe('');
  });
  it('o arquivo vai com um nome que o cliente entende', () => {
    expect(nomeParaOCliente({ tipo: 'guia', nome: '10-2026.pdf', competencia: '2026-10' }, 'DORNAS HAVANA LTDA - ME')).toBe('DAS Outubro 2026 - Dornas Havana LTDA - ME.pdf');
    expect(nomeParaOCliente({ tipo: 'guia', nome: '10-2026 - DAE ICMS - VALOR R$344,12 - VENCIMENTO 21-12-2026.pdf', competencia: '2026-10' }, 'DORNAS HAVANA LTDA - ME'))
      .toBe('DAE ICMS Outubro 2026 - venc 21-12-2026 - Dornas Havana LTDA - ME.pdf');
    expect(nomeParaOCliente({ tipo: 'guia', nome: '10-2026 - DARF INSS - VALOR R$2062,17.pdf', competencia: '2026-10', vencimento: '19-11-2026' }, 'X LTDA')).toBe('DARF INSS Outubro 2026 - venc 19-11-2026 - X LTDA.pdf');
    expect(nomeParaOCliente({ tipo: 'boleto', nome: 'b.pdf', competencia: '2026-11' }, 'X')).toBe('Boleto honorários Novembro 2026 - X.pdf');
    expect(nomeParaOCliente({ tipo: 'dp', nome: 'HOLERITE MARIA.pdf', competencia: '2026-10' }, 'X')).toBe('HOLERITE MARIA - Outubro 2026 - X.pdf');
    expect(vencimentoDoNome('10-2026 - DAE ICMS - VALOR R$2,55 - VENCIMENTO 02-12-2026.pdf')).toBe('02-12-2026');
  });
});

describe('o freio das respostas', () => {
  it('100 por hora e 500 por dia, à parte dos 30 do que o escritório manda', () => {
    const agora = Date.parse('2026-11-27T20:00:00Z');
    expect(motivoDoFreioDaResposta(Array.from({ length: 99 }, (_, i) => agora - i * 1000), agora)).toBe('');
    expect(motivoDoFreioDaResposta(Array.from({ length: 100 }, (_, i) => agora - i * 1000), agora)).toMatch(/100 respostas/);
    expect(motivoDoFreioDaResposta(Array.from({ length: 500 }, (_, i) => agora - 2 * 36e5 - i * 1000), agora)).toMatch(/500 respostas/);
  });
});

describe('o mês que o cliente cita', () => {
  const NOV = Date.parse('2026-11-27T15:00:00Z');
  it('o nome do mês, com ou sem o ano; a barra; o mais recente que já começou', () => {
    expect(mesesCitados('me manda os documentos janeiro', NOV)).toEqual(['2026-01']);
    expect(mesesCitados('o DAS de dezembro', NOV)).toEqual(['2025-12']);
    expect(mesesCitados('a folha de março de 2025 e a de abril', NOV)).toEqual(['2025-03', '2026-04']);
    expect(mesesCitados('guia 05/2026 e 6/26', NOV)).toEqual(['2026-05', '2026-06']);
    expect(mesesCitados('me manda o das', NOV)).toEqual([]);
    // datas completas ou dia/mês não viram mês/ano (18/12/2026)
    expect(mesesCitados('me manda o DAS, vence 05/12/2026', NOV)).toEqual([]);
    expect(mesesCitados('dia 10/12', NOV)).toEqual([]);
    expect(mesesCitados('vence 05/12/2026, guia 05/2026', NOV)).toEqual(['2026-05']);
    expect(mesesCitados('outubro, setembro, agosto e julho', NOV)).toEqual(['2026-10', '2026-09', '2026-08']);
  });
  it('não confunde palavras do dia a dia ("mais", "set" no meio)', () => {
    expect(mesesCitados('preciso de mais coisas', NOV)).toEqual([]);
  });
  it('os meses citados vão primeiro na lista do Claude', () => {
    const docs = documentosParaOClaude([{ tipo: 'dp', registros: [
      { competencia: '2026-11', enviadoEm: '', arquivos: Array.from({ length: 12 }, (_, i) => ({ nome: 'nov' + i, id: 'n' + i })) },
      { competencia: '2026-01', enviadoEm: '', arquivos: [{ nome: 'HOLERITE JANEIRO.pdf', id: 'jan' }] },
    ] }], ['2026-01']);
    expect(docs[0].nome).toBe('HOLERITE JANEIRO.pdf');
  });
  it('a mesma guia guardada duas vezes, com e sem o código, vai uma vez só (21/12/2026, "repetiu")', () => {
    const docs = documentosParaOClaude([{ tipo: 'dp', registros: [
      { competencia: '2026-11', enviadoEm: '2026-12-10', arquivos: [{ nome: 'FGTS 11-2026 0126120978368562-8.pdf', id: 'a' }] },
      { competencia: '2026-11', enviadoEm: '2026-12-09', arquivos: [{ nome: 'FGTS 11-2026.pdf', id: 'b' }, { nome: 'FGTS 11-2026 rescisório.pdf', id: 'c' }] },
      { competencia: '2026-10', enviadoEm: '2026-11-10', arquivos: [{ nome: 'FGTS 10-2026.pdf', id: 'd' }] },
    ] }]);
    expect(docs.map(d => d.id)).toEqual(['a', 'c', 'd']);
    expect(W.nomeSemCodigo('FGTS 11-2026 0126120978368562-8 - Novembro.pdf')).toBe(W.nomeSemCodigo('FGTS 11-2026 - Novembro.PDF'));
  });
});

describe('o áudio do cliente', () => {
  it('a mensagem de áudio traz o tipo e a duração', () => {
    expect(lerMensagemRecebida(msg({ audioMessage: { mimetype: 'audio/ogg; codecs=opus', seconds: 12 } }))).toMatchObject({ tipo: 'audio', mime: 'audio/ogg; codecs=opus', duracao: 12 });
  });
  it('o que não é transcrito e a transcrição limpa', () => {
    expect(motivoParaNaoTranscrever(200, 1000)).toMatch(/3 minutos/);
    expect(motivoParaNaoTranscrever(10, 0)).toMatch(/vazio/);
    expect(motivoParaNaoTranscrever(10, 1000)).toBe('');
    expect(transcricaoLimpa('  "me manda o  das"  ')).toBe('me manda o das');
    expect(transcricaoLimpa(undefined)).toBe('');
  });
});

describe('as conversas para a equipe responder', () => {
  const T = '2026-11-28T12:00:00.000Z';
  it('um documento por número (com e sem o 9), com as últimas mensagens', () => {
    expect(idDaConversa('5538999991234')).toBe(idDaConversa('553899991234'));
    let c = conversaComMensagem(null, '5538999991234', { de: 'cliente', texto: 'oi', em: T }, PADARIA);
    c = conversaComMensagem(c, '5538999991234', { de: 'robo', texto: 'Olá!', em: T });
    expect([c.tipo, c.status, c.empresa, c.codigo, c.ultimaDe, (c.mensagens as unknown[]).length]).toEqual(['whatsapp-conversa', 'conversa', 'Padaria Boa', '123', 'robo', 2]);
    for (let i = 0; i < 120; i++) c = conversaComMensagem(c, '5538999991234', { de: 'cliente', texto: 'm' + i, em: T });
    expect((c.mensagens as unknown[]).length).toBe(MAX_MENSAGENS_DA_CONVERSA);
  });
  it('as mensagens antigas entram em ordem, sem repetir as guardadas nem perder as curtas', () => {
    const m = (texto: string, s: number, de: 'cliente' | 'equipe' = 'cliente') => ({ de, texto, em: new Date(Date.parse(T) + s * 1000).toISOString() });
    const atual = { ...conversaComMensagem(null, '5538999991234', m('oi', 60), PADARIA), ...espera(['u1']) };
    const c = comHistorico(atual, '553899991234', [m('oi', 61), m('oi, tudo bem?', 70), m('Segue a guia', 0, 'equipe')], PADARIA, ['u2']);
    expect([(c.mensagens as { texto: string }[]).map(x => x.texto), c.ultimaTexto, c.esperaDe, c.pessoas, c.numero]).toEqual([['Segue a guia', 'oi', 'oi, tudo bem?'], 'oi, tudo bem?', ['u1'], ['u2'], '5538999991234']);
  });
  it('a tela lê e a equipe responde pela fila', () => {
    const c = lerConversa('whatsapp-conversa-553899991234', conversaComMensagem(null, '5538999991234', { de: 'cliente', texto: 'oi', em: T }, PADARIA));
    expect([c.numeroFormatado, c.empresa, c.mensagens[0].de]).toEqual(['(38) 99999-1234', 'Padaria Boa', 'cliente']);
    const p = pedidoDaEquipe(c, ' Bom dia! Já vou ver. ', { nome: 'Vitor', email: 'v@x', uid: 'u1' });
    expect([p.tipo, p.status, p.origem, p.para, p.texto, p.clienteId, p.conversa]).toEqual(['whatsapp', 'pendente', 'conversa', '5538999991234', 'Bom dia! Já vou ver.', 'c1', c.id]);
    expect(() => pedidoDaEquipe(c, '  ', { nome: 'V', email: '', uid: '' })).toThrow(/Escreva/);
  });
});

describe('o chamado pelo WhatsApp (28/11/2026)', () => {
  const docs: Parameters<typeof respostaDoEscritor>[1] = [];
  it('o Claude abre o chamado só com um tipo da Área e o texto', () => {
    const r = respostaDoEscritor('{"resposta": "Registrado!", "documentos": [], "equipe": false, "chamado": {"tipo": "ferias", "titulo": "Férias do João", "texto": "Férias de 05/01 a 03/02"}}', docs);
    expect(r?.chamado).toEqual({ tipo: 'ferias', titulo: 'Férias do João', texto: 'Férias de 05/01 a 03/02' });
    expect(respostaDoEscritor('{"resposta": "Ok", "documentos": [], "chamado": {"tipo": "viagem", "texto": "x"}}', docs)?.chamado).toBeNull();
    expect(respostaDoEscritor('{"resposta": "Ok", "documentos": [], "chamado": {"tipo": "duvida", "texto": "  "}}', docs)?.chamado).toBeNull();
    expect(respostaDoEscritor('{"resposta": "Ok", "documentos": []}', docs)?.chamado).toBeNull();
  });
  it('o pedido da caixa leva o link, o tipo e a marca do WhatsApp', () => {
    expect(pedidoDeChamadoDoWhatsapp('TOK', { tipo: 'admissao', titulo: 'Contratar Ana', texto: 'Ana começa dia 10' }))
      .toEqual({ token: 'TOK', tipo: 'admissao', titulo: 'Contratar Ana', texto: 'Ana começa dia 10\n\n(pedido pelo WhatsApp)' });
    expect(pedidoDeChamadoDoWhatsapp('TOK', { tipo: 'outro', titulo: '', texto: 'x' })).not.toHaveProperty('titulo');
  });
});

describe('a pesquisa de satisfação (28/11/2026)', () => {
  it('a pergunta traz a empresa', () => {
    expect(perguntaDaAvaliacao('PADARIA BOA LTDA')).toMatch(/1 a 5/);
    // sem o nome da empresa, nada de "**" (18/12/2026)
    for (const sal of ['', 'a', 'b', 'c', 'd', 'e']) expect(perguntaDaAvaliacao('  ', sal)).not.toContain('*');
  });
  it('lê a nota pelo número, por "nota 4", por "4 estrelas" e pelas estrelas', () => {
    expect(notaDaAvaliacao('5')).toEqual({ nota: 5, comentario: '' });
    // a nota com outras palavras (23/12/2026, as personas: o "dou 4" recomeçava a conversa)
    expect([notaDaAvaliacao('dou 4'), notaDaAvaliacao('Daria nota 5, muito atenciosos'), notaDaAvaliacao('minha nota é 3'), notaDaAvaliacao('cinco'), notaDaAvaliacao('nota cinco'), notaDaAvaliacao('dou 2 porque demorou')])
      .toEqual([{ nota: 4, comentario: '' }, { nota: 5, comentario: 'muito atenciosos' }, { nota: 3, comentario: '' }, { nota: 5, comentario: '' }, { nota: 5, comentario: '' }, { nota: 2, comentario: 'porque demorou' }]);
    expect([notaDaAvaliacao('um momento'), notaDaAvaliacao('duas vias do boleto'), notaDaAvaliacao('dou 10'), notaDaAvaliacao('dou um retorno amanhã')]).toEqual([null, null, null, null]);
    expect(notaDaAvaliacao('5 muito bom')).toEqual({ nota: 5, comentario: 'muito bom' });
    expect(notaDaAvaliacao('Nota 4, demorou um pouco')).toEqual({ nota: 4, comentario: 'demorou um pouco' });
    expect(notaDaAvaliacao('3 estrelas')).toEqual({ nota: 3, comentario: '' });
    expect(notaDaAvaliacao('⭐⭐⭐⭐ ótimo')).toEqual({ nota: 4, comentario: 'ótimo' });
  });
  it('o que não é nota fica null', () => {
    expect(notaDaAvaliacao('4, obrigado')).toEqual({ nota: 4, comentario: 'obrigado' });
    expect(notaDaAvaliacao('5/5 adorei')).toEqual({ nota: 5, comentario: 'adorei' });
    expect(notaDaAvaliacao('3 holerites de novembro')).toBeNull();
    expect(notaDaAvaliacao('2ª via do boleto')).toBeNull();
    expect(notaDaAvaliacao('2 guias do DAS')).toBeNull();
    expect(notaDaAvaliacao('2 vias do contrato')).toBeNull();
    expect(notaDaAvaliacao('1 guia')).toBeNull();
    expect(notaDaAvaliacao('6')).toBeNull();
    expect(notaDaAvaliacao('0')).toBeNull();
    expect(notaDaAvaliacao('me manda o DAS')).toBeNull();
    expect(notaDaAvaliacao('10 de dezembro')).toBeNull();
  });
  it('dígito + texto de opinião ou agradecimento vale como nota (18/12/2026)', () => {
    for (const [t, n] of [['5 obrigado', 5], ['5 Obrigada!', 5], ['5 👍', 5], ['5 foi ótimo', 5], ['4 bem rápido', 4], ['1 horrível', 1], ['3 mais ou menos', 3], ['2 poderia melhorar', 2], ['5 sempre ótimo', 5], ['4/5', 4], ['⭐⭐⭐', 3]] as const)
      expect(notaDaAvaliacao(t)?.nota).toBe(n);
  });
  it('o obrigado muda com a nota', () => {
    expect(obrigadoPelaNota(5)).toMatch(/Muito obrigada/);
    expect(obrigadoPelaNota(2)).toMatch(/Vamos melhorar/);
  });
});

describe('o resumo do dia (28/11/2026)', () => {
  it('conta cada acontecimento e conta cada número uma vez', () => {
    let c = contarNoDia(null, '2026-11-28', { tipo: 'mensagem', numero: '5538999991234' });
    c = contarNoDia(c, '2026-11-28', { tipo: 'mensagem', numero: '5538999991234' });
    c = contarNoDia(c, '2026-11-28', { tipo: 'resposta' });
    c = contarNoDia(c, '2026-11-28', { tipo: 'arquivo' });
    c = contarNoDia(c, '2026-11-28', { tipo: 'pedido', empresa: 'Padaria Boa', motivo: 'pediu para falar com o escritório' });
    c = contarNoDia(c, '2026-11-28', { tipo: 'chamado' });
    c = contarNoDia(c, '2026-11-28', { tipo: 'nota', nota: 5 });
    c = contarNoDia(c, '2026-11-28', { tipo: 'nota', nota: 4 });
    expect([c.numeros.length, c.mensagens, c.respostas, c.arquivos, c.pedidos.length, c.chamados, c.notas]).toEqual([1, 2, 1, 1, 1, 1, [5, 4]]);
    const t = textoDoResumo(c);
    expect(t).toContain('Resumo do dia 28/11');
    expect(t).toContain('1 cliente(s) escreveram (2 mensagens)');
    expect(t).toContain('Padaria Boa: pediu para falar com o escritório');
    expect(t).toContain('2 nota(s) de satisfação, média 4,5');
  });
  it('outro dia começa do zero', () => {
    const c = contarNoDia(contarNoDia(null, '2026-11-27', { tipo: 'resposta' }), '2026-11-28', { tipo: 'arquivo' });
    expect([c.dia, c.respostas, c.arquivos]).toEqual(['2026-11-28', 0, 1]);
  });
  it('o dia sem nada', () => {
    expect(textoDoResumo(CONTAGEM_VAZIA('2026-11-28'))).toContain('nenhuma nota de satisfação');
  });
});

describe('a tela das chaves em grupos (28/11/2026)', () => {
  it('toda chave está em um grupo só e tem a explicação curta', () => {
    const nosGrupos = GRUPOS_DAS_CHAVES.flatMap(g => g.chaves);
    expect([...nosGrupos].sort()).toEqual(CHAVES_DO_WHATSAPP.map(c => c.chave).sort());
    expect(new Set(nosGrupos).size).toBe(nosGrupos.length);
    for (const k of nosGrupos) expect(CURTO_DA_CHAVE[k]).toBeTruthy();
  });
  it('a trava fica sozinha no último grupo', () => {
    expect(GRUPOS_DAS_CHAVES[GRUPOS_DAS_CHAVES.length - 1]).toMatchObject({ id: 'trava', chaves: ['liberado'] });
  });
});

describe('as chaves que dependem de outra (28/11/2026)', () => {
  it('a dependente só aparece com as de cima ligadas', () => {
    expect(chaveAparece('respostas', CHAVES_DESLIGADAS)).toBe(true);
    expect(chaveAparece('ia', CHAVES_DESLIGADAS)).toBe(false);
    expect(chaveAparece('ia', { ...CHAVES_DESLIGADAS, autoatendimento: true })).toBe(true);
    expect(chaveAparece('chamados', { ...CHAVES_DESLIGADAS, ia: true })).toBe(false);
    expect(chaveAparece('chamados', { ...CHAVES_DESLIGADAS, autoatendimento: true, ia: true })).toBe(true);
    expect([nivelDaChave('autoatendimento'), nivelDaChave('ia'), nivelDaChave('chamados')]).toEqual([0, 1, 2]);
  });
  it('a de cima vem antes no mesmo grupo', () => {
    for (const g of GRUPOS_DAS_CHAVES) for (const [filha, pai] of Object.entries(PAI_DA_CHAVE)) {
      if (g.chaves.includes(filha as never)) expect(g.chaves.indexOf(pai as never)).toBeGreaterThanOrEqual(0);
      if (g.chaves.includes(filha as never)) expect(g.chaves.indexOf(pai as never)).toBeLessThan(g.chaves.indexOf(filha as never));
    }
  });
});

describe('o simulador (30/11/2026)', () => {
  const POR = { nome: 'Gustavo', email: 'g@x', uid: 'u1' };
  it('o número da simulação nunca é um telefone', () => {
    expect(numeroDaSimulacao('ab12-cd')).toBe('simulacao-abbccd');
    expect(numeroDoWhatsapp(numeroDaSimulacao('5538999991234'))).toBe('');
  });
  it('o pedido leva a sessão, a empresa e o texto; recusa vazio, longo e sem empresa', () => {
    const p = pedidoDeSimulacao({ sessao: 's1', empresa: { codigo: '123', nome: 'Padaria Boa' }, texto: '  me manda o DAS ' }, POR);
    expect([p.tipo, p.status, p.sessao, p.codigo, p.empresa, p.texto, p.criadoPorUid]).toEqual([TIPO_DA_SIMULACAO, 'pendente', 's1', '123', 'Padaria Boa', 'me manda o DAS', 'u1']);
    expect(() => pedidoDeSimulacao({ sessao: 's1', empresa: { codigo: '123', nome: '' }, texto: ' ' }, POR)).toThrow(/Escreva/);
    expect(() => pedidoDeSimulacao({ sessao: 's1', empresa: { codigo: '123', nome: '' }, texto: 'x'.repeat(1001) }, POR)).toThrow(/1000/);
    expect(() => pedidoDeSimulacao({ sessao: 's1', empresa: { codigo: 'abc', nome: '' }, texto: 'oi' }, POR)).toThrow(/empresa/);
    expect(() => pedidoDeSimulacao({ sessao: '--', empresa: { codigo: '1', nome: '' }, texto: 'oi' }, POR)).toThrow(/recomece/);
  });
  it('o que seria mandado vira saída: o texto, a legenda e o arquivo pelo nome', () => {
    expect(saidaDoConteudo({ text: ' Olá ' })).toEqual([{ tipo: 'texto', texto: 'Olá' }]);
    expect(saidaDoConteudo({ fileName: 'DAS.pdf', caption: 'Segue o DAS' })).toEqual([{ tipo: 'texto', texto: 'Segue o DAS' }, { tipo: 'arquivo', texto: 'DAS.pdf' }]);
    expect(saidaDoConteudo({ fileName: 'DAS.pdf' })).toEqual([{ tipo: 'arquivo', texto: 'DAS.pdf' }]);
    expect(saidaDoConteudo({})).toEqual([]);
  });
  it('os avisos dizem o que muda com as chaves de agora', () => {
    const tudo = { autoatendimento: true, ia: true, chamados: true };
    expect(avisosDaSimulacao(tudo, true)).toEqual([]);
    expect(avisosDaSimulacao({ ...tudo, autoatendimento: false }, true)[0]).toMatch(/Autoatendimento está desligado/);
    expect(avisosDaSimulacao({ ...tudo, ia: false }, true)[0]).toMatch(/só o menu/);
    expect(avisosDaSimulacao({ ...tudo, chamados: false }, true)[0]).toMatch(/chamados estão desligados/);
    expect(avisosDaSimulacao(tudo, false)[0]).toMatch(/desconectado/);
  });
  it('lê o resultado só com o que é texto, com teto', () => {
    const bruto = { saidas: [{ tipo: 'texto', texto: 'Oi' }, { tipo: 'xx', texto: 'a' }, { tipo: 'nota', texto: '' }, null, ...Array.from({ length: 30 }, () => ({ tipo: 'arquivo', texto: 'a.pdf' }))], avisos: ['x', 3, ''] };
    const r = lerResultadoDaSimulacao(bruto);
    expect(r.saidas[0]).toEqual({ tipo: 'texto', texto: 'Oi' });
    expect(r.saidas).toHaveLength(MAX_SAIDAS_DA_SIMULACAO);
    expect(r.avisos).toEqual(['x']);
    expect(lerResultadoDaSimulacao(null)).toEqual({ saidas: [], avisos: [] });
  });
});

describe('avisar a equipe (30/11/2026)', () => {
  const docs = [] as Parameters<typeof respostaDoEscritor>[1];
  it('o Claude devolve a lista; o true e o texto solto de antes também valem', () => {
    const r = respostaDoEscritor('{"resposta": "Não achei o DARF.", "documentos": [], "equipe": ["DARF do INSS de janeiro", " certidões  da empresa ", "", 3]}', docs);
    expect([r?.equipe, r?.paraAEquipe]).toEqual([true, ['DARF do INSS de janeiro', 'certidões da empresa', '3']]);
    expect(respostaDoEscritor('{"resposta": "x", "equipe": true}', docs)).toMatchObject({ equipe: true, paraAEquipe: [] });
    expect(respostaDoEscritor('{"resposta": "x", "equipe": "o INSS veio alto"}', docs)).toMatchObject({ equipe: true, paraAEquipe: ['o INSS veio alto'] });
    expect(respostaDoEscritor('{"resposta": "x", "equipe": []}', docs)).toMatchObject({ equipe: false, paraAEquipe: [] });
    expect(respostaDoEscritor('{"resposta": "x", "equipe": ["a","b","c","d","e","f","g"]}', docs)?.paraAEquipe).toHaveLength(MAX_ITENS_PARA_A_EQUIPE);
  });
  it('as instruções pedem a lista e proíbem prometer a equipe', () => {
    expect(INSTRUCOES_DO_ESCRITOR).toContain('"equipe": []');
    expect(INSTRUCOES_DO_ESCRITOR).toContain('NUNCA fale da equipe nem do escritório');
    expect(INSTRUCOES_DO_ESCRITOR).toContain('não diga que registrou, anotou, encaminhou ou passou o pedido');
  });
  it('o aviso ao cliente leva a lista e o WhatsApp do escritório', () => {
    const a = avisoDaEquipeAoCliente(['certidões da empresa', 'INSS de novembro que veio alto']);
    expect(a).toContain('📌 *Passei para a equipe do escritório:*\n• certidões da empresa\n• INSS de novembro que veio alto\nA resposta vem por aqui mesmo');
    // um número só (10/12/2026): nada de mandar o cliente para o celular do Fiscal
    expect(a).not.toContain(numeroFormatado(NUMERO_DO_ESCRITORIO));
    expect(avisoDaEquipeAoCliente([])).toContain('Passei o seu pedido para a equipe do escritório.');
    // 21/12/2026: os detalhes do bilhete são da equipe; o cliente lê só o pedido
    const b = avisoDaEquipeAoCliente(['Boleto de honorários: o cliente diz que o valor veio errado; nada foi enviado', 'Boleto de honorários: outro detalhe', 'Boleto de janeiro de 2027: não está na lista']);
    expect(b).toContain('\n• Boleto de honorários\n• Boleto de janeiro de 2027\n');
    expect(b).not.toMatch(/cliente|enviado|lista/);
    expect(avisoDaEquipeAoCliente(['O cliente quer falar com o responsável'])).toContain('Passei o seu pedido');
    expect(avisoDaEquipeAoCliente(['Reunião às 14:30'])).toContain('• Reunião às 14:30');
  });
  it('a tarefa tem a lista no título e nos detalhes', () => {
    const t = tarefaDoWhatsapp({ empresa: PADARIA, motivo: 'o Claude chamou a equipe: e o INSS?', historico: [], numero: '5538999991234', itens: ['INSS de novembro que veio alto', 'certidões'] },
      { uid: 'u1', nome: 'Vitor' }, { numero: 8, em: '2026-11-27T20:00:00.000Z', agora: AGORA });
    expect(t.titulo).toBe('WhatsApp: Padaria Boa — INSS de novembro que veio alto (+1)');
    expect(t.descricao).toContain('O que ver:\n• INSS de novembro que veio alto\n• certidões');
  });
  it('o segundo pedido do dia entra na mesma tarefa, com a hora, sem perder o novo', () => {
    const a = acrescimoNaTarefa({ motivo: 'pediu de novo', itens: ['boleto de janeiro'], agora: Date.parse('2026-11-27T17:05:00Z') });
    expect(a.texto).toBe('— Novo pedido às 14h05 —\n• boleto de janeiro\nPedido: pediu de novo');
    expect(a.historico.texto).toBe('Novo pedido pelo WhatsApp: boleto de janeiro');
    expect(descricaoComAcrescimo('antes', a.texto)).toBe('antes\n\n' + a.texto);
    const longa = descricaoComAcrescimo('x'.repeat(5000), a.texto);
    expect([longa.length, longa.endsWith(a.texto), longa.startsWith('…')]).toEqual([4000, true, true]);
  });
  it('os avisos internos aos admins: chip caído (a cada 6 h), voltou e nota baixa (19/12/2026)', () => {
    const h = 3600000;
    expect([podeAvisarQuedaDoChip(0, 1000), podeAvisarQuedaDoChip(1000, 1000 + 5 * h), podeAvisarQuedaDoChip(1000, 1000 + 6 * h)]).toEqual([true, false, true]);
    expect(avisoDaQuedaDoChip('a conexão foi perdida')).toEqual({ titulo: 'WhatsApp do robô caiu', corpo: 'a conexão foi perdida. Veja a Central dos robôs.' });
    expect(avisoDaQuedaDoChip('').corpo).toBe('Veja a Central dos robôs.');
    expect(avisoDoChipQueVoltou().titulo).toBe('WhatsApp do robô voltou');
    expect(avisoDaNotaBaixa('PADARIA BOA LTDA', 'fiscal', 1, '  demorou   demais ')).toEqual({ titulo: 'WhatsApp: nota 1 de Padaria Boa LTDA', corpo: 'Fiscal: demorou demais' });
    expect(avisoDaNotaBaixa('PADARIA BOA LTDA', 'fiscal', 2, '').corpo).toBe('Fiscal');
    expect(avisoDaNotaBaixa('', '', 2, 'x'.repeat(300)).corpo).toHaveLength(120);
  });
  it('o aviso no celular é curto', () => {
    expect(avisoNoCelularDaEquipe('PADARIA BOA LTDA', { motivo: 'm', itens: ['a', 'b'] }, false)).toEqual({ titulo: 'WhatsApp: Padaria Boa LTDA', corpo: 'a · b' });
    expect(avisoNoCelularDaEquipe('PADARIA BOA LTDA', { motivo: 'pediu para falar com o escritório' }, true)).toEqual({ titulo: 'WhatsApp: Padaria Boa LTDA pediu de novo', corpo: 'pediu para falar com o escritório' });
  });
});

describe('a chave equipe (30/11/2026)', () => {
  it('desligada: o 4 e o não entendi mandam chamar o escritório, sem dizer que avisou', () => {
    const p1 = passoDoAtendimento(null, 'oi', [PADARIA], AGORA, 0, { comEquipe: false });
    const p4 = passoDoAtendimento(p1.conversa, '4', [PADARIA], AGORA + 1000, 0, { comEquipe: false });
    expect(p4.responder).toBe(TEXTO_DO_ESCRITORIO_SEM_AVISO);
    expect(p4.responder).not.toMatch(/Avisamos/);
    expect(passoDoAtendimento(p1.conversa, '4', [PADARIA], AGORA + 1000).responder).toBe('');
    expect(semEquipeAoCliente()).toContain(numeroFormatado(NUMERO_DO_ESCRITORIO));
  });
  it('fica no cartão do atendimento, embaixo do autoatendimento', () => {
    expect(GRUPOS_DAS_CHAVES[0].chaves).toContain('equipe');
    expect(PAI_DA_CHAVE.equipe).toBe('autoatendimento');
    expect(lerChaves({ equipe: true }).equipe).toBe(true);
  });
});

describe('a resposta sem falar da equipe (30/11/2026)', () => {
  it('tira as frases da equipe e do registro, deixa o resto', () => {
    expect(semFalarDaEquipe('Boa tarde! Suas certidões estão em dia: a Estadual é negativa. Sobre o valor do INSS de outubro, a equipe vai verificar e responder. Já registrei o seu pedido.'))
      .toBe('Boa tarde! Suas certidões estão em dia: a Estadual é negativa.');
    expect(semFalarDaEquipe('Boa tarde! Entendi que você quer falar com alguém sobre a sua folha. Já registramos seu pedido e a equipe vai responder em breve.'))
      .toBe('Boa tarde! Entendi que você quer falar com alguém sobre a sua folha.');
    expect(semFalarDaEquipe('Segue a guia do INSS de outubro (R$ 243,14). Não consigo avaliar se o valor está certo.'))
      .toBe('Segue a guia do INSS de outubro (R$ 243,14). Não consigo avaliar se o valor está certo.');
    expect(semFalarDaEquipe('A equipe vai verificar.')).toBe('Vou confirmar isso para você.');
    // 22/12/2026: a frase que só tem a palavra não some (virava "Certo!", um sim ao que o cliente disse)
    for (const t of ['Não há registro aqui desse pedido de extratos.', 'Não consta aqui o que o escritório pediu.', 'Não encontrei o contrato de registro da empresa.', 'O DAS vence dia 20. Retorne o recibo por aqui.']) expect(semFalarDaEquipe(t)).toBe(t);
    for (const t of ['Já registrei o seu pedido.', 'Seu pedido foi registrado.', 'Em breve retornamos.', 'Alguém do escritório vai falar com você.', 'Encaminhei para o Fiscal.']) expect(semFalarDaEquipe(t)).toBe('Vou confirmar isso para você.');
    expect(semFalarDaEquipe('Registrei o seu pedido para a equipe. Enquanto isso, se precisar de alguma guia, é só me pedir.')).toBe('Se precisar de alguma guia, é só me pedir.');
  });
});

describe('a resposta da tarefa volta ao cliente (30/11/2026)', () => {
  it('reconhece a tarefa do WhatsApp pelo id', () => {
    expect(ehTarefaDoWhatsapp('whatsapp-123-20261130')).toBe(true);
    expect(ehTarefaDoWhatsapp('abc123')).toBe(false);
  });
  it('pega a última resposta com o prefixo, só desde a data pedida', () => {
    const pareceres = [
      { por: 'Vitor', em: '2026-11-30T10:00:00.000Z', texto: PREFIXO_DA_RESPOSTA_AO_CLIENTE + 'antiga' },
      { por: 'Vitor', em: '2026-11-30T12:00:00.000Z', texto: 'nota interna' },
      { por: 'Nilma Souza', em: '2026-11-30T13:00:00.000Z', texto: PREFIXO_DA_RESPOSTA_AO_CLIENTE + ' O INSS está certo: subiu a folha. ' },
    ];
    expect(respostaAoClienteDaTarefa(pareceres)).toEqual({ texto: 'O INSS está certo: subiu a folha.', por: 'Nilma Souza' });
    expect(respostaAoClienteDaTarefa(pareceres.slice(0, 2), '2026-11-30T11:00:00.000Z')).toBeNull();
    expect(respostaAoClienteDaTarefa([{ texto: 'sem prefixo' }])).toBeNull();
    expect(respostaAoClienteDaTarefa(undefined)).toBeNull();
  });
  it('o texto ao cliente leva a resposta e o primeiro nome', () => {
    const t = textoDaRespostaDaTarefa('O INSS está certo.', 'Gustavo.S');
    expect(t.startsWith('📌 *Resposta da equipe do escritório*\n\nO INSS está certo.\n\n— Gustavo\n\n_')).toBe(true);
    expect(t).toContain('*menu*');
  });
});

describe('o freio do áudio (30/11/2026)', () => {
  it('por número e no total, avisando uma vez no dia; no dia seguinte zera', () => {
    let c = null as ReturnType<typeof contarAudio>['contagem'] | null;
    for (let i = 0; i < LIMITE_DE_AUDIOS_POR_NUMERO; i++) { const r = contarAudio(c, '2026-11-30', 'A'); expect(r.pode).toBe(true); c = r.contagem; }
    const passou = contarAudio(c, '2026-11-30', 'A');
    expect([passou.pode, passou.avisar]).toEqual([false, true]);
    expect(contarAudio(passou.contagem, '2026-11-30', 'A').avisar).toBe(false);
    expect(contarAudio(passou.contagem, '2026-11-30', 'B').pode).toBe(true);
    expect(contarAudio(passou.contagem, '2026-12-01', 'A').pode).toBe(true);
    const cheio = { dia: '2026-11-30', total: LIMITE_DE_AUDIOS_POR_DIA, porNumero: {}, avisados: [] };
    expect(contarAudio(cheio, '2026-11-30', 'C').pode).toBe(false);
  });
});

describe('fora do horário (30/11/2026)', () => {
  // as horas em UTC: Brasília = UTC-3
  const em = (iso: string) => Date.parse(iso);
  it('no horário, nada muda', () => {
    expect(quandoAEquipeVolta(em('2026-11-27T15:00:00Z'))).toBeNull();   // sexta, 12h
    expect(textoDoEscritorio(em('2026-11-27T15:00:00Z'))).toBe(TEXTO_DO_ESCRITORIO);
    expect(avisoDaEquipeAoCliente(['x'], em('2026-11-27T15:00:00Z'))).toContain('assim que alguém da equipe olhar');
  });
  it('fora do horário diz quando a equipe volta', () => {
    expect(quandoAEquipeVolta(em('2026-11-27T22:00:00Z'))).toBe('na segunda-feira, a partir das 7h30');   // sexta, 19h
    // 7h30 em ponto já é horário; 7h29, ainda não; na quinta vai até as 18h e na sexta até as 17h30
    expect([quandoAEquipeVolta(em('2026-11-26T10:30:00Z')), quandoAEquipeVolta(em('2026-11-26T10:29:00Z'))]).toEqual([null, 'hoje, a partir das 7h30']);
    expect([quandoAEquipeVolta(em('2026-11-26T20:59:00Z')), quandoAEquipeVolta(em('2026-11-26T21:00:00Z'))]).toEqual([null, 'amanhã, a partir das 7h30']);
    expect([quandoAEquipeVolta(em('2026-11-27T20:29:00Z')), quandoAEquipeVolta(em('2026-11-27T20:30:00Z'))]).toEqual([null, 'na segunda-feira, a partir das 7h30']);
    expect(quandoAEquipeVolta(em('2026-11-29T15:00:00Z'))).toBe('amanhã, a partir das 7h30');              // domingo
    expect(quandoAEquipeVolta(em('2026-11-30T09:00:00Z'))).toBe('hoje, a partir das 7h30');                // segunda, 6h
    expect(quandoAEquipeVolta(em('2026-12-01T22:30:00Z'))).toBe('amanhã, a partir das 7h30');              // terça, 19h30
    expect(textoDoEscritorio(em('2026-11-28T13:00:00Z'))).toContain('Estamos fora do horário (seg. a qui., das 7h30 às 18h; sex., das 7h30 às 17h30): a resposta vem por aqui mesmo na segunda-feira, a partir das 7h30.');
    expect(textoNaoEntendiEquipe(em('2026-11-28T13:00:00Z'))).toContain('fora do horário');
    expect(avisoDaEquipeAoCliente(['INSS'], em('2026-11-28T13:00:00Z'))).toContain('• INSS\nEstamos fora do horário');
  });
});

describe('a chave da tarefa (30/11/2026)', () => {
  it('fica embaixo do Passar para a equipe e é gravada', () => {
    expect(PAI_DA_CHAVE.tarefaDaEquipe).toBe('equipe');
    expect(GRUPOS_DAS_CHAVES[0].chaves.indexOf('tarefaDaEquipe')).toBe(GRUPOS_DAS_CHAVES[0].chaves.indexOf('equipe') + 1);
    expect(lerChaves({ tarefaDaEquipe: true }).tarefaDaEquipe).toBe(true);
    expect(chavesParaGravar({ ...CHAVES_DESLIGADAS, tarefaDaEquipe: true }, 'Ana', '').tarefaDaEquipe).toBe(true);
  });
});

describe('o atendimento se encerra sozinho (30/11/2026)', () => {
  it('reconhece o ok, o obrigado e o emoji; não confunde pedido', () => {
    for (const t of ['Tá', 'ok', 'Ok, obrigado!', 'valeu', 'Muito obrigada', 'blz', '👍', '🙏🏻', 'tá bom, obrigado', 'certo', 'Entendi, obrigado']) expect(ehOkOuObrigado(t)).toBe(true);
    for (const t of ['tudo certo', 'tudo certo, obrigado', 'então tá', 'então valeu', 'e obrigado', 'pode deixar!', 'sim, obrigado']) expect(ehOkOuObrigado(t)).toBe(true);
    for (const t of ['sim', 'pode', 'isso', 'isso mesmo', 'e', 'tudo', 'pode sim', 'sim pode', 'quero', 'quero sim', 'claro', 'por favor', 'sim por favor', 'Sim!', 'me manda o DAS', 'ok mas e o boleto?', 'obrigado, e o INSS?', '1', '', 'Mas qual o problema com o número 2']) expect(ehOkOuObrigado(t)).toBe(false);
  });
  it('logo depois do atendimento: encerra uma vez; os ok seguintes não recebem nada', () => {
    const aberta = { ...CONVERSA_NOVA, etapa: 'menu' as const, empresa: PADARIA, menuEm: AGORA };
    const p = passoDoOk(aberta, 'Tá', AGORA + 60000);
    expect(p?.responder).toBe(TEXTO_DE_ATE_LOGO);
    expect(p?.conversa.etapa).toBe('');
    expect(passoDoOk(p!.conversa, 'obrigado', AGORA + 120000)?.responder).toBe('');
    expect(passoDoOk(aberta, 'me manda o DAS', AGORA + 60000)).toBeNull();
    expect(passoDoOk(null, 'ok', AGORA)).toBeNull();
  });
  it('com o menu esperando o número, o ok não encerra nem responde', () => {
    const esperando = { ...CONVERSA_NOVA, etapa: 'menu' as const, empresa: PADARIA, menuEm: AGORA, aguardando: true };
    expect(passoDoOk(esperando, 'ok', AGORA + 60000)).toEqual({ responder: '', conversa: esperando });
  });
  it('o fim de cada atendimento não pede mais o 0', () => {
    expect(TEXTO_DE_MAIS_ALGUMA).not.toContain('*0*');
  });
});

describe('cobrar os documentos pelo WhatsApp (30/11/2026)', () => {
  it('o pedido leva o código e o mês; recusa sem cliente ou mês', () => {
    const p = pedidoDeCobranca({ codigo: '123', nome: 'Padaria Boa', competencia: '2026-10' }, { nome: 'Ana', email: 'a@x', uid: 'u' });
    expect([p.tipo, p.codigo, p.competencia, p.status]).toEqual([TIPO_DA_COBRANCA, '123', '2026-10', 'pendente']);
    expect(() => pedidoDeCobranca({ codigo: '', nome: '', competencia: '2026-10' }, { nome: '', email: '', uid: '' })).toThrow(/cliente/);
    expect(() => pedidoDeCobranca({ codigo: '1', nome: '', competencia: '2026-13' }, { nome: '', email: '', uid: '' })).toThrow(/mês/);
  });
  it('o texto tem o mês, a lista e o jeito de mandar', () => {
    const t = textoDaCobrancaDeDocumentos({ empresa: 'PADARIA BOA LTDA', competencia: '2026-10', faltando: ['Extrato Bancário', 'Comprovante'], link: 'https://x/cliente' });
    expect([t.includes('*outubro de 2026*'), t.includes('*Padaria Boa LTDA*'), t.includes('\n\n• Extrato Bancário\n• Comprovante\n\n'), t.endsWith('📎\nOu pelo link: https://x/cliente')]).toEqual([true, true, true, true]);
    expect(GRUPOS_DAS_CHAVES[1].chaves).toContain('cobranca');
  });
});

describe('o áudio no simulador (30/11/2026)', () => {
  it('o WAV tem o cabeçalho certo e as amostras', () => {
    const w = wavMono16(new Float32Array([0, 1, -1]), 16000);
    const t = (a: number, b: number) => String.fromCharCode(...w.slice(a, b));
    expect([t(0, 4), t(8, 12), t(36, 40), w.length]).toEqual(['RIFF', 'WAVE', 'data', 50]);
    const v = new DataView(w.buffer);
    expect([v.getUint32(24, true), v.getUint16(22, true), v.getInt16(46, true), v.getInt16(48, true)]).toEqual([16000, 1, 32767, -32768]);
  });
  it('com áudio, o texto pode vir vazio', () => {
    const p = pedidoDeSimulacao({ sessao: 's1', empresa: { codigo: '1', nome: '' }, texto: '', comAudio: true }, { nome: '', email: '', uid: '' });
    expect(p.texto).toBe('');
  });
});

describe('o modelo da transcrição (30/11/2026)', () => {
  it('usa o apelido latest e só troca quando o modelo não existe', () => {
    expect(MODELOS_DA_TRANSCRICAO[0]).toBe('gemini-flash-lite-latest');
    expect(modeloIndisponivel('{"error":{"code":404,"message":"This model models/gemini-2.5-flash-lite is no longer available to new users."}}')).toBe(true);
    expect(modeloIndisponivel('{"error":{"code":429,"message":"Resource has been exhausted"}}')).toBe(false);
  });
});

describe('os documentos do DP pelo WhatsApp (30/11/2026)', () => {
  it('a legenda do primeiro arquivo e o nome nos outros', () => {
    const m = mensagemDoDp({ cliente: 'Padaria Boa', competencia: '2026-10', quantos: 3 }, false);
    expect([m.includes('Padaria Boa'), /documentos do (DP|Departamento Pessoal) de outubro de 2026/.test(m), m.includes('(3 arquivos)'), /e-mail/.test(m)]).toEqual([true, true, true, true]);
    expect(mensagemDoDp({ cliente: 'X', competencia: '2026-10', quantos: 1 }, false)).not.toContain('arquivos)');
    // dois meses no mesmo lote: um cumprimento só, com os dois (09/12/2026)
    const dois = mensagemDoDp({ cliente: 'X', competencia: '2026-12', competencias: ['2026-12', '2026-11'], quantos: 3 }, false);
    expect(dois).toContain('novembro e dezembro de 2026');
    expect(dois).toContain('(3 arquivos)');
    expect(mesesPorExtenso(['2027-01', '2026-12'])).toBe('dezembro de 2026 e janeiro de 2027');
    expect(mesesPorExtenso(['2026-09', '2026-10', '2026-11'])).toBe('setembro, outubro e novembro de 2026');
    expect(legendaDoArquivoDoDp('Folha de pagamento 10-2026.pdf')).toContain('Folha de pagamento 10-2026');
    expect(legendaDoArquivoDoDp('Folha de pagamento 10-2026.pdf')).not.toContain('.pdf');
    expect(mensagemDoDp({ cliente: 'X', competencia: '2026-10', quantos: 1, semEmail: true }, true)).not.toMatch(/e-mail/);
    expect(GRUPOS_DAS_CHAVES[1].chaves).toContain('documentosDp');
  });
});

describe('a espera no limite do chip (30/11/2026)', () => {
  it('reconhece o freio e a espera', () => {
    expect(ehFreioDoChip('limite de 30 mensagens de WhatsApp por hora atingido; tente mais tarde')).toBe(true);
    expect(ehFreioDoChip('limite de 150 mensagens de WhatsApp por dia atingido; tente amanhã')).toBe(true);
    expect(ehFreioDoChip('limite de 100 respostas de WhatsApp por hora atingido; tente mais tarde')).toBe(true);
    expect(ehFreioDoChip('limite de 500 respostas de WhatsApp por dia atingido; tente amanhã')).toBe(true);
    expect(ehFreioDoChip('o WhatsApp do robô não está conectado')).toBe(false);
    const agora = Date.parse('2026-11-30T12:00:00Z');
    expect(aindaEspera({ esperarAte: new Date(agora + ESPERA_NO_FREIO_MS).toISOString() }, agora)).toBe(true);
    expect(aindaEspera({ esperarAte: '2026-11-30T11:00:00Z' }, agora)).toBe(false);
    expect(aindaEspera({}, agora)).toBe(false);
  });
});

describe('as mensagens variadas (30/11/2026, "nao mandar msg sempre iguais")', () => {
  const clientes = ['Padaria Boa', 'Mercado Bom', 'Torra Torra LTDA', 'Minas Forestry', 'Dornas Havana', 'Agropecuária X', 'Oficina do Zé', 'Loja Azul'];
  it('num lote, os clientes recebem textos diferentes, todos com os dados', () => {
    const guias = clientes.map(c => mensagemDasGuias({ cliente: c, competencia: '2026-10', link: 'https://x/g' }, true));
    expect(new Set(guias.map(g => g.replace(/Padaria Boa|Mercado Bom|Torra Torra LTDA|Minas Forestry|Dornas Havana|Agropecuária X|Oficina do Zé|Loja Azul/, 'N'))).size).toBeGreaterThan(2);
    guias.forEach((g, i) => expect([g.includes(clientes[i]), g.includes('outubro de 2026'), g.includes('https://x/g'), g.includes('MENU')]).toEqual([true, true, true, true]));
    const dp = clientes.map(c => mensagemDoDp({ cliente: c, competencia: '2026-10', quantos: 2 }, false));
    expect(new Set(dp.map((t, i) => t.replace(clientes[i], 'N'))).size).toBeGreaterThan(2);
    dp.forEach(t => expect(t).toMatch(/por aqui|responda|responder/i));
  });
  it('o mesmo pedido sai sempre igual (o sorteio é pela semente)', () => {
    const d = { cliente: 'Padaria Boa', competencia: '2026-10', valor: 100, vencimento: '2026-11-10' };
    expect(mensagemDoBoleto(d, true)).toBe(mensagemDoBoleto(d, true));
  });
  it('a cobrança e a pergunta da nota também variam, com os dados', () => {
    const cobs = clientes.map(c => textoDaCobrancaDeDocumentos({ empresa: c, competencia: '2026-10', faltando: ['Extrato'] }));
    expect(new Set(cobs.map(t => t.split('\n')[0].replace(/\*[^*]+\*$/, '').replace(/de \*[^*]+\*/, ''))).size).toBeGreaterThan(1);
    cobs.forEach(t => expect([t.includes('outubro de 2026'), t.includes('• Extrato')]).toEqual([true, true]));
    clientes.forEach(c => expect(perguntaDaAvaliacao(c)).toMatch(/1 a 5/));
  });
});

describe('as pausas que parecem gente (30/11/2026)', () => {
  const agora = Date.parse('2026-11-30T15:00:00Z');
  it('a pausa longa só depois de uns 8 a 12 envios em 10 min, de 3 a 8 min', () => {
    const poucos = Array.from({ length: 7 }, (_, i) => agora - i * 30000);
    const muitos = Array.from({ length: 12 }, (_, i) => agora - i * 30000);
    expect(pausaDoLote(poucos, agora, [0, 0])).toBe(0);
    expect(pausaDoLote(muitos, agora, [1, 0])).toBe(3 * 60000);
    expect(pausaDoLote(muitos, agora, [1, 1])).toBe(8 * 60000);
    expect(pausaDoLote(muitos.map(t => t - 3600000), agora, [0, 0])).toBe(0);
  });
  it('o digitando cresce com o texto, de 1,5 a 9 s (±20%)', () => {
    expect(tempoDigitando('ok', 0.5)).toBe(1500);
    expect(tempoDigitando('x'.repeat(5000), 0.5)).toBe(9000);
    expect(tempoDigitando('x'.repeat(100), 0)).toBe(Math.round(4300 * 0.8));
  });
  it('o sorteio é estável e espalha', () => {
    expect(escolhaPor('a', 4)).toBe(escolhaPor('a', 4));
    expect(new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(s => escolhaPor(s, 4))).size).toBeGreaterThan(1);
  });
});

describe('muitas variações (30/11/2026, "quero mais variacoes, muito mais")', () => {
  it('num lote de 40 clientes, quase todos recebem um texto diferente', () => {
    const nomes = Array.from({ length: 40 }, (_, i) => 'Empresa ' + (i + 1));
    const norm = (t: string, n: string) => t.split(n).join('N');
    const guias = new Set(nomes.map(n => norm(mensagemDasGuias({ cliente: n, competencia: '2026-10', link: 'https://x' }, true), n)));
    const dp = new Set(nomes.map(n => norm(mensagemDoDp({ cliente: n, competencia: '2026-10', quantos: 2 }, true), n)));
    const boleto = new Set(nomes.map(n => norm(mensagemDoBoleto({ cliente: n, competencia: '2026-10', valor: 500, vencimento: '2026-11-10' }, true), n)));
    expect(guias.size).toBeGreaterThanOrEqual(30);
    expect(dp.size).toBeGreaterThanOrEqual(30);
    expect(boleto.size).toBeGreaterThanOrEqual(30);
  });
});

describe('a cara da mensagem (30/11/2026)', () => {
  it('sem o nome, os números e o link: duas mensagens iguais para clientes diferentes têm a mesma cara', () => {
    const a = assinaturaDaMensagem('Oi, PADARIA BOA LTDA! Guias de 10/2026: https://x/a1', ['PADARIA BOA LTDA', 'Padaria Boa LTDA']);
    const b = assinaturaDaMensagem('Oi, Mercado Bom! Guias de 11/2026: https://x/b2', ['Mercado Bom']);
    expect(a).toBe(b);
    expect(assinaturaDaMensagem('Olá, X!', ['X'])).not.toBe(assinaturaDaMensagem('Oi, X!', ['X']));
  });
  it('o sal muda a versão', () => {
    const d = { cliente: 'Padaria Boa', competencia: '2026-10', quantos: 2 };
    const caras = new Set(Array.from({ length: 10 }, (_, i) => assinaturaDaMensagem(mensagemDoDp({ ...d, sal: '#' + i }, true), ['Padaria Boa'])));
    expect(caras.size).toBeGreaterThan(5);
  });
});

describe('fotoVelha (18/12/2026)', () => {
  const agora = Date.parse('2026-12-18T21:00:00Z');
  it('com foto, uma semana; sem foto, 1 hora; nunca olhou, já', () => {
    expect(fotoVelha({ foto: 'data:x', fotoEm: '2026-12-18T19:06:00Z' }, agora)).toBe(false);
    expect(fotoVelha({ foto: 'data:x', fotoEm: '2026-12-10T19:06:00Z' }, agora)).toBe(true);
    expect(fotoVelha({ foto: '', fotoEm: '2026-12-18T19:06:00Z' }, agora)).toBe(true);
    expect(fotoVelha({ foto: '', fotoEm: '2026-12-18T20:30:00Z' }, agora)).toBe(false);
    expect(fotoVelha({}, agora)).toBe(true);
  });
});

describe('o que os agentes do simulador acharam (21/12/2026)', () => {
  it('pedir um humano, o responsável ou uma ligação, em mensagem curta', () => {
    expect(['quero falar com um humano', 'quero falar com o responsável agora', 'me liga por favor', 'tem atendente?'].map(t => W.pedeUmaPessoa(t))).toEqual([true, true, true, true]);
    expect(W.pedeUmaPessoa('me manda o DAS de novembro')).toBe(false);
    expect(W.pedeUmaPessoa('preciso do DAS, do FGTS, do boleto, da folha, da relação de funcionários e se não der me passa pro responsável')).toBe(false);
  });
  it('arquivos com o mesmo nome ganham (2), (3)', () => {
    expect(W.nomesSemRepetir(['DAE.pdf', 'DAS.pdf', 'DAE.pdf', 'dae.pdf'])).toEqual(['DAE.pdf', 'DAS.pdf', 'DAE (2).pdf', 'dae (3).pdf']);
  });
  it('o "ok" com o protocolo aberto fica quieto; o "tchau" se despede', () => {
    const agora = Date.parse('2026-12-21T15:00:00Z');
    const base = { ...W.CONVERSA_NOVA, etapa: 'menu' as const, menuEm: agora - 60000 };
    expect(W.passoDoOk({ ...base, protocolo: { numero: '2026-000001', em: agora - 60000 } }, 'ok', agora)?.responder).toBe('');
    expect(W.passoDoOk(base, 'tchau', agora)?.responder).toBe(W.TEXTO_DE_TCHAU);
    expect(W.passoDoOk(base, 'valeu', agora)?.responder).toBe(W.TEXTO_DE_ATE_LOGO);
  });
  it('o boleto que não achou, passado direto à equipe, não manda responder um número', () => {
    const t = W.textoDosDocumentos('boleto', { codigo: '1', nome: 'Padaria Boa', clienteId: 'c1' }, null, true);
    expect(t).toContain('Já passei para a nossa equipe');
    expect(t).not.toMatch(/responda \*\d\*/);
  });
  it('a pergunta leva o dia de hoje, o horário e as regras da conversa', () => {
    const p = W.conversaParaOClaude({ empresa: 'X', agora: Date.parse('2026-12-21T15:00:00Z'), documentos: [], historico: [], recebido: 'oi' });
    expect(p).toContain('21/12/2026');
    expect(p).toContain('Horário do escritório: seg. a qui.');
    expect(p).toContain(W.REGRAS_DA_CONVERSA);
    expect(p).toContain('Quer que a gente recalcule? Se sim, para qual data?'); // 22/12/2026: a guia vencida
  });
});

describe('só um cumprimento', () => {
  it('reconhece o cumprimento e não confunde com um pedido', () => {
    for (const x of ['Oi', 'oi!', 'Oiii', 'Olá, bom dia!', 'Boa tarde, tudo bem?', 'oi 👋']) expect(ehSoCumprimento(x), x).toBe(true);
    for (const x of ['', '👋', 'oi, preciso da guia', 'bom dia, o Vitor está?', 'sim', 'ok', 'oi 2']) expect(ehSoCumprimento(x), x).toBe(false);
  });
});

describe('o cumprimento só no começo (22/12/2026, "Boa tarde!" a cada resposta)', () => {
  const agora = 1e12, ha = (min: number) => agora - min * 60000, f = W.semCumprimentarDeNovo;
  it('tira no meio da conversa e mantém no começo, horas depois ou se o cliente cumprimentou', () => {
    expect(f('Boa tarde! Por gentileza, não mande a senha.', 'posso mandar a senha?', agora, ha(1))).toBe('Por gentileza, não mande a senha.');
    expect(f('Oi, boa tarde, tudo bem? segue a guia.', 'manda a guia', agora, ha(5))).toBe('Segue a guia.');
    for (const [doCliente, ia] of [['manda a guia', undefined], ['manda a guia', ha(300)], ['Boa tarde, manda a guia', ha(1)]] as const) expect(f('Boa tarde! Segue.', doCliente, agora, ia)).toBe('Boa tarde! Segue.');
  });
  it('não estraga a resposta que só parece cumprimento', () => {
    for (const t of ['Boa tarde!', 'Oito guias em aberto.', 'Tudo certo com a guia de novembro.']) expect(f(t, 'e aí', agora, ha(1))).toBe(t);
  });
});

it('as mensagens com os nomes de antes (Corujinha, NADS) continuam sendo do robô, sem o título', () => {
  for (const nome of ['Sona', 'Corujinha', 'NADS']) {
    const m = W.mensagemDoHistorico({ key: { id: 'x', fromMe: true, remoteJid: '5538999990000@s.whatsapp.net' }, messageTimestamp: 1790000000, message: { conversation: '*' + nome + ' (Autoatendimento Nilma Contabilidade)*\n\nSegue a guia.' } });
    expect(m?.mensagem).toMatchObject({ de: 'robo', texto: 'Segue a guia.' });
  }
  // o de hoje, sem o "Autoatendimento" (22/12/2026)
  const hoje = W.mensagemDoHistorico({ key: { id: 'y', fromMe: true, remoteJid: '5538999990000@s.whatsapp.net' }, messageTimestamp: 1790000000, message: { conversation: '*Sona*\n\nSegue a guia.' } });
  expect(hoje?.mensagem).toMatchObject({ de: 'robo', texto: 'Segue a guia.' });
});

describe('semDarPorFeito (22/12/2026)', () => {
  it('o pedido para fazer fica com o "Certo!"; o emoji sozinho e o "URGENTE" não são resposta', () => {
    const ferias = { tipo: 'ferias' as const, titulo: 'Férias', texto: 'x' };
    expect(semFalarDaEquipe('Já registrei o pedido.', ferias)).toBe('Certo!');
    expect(semFalarDaEquipe('Boa tarde! Já registrei o pedido.', ferias)).toBe('Boa tarde! Certo!');
    expect(semFalarDaEquipe('A equipe vai verificar.', { ...ferias, tipo: 'duvida' })).toBe('Vou confirmar isso para você.');
    expect(semFalarDaEquipe('🤝🏻 A equipe vai verificar.')).toBe('Vou confirmar isso para você.');
    expect(avisoDaEquipeAoCliente(['URGENTE: admissão do Pedro em 02/01'])).toContain('• Admissão do Pedro em 02/01');
  });
  it('o recálculo que ainda é da equipe não sai como feito', () => {
    expect(semFalarDaEquipe('Certo, o DAS de novembro recalculado para pagar dia 30/12.')).toBe('Certo, o DAS de novembro para pagar dia 30/12.');
    expect(semFalarDaEquipe('Combinado, o DAS de novembro já foi recalculado para o dia 28/12.')).toBe('Combinado, o DAS de novembro para o dia 28/12.');
    expect(semFalarDaEquipe('O DAS vai ser recalculado para o dia 28/12.')).toBe('O DAS vai ser recalculado para o dia 28/12.');
  });
});

describe('semOutraEmpresa (22/12/2026)', () => {
  const g = { ...CONVERSA_NOVA, empresa: { codigo: '123', nome: 'Padaria', clienteId: 'c1' }, historicoDe: '123', iaEm: 5, historico: [{ de: 'robo' as const, texto: 'Faltam os extratos.' }] };
  it('a conversa da empresa que não é mais do número não segue adiante', () => {
    expect(semOutraEmpresa(g, ['123', '9'])).toBe(g);
    expect(semOutraEmpresa(g, ['456'])).toMatchObject({ empresa: null, historico: [] });
    expect(semOutraEmpresa(g, [])).toMatchObject({ empresa: null, historico: [] });
    expect(semOutraEmpresa({ ...g, empresa: null }, ['456'])).toMatchObject({ historico: [] });
    expect(semOutraEmpresa(null, ['456'])).toBeNull();
  });
});

it('o CNPJ com letras também não vai ao Claude', () => {
  const p = W.perguntaAoClaude('meu cnpj é 12abc34501de35 e 11222333000181', 'EMPRESA INVENTADA');
  expect(p).toContain('meu cnpj é [número] e [número]');
});
