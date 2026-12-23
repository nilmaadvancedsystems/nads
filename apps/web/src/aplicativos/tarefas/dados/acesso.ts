// O acesso ao nads: a proteção do login (liberar o computador com o código de um admin), a equipe (usuarios do
// Entregas) e as configurações do nads (config/nads). No banco: acesso.firestore.ts; nos exemplos: aqui mesmo, em
// memória (a proteção começa desligada e a equipe é a de exemplo).
import { usuarios } from '@nads/core';

export interface RepoAcesso {
  readonly exemplos: boolean;
  /** config/nads: a proteção do login (desligada até o admin ligar) */
  config(): { carregada: boolean; protecao: boolean };
  gravarProtecao(ligada: boolean): Promise<void>;
  /** este login já está liberado? (sem login ou sem proteção: sim) */
  minhaSessao(): { carregada: boolean; liberada: boolean };
  /** o pedido de liberação deste login (o mais novo), ao vivo */
  meuPedido(): usuarios.PedidoDeLiberacao | null;
  pedir(computador: string): Promise<void>;
  /** o código que o admin passou: libera este login */
  confirmar(codigo: string): Promise<void>;
  /** para o admin: os pedidos esperando */
  pendentes(): usuarios.PedidoDeLiberacao[];
  /** para o admin: aprova e devolve o código para passar à pessoa */
  aprovar(p: usuarios.PedidoDeLiberacao): Promise<string>;
  recusar(p: usuarios.PedidoDeLiberacao): Promise<void>;
  /** para o admin: os logins liberados */
  sessoes(): usuarios.SessaoLiberada[];
  /** apaga a liberação e invalida o código do pedido (a pessoa pede de novo e recebe outro código) */
  revogar(s: usuarios.SessaoLiberada): Promise<void>;
  /** os acessos liberados da própria pessoa (22/11/2026, ficha E21) */
  meusAcessos(): Promise<usuarios.SessaoLiberada[]>;
  /** "Não fui eu": encerra o acesso da própria pessoa e avisa os admins (nadsAlertas). Erro em português */
  naoFuiEu(s: usuarios.SessaoLiberada): Promise<void>;
  /** a equipe (usuarios do Entregas) */
  equipe(): { carregada: boolean; lista: usuarios.Usuario[]; docs: Record<string, usuarios.DocUsuario> };
  salvarCargo(uid: string, departamento: usuarios.Departamento | null, nivel: usuarios.Nivel | null): Promise<void>;
  salvarPapeis(uid: string, papeis: string[]): Promise<void>;
  /** o sexo da pessoa (null = não informado, apaga o campo); só o administrador, na tela Usuários (01/12/2026) */
  salvarSexo(uid: string, sexo: usuarios.Sexo | null): Promise<void>;
  /** quem está logado já viu o Feliz NADStal deste ano (usuarios/{uid}.felizNadstalVisto; as regras deixam a pessoa gravar no
   *  próprio cadastro). No modo desenvolvedor, como toda gravação, só finge */
  marcarFelizNadstalVisto(ano: number): Promise<void>;
  /** uma linha no Registro de alterações (ficha E20) feita fora do acesso, como a troca de responsável (M02); nos exemplos, nada */
  registrarAlteracao(acao: usuarios.AcaoDoRegistro, detalhe: string): void;
  /** a foto de perfil de quem está logado (a mesma do Entregas: usuarios.fotoPerfil), ao vivo */
  minhaFoto(): string | null;
  /** quem entrou tem cadastro ativo na equipe e ainda está sem foto (a janela obrigatória, 16/12/2026) */
  faltaMinhaFoto(): boolean;
  /** troca (ou tira, com null) a foto de perfil de quem está logado */
  salvarMinhaFoto(foto: string | null): Promise<void>;
  /** o nads de quem está logado está aberto agora (nadsPresenca/{uid}.vistoEm): quem está online, em Usuários */
  marcarPresenca(): Promise<void>;
  /** a empresa e a etapa do Contábil abertas por quem está logado (nadsPresenca/{uid}.onde); null = saiu da etapa */
  marcarOnde(onde: usuarios.OndeNoNads | null): Promise<void>;
  /** o ponto de cada pessoa (nadsPresenca, uid → documento), enquanto alguém ouve (ouvirPresencas) */
  presencas(): Record<string, usuarios.DocPresenca>;
  /** escuta nadsPresenca enquanto a tela de Usuários está aberta; devolve como parar (a última a parar desliga a escuta) */
  ouvirPresencas(): () => void;
  /** o status de cada pessoa (nadsStatus, uid → documento; 23/12/2026: férias, folga, em reunião), enquanto alguém ouve */
  status(): Record<string, usuarios.DocStatusGravado>;
  /** escuta nadsStatus; devolve como parar (o último a parar desliga a escuta) */
  ouvirStatus(): () => void;
  /** grava o status: o próprio, qualquer um; o de outra pessoa, só o administrador */
  gravarStatus(uid: string, novo: usuarios.DocStatus): Promise<void>;
  /** o uid de quem está logado ('' = sem login) */
  meuUid(): string;
  ativar(uid: string, ativo: boolean): Promise<void>;
  /**
   * onde a pessoa está gravada no sistema (16/11/2026, excluir usuário): os rótulos dos lugares de usuarios.LUGARES_DE_REGISTRO
   * em que achou o uid, o nome ou o e-mail dela, e os que não conseguiu ler
   */
  registrosDe(p: usuarios.Usuario): Promise<usuarios.BuscaDosRegistros>;
  /** só o Diretor e o Dono, e só o inativo sem registro (a tela confere com usuarios.situacaoDaExclusao): apaga usuarios/{uid} */
  excluir(uid: string): Promise<void>;
  /** só o admin: cria a conta (o login no Entregas e o cadastro em usuarios/{uid}); devolve o e-mail do login */
  criarConta(c: usuarios.NovaConta): Promise<string>;
  /** só o admin: o convite para a pessoa se cadastrar sozinha (convites/{codigo}, 24 h), com o cargo e os papéis; devolve o código */
  criarConviteDeCadastro(c: { departamento: usuarios.Departamento; nivel: usuarios.Nivel; extras: usuarios.Papel[] }): Promise<string>;
  /** só o admin: o convite para a pessoa trocar a própria senha (convites/{codigo} tipo reset, 24 h); devolve o código */
  criarConviteDeSenha(uid: string): Promise<string>;
  /**
   * troca o e-mail de entrada (12/11/2026): o próprio, qualquer um; o de outra pessoa, só o Diretor e o Dono. Grava o pedido (pedidosConta) e espera o robô da
   * nuvem trocar o login no Firebase Auth e o cadastro; termina quando ele marca feito, ou falha com o motivo dele.
   */
  trocarEmail(uid: string, email: string): Promise<void>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

export function criarAcessoMemoria(quem: () => { nome: string } | null): RepoAcesso {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  let protecao = false;
  let pedido: usuarios.PedidoDeLiberacao | null = null;
  let codigo = '';
  let liberada = false;
  let sessoes: usuarios.SessaoLiberada[] = [];
  let status: Record<string, usuarios.DocStatusGravado> = {};
  // o Vitor e o Fernando com a função de desenvolvedor (16/11/2026), para o Delegar dos Feedbacks ter a quem passar
  const DEVS = ['Vitor', 'Fernando'];
  const docs: Record<string, usuarios.DocUsuario> = Object.fromEntries(usuarios.EQUIPE_EXEMPLO.map(u => [u.uid, {
    nome: u.nome, email: u.email, roles: [...u.papeis, ...(DEVS.includes(u.nome) ? ['desenvolvedor' as const] : [])], departamento: u.departamento || undefined, nivel: u.nivel || undefined, ativo: u.ativo,
  } as usuarios.DocUsuario]));
  // o Joaquim, office boy (16/11/2026), para a Entrega da tarefa nova ter para quem ir
  docs['exemplo-office-boy'] = { nome: 'Joaquim', email: usuarios.emailDoNome('Joaquim'), roles: ['staff', 'office_boy'], ativo: true } as usuarios.DocUsuario;
  const equipe = () => Object.entries(docs).map(([uid, d]) => usuarios.lerUsuario(uid, d));
  const agora = () => new Date().toISOString();
  return {
    exemplos: true,
    config: () => ({ carregada: true, protecao }),
    async gravarProtecao(l) { protecao = l; mudou(); },
    minhaSessao: () => ({ carregada: true, liberada: !protecao || liberada }),
    meuPedido: () => pedido,
    async pedir(computador) {
      const q = quem();
      pedido = { id: 'p' + Date.now(), uid: 'eu', nome: q?.nome || '', email: '', computador, authTime: '1', status: 'pendente', criadoEm: agora() };
      mudou();
    },
    async confirmar(c) {
      if (!pedido || pedido.status !== 'aprovado' || usuarios.codigoVencido(pedido) || c !== codigo) throw new Error('código errado ou pedido ainda não aprovado');
      liberada = true;
      sessoes = [...sessoes, { id: 'eu_1', pedidoId: pedido.id, uid: 'eu', nome: pedido.nome, email: '', computador: pedido.computador, liberadoEm: agora() }];
      mudou();
    },
    pendentes: () => (pedido && pedido.status === 'pendente' ? [pedido] : []),
    async aprovar(p) {
      codigo = usuarios.codigoNovo();
      pedido = { ...p, status: 'aprovado', aprovadoPor: quem()?.nome || '', aprovadoEm: agora(), validoAte: new Date(Date.now() + usuarios.PRAZO_DO_CODIGO_MS).toISOString() };
      mudou();
      return codigo;
    },
    async recusar(p) { pedido = { ...p, status: 'recusado' }; mudou(); },
    sessoes: () => sessoes,
    async revogar(s) {
      sessoes = sessoes.filter(x => x.id !== s.id);
      if (s.id === 'eu_1') liberada = false;
      if (pedido && pedido.id === s.pedidoId) { pedido = { ...pedido, status: 'revogado', revogadoPor: quem()?.nome || '' }; codigo = ''; }
      mudou();
    },
    async meusAcessos() { return usuarios.meusAcessosOrdenados(sessoes.filter(x => x.uid === 'eu')); },
    async naoFuiEu(s) { sessoes = sessoes.filter(x => x.id !== s.id); if (s.id === 'eu_1') liberada = false; mudou(); },
    equipe: () => ({ carregada: true, lista: equipe(), docs }),
    async salvarCargo(uid, dep, nivel) { Object.assign(docs[uid], usuarios.mudancaDeCargo(docs[uid], dep, nivel)); mudou(); },
    async salvarPapeis(uid, papeis) { docs[uid].roles = papeis as usuarios.Papel[]; mudou(); },
    async salvarSexo(uid, sexo) { if (sexo) docs[uid].sexo = sexo; else delete docs[uid].sexo; mudou(); },
    registrarAlteracao() { /* nos exemplos não há registro */ },
    minhaFoto: () => Object.values(docs).find(d => d.nome === quem()?.nome)?.fotoPerfil || null,
    faltaMinhaFoto: () => { const d = Object.values(docs).find(x => x.nome === quem()?.nome); return !!d && !d.fotoPerfil; },
    async marcarPresenca() {
      const d = Object.values(docs).find(x => x.nome === quem()?.nome);
      if (d) { d.nadsVistoEm = agora(); mudou(); }
    },
    async marcarOnde(onde) {
      const d = Object.values(docs).find(x => x.nome === quem()?.nome);
      if (d) { if (onde) d.nadsOnde = onde; else delete d.nadsOnde; mudou(); }
    },
    // nos exemplos, o ponto fica no próprio documento da equipe de exemplo (marcarPresenca, acima)
    presencas: () => ({}),
    ouvirPresencas: () => () => undefined,
    status: () => status,
    ouvirStatus: () => () => undefined,
    async gravarStatus(uid, novo) { status = { ...status, [uid]: novo }; mudou(); },
    meuUid: () => Object.entries(docs).find(([, d]) => d.nome === quem()?.nome)?.[0] || '',
    async marcarFelizNadstalVisto(ano) {
      const d = Object.values(docs).find(x => x.nome === quem()?.nome);
      if (d) { d.felizNadstalVisto = ano; mudou(); }
    },
    async salvarMinhaFoto(foto) {
      const d = Object.values(docs).find(x => x.nome === quem()?.nome);
      if (d) { d.fotoPerfil = foto || undefined; mudou(); }
    },
    async ativar(uid, ativo) { docs[uid].ativo = ativo; mudou(); },
    // nos exemplos, a equipe de exemplo aparece nas tarefas, nos avisos e nas reuniões de exemplo; quem foi criado agora, em nada
    async registrosDe(p) { return { achados: usuarios.EQUIPE_EXEMPLO.some(x => x.uid === p.uid) ? ['Tarefas', 'Avisos', 'Reuniões'] : [], semConferir: [] }; },
    async excluir(uid) { delete docs[uid]; mudou(); },
    async criarConta(c) {
      const erros = usuarios.conferirNovaConta(c, Object.values(docs).map(d => String(d.email || '')), Object.values(docs).map(d => String(d.nome || '')));
      if (erros.length) throw new Error(erros.join(' '));
      const novo = usuarios.docDaContaNova(c, new Date());
      docs['exemplo-' + Date.now()] = novo;
      mudou();
      return novo.email || '';
    },
    // nos exemplos o convite não vai para lugar nenhum: só o código, para ver o link
    async criarConviteDeCadastro() { return 'exemplo' + Date.now().toString(36) + 'cadastro00'; },
    async criarConviteDeSenha() { return 'exemplo' + Date.now().toString(36) + 'senha00000'; },
    async trocarEmail(uid, email) { docs[uid].email = email; mudou(); },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
