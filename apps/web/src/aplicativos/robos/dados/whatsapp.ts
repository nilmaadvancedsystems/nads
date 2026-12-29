// O WhatsApp do robô na Central (12/11/2026): a situação do chip (robo/estado.whatsapp) e os pedidos de conectar,
// desconectar e mandar a mensagem de teste. No banco: whatsapp.firestore.ts. Nos exemplos: aqui, um robô de mentira que
// mostra um QR, "conecta" depois de uns segundos e responde ao teste (nada vai para o banco nem para o WhatsApp).
// Desde 27/11/2026: as chaves do que o robô faz pelo WhatsApp (config/whatsapp) e as respostas dos clientes (últimos 7 dias).
import { robos as r, usuarios } from '@nads/core';
import { comAPessoa, semAsEmpresas, type PedidoDeTelefone, type TelefoneDaPessoa } from './telefoneConfiavel';
import { consultoriaParaGravar, lerConsultoriaSalva, type ConsultoriaSalva, type OfertaDeConsultoria } from './consultoria';

export type ComandoDoWhatsapp = 'conectar' | 'desconectar';

/** o arquivo que vai junto da resposta */
export interface ArquivoDaConversa { nome: string; bytes: Uint8Array }

/** a mensagem que a resposta cita, ou a que ela encaminha */
export interface MaisDaResposta { /** o setor de quem escreve, para a assinatura (21/12/2026) */ setor?: string; citar?: string; encaminhar?: { conversa: string; mensagem: string }; /** a enquete, o evento ou o contato do menu do clipe */ especial?: r.EspecialDaConversa }

export interface RepoWhatsapp {
  readonly exemplos: boolean;
  /** a situação (ao vivo enquanto `acompanhar`) */
  situacao(): r.WhatsappDoRobo;
  acompanhar(): () => void;
  /** pede ao robô (fila do Gmail) e espera ele responder; erro = o motivo dele; 'na-fila' = ainda não pegou */
  comandar(c: ComandoDoWhatsapp, por: string): Promise<'feito' | 'na-fila'>;
  /** manda o texto para o número de teste (o do escritório) e espera o robô; erro = o motivo dele */
  testar(numero: string, texto: string, por: string): Promise<'feito' | 'na-fila'>;
  /** as chaves de config/whatsapp (lidas uma vez, quando a aba abre) */
  chaves(): Promise<r.ChavesDoWhatsapp>;
  /** grava as chaves (só o admin, pela regra do banco) */
  gravarChaves(c: r.ChavesDoWhatsapp, por: string): Promise<void>;
  /** a base de conhecimento da IA (21/12/2026, config/whatsappSaber; sem o documento, o rascunho do core): lida quando a tela abre */
  saber(): Promise<r.ItemDoSaber[]>;
  /** grava a base inteira (só o admin, pela regra de config) */
  gravarSaber(itens: readonly r.ItemDoSaber[], por: string): Promise<void>;
  /** a consultoria vendida pelo chat (23/12/2026, config/whatsapp › consultoria; sem o campo, desligada): lida quando a tela abre */
  consultoria(): Promise<ConsultoriaSalva>;
  /** grava só o campo consultoria, sem mexer nas chaves (só o admin, pela regra de config) */
  gravarConsultoria(o: OfertaDeConsultoria, por: string): Promise<void>;
  /** as respostas dos últimos 7 dias, da mais nova para a mais velha (uma leitura, quando a pessoa pede) */
  respostas(): Promise<r.RespostaRecebida[]>;
  /** as conversas dos últimos 30 dias, ao vivo enquanto a aba está aberta (28/11/2026); devolve o parar */
  ouvirConversas(aoMudar: (lista: r.ConversaNaTela[]) => void, aoErrar: (mensagem: string) => void, quantas?: number): () => void;
  /** as conversas que esperam a resposta de quem está no nads (08/12/2026, o balão do canto; `so` = o nome de quem só vê as suas, null = quem vê todas), ao vivo; devolve o parar */
  ouvirMinhas(so: string | null, aoMudar: (lista: r.ConversaNaTela[]) => void): () => void;
  /** as conversas dos últimos 30 dias desta pessoa, só com a parte dela (core, whatsappVisao.ts; `so` null = quem vê todas), ao vivo com a aba aberta */
  ouvirRecentes(so: string | null, quantas: number, aoMudar: (lista: r.ConversaNaTela[]) => void, aoErrar: (mensagem: string) => void): () => void;
  /** tira a espera sem responder (a próxima mensagem do cliente traz de volta) */
  dispensar(id: string): Promise<void>;
  /** busca o arquivo de uma mensagem no WhatsApp; devolve um link que dura meia hora */
  baixarArquivo(conversa: string, mensagem: string, por: string): Promise<string>;
  /** apaga a conversa guardada no nads (só o admin, pela regra do banco); no celular ela continua */
  excluirConversa(id: string): Promise<void>;
  /** passa a pergunta do cliente para a IA do escritório, que responde pelo chip; erro = o motivo */
  passarParaAIa(id: string, por: string): Promise<'feito' | 'na-fila'>;
  /** a resposta da equipe: vai pela fila do robô (sai pelo chip); espera o robô mandar */
  responder(c: r.ConversaNaTela, texto: string, por: string, arquivo?: ArquivoDaConversa, mais?: MaisDaResposta): Promise<'feito' | 'na-fila'>;
  /** reagir, apagar, editar e marcar como lida */
  agir(conversa: string, acao: r.AcaoNaConversa, por: string): Promise<'feito' | 'na-fila'>;
  /** registra o contato; conversa = a que já existe com esse número ('' = nenhuma) */
  salvarContato(c: r.ContatoDoWhatsapp, conversa: string, por: string): Promise<void>;
  /** os contatos registrados no nads */
  contatos(): Promise<r.ContatoDoWhatsapp[]>;
  /** os telefones confiáveis destas pessoas da Área do Cliente (29/12/2026), pelo e-mail: só os contatos delas são lidos */
  telefonesDe(emails: readonly string[]): Promise<TelefoneDaPessoa[]>;
  /** o número passa a ser da pessoa (o contato que a Sona reconhece); erro = o motivo. Devolve como ficou */
  confiarNoTelefone(p: PedidoDeTelefone, por: string): Promise<TelefoneDaPessoa>;
  /** tira estas empresas do número (a pessoa perdeu o acesso ou trocou de número) */
  deixarDeConfiar(numero: string, codigos: readonly string[], por: string): Promise<void>;
  /**
   * o simulador (30/11/2026): o texto vai ao autoatendimento do robô da nuvem como se fosse de um cliente da empresa; nada
   * sai pelo WhatsApp. Devolve o que o robô mandaria, ou 'na-fila' se ele não pegou em 90 s; erro = o motivo dele
   */
  simular(d: { sessao: string; empresa: { codigo: string; nome: string }; texto: string; audio?: Uint8Array }, por: string): Promise<r.ResultadoDaSimulacao | 'na-fila'>;
  /** cobrar os documentos do mês pelo WhatsApp (30/11/2026): o robô vê o que falta e manda; devolve o resumo dele */
  cobrar(d: { codigo: string; nome: string; competencia: string }, por: string): Promise<string | 'na-fila'>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

const SEGUNDO = 1000;

/** a foto do exemplo: uma guia desenhada */
const FOTO_DE_EXEMPLO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#f4f1ea"/><rect x="40" y="40" width="520" height="90" fill="#1b8755"/><text x="60" y="100" font-size="40" fill="#fff" font-family="sans-serif">Guia de exemplo</text><text x="60" y="220" font-size="28" font-family="sans-serif">Valor: R$ 1.234,56</text><text x="60" y="270" font-size="28" font-family="sans-serif">Vencimento: 20/12/2026</text></svg>');

/** três segundos de um apito, para o áudio do exemplo tocar */
function somDeExemplo(): string {
  const n = 24000, b = new DataView(new ArrayBuffer(44 + n));
  const t = (p: number, s: string) => { for (let i = 0; i < s.length; i++) b.setUint8(p + i, s.charCodeAt(i)); };
  t(0, 'RIFF'); b.setUint32(4, 36 + n, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); t(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128 + Math.round(12 * Math.sin(i / 4)));
  return 'data:audio/wav;base64,' + btoa(Array.from(new Uint8Array(b.buffer), x => String.fromCharCode(x)).join(''));
}

export function criarWhatsappMemoria(): RepoWhatsapp {
  let w: r.WhatsappDoRobo = { ...r.WHATSAPP_DESLIGADO, situacao: 'desconectado', motivo: 'ainda não conectado: peça o QR code', teste: ['553899197340', '553891383638'] };
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudar = (parcial: Partial<r.WhatsappDoRobo>) => {
    w = { ...w, ...parcial, atualizadoEm: new Date().toISOString() };
    ver++;
    for (const f of ouvintes) f();
  };
  const esperar = (ms: number) => new Promise(ok => setTimeout(ok, ms));
  const telefones = new Map<string, TelefoneDaPessoa>();
  let chaves: r.ChavesDoWhatsapp = { ...r.CHAVES_DESLIGADAS };
  let saber: r.ItemDoSaber[] = r.lerSaber(null);
  let consultoria: ConsultoriaSalva = lerConsultoriaSalva(null);
  const agora = Date.now();
  const respostas = [
    r.lerRespostaRecebida('ex1', { tipo: 'whatsapp', origem: 'boleto', clienteNome: 'Padaria Boa (exemplo)', teste: true, respondidoEm: new Date(agora - 3600000).toISOString(),
      respostas: { r1: { em: new Date(agora - 3600000).toISOString(), tipo: 'pdf', texto: 'pago', arquivo: 'comprovante.pdf' } } }),
    r.lerRespostaRecebida('ex2', { tipo: 'whatsapp-recebida', origem: 'autoatendimento', pedeEscritorio: true, empresa: 'Mercado Bom (exemplo)', numero: '5538999990000',
      respondidoEm: new Date(agora - 2 * 86400000).toISOString(), ultimaResposta: 'pediu para falar com o escritório' }),
  ];
  const ouvintesDasConversas = new Set<() => void>();
  const PADARIA = { codigo: '123', nome: 'Padaria Boa (exemplo)', clienteId: 'c1' };
  // o simulador de mentira: a mesma regra do menu (core), com arquivos de exemplo; o Claude não entra
  const simuladas = new Map<string, r.ConversaDoAtendimento>();
  let conversas: r.ConversaNaTela[] = [
    r.lerConversa('whatsapp-conversa-553899990000', [
      { de: 'cliente' as const, texto: 'Bom dia, me manda o DAS de outubro?', encaminhada: true, midia: { id: 'som', jid: '', minha: false, tipo: 'audio' as const, nome: 'audio.mp3', mime: 'audio/mpeg', tamanho: 24044, caminho: 'x', chave: 'x', hash: '', segundos: 3, voz: true } }, { de: 'robo' as const, texto: 'Bom dia! Segue o DAS de outubro de 2026. Pode pagar pelo app: https://www.gov.br/receitafederal', link: { url: 'https://www.gov.br/receitafederal', titulo: 'Receita Federal', descricao: 'Serviços e informações da Receita Federal do Brasil' } },
      { de: 'cliente' as const, texto: 'mandou uma foto: a guia que chegou', midia: { id: 'foto', jid: '', minha: false, tipo: 'image' as const, nome: 'foto.jpg', mime: 'image/svg+xml', tamanho: 900, caminho: 'x', chave: 'x', hash: '' } },
      { de: 'cliente' as const, texto: 'O valor está alto, pode verificar?' }, { de: 'robo' as const, texto: 'Avisamos a equipe do escritório, que vai te responder.' },
      // 21/12/2026: o menu em enquete (a chave enquetes) e o voto do cliente
      { de: 'robo' as const, texto: ['Bom dia! 👋 Você está no atendimento de *Padaria Boa*.', '', '*Escolha uma opção* na enquete abaixo ou responda com o número:', '', '1️⃣ Guias do mês', '2️⃣ Boleto de honorários', '3️⃣ Documentos dos funcionários', '4️⃣ Falar sobre notas fiscais', '5️⃣ Falar sobre balancete', '6️⃣ Falar sobre funcionários', '', '0️⃣ Encerrar'].join('\n') },
      { de: 'robo' as const, texto: '📊 Escolha uma opção', especial: { tipo: 'enquete' as const, pergunta: 'Escolha uma opção', opcoes: ['Guias do mês', 'Boleto de honorários', 'Documentos dos funcionários', 'Falar sobre notas fiscais', 'Falar sobre balancete', 'Falar sobre funcionários', 'Encerrar'], varias: false } },
      { de: 'cliente' as const, texto: '📊 Votou: Guias do mês' },
      // 21/12/2026: um áudio de voz da equipe, para ver o lado do enviado
      { de: 'equipe' as const, texto: '', por: 'Nilma', tique: 'lida' as const, midia: { id: 'som', jid: '', minha: true, tipo: 'audio' as const, nome: 'audio.ogg', mime: 'audio/ogg', tamanho: 24044, caminho: 'x', chave: 'x', hash: '', segundos: 3, voz: true } },
    ].reduce<Record<string, unknown> | null>((c, m, i) => r.conversaComMensagem(c, '5538999990000', { ...m, wid: 'ex' + i, ...(m.de === 'robo' ? { tique: 'lida' as const } : {}), em: new Date(agora - (9 - i) * 60000).toISOString() }, PADARIA), null)),
  ];
  // a conversa de exemplo com um protocolo aberto no Fiscal (10/12/2026), depois de um com o DP (que só o Sávio vê); e outra, do Felipe
  const uidDe = (nome: string) => usuarios.EQUIPE_EXEMPLO.find(u => u.nome === nome)?.uid || '';
  const doSetor = (s: r.SetorQueResponde) => usuarios.EQUIPE_EXEMPLO.filter(u => u.departamento === s).map(u => u.uid);
  const de = (so: string | null) => r.conversasDaPessoa(conversas, so === null ? null : { uid: uidDe(so), nome: so });
  const ontem = agora - 26 * 3600000, doDp = { uid: uidDe('Sávio'), nome: 'Sávio' };
  conversas = conversas.map(c => ({
    ...c, atendimento: r.comPedido(r.atendimentoAberto('2026-000123', 'fiscal', doSetor('fiscal'), new Date(agora - 600000)), ['DAS de novembro (valor e vencimento)', 'Por que o imposto deste mês veio mais alto que o anterior'], 'me manda o das desse mes, e pq veio tao alto? mes passado foi bem menos'),
    // 21/12/2026: um encerrado com nota de passagem e a nota do cliente, para o painel Protocolos e notas
    atendimentos: [{ ...r.atendimentoEncerrado(r.atendimentoAceito(r.atendimentoEncaminhado(r.comPedido(r.atendimentoAberto('2026-000122', 'fiscal', doSetor('fiscal'), new Date(ontem)), ['2ª via da guia do FGTS de novembro']), 'dp', [doDp.uid], new Date(ontem + 120000), 'Ana', { nota: 'Quer a 2ª via do FGTS de novembro; prometi até amanhã cedo' }), doDp, new Date(ontem + 180000)), new Date(ontem + 600000), 'Sávio', 'equipe'), nota: 5, comentario: 'Muito rápido, obrigado!' }],
    mensagens: [{ de: 'cliente' as const, texto: 'Preciso do recibo de férias do funcionário.', em: new Date(ontem).toISOString(), wid: 'dp1' }, { de: 'equipe' as const, texto: 'Segue o recibo de férias.', em: new Date(ontem + 60000).toISOString(), wid: 'dp2', por: 'Sávio', uid: doDp.uid }, ...c.mensagens],
  }));
  const felipe = { uid: uidDe('Felipe'), nome: 'Felipe' };
  conversas.push({
    ...r.lerConversa('whatsapp-conversa-553888880000', r.conversaComMensagem(null, '5538988880000', { de: 'cliente', texto: 'O balanço já ficou pronto?', em: new Date(agora - 7200000).toISOString(), wid: 'mb1' }, { codigo: '456', nome: 'Mercado Bom (exemplo)', clienteId: 'c2' })),
    atendimento: r.atendimentoAceito(r.atendimentoAberto('2026-000121', 'contabil', [felipe.uid], new Date(agora - 7200000)), felipe, new Date(agora - 7000000)),
  });
  let esperando = conversas.map(c => c.id);
  const ouvir = (f: () => void) => { f(); ouvintesDasConversas.add(f); return () => { ouvintesDasConversas.delete(f); }; };
  const tirarEspera = (id: string) => { esperando = esperando.filter(x => x !== id); };
  return {
    exemplos: true,
    situacao: () => w,
    acompanhar: () => () => {},
    async comandar(c) {
      await esperar(600);
      if (c === 'desconectar') { mudar({ situacao: 'desconectado', numero: '', nome: '', desde: '', qr: '', pronto: false, motivo: 'desconectado (exemplo)' }); return 'feito'; }
      mudar({ situacao: 'aguardando-qr', qr: 'exemplo-do-qr-code-do-nads', motivo: '', pronto: false });
      setTimeout(() => mudar({ situacao: 'conectado', qr: '', numero: '5538999990000', nome: 'Nilma Contabilidade', desde: new Date().toISOString(), motivo: '', pronto: true }), 6 * SEGUNDO);
      return 'feito';
    },
    async testar() {
      await esperar(1200);
      if (!w.pronto) throw new Error('o WhatsApp do robô não está conectado (exemplo)');
      return 'feito';
    },
    async chaves() { await esperar(300); return { ...chaves }; },
    async gravarChaves(c, por) {
      await esperar(500);
      chaves = r.lerChaves(r.chavesParaGravar(c, por, new Date().toISOString()));
      mudar({ liberado: chaves.liberado });
    },
    async respostas() { await esperar(400); return respostas; },
    async saber() { await esperar(300); return saber.map(i => ({ ...i })); },
    async gravarSaber(itens, por) { await esperar(400); saber = r.lerSaber(r.saberParaGravar(itens, por, new Date().toISOString())); },
    async consultoria() { await esperar(300); return { ...consultoria }; },
    async gravarConsultoria(o, por) { await esperar(400); consultoria = lerConsultoriaSalva(consultoriaParaGravar(o, { nome: por, uid: 'exemplo' }, new Date().toISOString()).consultoria); },
    ouvirConversas(aoMudar) {
      aoMudar(conversas);
      const f = () => aoMudar(conversas);
      ouvintesDasConversas.add(f);
      return () => { ouvintesDasConversas.delete(f); };
    },
    ouvirMinhas: (so, aoMudar) => ouvir(() => aoMudar(de(so).filter(c => esperando.includes(c.id)))),
    ouvirRecentes: (so, _quantas, aoMudar) => ouvir(() => aoMudar(de(so))),
    async baixarArquivo(_c, m) { await esperar(900); return m === 'foto' ? FOTO_DE_EXEMPLO : m === 'som' ? somDeExemplo() : 'data:text/plain,exemplo'; },
    async agir(id, a, por) {
      await esperar(300);
      // o Reiniciar da conversa de teste (22/12/2026): some, como se nunca tivesse conversado
      if (a.acao === 'zerar') { conversas = conversas.filter(c => c.id !== id); for (const g of ouvintesDasConversas) g(); return 'feito'; }
      conversas = conversas.map(c => {
        if (c.id !== id) return c;
        if (a.acao === 'lidas') return { ...c, naoLidas: 0 };
        // o atendimento frequente de exemplo (21/12/2026): a marca; ligado, o protocolo aberto se encerra calado
        if (a.acao === 'frequente') return { ...c, frequente: a.ligar && a.setor ? { setor: a.setor, ...(a.pessoa ? { pessoa: a.pessoa } : {}), por: 'Você', em: new Date().toISOString() } : null, ...(a.ligar && c.atendimento?.status === 'aberto' ? { atendimento: r.atendimentoEncerrado(c.atendimento, new Date(), 'Você', 'equipe') } : {}) };
        // redirecionar sem protocolo, de exemplo (22/12/2026)
        if (a.acao === 'redirecionar') return { ...c, redirecionada: { por, porUid: uidDe(por), para: a.pessoa ? [a.pessoa] : doSetor(a.setor), nota: a.nota || '', em: new Date().toISOString(), setor: a.setor } };
        // o protocolo de exemplo (10/12/2026): transferir e encerrar como o robô faria
        if (a.acao === 'transferir' || a.acao === 'encerrar' || a.acao === 'aceitar' || a.acao === 'devolver') {
          const at = c.atendimento;
          if (!at || at.status !== 'aberto') return c;
          // 21/12/2026: o Ciente da nota de passagem (quem já é o dono) e o Devolver
          if (a.acao === 'aceitar') return { ...c, atendimento: at.aceitoPor?.uid === uidDe(por) ? r.passagemLida(at) : r.atendimentoAceito(at, { uid: uidDe(por), nome: por }, new Date()) };
          if (a.acao === 'devolver') return { ...c, atendimento: r.atendimentoDevolvido(at, a.motivo, por, uidDe(por), new Date()) || at };
          return a.acao === 'encerrar'
            ? { ...c, atendimento: r.atendimentoEncerrado(at, new Date(), 'Você', 'equipe', a.resultado === 'nao-concluido' ? { resultado: 'nao-concluido', porQue: a.porQue, explicacao: a.explicacao, motivoDaEquipe: a.motivo } : undefined) }
            : { ...c, atendimento: r.atendimentoEncaminhado(at, a.setor, a.pessoa ? [a.pessoa] : doSetor(a.setor), new Date(), 'Você', { nota: a.nota, porUid: uidDe(por), ...(a.pessoa && a.setor !== at.setor ? { dono: { uid: a.pessoa, nome: '' } } : {}) }) };
        }
        const mudar = a.acao === 'reagir' ? { reacao: a.emoji } : a.acao === 'apagar' ? { apagada: true } : a.acao === 'editar' ? { texto: a.texto } : { fixadaAte: a.acao === 'fixar' ? new Date(Date.now() + r.FIXAR_POR_S * 1000).toISOString() : '' };
        return { ...c, mensagens: r.comEvento(c.mensagens, { alvo: a.mensagem, minha: true, quem: 'equipe', mudar }) || c.mensagens };
      });
      for (const g of ouvintesDasConversas) g();
      return 'feito';
    },
    async salvarContato(c, id) {
      r.contatoParaGravar(c, { nome: 'exemplo', uid: 'exemplo' }, '');
      conversas = conversas.map(x => (x.id === id ? { ...x, nome: c.nome, codigo: c.empresas[0]?.codigo || '', razao: c.empresas[0]?.nome || '', outras: c.empresas.slice(1), empresa: c.empresas.length > 1 ? c.nome : c.empresas[0]?.nome || c.nome } : x));
      for (const g of ouvintesDasConversas) g();
    },
    contatos: () => Promise.resolve([]),
    telefonesDe: emails => Promise.resolve([...telefones.values()].filter(t => !!t.email && emails.includes(t.email))),
    async confiarNoTelefone(p) {
      const id = r.idDoContato(r.numeroDoWhatsapp(p.numero));
      const novo = comAPessoa(telefones.get(id) ?? null, p);
      telefones.set(id, novo);
      return novo;
    },
    async deixarDeConfiar(numero, codigos) {
      const id = r.idDoContato(numero), atual = telefones.get(id);
      if (atual) telefones.set(id, semAsEmpresas(atual, codigos));
    },
    async excluirConversa(id) { conversas = conversas.filter(c => c.id !== id); tirarEspera(id); for (const g of ouvintesDasConversas) g(); },
    async passarParaAIa(id) {
      await esperar(1500);
      conversas = conversas.map(x => (x.id === id ? r.lerConversa(x.id, r.conversaComMensagem({ ...x }, x.numero, { de: 'robo', texto: 'Resposta da IA (exemplo).', em: new Date().toISOString() }, null)) : x));
      tirarEspera(id);
      for (const g of ouvintesDasConversas) g();
      return 'feito';
    },
    async dispensar(id) { tirarEspera(id); for (const g of ouvintesDasConversas) g(); },
    async responder(c, texto, por, arquivo, mais) {
      const citada = c.mensagens.find(m => m.wid && m.wid === mais?.citar);
      const p = r.pedidoDaEquipe(c, texto, { nome: por, email: '', uid: 'exemplo', setor: mais?.setor }, arquivo?.nome);
      const dito = arquivo ? '📎 ' + arquivo.nome + (texto.trim() ? '\n' + texto.trim() : '') : String(p.texto);
      await esperar(700);
      conversas = conversas.map(x => (x.id === c.id ? r.lerConversa(x.id, r.conversaComMensagem({ ...x }, x.numero, { de: 'equipe', texto: dito, em: new Date().toISOString(), por, wid: 'ex' + Date.now(), ...(mais?.especial ? { especial: mais.especial } : {}), ...(citada ? { cita: { texto: citada.texto, quem: '' } } : {}) }, null)) : x));
      tirarEspera(c.id);
      for (const g of ouvintesDasConversas) g();
      return 'feito';
    },
    async cobrar(d, por) {
      r.pedidoDeCobranca(d, { nome: por, email: '', uid: 'exemplo' });
      await esperar(800);
      return 'cobrou Comprovante, Aplicação (exemplo: nada foi enviado)';
    },
    async simular(d, por) {
      r.pedidoDeSimulacao({ ...d, comAudio: !!d.audio }, { nome: por, email: '', uid: 'exemplo' });
      await esperar(900);
      if (d.audio) return { saidas: [{ tipo: 'nota', texto: 'Dados de exemplo: o áudio não é ouvido (no robô da nuvem, o Gemini transcreve e o texto segue como se o cliente tivesse escrito).' }], avisos: [] };
      const empresa = { codigo: d.empresa.codigo, nome: d.empresa.nome || 'Cliente ' + d.empresa.codigo, clienteId: 'c-' + d.empresa.codigo };
      const passo = r.passoDoAtendimento(simuladas.get(d.sessao) || null, d.texto.trim(), [empresa], Date.now());
      simuladas.set(d.sessao, passo.conversa);
      const saidas: r.SaidaDaSimulacao[] = [];
      if (passo.responder) saidas.push({ tipo: 'texto', texto: passo.responder });
      const acao = passo.acao ? passo.acao.tipo : null;
      if (acao === 'escritorio') saidas.push({ tipo: 'nota', texto: 'Avisaria a equipe (registro em Respostas e tarefa no Início do responsável): pediu para falar com o escritório' });
      else if (acao) {
        const competencia = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 7);
        const tipo: r.TipoDoDocumento = acao === 'guias' ? 'guia' : acao;
        const registro = { competencia, enviadoEm: '', arquivos: [{ nome: 'arquivo de exemplo.pdf', id: 'ex' }] };
        saidas.push({ tipo: 'texto', texto: r.textoDosDocumentos(acao, empresa, registro) });
        saidas.push({ tipo: 'arquivo', texto: r.nomeParaOCliente({ tipo, nome: 'arquivo de exemplo.pdf', competencia }, empresa.nome) });
      }
      if (!saidas.length) saidas.push({ tipo: 'nota', texto: 'O robô não responderia nada a esta mensagem.' });
      return { saidas, avisos: ['Dados de exemplo: só o menu responde (o Claude e os documentos de verdade ficam no robô da nuvem).'] };
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
