import { errosDaFrase } from './whatsappJeitoDaSona';
import { describe, expect, it } from 'vitest';
import { conversaComMensagem, lerConversa } from './whatsappAtendimento';
import { comNomeDaPessoa } from './whatsappParaAPessoa';
import * as P from './whatsappProtocolo';
import * as A from './whatsappPrazoDoAceite';
import {
  atendimentoAberto, atendimentoEncaminhado, atendimentoEncerrado, deveEncerrarSozinho, ENCERRA_SEM_RESPOSTA_MS, lerAtendimento, protocoloFormatado,
  proximoProtocolo, quemRecebeOAtendimento, textoDoEncaminhado, textoDoEncerrado, textoDoProtocoloAberto,
} from './whatsappProtocolo';

const EQUIPE = [
  { uid: 'ana', nome: 'Ana Souza', departamento: 'fiscal' },
  { uid: 'bia', nome: 'Bia', departamento: 'fiscal' },
  { uid: 'caio', nome: 'Caio', departamento: 'contabil' },
  { uid: 'savio', nome: 'Savio', departamento: 'dp' },
  { uid: 'dona', nome: 'Nilma', nivel: 'diretor' },
  { uid: 'velho', nome: 'Velho', departamento: 'fiscal', ativo: false },
];
const AGORA = new Date('2026-12-10T13:00:00.000Z');

describe('o protocolo do atendimento (10/12/2026)', () => {
  it('o número: um contador por ano, que recomeça na virada (pela hora de Brasília)', () => {
    expect(protocoloFormatado(2026, 123)).toBe('2026-000123');
    expect(proximoProtocolo(null, AGORA)).toEqual({ protocolo: '2026-000001', contador: { ano: 2026, proximo: 2 } });
    expect(proximoProtocolo({ ano: 2026, proximo: 57 }, AGORA).protocolo).toBe('2026-000057');
    expect(proximoProtocolo({ ano: 2025, proximo: 900 }, AGORA).protocolo).toBe('2026-000001');
    // 1º de janeiro às 0h30 UTC ainda é 31/12 em Brasília
    expect(proximoProtocolo({ ano: 2026, proximo: 10 }, new Date('2027-01-01T00:30:00.000Z')).protocolo).toBe('2026-000010');
  });

  it('quem recebe: o responsável da empresa no setor; sem ele, o setor inteiro; sem ninguém, um Diretor', () => {
    expect(quemRecebeOAtendimento(EQUIPE, 'fiscal', 'Ana Souza')).toEqual(['ana']);
    expect(quemRecebeOAtendimento(EQUIPE, 'fiscal', '')).toEqual(['ana', 'bia']);
    // o responsável de outro setor não vale: vai o setor inteiro
    expect(quemRecebeOAtendimento(EQUIPE, 'fiscal', 'Caio')).toEqual(['ana', 'bia']);
    expect(quemRecebeOAtendimento(EQUIPE.filter(p => p.departamento !== 'contabil'), 'contabil', '')).toEqual(['dona']);
  });

  it('abrir, encaminhar e encerrar guardam os passos; o protocolo não muda', () => {
    const a = atendimentoAberto('2026-000007', 'fiscal', ['ana'], AGORA);
    expect(a).toMatchObject({ protocolo: '2026-000007', setor: 'fiscal', status: 'aberto', responsaveis: ['ana'] });
    const b = atendimentoEncaminhado(a, 'contabil', ['caio'], new Date(AGORA.getTime() + 60000), 'Ana Souza');
    expect([b.protocolo, b.setor, b.responsaveis, b.passos.map(p => p.tipo)]).toEqual(['2026-000007', 'contabil', ['caio'], ['aberto', 'encaminhado']]);
    const c = atendimentoEncerrado(b, new Date(AGORA.getTime() + 120000), 'Caio', 'equipe');
    expect([c.status, c.motivo, c.encerradoPor, c.passos.length]).toEqual(['encerrado', 'equipe', 'Caio', 3]);
    expect(lerAtendimento(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(lerAtendimento({ protocolo: 'x', setor: 'fiscal' })).toBeNull();
    expect(lerAtendimento({ protocolo: '2026-000001', setor: 'rh' })).toBeNull();
  });

  it('encerra sozinho só quando a última mensagem é da equipe e passaram 3 dias úteis', () => {
    const a = atendimentoAberto('2026-000008', 'dp', ['savio'], AGORA);
    const depois = (ms: number) => new Date(AGORA.getTime() + ms).toISOString();
    const daEquipe = [{ de: 'cliente', em: depois(1000) }, { de: 'equipe', em: depois(2000) }];
    expect(deveEncerrarSozinho(a, daEquipe, AGORA.getTime() + 2000 + ENCERRA_SEM_RESPOSTA_MS)).toBe(true);
    expect(deveEncerrarSozinho(a, daEquipe, AGORA.getTime() + 2 * 86400000)).toBe(false);
    // o robô falou depois: não muda nada. E só o robô falou: ninguém da equipe respondeu, não fecha
    expect(deveEncerrarSozinho(a, [...daEquipe, { de: 'robo', em: depois(3000) }], AGORA.getTime() + 2000 + ENCERRA_SEM_RESPOSTA_MS)).toBe(true);
    expect(deveEncerrarSozinho(a, [{ de: 'cliente', em: depois(0) }, { de: 'robo', em: depois(1000) }], AGORA.getTime() + 30 * 86400000)).toBe(false);
    // a última do cliente: ele espera a equipe, mesmo com o robô respondendo depois
    expect(deveEncerrarSozinho(a, [...daEquipe, { de: 'cliente', em: depois(3000) }, { de: 'robo', em: depois(4000) }], AGORA.getTime() + 10 * 86400000)).toBe(false);
    expect(deveEncerrarSozinho(a, [...daEquipe, { de: 'cliente', em: depois(3000) }], AGORA.getTime() + 10 * 86400000)).toBe(false);
    // sem mensagem depois de aberto, e encerrado, não fecha
    expect(deveEncerrarSozinho(a, [{ de: 'equipe', em: depois(-5000) }], AGORA.getTime() + 10 * 86400000)).toBe(false);
    expect(deveEncerrarSozinho(atendimentoEncerrado(a, AGORA, 'x', 'equipe'), daEquipe, AGORA.getTime() + 10 * 86400000)).toBe(false);
  });

  it('os textos ao cliente levam o número, o setor e quem responde', () => {
    const t = textoDoProtocoloAberto({ protocolo: '2026-000009', setor: 'fiscal', nomes: ['Ana Souza'], fora: '' });
    expect(t).toContain('Abrimos o atendimento *nº 2026-000009* com o *Fiscal*. Ana vai te responder por aqui.');
    expect(t).toContain('Guarde o número do protocolo');
    expect(textoDoProtocoloAberto({ protocolo: '2026-000009', setor: 'contabil', nomes: [], fora: 'Estamos fora do horário.', naoEntendi: true }))
      .toMatch(/^Desculpe, não consegui entender\. .*A equipe vai te responder por aqui\. Estamos fora do horário\./);
    expect(textoDoProtocoloAberto({ protocolo: '2026-000009', setor: 'dp', nomes: ['Savio', 'Ana'], fora: '', jaAberto: true })).toContain('continua aberto: avisamos de novo Savio e Ana');
    // 21/12/2026: o aviso da transferência de setor (e o "queria falar com o Caio", com o nome)
    expect(textoDoEncaminhado('2026-000009', 'contabil')).toBe('Seu atendimento *nº 2026-000009* passou para o *Contábil*. Já está tudo registrado, você não precisa repetir nada.');
    expect(textoDoEncaminhado('2026-000009', 'contabil', ['Caio Lima'])).toBe('Seu atendimento *nº 2026-000009* passou para *Caio*, do *Contábil*. Já está tudo registrado, você não precisa repetir nada.');
    expect(textoDoEncerrado('2026-000009', 'sem-resposta')).toContain('3 dias úteis sem resposta');
  });

  it('a conversa guarda o atendimento quando chega mensagem, e a tela lê', () => {
    const a = atendimentoAberto('2026-000010', 'fiscal', ['ana'], AGORA);
    const doc = conversaComMensagem({ numero: '5538999991234', atendimento: a, atendimentos: [] }, '5538999991234', { de: 'cliente', texto: 'oi', em: AGORA.toISOString() });
    expect(doc.atendimento).toEqual(a);
    const tela = lerConversa('whatsapp-conversa-553899991234', doc);
    expect(tela.atendimento?.protocolo).toBe('2026-000010');
    expect(tela.atendimentos).toEqual([]);
  });

  it('o pedido na tela: aceito, fica com a pessoa e o nome "Contábil · Felipe"; transferido, pede de novo', () => {
    const agora = new Date('2026-12-10T18:40:00Z');
    const nomeDe = (u: string) => ({ u1: 'Felipe Souza', u2: 'Ana', u3: 'Bruno' } as Record<string, string>)[u] || '';
    const aberto = P.atendimentoAberto('2026-000001', 'contabil', ['u1'], agora);
    expect(P.pedidoNaTela(aberto, 'u1')).toBe(true);
    expect(P.pedidoNaTela(aberto, 'u2')).toBe(false);
    expect(P.nomeDoAtendimento(aberto, nomeDe)).toBe('Contábil · Felipe');
    expect(P.nomeDoAtendimento(P.atendimentoAberto('2026-000001', 'fiscal', ['u2', 'u3'], agora), nomeDe)).toBe('Fiscal');
    const aceito = P.atendimentoAceito(P.atendimentoAberto('2026-000001', 'contabil', ['u1', 'u3'], agora), { uid: 'u3', nome: 'Bruno Lima' }, agora);
    expect(aceito.responsaveis).toEqual(['u3']);
    expect(P.pedidoNaTela(aceito, 'u3')).toBe(false);
    expect(P.nomeDoAtendimento(aceito, nomeDe)).toBe('Contábil · Bruno');
    expect(aceito.passos.map(p => p.tipo)).toEqual(['aberto', 'aceito']);
    // gravado e lido de volta
    expect(P.lerAtendimento(JSON.parse(JSON.stringify(aceito)))?.aceitoPor).toEqual({ uid: 'u3', nome: 'Bruno Lima', em: agora.toISOString() });
    const passado = P.atendimentoEncaminhado(aceito, 'fiscal', ['u2'], agora, 'Bruno');
    expect(passado.aceitoPor).toBeUndefined();
    expect(P.pedidoNaTela(passado, 'u2')).toBe(true);
    // a Sona apresenta quem chegou e se despede (23/12/2026); quem ela não atendeu recebe só a apresentação
    expect(P.textoDoAceito('Felipe Souza')).toBe('*Felipe* entrou no chat, foi um prazer conversar com você, até a próxima. 😢');
    expect(P.textoDoAceito('Felipe Souza', undefined, false)).toBe('*Felipe* entrou no chat para falar com você.');
    for (const f of [...P.FRASES_DO_ACEITE, ...P.FRASES_DE_QUEM_CHEGOU]) { expect(f.split('{nome}')).toHaveLength(2); expect([f, errosDaFrase(f.replace('{nome}', 'x'))]).toEqual([f, '']); }
    expect(P.FRASES_DO_ACEITE.every(f => f.endsWith('😢'))).toBe(true);
  });

  it('a assinatura da resposta leva o setor do atendimento aberto', () => {
    expect(comNomeDaPessoa('oi', 'Felipe Souza', 'Contábil')).toBe('*Felipe · Contábil*\n_Nilma Contabilidade_\n\noi');
    expect(comNomeDaPessoa('oi', 'Felipe Souza')).toBe('*Felipe*\n_Nilma Contabilidade_\n\noi');
  });

  it('a transferência (21/12/2026): só avisa quando muda, e a equipe vê de onde para onde', () => {
    const agora = new Date('2026-12-21T13:00:00Z');
    const nomeDe = (u: string) => ({ u1: 'Felipe Souza', u2: 'Ana', u3: 'Bruno' } as Record<string, string>)[u] || '';
    const aberto = P.atendimentoAberto('2026-000123', 'fiscal', ['u2'], agora);
    expect(P.transferenciaMuda(aberto, 'fiscal', ['u2'])).toBe(false);
    expect(P.transferenciaMuda(aberto, 'fiscal', ['u3'])).toBe(true);
    expect(P.transferenciaMuda(aberto, 'contabil', ['u2'])).toBe(true);
    expect(P.transferenciaMuda(aberto, 'fiscal', ['u2', 'u3'])).toBe(true);
    const aceito = P.atendimentoAceito(aberto, { uid: 'u2', nome: 'Ana' }, new Date(agora.getTime() + 1000));
    const passado = P.atendimentoEncaminhado(aceito, 'contabil', ['u1'], new Date(agora.getTime() + 2000), 'Ana Souza');
    const deNovo = P.atendimentoEncaminhado(passado, 'dp', ['u1', 'u2', 'u3'], new Date(agora.getTime() + 3000), 'cliente');
    // 13:00Z = 10:00 em Brasília
    expect(P.avisosDoProtocolo([deNovo], nomeDe).map(a => a.texto)).toEqual([
      '10:00 · ↪ Ana passou o atendimento nº 2026-000123: Fiscal · Ana → Contábil · Felipe',
      '10:00 · ↪ O cliente passou o atendimento nº 2026-000123: Contábil · Felipe → DP',
    ]);
    expect(P.avisosDoProtocolo([aberto, aceito], nomeDe)).toEqual([]);
  });

  it('encerrar sem concluir (21/12/2026): grava o resultado e o motivo, o cliente lê outra mensagem e a equipe vê a linha', () => {
    const agora = new Date('2026-12-21T14:00:00Z');
    const a = P.atendimentoAberto('2026-000124', 'fiscal', ['u2'], agora);
    const fim = P.atendimentoEncerrado(a, agora, 'Ana Souza', 'equipe', { resultado: 'nao-concluido', motivoDaEquipe: '  falta a senha do portal  ' });
    expect([fim.status, fim.resultado, fim.motivoDaEquipe]).toEqual(['encerrado', 'nao-concluido', 'falta a senha do portal']);
    expect(P.lerAtendimento(JSON.parse(JSON.stringify(fim)))).toEqual(fim);
    const ok = P.atendimentoEncerrado(a, agora, 'Ana', 'equipe');
    expect([ok.resultado, P.lerAtendimento(JSON.parse(JSON.stringify(ok)))?.resultado]).toEqual([undefined, undefined]);
    expect(P.textoDoEncerrado('2026-000124', 'equipe', 'nao-concluido')).toBe('Encerramos o atendimento *nº 2026-000124* sem conseguir concluir o que você pediu por aqui. Se precisar, é só mandar *menu* para abrir um novo, ou falar com o escritório.');
    expect(P.textoDoEncerrado('2026-000124', 'equipe')).toContain('foi encerrado. Obrigado pelo contato!');
    expect(P.avisosDoProtocolo([fim], () => '').map(x => x.texto)).toEqual(['11:00 · ✕ Ana encerrou o atendimento nº 2026-000124 sem concluir: falta a senha do portal']);
    expect(P.avisosDoProtocolo([ok], () => '')).toEqual([]);
  });

  it('os motivos do sem concluir (21/12/2026): o cliente recebe o porquê e a explicação; a equipe lê o motivo; o antigo continua', () => {
    const agora = new Date('2026-12-21T14:00:00Z');
    const a = P.atendimentoAberto('2026-000123', 'fiscal', ['u2'], agora);
    const txt = (porQue: P.PorQueSemConcluir, explicacao = '') => P.textoDoEncerrado('2026-000123', 'equipe', 'nao-concluido', { porQue, explicacao });
    expect(P.MOTIVOS_SEM_CONCLUIR.map(m => m.valor)).toEqual(['documento', 'orgao-publico', 'fora-do-escritorio', 'cliente-sumiu', 'cliente-desistiu', 'outro']);
    expect(txt('documento', 'Falta o extrato de novembro do Sicoob')).toBe('Encerramos o atendimento *nº 2026-000123* sem concluir: *faltou documento ou informação sua*. Falta o extrato de novembro do Sicoob. Quando tiver, é só mandar *menu* para abrir um novo.');
    expect(txt('documento')).toBe('Encerramos o atendimento *nº 2026-000123* sem concluir: *faltou documento ou informação sua*. Quando tiver, é só mandar *menu* para abrir um novo.');
    expect(txt('orgao-publico')).toBe('Encerramos o atendimento *nº 2026-000123* sem concluir: *o pedido depende de um órgão público (Receita, Prefeitura, Junta ou SEFAZ)*. Se precisar retomar depois, é só mandar *menu* para abrir um novo.');
    expect(txt('fora-do-escritorio')).toBe('Encerramos o atendimento *nº 2026-000123* sem concluir: *esse não é um serviço que o escritório faz*. Para outro assunto, é só mandar *menu*.');
    expect(txt('cliente-sumiu')).toBe('Encerramos o atendimento *nº 2026-000123* sem concluir: *não tivemos a sua resposta*. Se ainda precisar, é só mandar *menu* para abrir um novo.');
    expect(txt('cliente-desistiu', 'Como combinado por telefone!')).toBe('Encerramos o atendimento *nº 2026-000123* sem concluir: *você pediu para cancelar*. Como combinado por telefone! Se mudar de ideia, é só mandar *menu* para abrir um novo.');
    expect(txt('outro', 'A Junta está em greve')).toBe('Encerramos o atendimento *nº 2026-000123* sem concluir. A Junta está em greve. Se precisar, é só mandar *menu* para abrir um novo.');
    // "Outro" sem a explicação não sai (a tela não deixa); se chegar assim, a frase geral
    expect(txt('outro')).toBe(P.textoDoEncerrado('2026-000123', 'equipe', 'nao-concluido'));
    expect([P.semConcluirPronto('', ''), P.semConcluirPronto('documento', ''), P.semConcluirPronto('outro', '  '), P.semConcluirPronto('outro', 'x')]).toEqual([false, true, false, true]);
    // grava, relê e a equipe vê o motivo e a explicação
    const fim = P.atendimentoEncerrado(a, agora, 'Ana Souza', 'equipe', { resultado: 'nao-concluido', porQue: 'documento', explicacao: '  Falta o extrato  ' });
    expect([fim.resultado, fim.porQue, fim.explicacao, fim.motivoDaEquipe]).toEqual(['nao-concluido', 'documento', 'Falta o extrato', undefined]);
    expect(P.lerAtendimento(JSON.parse(JSON.stringify(fim)))).toEqual(fim);
    expect(P.avisosDoProtocolo([fim], () => '').map(x => x.texto)).toEqual(['11:00 · ✕ Ana encerrou o atendimento nº 2026-000123 sem concluir: Faltou documento do cliente · Falta o extrato']);
    const outro = P.atendimentoEncerrado(a, agora, 'Ana', 'equipe', { resultado: 'nao-concluido', porQue: 'outro', explicacao: 'A Junta está em greve' });
    expect(P.porQueParaAEquipe(outro)).toBe('A Junta está em greve');
    expect(P.porQueParaAEquipe(P.atendimentoEncerrado(a, agora, 'Ana', 'equipe', { resultado: 'nao-concluido', porQue: 'cliente-sumiu' }))).toBe('Cliente não respondeu');
    // a explicação até 300 letras; o motivo que não existe não é gravado
    const longo = P.atendimentoEncerrado(a, agora, 'Ana', 'equipe', { resultado: 'nao-concluido', porQue: 'xyz' as P.PorQueSemConcluir, explicacao: 'a'.repeat(400) });
    expect([longo.porQue, longo.explicacao?.length]).toEqual([undefined, P.MAX_EXPLICACAO_AO_CLIENTE]);
    expect(P.lerAtendimento({ ...JSON.parse(JSON.stringify(fim)), porQue: 'inventado' })?.porQue).toBeUndefined();
    // o antigo (só o texto livre) continua lido e mostrado; o concluído não tem porquê
    const antigo = P.lerAtendimento({ protocolo: '2026-000099', setor: 'fiscal', status: 'encerrado', abertoEm: agora.toISOString(), responsaveis: [], passos: [], resultado: 'nao-concluido', motivoDaEquipe: 'falta a senha do portal' });
    expect([antigo?.porQue, antigo && P.porQueParaAEquipe(antigo)]).toEqual([undefined, 'falta a senha do portal']);
    expect(P.porQueParaAEquipe(P.atendimentoEncerrado(a, agora, 'Ana', 'equipe'))).toBe('');
    // encerrar de novo limpa o porquê de antes
    expect(P.atendimentoEncerrado(fim, agora, 'Ana', 'equipe').porQue).toBeUndefined();
  });

  it('os 3 dias úteis (21/12/2026): seg–sex no horário de Brasília, o fim de semana conta da segunda', () => {
    const br = (iso: string) => Date.parse(iso + '-03:00');
    const em = (iso: string) => new Date(P.encerraSozinhoEm(br(iso))).toISOString();
    expect(P.DIAS_UTEIS_PARA_ENCERRAR).toBe(3);
    // sexta 18/12 15h → quarta 23/12 15h; segunda 21/12 9h → quinta 24/12 9h
    expect(em('2026-12-18T15:00:00')).toBe(new Date(br('2026-12-23T15:00:00')).toISOString());
    expect(em('2026-12-21T09:00:00')).toBe(new Date(br('2026-12-24T09:00:00')).toISOString());
    // sábado e domingo: da segunda 0h, até o fim da quarta
    expect(em('2026-12-19T10:00:00')).toBe(new Date(br('2026-12-24T00:00:00')).toISOString());
    expect(em('2026-12-20T23:30:00')).toBe(new Date(br('2026-12-24T00:00:00')).toISOString());
    // sexta 22h em Brasília já é sábado em UTC: vale o dia de Brasília
    expect(em('2026-12-18T22:00:00')).toBe(new Date(br('2026-12-23T22:00:00')).toISOString());
    // nunca passa do máximo corrido
    for (let h = 0; h < 24 * 7; h++) expect(P.encerraSozinhoEm(br('2026-12-14T00:00:00') + h * 3600000) - (br('2026-12-14T00:00:00') + h * 3600000)).toBeLessThanOrEqual(P.ENCERRA_SEM_RESPOSTA_MS);
    // deveEncerrarSozinho usa os úteis: equipe na sexta 15h, cliente calado; terça não, quarta 15h sim
    const a = P.atendimentoAberto('2026-000200', 'fiscal', ['u1'], new Date(br('2026-12-18T09:00:00')));
    const ms = [{ de: 'cliente', em: new Date(br('2026-12-18T10:00:00')).toISOString() }, { de: 'equipe', em: new Date(br('2026-12-18T15:00:00')).toISOString() }];
    expect(P.deveEncerrarSozinho(a, ms, br('2026-12-22T23:00:00'))).toBe(false);
    expect(P.deveEncerrarSozinho(a, ms, br('2026-12-23T15:00:00'))).toBe(true);
  });

  it('o atendimento frequente (21/12/2026): a marca se lê, fica ao gravar mensagem e chega à tela', () => {
    expect(P.lerFrequente({ setor: 'contabil', pessoa: 'u3', por: 'Vitor', em: '2026-12-21T12:00:00.000Z' })).toEqual({ setor: 'contabil', pessoa: 'u3', por: 'Vitor', em: '2026-12-21T12:00:00.000Z' });
    expect(P.lerFrequente({ setor: 'rh' })).toBeNull();
    expect(P.lerFrequente(null)).toBeNull();
    const marca = { setor: 'fiscal', por: 'Ana', em: '2026-12-21T12:00:00.000Z' };
    const doc = conversaComMensagem({ numero: '5538999991234', frequente: marca }, '5538999991234', { de: 'cliente', texto: 'oi', em: '2026-12-21T13:00:00.000Z' });
    expect(doc.frequente).toEqual(marca);
    expect(lerConversa('whatsapp-conversa-553899991234', doc).frequente).toEqual(marca);
    expect(lerConversa('x', conversaComMensagem({ frequente: null }, '5538999991234', { de: 'cliente', texto: 'oi', em: '2026-12-21T13:00:00.000Z' })).frequente).toBeNull();
  });

  it('a transferência com a nota (21/12/2026): a fila, a dona, o Ciente, o Devolver e o caminho na conversa', () => {
    const t = (min: number) => new Date(Date.parse('2026-12-21T13:00:00Z') + min * 60000);
    const nomeDe = (u: string) => ({ u1: 'Nilma', u2: 'Felipe Souza', u3: 'Bruno' } as Record<string, string>)[u] || '';
    const aceito = P.atendimentoAceito(P.atendimentoAberto('2026-000123', 'fiscal', ['u1'], t(0)), { uid: 'u1', nome: 'Nilma' }, t(1));
    // para a fila do Contábil: sem dono, a nota presa no alto
    const fila = P.atendimentoEncaminhado(aceito, 'contabil', ['u2', 'u3'], t(5), 'Nilma', { nota: '  Quer o balancete; prometi para sexta.  ', porUid: 'u1' });
    expect([fila.aceitoPor, fila.passagem?.nota, fila.passos.slice(-1)[0].fila, fila.passos.slice(-1)[0].porUid]).toEqual([undefined, 'Quer o balancete; prometi para sexta.', true, 'u1']);
    expect(P.lerAtendimento(JSON.parse(JSON.stringify(fila)))).toEqual(fila);
    // o primeiro Aceitar vira o dono e a nota sai do alto
    const pego = P.atendimentoAceito(fila, { uid: 'u3', nome: 'Bruno' }, t(10));
    expect([pego.aceitoPor?.uid, pego.passagem]).toEqual(['u3', undefined]);
    // com a pessoa: já é a dona; o Ciente tira a nota
    const dona = P.atendimentoEncaminhado(aceito, 'contabil', ['u2'], t(5), 'Nilma', { nota: 'Falta o DRE.', porUid: 'u1', dono: { uid: 'u2', nome: 'Felipe Souza' } });
    expect([dona.aceitoPor?.uid, dona.passos.slice(-1)[0].fila, P.passagemLida(dona).passagem]).toEqual(['u2', undefined, undefined]);
    // o Devolver: volta ao setor de antes, com quem transferiu como dono; não devolve duas vezes
    expect(P.paraOndeDevolve(dona)).toEqual({ setor: 'fiscal', uids: ['u1'], dono: { uid: 'u1', nome: 'Nilma' } });
    const volta = P.atendimentoDevolvido(dona, 'É com o Fiscal.', 'Felipe Souza', 'u2', t(20));
    expect([volta?.setor, volta?.responsaveis, volta?.aceitoPor?.uid, volta?.passagem?.nota, volta?.passagem?.devolvido]).toEqual(['fiscal', ['u1'], 'u1', 'É com o Fiscal.', true]);
    expect(volta && P.atendimentoDevolvido(volta, 'de novo', 'Nilma', 'u1', t(30))).toBeNull();
    expect(P.atendimentoDevolvido(aceito, 'sem transferência', 'Nilma', 'u1', t(30))).toBeNull();
    // o caminho na conversa, com a hora de Brasília, quem passou e a nota
    expect(P.avisosDoProtocolo([volta!], nomeDe).map(a => a.texto)).toEqual([
      '10:05 · ↪ Nilma passou o atendimento nº 2026-000123: Fiscal · Nilma → Contábil · Felipe · Nota: Falta o DRE.',
      '10:20 · ↩ Felipe devolveu o atendimento nº 2026-000123: Contábil · Felipe → Fiscal · Nilma · Motivo: É com o Fiscal.',
    ]);
    expect(P.avisosDoProtocolo([fila], nomeDe).slice(-1)[0].texto).toBe('10:05 · ↪ Nilma passou o atendimento nº 2026-000123: Fiscal · Nilma → Contábil (fila do setor) · Nota: Quer o balancete; prometi para sexta.');
    const cobrado = P.atendimentoCobrado(fila, t(40), ['u9']);
    expect(P.avisosDoProtocolo([cobrado], u => (u === 'u9' ? 'Carla' : nomeDe(u))).slice(-1)[0].texto).toBe('10:40 · ⏰ Ninguém do Contábil aceitou o nº 2026-000123 em 30 min: avisamos Carla');
  });

  it('o prazo de aceite (21/12/2026): 30 min de expediente avisa o responsável, mais 30 volta; fora do horário o relógio para', () => {
    const br = (iso: string) => Date.parse(iso + '-03:00');
    // segunda 21/12: 7h30 às 18h; sexta 18/12: 7h30 às 17h30
    expect(A.msDeExpediente(br('2026-12-21T07:00:00'), br('2026-12-21T08:00:00'))).toBe(30 * 60000);
    expect(A.msDeExpediente(br('2026-12-21T17:50:00'), br('2026-12-22T07:50:00'))).toBe(30 * 60000);
    expect(A.msDeExpediente(br('2026-12-18T17:20:00'), br('2026-12-21T07:50:00'))).toBe(30 * 60000);
    expect(A.msDeExpediente(br('2026-12-26T09:00:00'), br('2026-12-27T18:00:00'))).toBe(0);
    // o almoço (10h50 às 13h10) não conta; na véspera de Natal não há
    expect(A.msDeExpediente(br('2026-12-21T10:40:00'), br('2026-12-21T13:20:00'))).toBe(20 * 60000);
    expect(A.msDeExpediente(br('2026-12-24T10:40:00'), br('2026-12-24T13:20:00'))).toBe(20 * 60000);
    const aceito = P.atendimentoAceito(P.atendimentoAberto('2026-000123', 'fiscal', ['u1'], new Date(br('2026-12-21T09:00:00'))), { uid: 'u1', nome: 'Nilma' }, new Date(br('2026-12-21T09:01:00')));
    // passado às 17h50: às 18h10 ainda não (só 10 min de expediente); no dia seguinte às 7h50, sim
    const fila = P.atendimentoEncaminhado(aceito, 'contabil', ['u2', 'u3'], new Date(br('2026-12-21T17:50:00')), 'Nilma', { nota: 'x', porUid: 'u1' });
    expect(A.prazoDoAceite(fila, br('2026-12-21T18:10:00'))).toBeNull();
    expect(A.prazoDoAceite(fila, br('2026-12-22T07:50:00'))).toBe('cobrar');
    const cobrado = P.atendimentoCobrado(fila, new Date(br('2026-12-22T07:50:00')), []);
    expect(A.prazoDoAceite(cobrado, br('2026-12-22T08:10:00'))).toBeNull();
    expect(A.prazoDoAceite(cobrado, br('2026-12-22T08:20:00'))).toBe('devolver');
    // aceito, com dono, ou sem nota (o cliente pediu): sem prazo
    expect(A.prazoDoAceite(P.atendimentoAceito(fila, { uid: 'u2', nome: 'F' }, new Date(br('2026-12-21T18:00:00'))), br('2026-12-23T12:00:00'))).toBeNull();
    expect(A.prazoDoAceite(P.atendimentoEncaminhado(aceito, 'contabil', ['u2'], new Date(br('2026-12-21T10:00:00')), 'Nilma', { nota: 'x', dono: { uid: 'u2', nome: 'F' } }), br('2026-12-23T12:00:00'))).toBeNull();
    expect(A.prazoDoAceite(P.atendimentoEncaminhado(aceito, 'contabil', ['u2'], new Date(br('2026-12-21T10:00:00')), 'cliente'), br('2026-12-23T12:00:00'))).toBeNull();
    // quem é avisado e quem é a fila
    const equipe = [{ uid: 'a', nome: 'Ana', departamento: 'fiscal' }, { uid: 'c', nome: 'Carla', departamento: 'contabil', nivel: 'diretor' }, { uid: 'f', nome: 'Felipe', departamento: 'contabil' }, { uid: 'n', nome: 'Nilma', nivel: 'dono' }];
    expect([A.chefesDoSetor(equipe, 'contabil'), A.chefesDoSetor(equipe, 'fiscal')]).toEqual([['c'], []]);
    expect([A.filaDoSetor(equipe, 'contabil'), A.filaDoSetor(equipe, 'dp')]).toEqual([['c', 'f'], ['c']]);
  });
  it('os protocolos e as notas num lugar só (21/12/2026): o aberto primeiro, as notas de passagem ficam depois do Aceitar', () => {
    const t0 = new Date('2026-12-20T13:00:00Z');
    const nomeDe = (u: string) => ({ u1: 'Felipe Souza', u2: 'Ana' } as Record<string, string>)[u] || '';
    const velho = P.atendimentoEncerrado({ ...P.atendimentoAberto('2026-000010', 'fiscal', ['u2'], t0), pedido: ['Guia do DAS'] }, new Date(t0.getTime() + 60000), 'Ana', 'equipe');
    const semConcluir = P.atendimentoEncerrado(P.atendimentoAberto('2026-000011', 'dp', ['u2'], new Date(t0.getTime() + 120000)), new Date(t0.getTime() + 180000), 'Ana', 'equipe', { resultado: 'nao-concluido', porQue: 'documento' });
    const aberto = P.atendimentoAberto('2026-000012', 'fiscal', ['u2'], new Date(t0.getTime() + 240000));
    const passado = P.atendimentoEncaminhado(aberto, 'contabil', ['u1'], new Date(t0.getTime() + 300000), 'Ana Souza', { nota: 'Quer o balanço até sexta' });
    const aceito = P.atendimentoAceito(passado, { uid: 'u1', nome: 'Felipe Souza' }, new Date(t0.getTime() + 360000));
    expect(aceito.passagem).toBeUndefined();
    const h = P.historicoDosProtocolos([{ ...velho, nota: 5, comentario: 'rápido' }, semConcluir, aceito], nomeDe);
    expect(h.map(x => [x.protocolo, x.situacao, x.nome])).toEqual([
      ['2026-000012', 'Em aberto', 'Contábil · Felipe'],
      ['2026-000011', 'Sem concluir: Faltou documento do cliente', 'DP · Ana'],
      ['2026-000010', 'Concluído', 'Fiscal · Ana'],
    ]);
    expect(h[0].notas).toEqual([{ em: '2026-12-20T13:05:00.000Z', por: 'Ana', texto: 'Quer o balanço até sexta', devolvido: false }]);
    expect([h[2].pedido, h[2].avaliacao, h[2].comentario]).toEqual([['Guia do DAS'], 5, 'rápido']);
    // o mesmo número duas vezes (o atual também guardado nos antigos) aparece uma vez só
    expect(P.historicoDosProtocolos([velho, velho], nomeDe)).toHaveLength(1);
  });
  it('como está indo (21/12/2026): os números do período, por setor, os motivos do sem concluir e os comentários', () => {
    const t0 = new Date('2026-12-20T13:00:00Z');
    const min = (n: number) => new Date(t0.getTime() + n * 60000);
    const pessoa = { uid: 'u2', nome: 'Ana' };
    const a1 = { ...P.atendimentoEncerrado(P.atendimentoAceito(P.atendimentoAberto('2026-000001', 'fiscal', ['u2'], t0), pessoa, min(10)), min(70), 'Ana', 'equipe'), nota: 5, comentario: 'ótimo' };
    const a2 = { ...P.atendimentoEncerrado(P.atendimentoAceito(P.atendimentoAberto('2026-000002', 'fiscal', ['u2'], t0), pessoa, min(30)), min(130), 'Ana', 'equipe'), nota: 3 };
    const a3 = P.atendimentoEncerrado(P.atendimentoAberto('2026-000003', 'dp', ['u2'], t0), min(20), 'Ana', 'equipe', { resultado: 'nao-concluido', porQue: 'documento', explicacao: 'falta o extrato' });
    const a4 = P.atendimentoAberto('2026-000004', 'dp', ['u2'], min(5));
    const velho = P.atendimentoAberto('2026-000005', 'dp', ['u2'], new Date('2026-11-01T12:00:00Z'));
    const h = P.historicoDosProtocolos([a1, a2, a3, a4, velho], () => 'Ana');
    const r = P.resumoDosAtendimentos(h, '2026-12-01T00:00:00Z');
    expect(r.geral).toMatchObject({ total: 4, abertos: 1, semAceite: 1, concluidos: 2, semConcluir: 1, avaliados: 2, media: 4, minutosAteAceitar: 20, minutosAteEncerrar: 70 });
    expect(r.porSetor.map(s => [s.setor, s.total, s.media])).toEqual([['dp', 2, 0], ['fiscal', 2, 4]]);
    expect(r.motivos).toEqual([{ motivo: 'Faltou documento do cliente', vezes: 1 }]);
    expect(r.comentarios.map(c => c.protocolo)).toEqual(['2026-000002', '2026-000001']);
    expect(P.numerosDosAtendimentos([]).media).toBe(0);
  });

  it('as palavras do cliente ficam no protocolo (21/12/2026, "mais específico"); o número do menu e o "menu" não', () => {
    const a = P.atendimentoAberto('2026-000020', 'dp', ['u2'], new Date('2026-12-21T13:00:00Z'));
    const com = P.comPedido(a, ['Boleto de honorários de dezembro'], 'me manda o boleto  de dezembro');
    expect(com.disse).toBe('me manda o boleto de dezembro');
    expect(P.lerAtendimento(JSON.parse(JSON.stringify(com)))).toEqual(com);
    // o segundo pedido no mesmo protocolo soma na lista; as palavras são as de quando abriu
    expect(P.comPedido(com, ['DAS'], 'e o das?')).toMatchObject({ disse: 'me manda o boleto de dezembro', pedido: ['Boleto de honorários de dezembro', 'DAS'] });
    for (const t of ['2', 'menu', 'ok', '']) expect(P.comPedido(a, ['x'], t).disse).toBeUndefined();
    expect(P.historicoDosProtocolos([com], () => '')[0].disse).toBe('me manda o boleto de dezembro');
    // o protocolo de antes, sem as palavras guardadas: vêm das mensagens da meia hora antes de abrir
    const m = (min: number, texto: string, de = 'cliente') => ({ de, texto, em: new Date(Date.parse('2026-12-21T13:00:00Z') + min * 60000).toISOString() });
    const conversa = [m(-60, 'assunto antigo'), m(-5, 'oi'), m(-4, 'quero o boleto'), m(-3, 'Segue o de novembro', 'robo'), m(-2, 'nao, o de dezembro'), m(-1, '📊 Votou: Boletos'), m(0, '2'), m(5, 'obrigado')];
    expect(P.oQueOClienteDisse(a, conversa)).toBe('quero o boleto\nnao, o de dezembro');
    expect(P.oQueOClienteDisse(com, conversa)).toBe('me manda o boleto de dezembro');
    expect(P.oQueOClienteDisse(a, [])).toBe('');
  });
  it('do que ele escreveu, só aparece o que o pedido ainda não diz (23/12/2026)', () => {
    const em = Date.parse('2026-12-23T19:11:00Z'), pedido = ['Precisa do balancete e do balanço de 01/2025 a 12/2025 para uma licitação'];
    for (const t of ['Ano passado', 'sim', 'Bom dia, tudo bem?', 'quero o balancete de 2025', 'de janeiro a dezembro de 2025', 'balanço para licitação', '01/2025 a 12/2025']) expect([t, P.oQueOPedidoNaoDiz(t, pedido, em)]).toEqual([t, '']);
    for (const t of ['preciso até amanhã', 'é para a filial 2', 'de janeiro a março', 'aquele da obra']) expect([t, P.oQueOPedidoNaoDiz(t, pedido, em)]).toEqual([t, t]);
    expect(P.oQueOPedidoNaoDiz('ano passado\nassinado pelo contador', pedido, em)).toBe('assinado pelo contador');
    expect(P.oQueOPedidoNaoDiz('sim', [], em)).toBe('sim');
  });
});

describe('o encerramento e a nota no jeito da Sona (23/12/2026, as personas)', () => {
  it('sem "Olá", sem "Obrigado", sem "menu" e sem ponto no final; o protocolo vai em negrito', async () => {
    const { FRASES_DO_ENCERRADO_DA_SONA, FRASES_SEM_RESPOSTA_DA_SONA, textoDoEncerradoDaSona, obrigadaPelaNota, OBRIGADA_PELO_COMENTARIO } = await import('./whatsappProtocolo');
    const { errosDaFrase, vozDaSona } = await import('./whatsappJeitoDaSona');
    for (const f of [...FRASES_DO_ENCERRADO_DA_SONA, ...FRASES_SEM_RESPOSTA_DA_SONA, obrigadaPelaNota(5), obrigadaPelaNota(2), obrigadaPelaNota(1, true), OBRIGADA_PELO_COMENTARIO]) {
      expect([f, errosDaFrase(f.replace('{protocolo}', '2026-000032'))]).toEqual([f, '']);
      expect(f).not.toMatch(/Olá|Obrigado\b|menu/i);
    }
    expect(textoDoEncerradoDaSona('2026-000032', 'equipe', vozDaSona(0))).toContain('*2026-000032*');
    expect(textoDoEncerradoDaSona('2026-000032', 'sem-resposta', vozDaSona(0))).toContain('3 dias úteis');
    expect(obrigadaPelaNota(2)).toContain('me conta');
    expect(obrigadaPelaNota(2, true)).not.toContain('me conta');
  });
});
