// O que as telas do Drive e do Gmail pedem e gravam. A tela nunca sabe onde o dado mora.
// No site: os dados/*.firestore.ts da Tarefas (o banco do Entregas, com o login de lá); nos exemplos: repo.memoria.ts.
import type { AndamentoDoMapa, AndamentoDoPedido, ItemDoDrive, MapaDoDrive, PedidoAoDrive } from './drive';
import type { AndamentoDoEnvio, ArquivoDoNavegador, ArquivoParaEnviar, DestinoDoEnvio, EnvioFeito } from './secretario';
import type { CaixaDoGmail, ClienteDoEntregas, EmailLido, EstadoDoRobo, RespostaPedida } from './gmail';

/** Quem está pedindo (vai em todo pedido ao robô; as regras do banco conferem o uid). */
export interface Quem { nome: string; uid: string; email: string }

export interface RepoDriveDoEntregas {
  readonly exemplos: boolean;
  /** o mapa da pasta do ano, ao vivo; com um ano anterior ("2025"), o mapa dele (driveIndice/raiz-2025), lido só quando pedido */
  mapa(ano?: string): MapaDoDrive;
  /** os itens da pasta de um cliente (carregam quando pedidos; voltam a carregar quando o robô atualiza a pasta) */
  itens(pastaDoCliente: string): { carregados: boolean; itens: ItemDoDrive[] };
  /** pede ao robô (abrir, baixar, zip) e acompanha; devolve como parar de acompanhar */
  pedir(p: PedidoAoDrive, aoMudar: (a: AndamentoDoPedido) => void): () => void;
  /** o conteúdo do arquivo, que o robô traz pelo banco (até 4 MB), para a tela ler */
  lerArquivo(item: Pick<ItemDoDrive, 'i' | 'n'>): Promise<Uint8Array>;
  /** manda um arquivo para a pasta Claudio Secretario (o robô grava) e acompanha; devolve como parar de acompanhar */
  enviar(arquivo: ArquivoParaEnviar, destino: DestinoDoEnvio, aoMudar: (a: AndamentoDoEnvio) => void): () => void;
  /** o mesmo, direto do navegador para o Drive (até 10 GB, sem passar pelo banco); se não der, os menores vão pelo caminho de cima */
  enviarArquivo(arquivo: ArquivoDoNavegador, destino: DestinoDoEnvio, aoMudar: (a: AndamentoDoEnvio) => void): () => void;
  /** pede ao robô para reler agora uma pasta de cliente (ou '' = a pasta do ano inteira; o id da pasta de um ano anterior = o mapa daquele ano) e acompanha */
  atualizarMapa(pastaId: string, aoMudar: (a: AndamentoDoMapa) => void): () => void;
  /** os meus envios dos últimos 30 dias (mais novo primeiro) e onde cada um foi parar, ao vivo */
  meusEnvios(): { carregados: boolean; lista: EnvioFeito[] };
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

export interface PedidoDeResposta {
  mensagemId: string;
  corpo: string;
  /** responder a todos (Cc de quem estava no e-mail) */
  todos: boolean;
  para: string;
  assunto: string;
  clienteId: string | null;
}

export interface RepoGmailDoEntregas {
  readonly exemplos: boolean;
  /** a caixa escolhida (Nilma Contabilidade ou a de um setor): o estado, a leitura, o salvar e o responder são dela */
  caixa(): CaixaDoGmail;
  usarCaixa(c: CaixaDoGmail): void;
  /** o que o robô deixou para a caixa escolhida (robo/estado, ou robo/caixa-<setor>), ao vivo */
  estado(): EstadoDoRobo;
  clientes(): { carregados: boolean; lista: ClienteDoEntregas[] };
  /** o CNPJ/CPF de cada código do ERP, também dos clientes inativos (só os números; 21/10/2026) */
  documentos(): ReadonlyMap<number, string>;
  /** remetentes marcados como spam (config/roboIgnorados) */
  ignorados(): string[];
  /** "Verificar o Gmail agora" (lê os últimos dias) */
  verificar(dias: number): Promise<void>;
  /** para a leitura em andamento */
  cancelar(): Promise<void>;
  /** o robô salva os anexos do e-mail no Drive (Claudio Secretario/AAAA-MM/<cliente>) */
  salvarNoDrive(mensagemId: string, clienteId: string | null): Promise<void>;
  /** o e-mail passa a ser do cliente (clientes.email, ou em clientes.emails se ele já tem um) */
  ligarRemetente(clienteId: string, email: string): Promise<void>;
  /**
   * "Não é deste cliente" (06/10/2026): o remetente sai do cadastro do cliente (clientes.email/emails) e o robô põe o
   * e-mail de volta em "sem cliente" (e tira a conversa e as marcas dele do mês do cliente)
   */
  desligarRemetente(mensagemId: string, clienteId: string, email: string): Promise<void>;
  /** o remetente vira spam (só o admin grava, pela regra do banco) */
  ignorar(email: string): Promise<void>;
  /** o e-mail inteiro (o robô busca e devolve; até 90 s) */
  ler(mensagemId: string): Promise<EmailLido>;
  responder(p: PedidoDeResposta): Promise<void>;
  /** as respostas já pedidas para o e-mail, ao vivo */
  respostas(mensagemId: string, aoMudar: (r: RespostaPedida[]) => void): () => void;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}
