// O delegador de tarefas (28/10/2026, o "Minhas Tarefas" do Toriba): qualquer pessoa da equipe cria a tarefa e delega
// para qualquer outra; cada uma vê as que são dela (responsável) e as que ela criou, ao vivo. Os anexos vão em pedaços,
// como os dos feedbacks. Interface + a versão de exemplo (na memória, com 4 tarefas); a do banco é
// tarefasDelegadas.firestore.ts (coleção nadsTarefasDelegadas do Entregas). As regras são do core (tarefas.delegadas).
import { tarefas } from '@nads/core';
import { bytesDoAnexo } from './encolherAnexo';
import { novidadeLigada } from '../../../comum/novidades';

const d = tarefas.delegadas;
type TarefaDelegada = tarefas.delegadas.TarefaDelegada;
type Pessoa = tarefas.delegadas.Pessoa;

/**
 * Um arquivo escolhido para anexar, já encolhido (encolherAnexo): os bytes que vão ao banco, o tamanho do arquivo que a
 * pessoa baixa (sem ele, o dos bytes) e gzip = os bytes estão em gzip.
 */
export interface ArquivoParaAnexar { nome: string; bytes: Uint8Array; tamanho?: number; gzip?: boolean }

/** O tamanho do arquivo (o que os limites contam e a lista mostra). */
export const tamanhoDoArquivo = (a: ArquivoParaAnexar) => a.tamanho ?? a.bytes.length;

/** O anexo para a lista do documento (o gzip só entra quando é: o banco não aceita undefined). */
export const anexoDe = (a: ArquivoParaAnexar, o: { id: string; em: string; por: string; partes: number }): tarefas.delegadas.Anexo => {
  const nome = d.nomeDoAnexo(a.nome);
  return { id: o.id, nome, extensao: d.extensaoDe(nome), tamanho: tamanhoDoArquivo(a), em: o.em, por: o.por, partes: o.partes, ...(a.gzip ? { gzip: true as const } : {}) };
};

export interface RepoTarefasDelegadas {
  exemplos: boolean;
  /** quem está usando (o uid do login e o nome); null = ninguém entrou */
  eu(): Pessoa | null;
  /**
   * as tarefas de quem está usando (o responsável, quem criou ou quem foi marcado na tarefa em conjunto), ao vivo; pedir já começa a ouvir. erro: o banco recusou
   * (a regra ainda não está no ar, ou caiu a conexão)
   */
  lista(): { carregadas: boolean; tarefas: TarefaDelegada[]; erro?: string };
  /**
   * cria a tarefa (o rascunho já validado) e sobe os anexos; devolve o id. idFixo (a próxima da recorrente; 30/12/2026): se a
   * tarefa com esse id já existe (outra aba criou antes), não cria outra
   */
  criar(r: tarefas.delegadas.Rascunho, anexos: ArquivoParaAnexar[], idFixo?: string): Promise<string>;
  /**
   * grava na tarefa só os campos que a pessoa mudou (tarefas.delegadas.mudancasDoRascunho), sobre a tarefa como está
   * agora; o histórico só desses campos vai junto. descricaoDePartida: a descrição de quando a pessoa começou a mexer, para juntar
   * item a item com a que outra pessoa mudou nesse meio-tempo
   */
  salvar(id: string, mudancas: Partial<tarefas.delegadas.Rascunho>, descricaoDePartida?: string): Promise<void>;
  comentar(id: string, texto: string): Promise<void>;
  /** quem delegou cobra uma atualização (o sino; 13/11/2026); texto vazio = o texto de sempre */
  cobrar(id: string, texto: string): Promise<void>;
  /** quem faz responde à cobrança aberta */
  responderCobranca(id: string, texto: string): Promise<void>;
  /** quem cobrou viu a resposta e dá o ok (24/11/2026): quem respondeu fica sabendo */
  darOk(id: string): Promise<void>;
  /** quem faz pede mais 5 ou 10 minutos para responder, com a justificativa (a janela da cobrança; 16/11/2026) */
  adiarCobranca(id: string, minutos: number, justificativa: string): Promise<void>;
  /** quem recebeu abriu a tarefa: grava a hora (o Visualizado de quem delegou; 12/11/2026) */
  marcarVisualizada(id: string): Promise<void>;
  /** a conta da etapa delegada marcada (ou desmarcada) como feita por quem recebeu */
  marcarContaFeita(id: string, conta: tarefas.delegadas.ContaDelegada, feita: boolean): Promise<void>;
  anexar(id: string, arquivos: ArquivoParaAnexar[]): Promise<void>;
  /**
   * fixa um link na tarefa e tira (o Início novo; 13/11/2026). No banco, o campo links só passa quando a regra do
   * nadsTarefasDelegadas aceitar (ainda não publicada)
   */
  fixarLink(id: string, url: string): Promise<void>;
  tirarLink(id: string, url: string): Promise<void>;
  /**
   * Outros colaboradores (24/11/2026): as tarefas delegadas para estas pessoas (os Juniores e Plenos), ao vivo, só para ver.
   * Pedir já começa a ouvir; sem leitura por 15 min, a escuta se encerra. Nos exemplos, as de quem não é a pessoa usando.
   */
  daEquipe(uids: readonly string[]): { carregadas: boolean; tarefas: TarefaDelegada[]; erro?: string };
  tirarAnexo(id: string, anexoId: string): Promise<void>;
  /** os bytes do anexo, para baixar (null = não achou) */
  baixarAnexo(id: string, anexoId: string): Promise<Uint8Array | null>;
  excluir(id: string): Promise<void>;
  assinar(f: () => void): () => void;
  versao(): number;
}

/** Confere os arquivos antes de subir (lança o erro com o motivo). */
export function conferirAnexos(t: Pick<TarefaDelegada, 'anexos'> | null, arquivos: readonly ArquivoParaAnexar[]): void {
  const problema = d.problemaDosAnexos(arquivos.map(a => ({ nome: a.nome, tamanho: tamanhoDoArquivo(a) })), t?.anexos || []);
  if (problema) throw new Error(problema);
}

/** Um id curto e aleatório (o dos anexos e das tarefas de exemplo). */
export const idNovo = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** As 4 tarefas de exemplo (Nilma recebe a maioria: é quem o escritório usa para testar; com eu, quem está usando), relativas a hoje. */
function exemplos(agora = new Date(), eu: Pessoa | null = null): TarefaDelegada[] {
  const ha = (h: number) => new Date(agora.getTime() - h * 3600_000).toISOString();
  const dia = (n: number) => d.hojeIso(new Date(agora.getTime() + n * 86400_000));
  const p = (uid: string, nome: string) => ({ uid, nome });
  const nilma = eu || p('exemplo-1', 'Nilma'), savio = p('exemplo-2', 'Sávio'), vitor = p('exemplo-3', 'Vitor'), clara = p('exemplo-6', 'Clara'), heverton = p('exemplo-7', 'Heverton');
  const base = { descricao: '', cliente: null, clientes: [], prazoHora: '', concluidaEm: '', pareceres: [], anexos: [] };
  return [
    { ...base, id: 'td-1', numero: 1, titulo: 'Conferir o balancete de setembro', descricao: 'O saldo de bancos não bateu com o extrato do Sicoob. Ver se faltou alguma tarifa.',
      cliente: { codigo: 292, nome: 'EXEMPLO COMERCIO DE ALIMENTOS LTDA' }, clientes: [{ codigo: 292, nome: 'EXEMPLO COMERCIO DE ALIMENTOS LTDA' }], prioridade: 'alta', prazo: dia(-2), status: 'pendente', criadaPor: vitor, responsavel: nilma,
      criadaEm: ha(72), atualizadaEm: ha(70),
      pareceres: [{ por: 'Vitor', em: ha(70), texto: 'Deixei o extrato anexado.' }],
      historico: [{ por: 'Vitor', em: ha(72), texto: 'Criou a tarefa' }, { por: 'Vitor', em: ha(72), texto: 'Delegou para ' + nilma.nome }, { por: 'Vitor', em: ha(70), texto: 'Anexou o arquivo observacoes.txt' }, { por: 'Vitor', em: ha(70), texto: 'Escreveu um parecer' }],
      anexos: [{ id: 'ax-1', nome: 'observacoes.txt', extensao: 'txt', tamanho: 74, em: ha(70), por: 'Vitor', partes: 1 }] },
    { ...base, id: 'td-2', numero: 2, titulo: 'Mandar a guia do DAS para o cliente', cliente: { codigo: 14, nome: 'ALFA COMERCIO LTDA' }, clientes: [{ codigo: 14, nome: 'ALFA COMERCIO LTDA' }], prioridade: 'urgente', prazo: dia(1),
      status: 'andamento', criadaPor: heverton, responsavel: nilma, criadaEm: ha(20), atualizadaEm: ha(5),
      historico: [{ por: 'Heverton', em: ha(20), texto: 'Criou a tarefa' }, { por: 'Heverton', em: ha(20), texto: 'Delegou para ' + nilma.nome }, { por: nilma.nome, em: ha(5), texto: 'Mudou o status de Pendente para Em andamento' }] },
    { ...base, id: 'td-3', numero: 3, titulo: 'Atualizar o cadastro dos sócios', descricao: 'A alteração contratual chegou por e-mail.', prioridade: 'normal', prazo: dia(5),
      status: 'pendente', criadaPor: nilma, responsavel: clara, criadaEm: ha(8), atualizadaEm: ha(8),
      historico: [{ por: nilma.nome, em: ha(8), texto: 'Criou a tarefa' }, { por: nilma.nome, em: ha(8), texto: 'Delegou para Clara' }] },
    { ...base, id: 'td-4', numero: 4, titulo: 'Revisar as férias de outubro', prioridade: 'normal', prazo: dia(-3), status: 'concluida', criadaPor: savio, responsavel: nilma,
      criadaEm: ha(120), concluidaEm: ha(30), atualizadaEm: ha(30),
      historico: [{ por: 'Sávio', em: ha(120), texto: 'Criou a tarefa' }, { por: 'Sávio', em: ha(120), texto: 'Delegou para ' + nilma.nome }, { por: nilma.nome, em: ha(30), texto: 'Mudou o status de Pendente para Concluída' }] },
    ...(eu ? maisExemplos(agora, eu) : []),
  ];
}

/**
 * Mais tarefas para o ⚡ do Início (o modo desenvolvedor; 13/11/2026: "SEMPRE desenvolver formas de preenchimento de dados
 * ficticios para meu teste"): enchem Hoje, Amanhã e Esta semana, os documentos delegados, os comentários e o Por cliente
 * do Início novo. Só empresas fictícias (o repositório é público).
 */
function maisExemplos(agora: Date, eu: Pessoa): TarefaDelegada[] {
  const ha = (h: number) => new Date(agora.getTime() - h * 3600_000).toISOString();
  const dia = (n: number) => d.hojeIso(new Date(agora.getTime() + n * 86400_000));
  const p = (uid: string, nome: string) => ({ uid, nome });
  const savio = p('exemplo-2', 'Sávio'), vitor = p('exemplo-3', 'Vitor'), clara = p('exemplo-6', 'Clara'), heverton = p('exemplo-7', 'Heverton'), fernando = p('exemplo-4', 'Fernando');
  const alfa = { codigo: 14, nome: 'ALFA COMERCIO LTDA' }, beta = { codigo: 27, nome: 'BETA SERVICOS LTDA' }, gama = { codigo: 33, nome: 'GAMA TRANSPORTES LTDA' }, delta = { codigo: 41, nome: 'DELTA AGROPECUARIA LTDA' };
  const base = { descricao: '', prazoHora: '', concluidaEm: '', pareceres: [], anexos: [] };
  const criada = (de: Pessoa, para: Pessoa, h: number) => [{ por: de.nome, em: ha(h), texto: 'Criou a tarefa' }, { por: de.nome, em: ha(h), texto: 'Delegou para ' + para.nome }];
  const t = (n: number, x: Omit<TarefaDelegada, 'id' | 'numero' | 'cliente' | 'descricao' | 'prazoHora' | 'concluidaEm' | 'pareceres' | 'anexos'> & Partial<TarefaDelegada>): TarefaDelegada =>
    ({ ...base, id: 'td-' + n, numero: n, cliente: x.clientes[0] || null, ...x });
  return [
    t(5, { titulo: 'Fechar a folha de novembro', clientes: [alfa], prioridade: 'alta', prazo: dia(0), prazoHora: '17:00', lembreteMin: 1440, status: 'andamento', criadaPor: savio, responsavel: eu, criadaEm: ha(30), atualizadaEm: ha(3),
      pareceres: [{ por: 'Sávio', em: ha(3), texto: 'As horas extras do mês vieram na planilha anexada.' }],
      historico: [...criada(savio, eu, 30), { por: eu.nome, em: ha(10), texto: 'Iniciou a tarefa' }, { por: 'Sávio', em: ha(3), texto: 'Escreveu um parecer' }] }),
    t(6, { titulo: 'Conferir as notas de entrada', clientes: [beta], prioridade: 'normal', prazo: dia(0), status: 'pendente', criadaPor: heverton, responsavel: eu, criadaEm: ha(28), atualizadaEm: ha(28), historico: criada(heverton, eu, 28) }),
    // a cobrança esperando a resposta de quem está testando (o sino; 13/11/2026), e uma de antes já respondida (as duas nas
    // Notificações; 16/11/2026)
    t(7, { titulo: 'Emitir a guia do FGTS', clientes: [gama], prioridade: 'urgente', prazo: dia(1), status: 'pendente', criadaPor: savio, responsavel: eu, criadaEm: ha(12), atualizadaEm: ha(2),
      pareceres: [
        { por: savio.nome, em: ha(9), texto: d.TEXTO_DA_COBRANCA, tipo: 'cobranca' },
        { por: eu.nome, em: ha(8), texto: 'Falta o relatório da folha para fechar a guia.', tipo: 'resposta' },
        { por: savio.nome, em: ha(2), texto: 'O cliente ligou perguntando da guia. Já conseguiu emitir?', tipo: 'cobranca' },
      ],
      historico: [...criada(savio, eu, 12), { por: savio.nome, em: ha(9), texto: 'Cobrou uma atualização de ' + eu.nome }, { por: eu.nome, em: ha(8), texto: 'Respondeu à cobrança' },
        { por: savio.nome, em: ha(2), texto: 'Cobrou uma atualização de ' + eu.nome }] }),
    t(8, { titulo: 'Responder o e-mail do sócio sobre o pró-labore', clientes: [alfa], prioridade: 'baixa', prazo: dia(1), status: 'pendente', criadaPor: eu, responsavel: eu, criadaEm: ha(6), atualizadaEm: ha(6),
      historico: [{ por: eu.nome, em: ha(6), texto: 'Criou a tarefa' }] }),
    t(9, { titulo: 'Lançar o extrato do Sicoob', clientes: [delta], prioridade: 'normal', prazo: dia(3), status: 'pausada', criadaPor: vitor, responsavel: eu, criadaEm: ha(40), atualizadaEm: ha(9),
      pareceres: [{ por: 'Vitor', em: ha(9), texto: 'O extrato de outubro ainda não chegou, pedi para o cliente.' }],
      historico: [...criada(vitor, eu, 40), { por: eu.nome, em: ha(20), texto: 'Iniciou a tarefa' }, { por: eu.nome, em: ha(9), texto: 'Pausou a tarefa' }, { por: 'Vitor', em: ha(9), texto: 'Escreveu um parecer' }] }),
    t(10, { titulo: 'Revisar o balancete do trimestre', clientes: [beta, gama], prioridade: 'alta', prazo: dia(5), status: 'pendente', criadaPor: fernando, responsavel: eu, criadaEm: ha(16), atualizadaEm: ha(16), historico: criada(fernando, eu, 16) }),
    t(11, { titulo: 'Organizar a pasta do Drive', clientes: [], prioridade: 'baixa', prazo: '', status: 'pendente', criadaPor: eu, responsavel: eu, criadaEm: ha(70), atualizadaEm: ha(70), historico: [{ por: eu.nome, em: ha(70), texto: 'Criou a tarefa' }] }),
    t(12, { titulo: 'Apurar o Simples de outubro', clientes: [delta], prioridade: 'normal', prazo: dia(12), status: 'pendente', criadaPor: heverton, responsavel: eu, criadaEm: ha(5), atualizadaEm: ha(5), historico: criada(heverton, eu, 5) }),
    // o que eu deleguei (o cartão Delegadas por mim)
    // e as cobranças que eu fiz (16/11/2026): uma respondida depois de pedir mais tempo, outra com mais tempo correndo
    t(13, { titulo: 'Cadastrar os funcionários novos', clientes: [gama], prioridade: 'normal', prazo: dia(2), status: 'andamento', criadaPor: eu, responsavel: savio, criadaEm: ha(26), atualizadaEm: ha(3), visualizadaEm: ha(20),
      pareceres: [
        { por: 'Sávio', em: ha(4), texto: 'Faltam os documentos de dois funcionários.' },
        { por: eu.nome, em: ha(3.5), texto: d.TEXTO_DA_COBRANCA, tipo: 'cobranca' },
        { por: 'Sávio', em: ha(3.4), texto: 'Estou no telefone com o RH do cliente, já respondo.', tipo: 'adiamento', minutos: 5 },
        { por: 'Sávio', em: ha(3.3), texto: 'Os documentos chegaram, termino o cadastro hoje.', tipo: 'resposta' },
      ],
      historico: [...criada(eu, savio, 26), { por: 'Sávio', em: ha(18), texto: 'Iniciou a tarefa' }, { por: 'Sávio', em: ha(4), texto: 'Escreveu um parecer' },
        { por: eu.nome, em: ha(3.5), texto: 'Cobrou uma atualização de Sávio' }, { por: 'Sávio', em: ha(3.4), texto: 'Pediu mais 5 minutos para responder à cobrança' },
        { por: 'Sávio', em: ha(3.3), texto: 'Respondeu à cobrança' }] }),
    t(14, { titulo: 'Conferir o ICMS do mês', clientes: [beta], prioridade: 'alta', prazo: dia(4), status: 'pendente', criadaPor: eu, responsavel: heverton, criadaEm: ha(3), atualizadaEm: ha(0.05),
      pareceres: [
        { por: eu.nome, em: ha(0.2), texto: 'O cliente quer o valor do ICMS ainda hoje.', tipo: 'cobranca' },
        { por: 'Heverton', em: ha(0.05), texto: 'Estou fechando a apuração de outra empresa, termino e já vejo.', tipo: 'adiamento', minutos: 10 },
      ],
      historico: [...criada(eu, heverton, 3), { por: eu.nome, em: ha(0.2), texto: 'Cobrou uma atualização de Heverton' }, { por: 'Heverton', em: ha(0.05), texto: 'Pediu mais 10 minutos para responder à cobrança' }] }),
    // os documentos delegados (a aba Documentos)
    t(15, { tipo: 'documentos', titulo: d.TITULO_DO_PEDIDO, descricao: 'Os contratos de locação assinados.', clientes: [delta], prioridade: 'normal', prazo: dia(2), status: 'pendente', criadaPor: vitor, responsavel: eu, criadaEm: ha(8), atualizadaEm: ha(8), historico: criada(vitor, eu, 8) }),
    t(17, { tipo: 'documentos', titulo: d.TITULO_DO_PEDIDO, descricao: 'As notas de serviço de outubro.', clientes: [beta], prioridade: 'normal', prazo: dia(-4), status: 'concluida', criadaPor: heverton, responsavel: eu, criadaEm: ha(110), concluidaEm: ha(50), atualizadaEm: ha(50),
      anexos: [{ id: 'ax-17', nome: 'notas-outubro.pdf', extensao: 'pdf', tamanho: 182400, em: ha(50), por: eu.nome, partes: 1 }],
      historico: [...criada(heverton, eu, 110), { por: eu.nome, em: ha(50), texto: 'Anexou o arquivo notas-outubro.pdf' }, { por: eu.nome, em: ha(50), texto: 'Mudou o status de Pendente para Concluída' }] }),
    t(18, { tipo: 'documentos', titulo: d.TITULO_DO_PEDIDO, descricao: 'O contrato social atualizado.', clientes: [gama], prioridade: 'alta', prazo: dia(0), status: 'pendente', criadaPor: eu, responsavel: fernando, criadaEm: ha(4), atualizadaEm: ha(4), historico: criada(eu, fernando, 4) }),
    t(16, { tipo: 'documentos', titulo: d.TITULO_DO_PEDIDO, descricao: 'Os recibos de aluguel de setembro e outubro.', clientes: [alfa], prioridade: 'normal', prazo: dia(6), status: 'pendente', criadaPor: eu, responsavel: clara, criadaEm: ha(14), atualizadaEm: ha(14), visualizadaEm: ha(10), historico: criada(eu, clara, 14) }),
    // o envio e o requerer (13/11/2026): enviado aguardando a confirmação, recebido para confirmar, requerido contestado e
    // repassado, e requerido para mim (para anexar e enviar)
    t(19, { tipo: 'envio', titulo: d.TITULO_DO_ENVIO, descricao: 'O contrato social e a última alteração. (EXEMPLO)', clientes: [alfa], prioridade: 'normal', prazo: '', status: 'pendente', criadaPor: eu, responsavel: clara,
      criadaEm: ha(3), atualizadaEm: ha(3), visualizadaEm: ha(2), historico: criada(eu, clara, 3),
      anexos: [{ id: 'ax-1', nome: 'contrato-social.txt', extensao: 'txt', tamanho: 74, em: ha(3), por: eu.nome, partes: 1 }] }),
    t(20, { tipo: 'envio', titulo: d.TITULO_DO_ENVIO, descricao: 'As guias de outubro para conferir. (EXEMPLO)', clientes: [beta], prioridade: 'normal', prazo: '', status: 'pendente', criadaPor: savio, responsavel: eu,
      criadaEm: ha(1), atualizadaEm: ha(1), visualizadaEm: ha(1), historico: criada(savio, eu, 1),
      links: [{ url: 'https://exemplo.com/guias-outubro', por: 'Sávio', em: ha(1) }],
      // dois anexos, para o Baixar tudo (.zip) de quem recebe (16/11/2026)
      anexos: [{ id: 'ax-20a', nome: 'guia-das-outubro.txt', extensao: 'txt', tamanho: 52, em: ha(1), por: savio.nome, partes: 1 },
        { id: 'ax-20b', nome: 'guia-fgts-outubro.txt', extensao: 'txt', tamanho: 46, em: ha(1), por: savio.nome, partes: 1 }] }),
    t(21, { tipo: 'documentos', titulo: d.TITULO_DO_PEDIDO_NOVO, descricao: 'Os extratos do Itaú de setembro e outubro. (EXEMPLO)', clientes: [gama], prioridade: 'alta', prazo: dia(1), status: 'pendente', criadaPor: eu, responsavel: heverton,
      entrega: 'contestada', criadaEm: ha(30), atualizadaEm: ha(2), visualizadaEm: ha(5),
      pareceres: [{ por: 'Clara', em: ha(20), texto: 'Quem tem os extratos do Itaú é o Heverton.' }, { por: eu.nome, em: ha(2), texto: 'Veio só setembro; falta outubro.' }],
      anexos: [{ id: 'ax-21', nome: 'itau-setembro.pdf', extensao: 'pdf', tamanho: 95200, em: ha(4), por: 'Heverton', partes: 1 }],
      historico: [...criada(eu, clara, 30), { por: 'Clara', em: ha(20), texto: 'Escreveu um parecer' }, { por: 'Clara', em: ha(20), texto: 'Delegou de Clara para Heverton' },
        { por: 'Heverton', em: ha(4), texto: 'Anexou o arquivo itau-setembro.pdf' }, { por: 'Heverton', em: ha(4), texto: 'Enviou os documentos para conferir' },
        { por: eu.nome, em: ha(2), texto: 'Escreveu um parecer' }, { por: eu.nome, em: ha(2), texto: 'Contestou os documentos' }] }),
    t(22, { tipo: 'documentos', titulo: d.TITULO_DO_PEDIDO_NOVO, descricao: 'O comprovante do aluguel de novembro. (EXEMPLO)', clientes: [delta], prioridade: 'normal', prazo: dia(2), status: 'pendente', criadaPor: fernando, responsavel: eu,
      entrega: '', criadaEm: ha(6), atualizadaEm: ha(6), historico: criada(fernando, eu, 6) }),
    // concluídas criadas por mim (16/11/2026): os Detalhes só para ler, nem quem criou muda
    t(23, { titulo: 'Conferir o DAS de outubro', descricao: 'Comparar o DAS com o faturamento do mês. (EXEMPLO)', clientes: [beta], prioridade: 'normal', prazo: dia(-2), status: 'concluida', criadaPor: eu, responsavel: clara,
      criadaEm: ha(60), concluidaEm: ha(20), atualizadaEm: ha(20), visualizadaEm: ha(55),
      historico: [...criada(eu, clara, 60), { por: 'Clara', em: ha(20), texto: 'Mudou o status de Pendente para Concluída' }] }),
    t(24, { tipo: 'envio', titulo: d.TITULO_DO_ENVIO, descricao: 'O comprovante de pagamento da guia. (EXEMPLO)', clientes: [delta], prioridade: 'normal', prazo: '', status: 'concluida', criadaPor: eu, responsavel: fernando,
      criadaEm: ha(30), concluidaEm: ha(25), atualizadaEm: ha(25), visualizadaEm: ha(28), historico: [...criada(eu, fernando, 30), { por: 'Fernando', em: ha(25), texto: 'Confirmou o recebimento' }],
      anexos: [{ id: 'ax-24', nome: 'comprovante.txt', extensao: 'txt', tamanho: 46, em: ha(30), por: eu.nome, partes: 1 }] }),
    // o que eu pedi e a Clara respondeu, enviando (a notificação "respondeu ao seu pedido"; 10/12/2026)
    t(25, { tipo: 'documentos', titulo: d.TITULO_DO_PEDIDO_NOVO, descricao: 'O extrato do Sicoob de novembro. (EXEMPLO)', clientes: [beta], prioridade: 'normal', prazo: dia(1), status: 'pendente', criadaPor: eu, responsavel: clara,
      entrega: 'enviada', criadaEm: ha(5), atualizadaEm: ha(0.3), visualizadaEm: ha(4),
      anexos: [{ id: 'ax-25', nome: 'sicoob-novembro.txt', extensao: 'txt', tamanho: 60, em: ha(0.3), por: 'Clara', partes: 1 }],
      historico: [...criada(eu, clara, 5), { por: 'Clara', em: ha(0.3), texto: 'Anexou o arquivo sicoob-novembro.txt' }, { por: 'Clara', em: ha(0.3), texto: 'Enviou os documentos para conferir' }] }),
    ...delegadasPorPessoaDeExemplo(agora, eu),
  ];
}

/**
 * As delegadas para o Por pessoa (23/11/2026): três pessoas fictícias com jeitos diferentes. A Ana vê e faz rápido, no prazo; o
 * Bruno demora para abrir, conclui fora do prazo, tem uma atrasada e uma parada há dias; a Carla foi cobrada e pediu mais tempo.
 */
function delegadasPorPessoaDeExemplo(agora: Date, eu: Pessoa): TarefaDelegada[] {
  const ha = (h: number) => new Date(agora.getTime() - h * 3600_000).toISOString();
  const dia = (n: number) => d.hojeIso(new Date(agora.getTime() + n * 86400_000));
  const ana = { uid: 'exemplo-ana', nome: 'Ana Exemplo' }, bruno = { uid: 'exemplo-bruno', nome: 'Bruno Exemplo' }, carla = { uid: 'exemplo-carla', nome: 'Carla Exemplo' };
  const omega = { codigo: 52, nome: 'OMEGA DISTRIBUIDORA DE PECAS E ACESSORIOS AUTOMOTIVOS LTDA' }, sigma = { codigo: 58, nome: 'SIGMA CONSULTORIA LTDA' };
  const base = { descricao: '', prazoHora: '', concluidaEm: '', pareceres: [], anexos: [], criadaPor: eu };
  const criada = (para: Pessoa, h: number) => [{ por: eu.nome, em: ha(h), texto: 'Criou a tarefa' }, { por: eu.nome, em: ha(h), texto: 'Delegou para ' + para.nome }];
  const mov = (p: Pessoa, h: number, texto: string) => ({ por: p.nome, em: ha(h), texto });
  const t = (n: number, x: Omit<TarefaDelegada, 'id' | 'numero' | 'cliente' | 'descricao' | 'prazoHora' | 'concluidaEm' | 'pareceres' | 'anexos' | 'criadaPor'> & Partial<TarefaDelegada>): TarefaDelegada =>
    ({ ...base, id: 'td-' + n, numero: n, cliente: x.clientes[0] || null, ...x });
  return [
    t(30, { titulo: 'Conferir as retenções de INSS das notas de serviço de outubro e lançar as diferenças no razão', clientes: [omega], prioridade: 'alta', prazo: dia(-1), status: 'concluida',
      responsavel: ana, criadaEm: ha(50), visualizadaEm: ha(49.8), concluidaEm: ha(30), atualizadaEm: ha(30),
      pareceres: [{ por: ana.nome, em: ha(30), texto: 'Lancei as três diferenças no razão. A nota 1234 ficou sem retenção, o cliente vai mandar a corrigida.' }],
      historico: [...criada(ana, 50), mov(ana, 49.5, 'Iniciou a tarefa'), mov(ana, 30, 'Escreveu um parecer'), mov(ana, 30, 'Concluiu a tarefa')] }),
    t(31, { titulo: 'Enviar o relatório de faturamento', clientes: [sigma], prioridade: 'normal', prazo: dia(2), status: 'andamento', responsavel: ana, criadaEm: ha(6), visualizadaEm: ha(5.9), atualizadaEm: ha(5),
      historico: [...criada(ana, 6), mov(ana, 5, 'Iniciou a tarefa')] }),
    t(32, { titulo: 'Baixar as notas de entrada do SIEG', clientes: [omega], prioridade: 'normal', prazo: dia(-6), status: 'concluida', responsavel: bruno, criadaEm: ha(220), visualizadaEm: ha(170),
      concluidaEm: ha(90), atualizadaEm: ha(90), historico: [...criada(bruno, 220), mov(bruno, 150, 'Iniciou a tarefa'), mov(bruno, 90, 'Concluiu a tarefa')] }),
    t(33, { titulo: 'Atualizar o cadastro de fornecedores', clientes: [sigma], prioridade: 'baixa', prazo: dia(-3), status: 'pendente', responsavel: bruno, criadaEm: ha(140), visualizadaEm: ha(100), atualizadaEm: ha(100),
      historico: criada(bruno, 140) }),
    t(34, { titulo: 'Conciliar o cartão de crédito empresarial', clientes: [omega], prioridade: 'normal', prazo: dia(4), status: 'pausada', responsavel: bruno, criadaEm: ha(260), visualizadaEm: ha(200), atualizadaEm: ha(180),
      pareceres: [{ por: bruno.nome, em: ha(180), texto: 'Falta a fatura de setembro.' }],
      historico: [...criada(bruno, 260), mov(bruno, 190, 'Iniciou a tarefa'), mov(bruno, 180, 'Pausou a tarefa')] }),
    t(35, { titulo: 'Fechar a apuração do PIS e da COFINS', clientes: [sigma], prioridade: 'urgente', prazo: dia(0), prazoHora: '16:00', status: 'andamento', responsavel: carla, criadaEm: ha(28), visualizadaEm: ha(27), atualizadaEm: ha(1),
      pareceres: [
        { por: eu.nome, em: ha(4), texto: 'O cliente pediu o valor ainda hoje.', tipo: 'cobranca' },
        { por: carla.nome, em: ha(3.9), texto: 'Estou terminando a conferência das notas.', tipo: 'adiamento', minutos: 10 },
        { por: carla.nome, em: ha(3.7), texto: 'Fecho até as 16h.', tipo: 'resposta' },
        { por: eu.nome, em: ha(1), texto: d.TEXTO_DA_COBRANCA, tipo: 'cobranca' },
      ],
      historico: [...criada(carla, 28), mov(carla, 24, 'Iniciou a tarefa'), { por: eu.nome, em: ha(4), texto: 'Cobrou uma atualização de ' + carla.nome },
        mov(carla, 3.9, 'Pediu mais 10 minutos para responder à cobrança'), mov(carla, 3.7, 'Respondeu à cobrança'), { por: eu.nome, em: ha(1), texto: 'Cobrou uma atualização de ' + carla.nome }] }),
    t(36, { titulo: 'Conferir a folha de pagamento', clientes: [omega], prioridade: 'alta', prazo: dia(-4), status: 'concluida', responsavel: carla, criadaEm: ha(120), visualizadaEm: ha(118), concluidaEm: ha(70), atualizadaEm: ha(70),
      pareceres: [{ por: eu.nome, em: ha(100), texto: d.TEXTO_DA_COBRANCA, tipo: 'cobranca' }, { por: carla.nome, em: ha(99), texto: 'Já pego.', tipo: 'adiamento', minutos: 5 }],
      historico: [...criada(carla, 120), mov(carla, 110, 'Iniciou a tarefa'), mov(carla, 70, 'Concluiu a tarefa')] }),
    t(37, { titulo: 'Revisar o contrato de prestação de serviços', clientes: [], prioridade: 'normal', prazo: '', status: 'pendente', responsavel: carla, criadaEm: ha(2), atualizadaEm: ha(2), historico: criada(carla, 2) }),
    // o checklist do balancete marcado e observado (17/12/2026): a notificação mostra as contas com o check e a observação entre aspas
    t(38, { titulo: 'Revisão do mês 10', clientes: [omega], prioridade: 'normal', prazo: dia(1), status: 'andamento', responsavel: carla, criadaEm: ha(30), visualizadaEm: ha(29), atualizadaEm: ha(0.5),
      historico: [...criada(carla, 30), mov(carla, 28, 'Iniciou a tarefa'), mov(carla, 0.9, 'Marcou 16601 Veiculos'), mov(carla, 0.9, 'Marcou 17004 Depreciacao Acumulada - Veiculos'),
        mov(carla, 0.8, 'Observou em 23103 Emprestimos de Terceiros: Todos os valores são transferências para o sócio. (EXEMPLO)'), mov(carla, 0.6, 'Marcou 21201 Pro-Labore a Pagar'),
        mov(carla, 0.5, 'Observou em 21201 Pro-Labore a Pagar: esse saldo credor que ainda ficou é do mes 11')] }),
    // a tarefa em conjunto (08/12/2026): uma que eu criei e marquei a Carla; e duas em que só me marcaram para ver (aberta e concluída)
    t(50, { titulo: 'Preparar a reunião de fechamento do ano', clientes: [sigma],
      descricao: 'A pauta e os números do ano para a reunião. (EXEMPLO)\n- [x] Montar a pauta @{' + bruno.uid + '}\n- [ ] Levantar o faturamento do ano @{' + carla.uid + '}\n- [ ] Reservar a sala e mandar o convite @{' + eu.uid + '}\n- [ ] Imprimir o balancete', prioridade: 'alta', prazo: dia(3), status: 'pendente', responsavel: bruno, participantes: [carla], criadaEm: ha(3), atualizadaEm: ha(3),
      historico: [...criada(bruno, 3), { por: eu.nome, em: ha(3), texto: 'Tarefa em conjunto com ' + carla.nome }] }),
    t(51, { titulo: 'Levantar os documentos da fiscalização', descricao: 'O fiscal pediu os livros de 2025 e as notas do segundo semestre.\n- [x] Separar o Diário e o Razão de 2025 @{' + bruno.uid + '}\n- [ ] Baixar as notas de entrada do 2º semestre @{' + eu.uid + '}\n- [ ] Baixar as notas de saída do 2º semestre @{' + carla.uid + '}\n- [ ] Conferir se falta algum mês @{' + bruno.uid + '}', clientes: [omega], prioridade: 'urgente', prazo: dia(1), status: 'andamento',
      criadaPor: ana, responsavel: bruno, participantes: [eu, carla], criadaEm: ha(7), visualizadaEm: ha(6), atualizadaEm: ha(5),
      historico: [{ por: ana.nome, em: ha(7), texto: 'Criou a tarefa' }, { por: ana.nome, em: ha(7), texto: 'Delegou para ' + bruno.nome }, { por: ana.nome, em: ha(7), texto: 'Tarefa em conjunto com ' + eu.nome + ', ' + carla.nome }, mov(bruno, 5, 'Iniciou a tarefa')] }),
    t(52, { titulo: 'Combinar o recesso com os clientes', clientes: [], prioridade: 'normal', prazo: dia(-1), status: 'concluida', criadaPor: ana, responsavel: carla, participantes: [eu], criadaEm: ha(60), concluidaEm: ha(26), atualizadaEm: ha(26),
      historico: [{ por: ana.nome, em: ha(60), texto: 'Criou a tarefa' }, { por: ana.nome, em: ha(60), texto: 'Delegou para ' + carla.nome }, mov(carla, 26, 'Concluiu a tarefa')] }),
    ...etapasDelegadasDeExemplo(agora, eu, { bruno, carla }),
  ];
}

/**
 * As tarefas que vieram das etapas (23/11/2026: "Deixa mais bonitinho essa apresentacao, de empresa, periodo e tarefa"), na empresa de
 * teste (9999) e com o título como as etapas gravam ("etapa · código · empresa · período"): duas delegadas por mim (sem prazo, como na
 * Tarefa), uma recebida (Minhas tarefas) e uma concluída.
 */
function etapasDelegadasDeExemplo(agora: Date, eu: Pessoa, p: { bruno: Pessoa; carla: Pessoa }): TarefaDelegada[] {
  const ha = (h: number) => new Date(agora.getTime() - h * 3600_000).toISOString();
  const teste = { codigo: 9999, nome: 'PERSONALY COMPANY' };
  const etapa = (id: string, periodo: string, conjunto = false): tarefas.delegadas.EtapaDelegada => ({ etapa: id, rota: '9999', periodo, todas: true, contas: [], feitas: [], ...(conjunto ? { conjunto: true as const } : {}) });
  const tarefa = (n: number, nome: string, periodoTexto: string, x: Partial<TarefaDelegada> & Pick<TarefaDelegada, 'responsavel' | 'criadaPor' | 'status' | 'etapaDelegada'>, h: number): TarefaDelegada => ({
    id: 'td-' + n, numero: n, titulo: nome + ' · 9999 · PERSONALY COMPANY · ' + periodoTexto, descricao: 'Todas as contas.', cliente: teste, clientes: [teste], prioridade: 'normal',
    prazo: '', prazoHora: '', criadaEm: ha(h), concluidaEm: '', atualizadaEm: ha(h), pareceres: [], anexos: [],
    historico: [{ por: x.criadaPor.nome, em: ha(h), texto: 'Criou a tarefa' }, { por: x.criadaPor.nome, em: ha(h), texto: 'Delegou para ' + x.responsavel.nome }], ...x,
  });
  return [
    tarefa(40, 'Fornecedores', 'Julho a Agosto/2026', { criadaPor: eu, responsavel: p.bruno, status: 'pendente', etapaDelegada: etapa('fornecedores', '2026-07..2026-08') }, 30),
    tarefa(41, 'Contabilização da Folha', 'Julho a Agosto/2026', { criadaPor: eu, responsavel: p.carla, status: 'pendente', etapaDelegada: etapa('folha', '2026-07..2026-08', true) }, 30),
    tarefa(42, 'Clientes', 'Agosto/2026', { criadaPor: p.carla, responsavel: eu, status: 'pendente', etapaDelegada: etapa('clientes', '2026-08') }, 12),
    tarefa(43, 'Clientes', 'Julho/2026', { criadaPor: eu, responsavel: p.bruno, status: 'concluida', concluidaEm: ha(20), visualizadaEm: ha(70), etapaDelegada: etapa('clientes', '2026-07') }, 72),
  ];
}

/** paraQuemUsa: os exemplos ficam na conta de quem está usando (o ⚡ do Início no modo desenvolvedor) */
export function criarTarefasDelegadasMemoria(quem: () => Pessoa | null, paraQuemUsa = false): RepoTarefasDelegadas {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  let lista = exemplos(new Date(), paraQuemUsa ? quem() : null);
  let cache: { ver: number; uid: string; estado: { carregadas: boolean; tarefas: TarefaDelegada[] } } | null = null;
  // os bytes dos anexos (na memória; somem ao recarregar)
  const texto = (t: string) => new TextEncoder().encode(t);
  const bytes = new Map<string, Uint8Array>([
    ['ax-1', texto('Extrato do Sicoob de 09/2026: conferir a tarifa do dia 30 (R$ 12,90).')],
    ['ax-20a', texto('Guia do DAS de outubro/2026 (EXEMPLO): R$ 1.234,56.')],
    ['ax-20b', texto('Guia do FGTS de outubro/2026 (EXEMPLO): R$ 789,00.')],
    ['ax-24', texto('Comprovante de pagamento (EXEMPLO): R$ 456,78.')],
    ['ax-25', texto('Extrato do Sicoob de 11/2026 (EXEMPLO): saldo R$ 3.210,00.')],
  ]);
  const eu = () => { const q = quem(); if (!q) throw new Error('escolha quem está usando'); return q; };
  const daTarefa = (id: string) => { const t = lista.find(x => x.id === id); if (!t) throw new Error('a tarefa não existe mais'); return t; };
  const trocar = (t: TarefaDelegada) => { lista = lista.map(x => (x.id === t.id ? t : x)); mudou(); };
  const subir = (arquivos: readonly ArquivoParaAnexar[], por: string, em: string) => arquivos.map(a => {
    const id = 'ax-' + idNovo();
    bytes.set(id, a.bytes);
    return anexoDe(a, { id, em, por, partes: 1 });
  });
  return {
    exemplos: true,
    eu: quem,
    // o de exemplo mostra o que é da pessoa escolhida (como o banco faz pela busca); a mesma lista até mudar algo
    lista: () => {
      const uid = quem()?.uid || '';
      if (!cache || cache.ver !== ver || cache.uid !== uid) {
        cache = { ver, uid, estado: { carregadas: true, tarefas: uid ? lista.filter(t => d.quemVe(t).includes(uid)) : [] } };
      }
      return cache.estado;
    },
    async criar(r, anexos, idFixo) {
      const por = eu();
      if (idFixo && lista.some(t => t.id === idFixo)) return idFixo;
      const problema = d.problemaDaTarefa(r);
      if (problema) throw new Error(problema);
      conferirAnexos(null, anexos);
      const em = new Date().toISOString();
      const numero = lista.reduce((m, t) => Math.max(m, t.numero), 0) + 1;
      const t = d.comAnexos(d.novaComParticipantes(r, { id: idFixo || 'td-' + idNovo(), numero, por, em }), subir(anexos, por.nome, em), por.nome, em);
      lista = [...lista, t];
      mudou();
      return t.id;
    },
    async marcarContaFeita(id, conta, feita) {
      trocar(d.comContaFeita(daTarefa(id), conta, feita, eu().nome, new Date().toISOString()));
    },
    async salvar(id, mudadas, descricaoDePartida) {
      const t = daTarefa(id);
      const mudancas = d.comDescricaoJunta(t, mudadas, descricaoDePartida);
      const problema = d.problemaDaTarefa(d.comMudancas(t, mudancas));
      if (problema) throw new Error(problema);
      trocar(d.gravacaoDasMudancas(t, mudancas, eu(), new Date().toISOString(), novidadeLigada('observacao-por-pessoa')).tarefa);
    },
    async marcarVisualizada(id) {
      const t = daTarefa(id);
      if (!t.visualizadaEm) trocar({ ...t, visualizadaEm: new Date().toISOString() });
    },
    async comentar(id, texto) {
      const t = daTarefa(id);
      const problema = d.problemaDoParecer(texto, t);
      if (problema) throw new Error(problema);
      trocar(d.comParecer(t, texto, eu().nome, new Date().toISOString()));
    },
    async cobrar(id, texto) {
      const t = daTarefa(id);
      const problema = d.problemaDaCobranca(t, eu().uid, texto);
      if (problema) throw new Error(problema);
      const em = new Date().toISOString();
      trocar(d.comCobranca(t, d.notaDaCobranca(texto, eu().nome, em), d.historicoDaCobranca(eu().nome, em, t.responsavel.nome)));
    },
    async responderCobranca(id, texto) {
      const t = daTarefa(id);
      const problema = d.problemaDaResposta(t, eu().uid, texto);
      if (problema) throw new Error(problema);
      const em = new Date().toISOString();
      trocar(d.comCobranca(t, d.notaDaResposta(texto, eu().nome, em), d.historicoDaRespostaDaCobranca(eu().nome, em)));
    },
    async darOk(id) {
      const t = daTarefa(id);
      if (!d.podeDarOk(t, eu().uid)) throw new Error('Não tem resposta esperando o seu ok.');
      const em = new Date().toISOString();
      trocar(d.comCobranca(t, d.notaDoOk(eu().nome, em), d.historicoDoOk(eu().nome, em)));
    },
    async adiarCobranca(id, minutos, justificativa) {
      const t = daTarefa(id);
      const problema = d.problemaDoAdiamento(t, eu().uid, minutos, justificativa);
      if (problema) throw new Error(problema);
      const em = new Date().toISOString();
      trocar(d.comCobranca(t, d.notaDoAdiamento(minutos, justificativa, eu().nome, em), d.historicoDoAdiamento(eu().nome, em, minutos)));
    },
    async anexar(id, arquivos) {
      const t = daTarefa(id);
      conferirAnexos(t, arquivos);
      const em = new Date().toISOString();
      trocar(d.comAnexos(t, subir(arquivos, eu().nome, em), eu().nome, em));
    },
    async fixarLink(id, url) {
      const t = daTarefa(id);
      const problema = d.problemaDoLink(url, t.links);
      if (problema) throw new Error(problema);
      trocar(d.comLink(t, url, eu().nome, new Date().toISOString()));
    },
    async tirarLink(id, url) { trocar(d.semLink(daTarefa(id), url, eu().nome, new Date().toISOString())); },
    async tirarAnexo(id, anexoId) {
      bytes.delete(anexoId);
      trocar(d.semAnexo(daTarefa(id), anexoId, eu().nome, new Date().toISOString()));
    },
    async baixarAnexo(id, anexoId) {
      const b = bytes.get(anexoId);
      return b ? bytesDoAnexo(b, daTarefa(id).anexos.find(x => x.id === anexoId)?.gzip) : null;
    },
    async excluir(id) {
      for (const a of daTarefa(id).anexos) bytes.delete(a.id);
      lista = lista.filter(t => t.id !== id);
      mudou();
    },
    daEquipe: () => {
      const uid = quem()?.uid || '';
      return { carregadas: true, tarefas: lista.filter(t => t.responsavel.uid !== uid && t.criadaPor.uid !== t.responsavel.uid) };
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
