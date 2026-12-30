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

/**
 * A confirmação do Enviar para a contabilidade (30/12/2026: "alem da sona mandar uma confirmacao no whatsapp da pessoa"). É a Sona
 * que fala: sem link, sem MENU, sem dois-pontos nem ponto no final.
 */
export function mensagemDoEnvioRecebido(d: { cliente: string; mes: string; total: number; sal?: string }): string {
  const sem = 'envio|' + d.cliente + '|' + d.mes + '|' + d.total + (d.sal || '');
  const n = d.cliente.trim() || 'cliente', arquivos = d.total === 1 ? '1 arquivo' : d.total.toLocaleString('pt-BR') + ' arquivos';
  const oi = umaDas(sem + '|oi', ['Oi, ' + n, 'Olá, ' + n, 'Oi, pessoal da ' + n, 'Olá, pessoal da ' + n]);
  const chegou = umaDas(sem + '|chegou', [
    'recebemos os seus documentos de ' + d.mes + ', ' + arquivos + ' no total, e já estão com a contabilidade',
    'os documentos de ' + d.mes + ' chegaram direitinho, ' + arquivos + ', e a contabilidade já pode olhar',
    'passando para confirmar que os documentos de ' + d.mes + ' chegaram, foram ' + arquivos,
    'já estamos com os seus documentos de ' + d.mes + ', ' + arquivos + ' ao todo, obrigada por enviar',
    'está tudo aqui, os documentos de ' + d.mes + ' chegaram com ' + arquivos,
  ]);
  const depois = umaDas(sem + '|depois', [
    'Se lembrar de mais algum, é só mandar pela Área do Cliente', 'Se faltou algum, pode enviar depois, sem problema',
    'Dá para acompanhar em Solicitações, na Área do Cliente', 'Se precisar mandar mais algum, a Área do Cliente continua aberta',
  ]);
  return oi + ', ' + chegou + ' 😊\n\n' + depois;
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

const palavras = (x: string) => semAcento(x).replace(/[^a-z0-9]+/g, ' ').trim();

/** "Qual o link da área do cliente?" → 'link'; "esqueci a senha", "não consigo entrar no site" → 'senha'; o resto, null (segue como sempre). `nomes`: os das empresas do número. */
export function pedidoDaArea(texto: string, nomes: readonly string[] = []): 'link' | 'senha' | null {
  const t = texto.split('\n').map(l => {
    // o texto pronto da tela de entrar termina com "A minha empresa é: ...": sai o nome, e o que ele escreveu depois conta
    const m = /^(.*?)(?:\ba )?\bminha empresa e\b:?(.*)$/.exec(semAcento(l));
    if (!m) return palavras(l);
    let resto = palavras(m[2]);
    const nome = nomes.map(nomeParaComparar).sort((a, b) => b.length - a.length).find(n => n && (' ' + resto + ' ').includes(' ' + n + ' '));
    if (nome) resto = (' ' + resto + ' ').replace(new RegExp(' ' + nome + '( (ltda|me|mei|epp|eireli|s a|sa|ss|unipessoal|limitada))* '), ' ').trim();
    else {
      const [primeiro, ...mais] = m[2].split(/[.,;!?]+/);
      resto = (palavras(primeiro).split(' ').length <= 3 ? '' : palavras(primeiro) + ' ') + palavras(mais.join(' '));
    }
    return palavras(m[1]) + ' ' + resto;
  }).join(' ').replace(/\s+/g, ' ').trim();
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
// "uma venda para a", "emitir a nota para a": pode ser a dele ou a de quem comprou
const NEGOCIO = /\b(vend\w*|compr\w*|notas?|nf ?s?e|emit\w*|cobr(ar|ei|amos|anca)|prest\w*)\b.*\b(para|pra|pro|com|na|no)( [ao])?( empresa)? $/;

/** `clara`: é dela que se fala; `negada`: "não é a Mercado Sul"; `fora`: é outra parte do negócio; nada disso: não dá para saber. */
export interface EmpresaNoTexto<T> { e: T; clara: boolean; negada: boolean; fora: boolean }

/** As empresas do número que aparecem no texto. A negação e o jeito de citar valem só no trecho, até a vírgula ou o ponto: "Não, é a Mercado Sul". */
export function empresasNoTexto<T extends Pick<EmpresaDoAtendimento, 'nome'>>(texto: string, empresas: readonly T[]): EmpresaNoTexto<T>[] {
  const p: string[] = [], comeca: boolean[] = [];
  for (const trecho of semAcento(texto).split(/[,.;:!?|()\n]+/)) trecho.split(/[^a-z0-9]+/).filter(Boolean).forEach((x, k) => { p.push(x); comeca.push(k === 0); });
  const nomes = empresas.map(e => ({ e, n: nomeParaComparar(e.nome) })).filter(x => x.n.length >= 4);
  const achadas = nomes.flatMap(({ e, n }) => {
    const q = n.split(' '), onde = p.map((_, i) => i).filter(i => q.every((x, k) => p[i + k] === x));
    return onde.length ? [{ e, n, tam: q.length, onde }] : [];
  });
  // "Fito Alimentos" também contém "Fito": vale o nome mais completo
  return achadas.filter(x => !achadas.some(y => y.n !== x.n && (' ' + y.n + ' ').includes(' ' + x.n + ' '))).map(({ e, tam, onde }) => {
    const vezes = onde.map(i => {
      let de = i, ate = i + tam;
      while (de > 0 && !comeca[de]) de--;
      while (ate < p.length && !comeca[ate]) ate++;
      const antes = ' ' + p.slice(de, i).map(x => x + ' ').join('');
      const depois = p.slice(i + tam, ate).join(' ').replace(/^((ltda|me|mei|epp|eireli|s a|sa|ss)( |$))+/, '');
      // "Padaria Boa não, da Mercado Sul"; sem a vírgula, o "não" fica entre as duas e nega as duas: a Sona pergunta
      const naoDepois = depois === 'nao' || (/^nao( (e|eh|a|o|da|do|de|pra|para|sim))* /.test(depois + ' ') && nomes.some(y => y.e !== e && depois.replace(/^nao( (e|eh|a|o|da|do|de|pra|para|sim))* /, '').startsWith(y.n)));
      const negada = NEGADA.test(antes) || naoDepois, fora = DE_FORA.test(antes);
      return { negada, fora, clara: !negada && !fora && !NEGOCIO.test(antes) };
    });
    const valem = vezes.filter(v => !v.negada);
    return { e, negada: !valem.length, fora: valem.length > 0 && valem.every(v => v.fora), clara: valem.some(v => v.clara) };
  });
}

/**
 * A empresa escrita na mensagem ("..., da empresa Mercado Sul LTDA"), só entre as do número. Duas com o mesmo nome (matriz e
 * filial), duas citadas, a negada ou a que é parte do negócio: null, e a conversa segue como estava (ou a Sona pergunta).
 */
export function empresaDita<T extends Pick<EmpresaDoAtendimento, 'nome'>>(texto: string, empresas: readonly T[]): T | null {
  const c = empresasNoTexto(texto, empresas).filter(x => !x.negada);
  return c.length === 1 && (c[0].clara || soONomeDaEmpresa(texto, c[0].e.nome)) ? c[0].e : null;
}

/** O texto põe em dúvida a empresa da conversa (negou-a, ou citou só outra sem deixar claro)? Então é melhor perguntar. */
export function duvidaDaEmpresa<T extends Pick<EmpresaDoAtendimento, 'nome' | 'codigo'>>(texto: string, empresas: readonly T[], atual: string): boolean {
  if (empresaDita(texto, empresas)) return false;
  const c = empresasNoTexto(texto, empresas), dela = c.find(x => x.e.codigo === atual);
  return dela ? dela.negada : c.some(x => !x.negada && !x.fora);
}

/** O pedido escrito antes da pergunta "Qual delas?" ainda vale por meio dia; depois, é assunto velho. */
export const PENDENTE_VALE_MS = 12 * 3600000;
