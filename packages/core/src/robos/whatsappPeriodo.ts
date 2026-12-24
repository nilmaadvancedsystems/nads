// O período que o cliente escreve do jeito dele ("jan a nov", "01/2026 a 11/2026", "ano passado", "últimos 3 meses", "último
// semestre"), lido e dito de volta em MM/AAAA para ele confirmar (23/12/2026, o Vitor: "o robô vai ler e reformular, pedindo a
// confirmação do cliente"; "tenta confirmar mandando MM/YYYY no período").
// Sem IA: o que não dá para ler com certeza é null, e a Sona pergunta de novo. Só a lógica.

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const COMECOS = MESES.map(m => m.slice(0, 3));
const MES = '(jan(?:eiro|ero)?|fev(?:ereiro)?|mar(?:co)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)';
const NUMEROS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, dezoito: 18, primeiro: 1, segundo: 2, terceiro: 3, quarto: 4, quinto: 5, sexto: 6 };
const DEZENAS: Record<string, number> = { dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30 };
const TAMANHO: Record<string, number> = { bimestre: 2, trimestre: 3, quadrimestre: 4, semestre: 6 };
const BLOCO = '(bimestre|trimestre|quadrimestre|semestre)s?';
const ORDEM = '([1-6]|primeiro|segundo|terceiro|quarto|quinto|sexto)o?';
const DO_ANO = '(?:(?: de | do | em | ?/ ?| )(20\\d{2})\\b)?';
const numero = (s: string): number => NUMEROS[s] ?? Number(s);
const dois = (n: number): string => String(n).padStart(2, '0');
const anoDe = (s: string): number => (s.length === 2 ? 2000 + Number(s) : Number(s));

/** um pedaço do período: um dia, um mês (sem o ano, por enquanto) ou vários meses seguidos; `m` conta os meses desde o ano zero */
type Parte = { i: number; f: number } & ({ tipo: 'dia'; d: number; mes: number; ano?: number } | { tipo: 'mes'; mes: number; ano?: number } | { tipo: 'meses'; de: number; ate: number; anos?: boolean });

const VARIOS_BLOCOS = new RegExp('\\b' + ORDEM + '(?: ' + BLOCO + ')? (e|a|ao|ate)(?: o)? ' + ORDEM + ' ' + BLOCO + '\\b' + DO_ANO, 'g');
const ULTIMO_BLOCO = new RegExp('\\bultim[oa]s?(?: (\\d|[a-z]+))? ' + BLOCO + '\\b' + DO_ANO, 'g');
const ESTE_BLOCO = new RegExp('\\b(?:[nd]?est[ea]|[nd]?ess[ea]) ' + BLOCO + '\\b|\\b' + BLOCO + ' (?:atual|corrente)\\b', 'g');
const BLOCO_PASSADO = new RegExp('\\b' + BLOCO + ' (passado|anterior|retrasado)\\b', 'g');
const TUDO = new RegExp([
  '\\b(\\d{1,2})[/.-](\\d{1,2})[/.-](20\\d{2}|\\d{2})\\b',            // 1-3 dia/mês/ano
  '\\b(\\d{1,2})[/.-](20\\d{2})\\b',                                   // 4-5 mês/ano
  '\\b(\\d{1,2})/(\\d{2})\\b',                                         // 6-7 mês/aa ou dia/mês
  '\\b(\\d{1,2})o? (?:de )?' + MES + '\\b(?:(?: de | do | ?[/-] ?| )(20\\d{2}))?',  // 8-10 dia de mês
  '\\b' + MES + '\\b(?:(?: de | do | em | ?[/.-] ?| ?)(20\\d{2}|[12]\\d(?!\\d))\\b)?', // 11-12 mês (de ano)
  '\\b' + ORDEM + ' ' + BLOCO + '\\b' + DO_ANO,                       // 13-15
  '\\b(20\\d{2})\\b',                                                  // 16 ano
].join('|'), 'g');

// ---------- o jeito que se erra ao digitar (as 50 personas, 23/12/2026: "de janero a junio" virou só 01/2026) ----------
/** quantas letras trocadas, a mais, a menos ou fora de ordem separam as duas palavras */
function distancia(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
  }
  return d[a.length]![b.length]!;
}
// os meses curtos parecem com outras palavras (maio e mais, abril e abriu, junho e junto): só os erros conhecidos
const ERRADOS: Record<string, string> = {
  marso: 'marco', marsso: 'marco', marcu: 'marco', abrl: 'abril', abirl: 'abril', abrill: 'abril', avril: 'abril', mayo: 'maio', maiu: 'maio',
  junio: 'junho', juno: 'junho', junhu: 'junho', juho: 'junho', jnho: 'junho', juhno: 'junho', jumho: 'junho', juio: 'julho', julhu: 'julho', juhlo: 'julho', jlho: 'julho', jullho: 'julho',
  retrazado: 'retrasado', intero: 'inteiro', ultmo: 'ultimo', utimo: 'ultimo', ulitmo: 'ultimo', ultmos: 'ultimos', utimos: 'ultimos',
};
// palavras de verdade que ficam a uma ou duas letras de um mês
const NAO_E_MES = new Set(['aposto', 'ferreiro', 'outro', 'outra', 'outros', 'outras']);
/** o mês comprido escrito errado ("agosot", "otubro", "desenbro"): mesma primeira letra e até duas letras de diferença (uma, em agosto) */
const mesParecido = (w: string): string | undefined => (w.length < 5 || NAO_E_MES.has(w) ? undefined
  : MESES.find(m => m.length >= 6 && m[0] === w[0] && m !== w && Math.abs(m.length - w.length) <= 2 && distancia(w, m) <= (m.length >= 7 ? 2 : 1)));
const semErroDeDigitar = (t: string): string => t
  .replace(/\bsem(?:es|en|e|s)?tr?es?\b/g, 'semestre').replace(/\btri?m(?:es|en|e|s)?tr?es?\b/g, 'trimestre').replace(/\btrim?\b/g, 'trimestre')
  // "2º sem 25", "sem passado": o "sem" só é semestre com a ordem antes ou o "passado" depois
  .replace(/\b((?:[12]o|primeiro|segundo|ultimo) )sem\b/g, '$1semestre').replace(/\b([12]) sem(?= (?:de |do |\/ ?)?(?:20\d\d|[12]\d)\b|$)/g, '$1 semestre').replace(/\bsem (?=passado|anterior|retrasado)/g, 'semestre ')
  .replace(/\bpas+ad([oa]s?)\b/g, 'passad$1').replace(/\bpri?m[ei]+r([oa]s?)\b/g, 'primeir$1').replace(/\bse?g[ui]?n?d([oa])\b/g, 'segund$1').replace(/\bterc[ei]+r([oa])\b/g, 'terceir$1')
  // "julio" é julho, a não ser que seja o Júlio
  .replace(/(\b(?:o|com|sr|seu|senhor|dr|doutor) )?\bjulio\b/g, (tudo, quem?: string) => (quem ? tudo : 'julho'))
  .replace(/[a-z]+/g, w => ERRADOS[w] ?? mesParecido(w) ?? w)
  // "3T25", "1T/2026", "T1 2026", "2S25": o trimestre e o semestre de quem escreve como no balanço
  .replace(/\bt([1-4])\b/g, '$1 trimestre').replace(/\bs([12])\b/g, '$1 semestre')
  .replace(/\b([1-4])o?t ?[/-]? ?(20\d\d|[12]\d)\b/g, '$1 trimestre de $2').replace(/\b([1-4])o?t\b/g, '$1 trimestre').replace(/\b([12])o?s ?[/-]? ?(20\d\d|[12]\d)\b/g, '$1 semestre de $2')
  // "1º tri de 26": o ano com dois números depois do trimestre
  .replace(/\b((?:bi|tri|quadri|se)mestres?)(?: de | do | em | ?\/ ?| )([12]\d)\b(?![/\d])/g, '$1 de 20$2')
  .replace(/\b(?:findo|encerrado|fechado|levantado) em 31[/.-]12[/.-](20\d\d)\b/g, 'de $1').replace(/\bexercicios?\b/g, 'ano').replace(/\b(\d|[a-z]+) ultimos anos\b/g, 'ultimos $1 anos');

// ---------- a correção na mesma mensagem ("de janeiro a março, não, até junho"): vale o que vem depois ----------
const CORRIGE = /(?:(?:[,;.] ?| )(?:nao|alias|digo|ou melhor|quer dizer|minto|na verdade|corrigindo|perdao|errei|ops)\b|[,;.] ?(?:melhor|pera|perai|espera|desculpa|opa)\b)[, ]*(?:(?:e|eh|seria|melhor|quero|queria|vai|so|nao|na verdade)\b[, ]*)*/g;
const CONTA_DE_HOJE = /\b(passad|anterior|retrasad|ultim|est[ea]\b|ess[ea]\b|atual|hoje|ontem|agora)/;
function corrigido(t: string, agora: number, anotado?: string): string | null | undefined {
  const m = [...t.matchAll(CORRIGE)].filter(x => x.index! > 0).pop();
  if (!m) return undefined;
  const antes = t.slice(0, m.index!).trim(), depois = t.slice(m.index! + m[0].length).trim();
  if (!depois || ler(antes, agora) === null) return undefined;
  // "janeiro a março e não abril": o que ele não quer fica de fora
  if (/\be$/.test(antes) && /^[,;. ]*nao\b/.test(m[0])) return ler(antes.replace(/ ?\be$/, ''), agora);
  // sem o ano, é o que ele já tinha dito
  const anos = [...new Set(antes.match(/\b20\d\d\b/g) || [])];
  const doAno = (x: string) => (anos.length === 1 && !/\b20\d\d\b|\/\d\d\b/.test(x) && !CONTA_DE_HOJE.test(x) ? ler(x + ' de ' + anos[0], agora) : null) ?? ler(x, agora);
  // "não, até junho": só o fim muda, o começo é o que ele disse antes
  const fim = /^(?:ate|a|ao) (?:(?:o|a) )?(?:(?:fim|final|mes) de )?(.+)$/.exec(depois), comeco = fim ? ler(antes, agora, true) : null;
  if (fim && comeco) return doAno(comeco + ' ate ' + fim[1]) ?? undefined;
  // o período inteiro de novo
  return (anos.length === 1 ? doAno(depois) : ler(depois, agora, false, anotado)) ?? undefined;
}

/**
 * "de 01/2026 a 11/2026", "de 11/2026", "de 01/03/2026 a 15/04/2026"; null = não deu para ler.
 * `anotado` = o período que ela já tinha ("de 01/2024 a 12/2025"): o "até 11/2026" de quem corrige muda só o fim dele.
 */
export function lerPeriodo(texto: string, agora: number, anotado?: string): string | null {
  const t = semErroDeDigitar(String(texto || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[–—]/g, '-').replace(/[°ª]/g, 'o').replace(/\s+/g, ' ').trim());
  const c = corrigido(t, agora, anotado);
  return c !== undefined ? c : ler(t, agora, false, anotado);
}

// o que vem depois do "a" ou do "até" e não é mês: "até hoje", "a pedido", "até amanhã"
const NAO_E_PONTA = /^(hoje|agora|ontem|momento|atual|data|presente|dia|pedido|gente|partir|vista|prazo|noite|tarde|amanha|semana|segunda|terca|quarta|quinta|sexta|sabado|domingo|mais|menos|la|ca|frente|diante|fim|final|tempo|respeito|que|quem|senhora?|voces?|mim|contabilidade|empresa|ser|ver|vontade)$/;
// desde a abertura da empresa: não dá para saber quando foi
const ABERTURA = /\bdesde (?:que |quando )?(?:(?:a|o|eu|nos|ela|ele|minha|nossa) )?(?:(?:empresa|firma|loja|gente) )?(?:abriu|abri|abrimos|comecou|comecei|comecamos|iniciou|iniciamos|fundou|fundamos|existe|nasceu|sempre)\b|\b(?:desde|d[ae]) (?:a |o )?(?:abertura|fundacao|constituicao|inauguracao)\b|\bdesde o (?:inicio|comeco)\b(?! d[eo] )/;
const SO_ATE_HOJE = /^(?:(?:nao|sim|e|eh|seria|pode ser|entao|ah|hm+|de|do|o|a|periodo|tudo|ano)[ ,]*)*ate (?:o dia de |a data de |o )?(?:hoje|ontem|agora|momento|presente)[ .!]*$/;

/** `soOComeco` = devolve o texto até o primeiro pedaço lido ("de janeiro"), para a correção do fim */
function ler(texto: string, agora: number, soOComeco = false, anotado = ''): string | null {
  const hoje = new Date(agora - 3 * 3600000);   // o dia de Brasília
  const ano = hoje.getUTCFullYear(), mesAtual = ano * 12 + hoje.getUTCMonth();
  const vai = (de: number, ate: number) => mmaaaa(de) + ' a ' + mmaaaa(ate);
  let t = texto;
  // o ano falado (o áudio transcrito): "dois mil e vinte e cinco"
  t = t.replace(/\bdois mil(?: e)? (dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta)(?: e (um|dois|tres|quatro|cinco|seis|sete|oito|nove)\b)?/g,
    (_, d: string, u?: string) => String(2000 + DEZENAS[d]! + (u ? NUMEROS[u]! : 0)));
  // o que se conta a partir de hoje vira mês e ano
  t = t.replace(/\bultimos (\d|[a-z]+) anos\b/g, (tudo, n: string) => { const k = numero(n); return k > 1 && k < 10 ? (ano - k) + ' a ' + (ano - 1) : tudo; })
    .replace(/\b(ano retrasado)\b/g, String(ano - 2)).replace(/\b(ano (passado|anterior)|ultimo ano)\b/g, String(ano - 1))
    .replace(/\b(([nd]?est[ea]|[nd]?ess[ea]|[nd]?o) ano( atual| corrente| todo| inteiro)?|ano (atual|corrente))\b(?! (de )?20\d\d)/g, s => (/^[nd]?o ano( todo| inteiro)?$/.test(s) ? s : (/^d/.test(s) ? 'de ' : '') + ano))
    .replace(/\bano (?:de )?(2\d)\b(?!\/)/g, 'ano 20$1').replace(/\b(?:[nd]?o )?ano (?:de )?(?=20\d\d)/g, '')
    .replace(/\b(?:inicio|comeco) (?:ao|ate o|a) (?:fim|final) d[eo] (20\d\d)/g, '$1').replace(/\b(?:inicio|comeco) (?:ao|ate o|a) (?:fim|final) do ano\b/g, String(ano))
    .replace(/\b(?:inicio|comeco) (?:d[eo] )?(20\d\d)/g, 'janeiro de $1').replace(/\b(?:inicio|comeco) do ano\b/g, 'janeiro de ' + ano)
    .replace(/\b(?:fim|final) (?:d[eo] )?(20\d\d)/g, 'dezembro de $1').replace(/\b(?:fim|final) do ano\b/g, 'dezembro de ' + ano)
    .replace(/\bmes retrasado\b/g, mmaaaa(mesAtual - 2)).replace(/\bultimo mes d[eo] (20\d\d)/g, '12/$1')
    .replace(/\b(mes (passado|anterior)|ultimo mes)\b/g, mmaaaa(mesAtual - 1)).replace(/\b([nd]?est[ea] mes|[nd]?ess[ea] mes|mes (atual|corrente))\b/g, mmaaaa(mesAtual));
  // "últimos 6 meses", "6 meses", "um ano", "últimos 90 dias": os meses já fechados; com o ano ("de 2025"), os últimos dele
  t = t.replace(/^(?:(?:d[eo]s?|os|uns|nos) )*(?:1|um) ano$/, 'ultimos 12 meses').replace(/^(?:(?:d[eo]s?|os|uns|nos) )*(\d{1,2}|[a-z]+) mes(?:es)?$/, (tudo, n: string) => (numero(n) > 0 ? 'ultimos ' + n + ' meses' : tudo))
    .replace(/\b(\d{1,2}|[a-z]+) ultimos meses\b/g, (tudo, n: string) => (numero(n) > 0 ? 'ultimos ' + n + ' meses' : tudo))
    .replace(/\bultimos (30|60|90|120|180) dias\b/g, (_, n: string) => 'ultimos ' + Number(n) / 30 + ' meses')
    .replace(/\bultim[oa]s? (\d{1,2}|[a-z]+) mes(?:es)?\b(?: d[eo] (20\d\d))?/g, (tudo, n: string, y?: string) => { const k = numero(n), fim = y ? +y * 12 + 11 : mesAtual - 1; return k > 0 && k <= (y ? 12 : 60) ? vai(fim - k + 1, fim) : tudo; })
    .replace(/\bprimeiros (\d{1,2}|[a-z]+) meses\b(?: d[eo] (?:ano\b|(20\d\d)))?/g, (tudo, n: string, y?: string) => { const k = numero(n), a = (y ? +y : ano) * 12; return k > 0 && k <= 12 ? vai(a, a + k - 1) : tudo; });
  // semestre, trimestre, bimestre: "último" é o que está terminando neste mês ou, se ainda falta, o último que fechou
  t = t.replace(/\b(primeir|segund|ultim)a metade\b/g, '$1o semestre')
    .replace(/\b(\d|[a-z]+) ultimos (?=(?:bi|tri|quadri|se)mestres?\b)/g, (tudo, n: string) => (numero(n) > 0 ? 'ultimos ' + n + ' ' : tudo))
    .replace(BLOCO_PASSADO, (_, b: string, qual: string) => { const n = TAMANHO[b]!, ini = Math.floor(mesAtual / n) * n - n * (qual === 'retrasado' ? 2 : 1); return vai(ini, ini + n - 1); })
    .replace(ESTE_BLOCO, (_, a?: string, b?: string) => vai(Math.floor(mesAtual / TAMANHO[(a || b)!]!) * TAMANHO[(a || b)!]!, mesAtual))
    .replace(ULTIMO_BLOCO, (tudo, q: string | undefined, b: string, y?: string) => {
      const n = TAMANHO[b]!, k = q ? numero(q) : 1, ini = Math.floor(mesAtual / n) * n;
      if (!(k > 0 && k * n <= 60)) return tudo;
      const fim = y ? +y * 12 + 11 : mesAtual === ini + n - 1 ? mesAtual : ini - 1;
      return vai(fim - k * n + 1, fim);
    })
    .replace(VARIOS_BLOCOS, (_, a: string, u: string | undefined, liga: string, b: string, v: string, y?: string) => { const de = y ? ' de ' + y : ''; return a + ' ' + (u || v) + de + ' ' + liga + ' ' + b + ' ' + v + de; });
  // "mês 1 a 6", "mês 10", "1 a 11": o número é o mês
  const nomeDoMes = (n: string) => COMECOS[+n - 1]!;
  t = t.replace(/^(?:d[eo] )?(\d{1,2}) ?(?:a|ate|ao|-) ?(\d{1,2})$/, 'mes $1 a $2')
    .replace(/\bmes(?:es)? (?:de )?(\d{1,2})(?: ?(a|ate|ao|-|e) ?(?:o )?(?:mes )?(\d{1,2}))?(?![\d/]|[.-]\d)/g, (tudo, a: string, liga?: string, b?: string) => (mesOk(+a) && (!b || mesOk(+b)) ? nomeDoMes(a) + (b ? ' ' + liga + ' ' + nomeDoMes(b) : '') : tudo));
  const ateHoje = /\b(ate (o dia de |a data de )?(hoje|ontem|agora|o momento|o atual|o presente|a presente data)|a (hoje|ontem|agora)|(pra|para) ca|em diante)\b/.test(t) || /\b(desde|a partir)\b/.test(t);
  // "até ontem": no dia 1º, ontem ainda era o mês passado
  const ontem = new Date(agora - 27 * 3600000), fimDeHoje = /\b(ate|a) (o dia de )?ontem\b/.test(t) ? ontem.getUTCFullYear() * 12 + ontem.getUTCMonth() : mesAtual;
  // "01 a 11/2026", "1 a 11 de 2026": os dois são meses
  t = t.replace(/\b(\d{1,2}) ?(?:a|ate|ao|-) ?(\d{1,2})(?: ?\/ ?| de )(20\d{2})\b/g, (tudo, a: string, b: string, y: string) => (mesOk(+a) && mesOk(+b) ? dois(+a) + '/' + y + ' a ' + dois(+b) + '/' + y : tudo));

  // "11 2026", "11 de 2026"
  t = t.replace(/(^|\b(?:a|ate|ao|de|e) )(0?[1-9]|1[0-2]) (?:de )?(20\d\d)\b/g, '$1$2/$3');

  const partes: Parte[] = [];
  for (const x of t.matchAll(TUDO)) {
    const p = { i: x.index!, f: x.index! + x[0].length };
    const nome = (s: string) => COMECOS.indexOf(s.slice(0, 3)) + 1;
    if (x[1]) partes.push({ ...p, tipo: 'dia', d: +x[1], mes: +x[2]!, ano: anoDe(x[3]!) });
    else if (x[4]) partes.push({ ...p, tipo: 'mes', mes: +x[4], ano: +x[5]! });
    else if (x[6]) partes.push(+x[7]! > 12 ? { ...p, tipo: 'mes', mes: +x[6], ano: anoDe(x[7]!) } : { ...p, tipo: 'dia', d: +x[6], mes: +x[7]! });
    else if (x[8]) partes.push({ ...p, tipo: 'dia', d: +x[8], mes: nome(x[9]!), ano: x[10] ? +x[10] : undefined });
    else if (x[11]) partes.push({ ...p, tipo: 'mes', mes: nome(x[11]), ano: x[12] ? anoDe(x[12]) : undefined });
    else if (x[13]) {
      const n = numero(x[13]), tam = TAMANHO[x[14]!]!, y = x[15] ? +x[15] : ano * 12 + (n - 1) * tam <= mesAtual ? ano : ano - 1;
      if (n * tam > 12) return null;
      partes.push({ ...p, tipo: 'meses', de: y * 12 + (n - 1) * tam, ate: y * 12 + n * tam - 1 });
    } else partes.push({ ...p, tipo: 'meses', de: +x[16]! * 12, ate: +x[16]! * 12 + 11, anos: true });
  }
  if (soOComeco) return partes.length ? t.slice(0, partes[0]!.f) : null;
  // "até hoje", "até ontem", sem mais nada: do começo do ano até agora, como o "até novembro"
  // quem corrige só o fim ("não, até junho") fica com o começo que já estava anotado
  const jaTinha = /^de (\d\d)\/(\d{4})(?!\/)(?:.*\b(\d\d)\/(\d{4}))?$/.exec(anotado);
  const comeco = jaTinha ? +jaTinha[2]! * 12 + +jaTinha[1]! - 1 : undefined, anoDoFim = jaTinha ? +(jaTinha[4] || jaTinha[2])! : undefined;
  const doComeco = (ate: number) => (comeco !== undefined && comeco <= ate ? comeco : Math.floor(ate / 12) * 12);
  if (!partes.length && SO_ATE_HOJE.test(t)) return emMeses([{ de: doComeco(fimDeHoje), ate: fimDeHoje }]);
  // "desde que abriu": só vale com a data junto ("desde que abriu, em março de 2024")
  const abriu = ABERTURA.exec(t);
  if (abriu && !partes.some(p => p.i >= abriu.index && /^(?: (?:d?[aeo] )?(?:minha |nossa )?(?:empresa|firma|loja|cnpj|negocio))?[ ,]*(?:(?:la )?(?:em|no|na|por volta de) )?(?:o )?(?:mes de |ano de |dia )?$/.test(t.slice(abriu.index + abriu[0].length, p.i)))) return null;
  // "de janeiro a junio", "fev a abriu", "de abriu a junho": com uma ponta só, ela pergunta de novo
  for (const p of partes) {
    const temParteEm = (i: number) => partes.some(q => q.i <= i && i < q.f);
    const depois = /^ (?:a|ao|ate)(?: o| a)?(?: mes de| fim de| final de)? ([a-z]+)(?: d[eo] 20\d\d| ?\/ ?\d{2,4})?[ .,;!?]*$/.exec(t.slice(p.f));
    if (depois && /(?:^|\b(?:de|do|desde|entre) )(?:o )?(?:mes de )?$/.test(t.slice(0, p.i)) && !NAO_E_PONTA.test(depois[1]!) && !temParteEm(p.f + depois[0].indexOf(depois[1]!))) return null;
    const antes = /\b(?:de|desde) (?:o )?(?:mes de )?([a-z]+) (?:a|ao) (?:o )?(?:mes de )?$/.exec(t.slice(0, p.i));
    if (antes && !NAO_E_PONTA.test(antes[1]!) && !temParteEm(antes.index + antes[0].indexOf(antes[1]!))) return null;
  }
  // "o ano todo": o deste ano; em janeiro, o que acabou de fechar
  if (!partes.length && /\b(ano (todo|inteiro|completo)|todo o ano|anual)\b/.test(t)) { const y = mesAtual % 12 ? ano : ano - 1; return emMeses([{ de: y * 12, ate: y * 12 + 11 }]); }
  if (!partes.length || partes.some(p => (p.tipo !== 'meses' && !mesOk(p.mes)))) return null;

  // o ano dito à parte ("janeiro a novembro, ano 2026") é o dos meses que estão sem ele
  const semAno = (p: Parte) => p.tipo !== 'meses' && p.ano === undefined;
  if (partes.some(semAno)) {
    const k = partes.findIndex(p => p.tipo === 'meses' && p.anos);
    if (k >= 0) { const y = Math.floor((partes[k] as { de: number }).de / 12); partes.splice(k, 1); const u = partes.filter(semAno).pop()!; if (u.tipo !== 'meses') u.ano = y; }
  }
  const soOFim = partes.length === 1 && partes[0]!.tipo === 'mes' && /\bate (o |o (fim|final) de |o mes de )?$/.test(t.slice(0, partes[0]!.i));
  // "não, até junho", com 01/2025 a 03/2025 anotado: o junho é o de 2025 (se ainda não chegou, vale a regra de sempre)
  if (soOFim && semAno(partes[0]!) && comeco !== undefined && partes[0]!.tipo === 'mes') {
    const y = anoDoFim! * 12 + partes[0]!.mes - 1 < comeco ? anoDoFim! + 1 : anoDoFim!;
    if (y * 12 + partes[0]!.mes - 1 <= mesAtual) partes[0]!.ano = y;
  }
  // quem ficou sem ano segue o vizinho; ninguém disse o ano: o mais recente que já chegou
  for (let k = partes.length - 1; k >= 0; k--) {
    const p = partes[k]!;
    if (p.tipo === 'meses' || p.ano !== undefined) continue;
    const dep = partes[k + 1], ant = partes.slice(0, k).reverse().find(q => q.tipo !== 'meses' && q.ano !== undefined);
    if (dep && dep.tipo !== 'meses') p.ano = p.mes <= dep.mes ? dep.ano : dep.ano! - 1;
    else if (ant && ant.tipo !== 'meses') p.ano = p.mes >= ant.mes ? ant.ano : ant.ano! + 1;
    else p.ano = ano * 12 + p.mes - 1 <= mesAtual ? ano : ano - 1;
  }

  const ligados = (k: number) => /^[ ,]*(-|a\b|ao\b|ate\b)|^ ?\/ ?$/.test(t.slice(partes[k]!.f, partes[k + 1]!.i)) || (partes.length === 2 && /\bentre\b/.test(t.slice(0, partes[0]!.i)));
  const dias = partes.filter((p): p is Extract<Parte, { tipo: 'dia' }> => p.tipo === 'dia');
  if (dias.length) {
    // com dia, só o começo e o fim (ou um dia só)
    if (dias.length !== partes.length || dias.length > 2 || dias.some(d => !diaOk(d))) return null;
    const diz = (d: { d: number; mes: number; ano?: number }) => dois(d.d) + '/' + dois(d.mes) + '/' + d.ano;
    const vale = (d: { d: number; mes: number; ano?: number }) => d.ano! * 10000 + d.mes * 100 + d.d;
    const [a, b] = dias as [typeof dias[0], typeof dias[0] | undefined];
    if (!b) {
      if (/\bate\b[^\d]*$/.test(t.slice(0, a.i))) return 'até ' + diz(a);
      return ateHoje ? 'de ' + diz(a) + ' até hoje' : 'de ' + diz(a);
    }
    if (vale(b) < vale(a)) return null;
    // do primeiro ao último dia: são meses inteiros
    if (a.d === 1 && b.d === ultimoDia(b.mes, b.ano!)) return emMeses([{ de: a.ano! * 12 + a.mes - 1, ate: b.ano! * 12 + b.mes - 1 }]);
    return ligados(0) ? 'de ' + diz(a) + ' a ' + diz(b) : null;
  }
  const faixa = (p: Parte): Faixa => (p.tipo === 'meses' ? { de: p.de, ate: p.ate } : { de: (p as { ano: number }).ano * 12 + (p as { mes: number }).mes - 1, ate: (p as { ano: number }).ano * 12 + (p as { mes: number }).mes - 1 });
  const faixas: Faixa[] = [faixa(partes[0]!)];
  for (let k = 1; k < partes.length; k++) {
    const n = faixa(partes[k]!), u = faixas[faixas.length - 1]!;
    if (ligados(k - 1)) { if (n.ate < u.de) return null; u.ate = n.ate; } else faixas.push(n);
  }
  // "até novembro": do começo do ano até lá
  if (soOFim && !ateHoje) faixas[0]!.de = doComeco(faixas[0]!.ate);
  if (partes.length === 1 && ateHoje) { if (faixas[0]!.de > fimDeHoje) return null; faixas[0]!.ate = fimDeHoje; }
  return emMeses(faixas);
}

interface Faixa { de: number; ate: number }
/** 01/2026 */
const mmaaaa = (m: number): string => dois((m % 12) + 1) + '/' + Math.floor(m / 12);
const mesOk = (m: number): boolean => m >= 1 && m <= 12;
const ultimoDia = (mes: number, ano: number): number => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
const diaOk = (d: { d: number; mes: number; ano?: number }): boolean => mesOk(d.mes) && d.d >= 1 && d.d <= ultimoDia(d.mes, d.ano!);
const lista = (x: string[]): string => (x.length < 2 ? x.join('') : x.slice(0, -1).join(', ') + ' e ' + x[x.length - 1]);

/** "de 01/2026 a 11/2026"; os meses soltos, "de 01/2026 e 03/2026" */
function emMeses(faixas: Faixa[]): string {
  // seguidos um do outro viram um só ("janeiro, fevereiro e março")
  const f: Faixa[] = [];
  for (const x of [...faixas].sort((a, b) => a.de - b.de)) { const u = f[f.length - 1]; if (u && x.de <= u.ate + 1) u.ate = Math.max(u.ate, x.ate); else f.push({ ...x }); }
  return 'de ' + lista(f.map(x => mmaaaa(x.de) + (x.de === x.ate ? '' : ' a ' + mmaaaa(x.ate))));
}
