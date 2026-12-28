// A Sona com a Área do Cliente (28/12/2026, o dono: "Integrar sona com a área do cliente e afins"): a situação dos pedidos da Área,
// o aviso de que a equipe respondeu, o link para entrar e trocar a senha, e a empresa que o cliente escreveu na mensagem.
import { lerPassos, passoAtual, ROTULO_DA_SITUACAO_DO_CHAMADO, type SituacaoDoChamado } from '../areaCliente/chamados';
import { rodapeDasMensagens, semNumerosLongos, type EmpresaDoAtendimento } from './whatsappAtendimento';
import { semAcento } from './whatsappJeitoDaSona';
import { aberturaCom, umaDas } from './whatsappVariar';

// ---------- a situação dos pedidos ----------

const MAX_PEDIDOS = 5;
const CONCLUIDO_VALE_MS = 30 * 864e5;
const dia = (iso: unknown) => {
  const t = Date.parse(String(iso || ''));
  if (!Number.isFinite(t)) return '';
  const d = new Date(t - 3 * 3600000).toISOString();
  return d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
};

/**
 * As linhas dos pedidos da empresa para a IA: o assunto, a situação e o passo; nunca o que foi escrito neles. O link com várias
 * empresas não diz de qual delas é o pedido: dele a Sona só sabe que existe (quem escreve pode ser só de uma).
 */
export function linhasDosPedidos(chamados: readonly unknown[], codigo: string, agora: number): string[] {
  let doGrupo = false;
  const lista = chamados.flatMap(x => {
    const c = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const codigos = [...new Set((Array.isArray(c.codigos) ? c.codigos : []).map(Number))];
    const situacao = String(c.situacao) as SituacaoDoChamado;
    if (!codigos.includes(Number(codigo)) || !(situacao in ROTULO_DA_SITUACAO_DO_CHAMADO)) return [];
    const em = Date.parse(String(c.atualizadoEm || c.criadoEm || '')) || 0;
    if (situacao === 'concluido' && agora - em > CONCLUIDO_VALE_MS) return [];
    if (codigos.length > 1) { doGrupo = true; return []; }
    return [{ c, situacao, em }];
  }).sort((a, b) => Number(a.situacao === 'concluido') - Number(b.situacao === 'concluido') || b.em - a.em).slice(0, MAX_PEDIDOS);
  const aviso = doGrupo ? ['Há pedido na Área do Cliente feito num acesso de várias empresas, sem dizer de qual: a situação dele está na Área, em Solicitações. Não diga que não há pedido'] : [];
  if (!lista.length) return doGrupo ? aviso : ['Pedidos na Área do Cliente: nenhum em aberto.'];
  return lista.map(({ c, situacao }) => {
    const passo = passoAtual(String(c.tipo), lerPassos(String(c.tipo), c.passos));
    const titulo = semNumerosLongos(String(c.titulo || 'sem assunto')).replace(/\s+/g, ' ').trim().slice(0, 80);
    return 'Pedido na Área do Cliente "' + titulo + '"' + (dia(c.criadoEm) ? ', aberto em ' + dia(c.criadoEm) : '') + ': ' + ROTULO_DA_SITUACAO_DO_CHAMADO[situacao].toLowerCase()
      + (situacao === 'respondido' ? ' em ' + dia(c.atualizadoEm) + ' (a resposta está na Área do Cliente)' : situacao === 'concluido' ? ' em ' + dia(c.atualizadoEm) : passo ? ', passo ' + passo.n + ' de ' + passo.total + ' (' + passo.nome + ')' : '');
  }).concat(aviso);
}

/** O aviso de que a equipe respondeu ou concluiu o pedido: só o assunto e onde ver, nunca a resposta. */
export function mensagemDoPedidoDaArea(d: { cliente: string; titulo: string; tipo: 'resposta' | 'conclusao'; link: string; sal?: string }, atende: boolean): string {
  const sem = 'pedido|' + d.cliente + '|' + d.titulo + (d.sal || '');
  const t = '"' + (d.titulo.replace(/\s+/g, ' ').trim().slice(0, 120) || 'o seu pedido') + '"';
  const meio = umaDas(sem + '|meio-pedido', d.tipo === 'resposta' ? [
    'O seu pedido ' + t + ' foi respondido. A resposta está na Área do Cliente:', 'Respondemos o seu pedido ' + t + '. Dá para ver na Área do Cliente:',
    'Chegou a resposta do seu pedido ' + t + ', na Área do Cliente:', 'Já tem resposta no seu pedido ' + t + '. Ela está na Área do Cliente:',
  ] : [
    'O seu pedido ' + t + ' foi concluído. Os detalhes estão na Área do Cliente:', 'Concluímos o seu pedido ' + t + '. Dá para conferir na Área do Cliente:',
    'O pedido ' + t + ' está pronto. Veja na Área do Cliente:', 'Terminamos o seu pedido ' + t + '. Está na Área do Cliente:',
  ]);
  return aberturaCom(d.cliente, sem) + ' ' + meio + ' ' + d.link + '\n\n' + rodapeDasMensagens(atende, sem);
}

// ---------- o link e a senha ----------

/** A entrada de todo mundo: o e-mail e a senha. É a única que a Sona passa na conversa (o link com o código abre sem senha). */
export const ENTRADA_DA_AREA = 'https://nilmacontabilidade.com/cliente';

/** O link da empresa, para os avisos que vão ao número do cadastro. '' se o código não for um código de verdade. */
export const linkDaArea = (token: unknown, aba = ''): string =>
  /^[0-9a-f]{40}$/.test(String(token || '')) ? 'https://cliente.nilmacontabilidade.com/cliente/' + String(token) + (aba ? '/' + aba : '') : '';

const DA_AREA = /\b(area (d[oe]s? )?clientes?|portal (d[oe]s? )?clientes?)\b/;
/**
 * As únicas palavras de quem só quer o link ou a senha. Qualquer outra ("Simples Nacional", "rescisão", "ponto", "não chegou") quer dizer
 * que há mais na mensagem: a resposta pronta não serve, e o texto inteiro segue para a IA ou a equipe.
 */
const SO_DA_AREA = new Set(('oi ola bom boa dia tarde noite tudo bem td blz por favor pf pfv gentileza obrigado obrigada ajuda ajudar '
  + 'eu me a o as os um uma e de do da dos das no na em ao pra para pro que qual quais cade eh ta esta estou to aqui ai la minha meu voces vcs voce vc sou cliente clientes '
  + 'quero queria preciso gostaria pode podem poderia manda mande mandar passa passe passar envia enviar enviem informa sabe dizer como onde fica faco faz fazer '
  + 'entro entrar entra acesso acessar acessa acesse abro abrir logar logo link endereco site area portal app aplicativo login nilma contabilidade escritorio '
  + 'senha esqueci esqueceu perdi trocar mudar criar crio cadastrar redefinir resetar recuperar alterar nova novo primeira primeiro vez nao lembro sei tenho consigo consegui conseguindo').split(' '));

/** "Qual o link da área do cliente?" → 'link'; "esqueci a senha", "não consigo entrar no site" → 'senha'; o resto, null (segue como sempre). */
export function pedidoDaArea(texto: string): 'link' | 'senha' | null {
  // o texto pronto da tela de entrar termina com "A minha empresa é: ..."
  const t = texto.split('\n').map(l => semAcento(l).replace(/[^a-z0-9]+/g, ' ').trim().replace(/\b(a )?minha empresa e\b.*$/, '')).join(' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').some(p => !SO_DA_AREA.has(p))) return null;
  if (/\bsenha\b/.test(t)) return /\b(esqueci|esqueceu|perdi|trocar|mudar|criar|crio|cadastrar|redefinir|resetar|recuperar|alterar|nova|primeir[ao]|nao (lembro|sei|tenho)|qual|cade)\b/.test(t) ? 'senha' : null;
  if (/\bnao (consigo|consegui|estou conseguindo|to conseguindo) (entrar|acessar|logar|abrir)( n[oa]| o| a| em)? (area|portal|site|app|aplicativo)\b/.test(t)) return 'senha';
  return DA_AREA.test(t) && /\b(link|endereco|site|acesso|acessar|acessa|entrar|entro|entra|abrir|abro|onde|como)\b/.test(t) ? 'link' : null;
}

/** As mensagens prontas (o jeito da Sona: sem dois-pontos, aspas nem exclamação; o endereço numa linha só dele). */
export const respostaDaArea = (qual: 'link' | 'senha'): string[] => (qual === 'link'
  ? ['A Área do Cliente fica neste endereço\n\n' + ENTRADA_DA_AREA + '\n\nÉ só entrar com o seu e-mail e a sua senha', 'Se for a primeira vez, toque em *Primeiro acesso ou esqueceu a senha* para criar a sua']
  : ['Dá para criar uma senha nova por aqui\n\n' + ENTRADA_DA_AREA + '\n\nColoque o seu e-mail e toque em *Primeiro acesso ou esqueceu a senha*, o link chega no seu e-mail', 'Se não chegar, olhe o spam ou me avise que eu chamo a equipe']);

/** depois de responder, a mesma pergunta em seguida vai pelo caminho de sempre (a IA ou a equipe): a resposta pronta não serviu */
export const AREA_DE_NOVO_MS = 6 * 3600000;

// ---------- o Pix da guia ----------

/** A mensagem antes do código (que vai sozinho na seguinte, para copiar inteiro). `guia`: o nome do arquivo ("DAS Novembro 2026 - Padaria.pdf"). */
export const rotuloDoPix = (d: { guia: string; valor: number; vencimento: string }): string =>
  'Pix copia e cola de ' + (d.guia.replace(/\.pdf$/i, '').split(' - ')[0].trim() || 'pagamento da guia') + ', R$ ' + d.valor.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  + ', vence em ' + d.vencimento + '. O código está na próxima mensagem, é só copiar';

/** "R$1.102,94" → 1102.94; "20-12-2026" → "20/12/2026" (o leitor da guia dá os dois jeitos) */
export const valorEmNumero = (v: unknown): number => (typeof v === 'number' ? v : Number(String(v || '').replace(/[^\d,]/g, '').replace(',', '.')) || 0);
export const vencimentoComBarra = (v: unknown): string => String(v || '').trim().replace(/^(\d{2})[-.](\d{2})[-.](\d{4})$/, '$1/$2/$3');

// ---------- a empresa que veio escrita na mensagem ----------

const FIM_DO_NOME = /\s(ltda|me|mei|epp|eireli|s a|sa|ss|unipessoal|limitada)$/;
function nomeParaComparar(nome: string): string {
  let n = semAcento(nome).replace(/[^a-z0-9]+/g, ' ').trim();
  while (FIM_DO_NOME.test(n)) n = n.replace(FIM_DO_NOME, '');
  return n;
}

const LIGACAO = new Set(('a o as os e eh da do de das dos na no pra para pela com por favor pf empresa mesmo isso essa esse esta so somente aqui agora sobre sou quero ok sim oi ola bom boa dia tarde noite obrigado obrigada '
  + 'ltda me mei epp eireli s sa ss unipessoal limitada').split(' '));
const limpo = (texto: string) => ' ' + semAcento(texto).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';

/** A mensagem é só o nome da empresa ("a Mercado Sul", "é da Mercado Sul mesmo"): a resposta à pergunta "Qual delas?". Sobrou outra palavra, há um pedido junto. */
export const soONomeDaEmpresa = (texto: string, nome: string): boolean => {
  const n = nomeParaComparar(nome), t = limpo(texto);
  return !!n && t.includes(' ' + n + ' ') && t.split(' ' + n + ' ').join(' ').split(' ').filter(Boolean).every(p => LIGACAO.has(p));
};

// "não é a Mercado Sul", "não quero da Mercado Sul"
const NEGADA = /\b(nao|nem|sem ser|exceto|menos)( (e|eh|era|foi|seria|a|o|da|do|de|pra|para|na|no|empresa|quero|mais|com))* $/;
// a empresa como outra parte do negócio: "vendi para a Mercado Sul", "comprei da Mercado Sul", "o cliente Mercado Sul"
const DE_FORA = /\b(compr(ei|amos|ou|ar)|vend(i|emos|eu|er)|receb(i|emos|eu)|pagu?(ei|amos|ou|ar)|cobr(ei|amos|ou|ar)|devo|devemos|clientes?|fornecedor(a|es)?|contra)( (d?[ao]|de|para|pra|pro|com|n[ao]|empresa))* $/;
const NEGOCIO = /\b(vend\w*|compr\w*|notas?|nf ?s?e|emit\w*|receb\w*|clientes?|fornecedor\w*|contratos?|boletos?|cobr\w*|prest\w*|servicos?)\b/;
const PARA_ELA = /\b(para|pra|pro|com|na|no)( [ao])?( empresa)? $/;

/** As empresas do número citadas no texto, com o jeito da citação: `clara` = é dela que se fala, não uma parte do negócio. */
function citadas<T extends Pick<EmpresaDoAtendimento, 'nome'>>(texto: string, empresas: readonly T[]): { e: T; clara: boolean }[] {
  const t = limpo(texto);
  const achadas = empresas.map(e => ({ e, n: nomeParaComparar(e.nome) })).filter(x => x.n.length >= 4 && t.includes(' ' + x.n + ' '));
  // "Fito Alimentos" também contém "Fito": vale o nome mais completo
  return achadas.filter(x => !achadas.some(y => y.n !== x.n && (' ' + y.n + ' ').includes(' ' + x.n + ' '))).flatMap(({ e, n }) => {
    const antes: string[] = [];
    for (let i = t.indexOf(' ' + n + ' '); i >= 0; i = t.indexOf(' ' + n + ' ', i + 1)) if (!NEGADA.test(t.slice(0, i + 1)) && t.slice(i + n.length + 2) !== 'nao ') antes.push(t.slice(0, i + 1));
    return antes.length ? [{ e, clara: antes.some(a => !DE_FORA.test(a) && !(PARA_ELA.test(a) && NEGOCIO.test(a))) }] : [];
  });
}

/** As empresas do número que aparecem no texto (a legenda, o nome do arquivo), claras ou não; as negadas ficam de fora. */
export const empresasCitadas = <T extends Pick<EmpresaDoAtendimento, 'nome'>>(texto: string, empresas: readonly T[]): T[] => citadas(texto, empresas).map(x => x.e);

/**
 * A empresa escrita na mensagem ("..., da empresa Mercado Sul LTDA"), só entre as do número. Duas com o mesmo nome (matriz e
 * filial), duas citadas, a negada ("não é a Mercado Sul") ou a que é parte do negócio ("vendi para a Mercado Sul"): null, e a
 * conversa segue como estava (ou a Sona pergunta).
 */
export function empresaDita<T extends Pick<EmpresaDoAtendimento, 'nome'>>(texto: string, empresas: readonly T[]): T | null {
  const c = citadas(texto, empresas);
  return c.length === 1 && (c[0].clara || soONomeDaEmpresa(texto, c[0].e.nome)) ? c[0].e : null;
}
