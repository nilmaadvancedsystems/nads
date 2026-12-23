// O período que o cliente escreve do jeito dele ("jan a nov", "01/2026 a 11/2026", "ano passado", "últimos 3 meses"), lido e dito
// de volta por extenso para ele confirmar (23/12/2026, o Vitor: "o robô vai ler e reformular, pedindo a confirmação do cliente").
// Sem IA: o que não dá para ler com certeza é null, e a Sona pergunta de novo. Só a lógica.

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const COMECOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MES = '(jan(?:eiro|ero)?|fev(?:ereiro)?|mar(?:co)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)';
const NUMEROS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, dezoito: 18, primeiro: 1, segundo: 2, terceiro: 3, quarto: 4 };
const DEZENAS: Record<string, number> = { dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30 };
const numero = (s: string): number => NUMEROS[s] ?? Number(s);
const dois = (n: number): string => String(n).padStart(2, '0');
const anoDe = (s: string): number => (s.length === 2 ? 2000 + Number(s) : Number(s));

/** um pedaço do período: um dia, um mês (sem o ano, por enquanto) ou vários meses seguidos; `m` conta os meses desde o ano zero */
type Parte = { i: number; f: number } & ({ tipo: 'dia'; d: number; mes: number; ano?: number } | { tipo: 'mes'; mes: number; ano?: number } | { tipo: 'meses'; de: number; ate: number; anos?: boolean });

const TUDO = new RegExp([
  '\\b(\\d{1,2})[/.-](\\d{1,2})[/.-](20\\d{2}|\\d{2})\\b',            // 1-3 dia/mês/ano
  '\\b(\\d{1,2})[/.-](20\\d{2})\\b',                                   // 4-5 mês/ano
  '\\b(\\d{1,2})/(\\d{2})\\b',                                         // 6-7 mês/aa ou dia/mês
  '\\b(\\d{1,2})o? (?:de )?' + MES + '\\b(?:(?: de | do | ?[/-] ?| )(20\\d{2}))?',  // 8-10 dia de mês
  '\\b' + MES + '\\b(?:(?: de | do | em | ?[/.-] ?| ?)(20\\d{2}|[12]\\d(?!\\d))\\b)?', // 11-12 mês (de ano)
  '\\b([1-4]|primeiro|segundo|terceiro|quarto)o? (trimestre|semestre)\\b(?:(?: de | do | em | ?/ ?| )(20\\d{2}))?', // 13-15
  '\\b(20\\d{2})\\b',                                                  // 16 ano
].join('|'), 'g');

/** "de janeiro a novembro de 2026", "de 2025", "de 01/03/2026 a 15/04/2026"; null = não deu para ler. */
export function lerPeriodo(texto: string, agora: number): string | null {
  const hoje = new Date(agora - 3 * 3600000);   // o dia de Brasília
  const ano = hoje.getUTCFullYear(), mesAtual = ano * 12 + hoje.getUTCMonth();
  const mmaaaa = (m: number) => dois((m % 12) + 1) + '/' + Math.floor(m / 12);
  let t = String(texto || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  // o ano falado (o áudio transcrito): "dois mil e vinte e cinco"
  t = t.replace(/\bdois mil(?: e)? (dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta)(?: e (um|dois|tres|quatro|cinco|seis|sete|oito|nove)\b)?/g,
    (_, d: string, u?: string) => String(2000 + DEZENAS[d]! + (u ? NUMEROS[u]! : 0)));
  // o que se conta a partir de hoje vira mês e ano
  let ultimos: [number, number] | null = null;
  t = t.replace(/\bultim[oa]s? (\d{1,2}|[a-z]+) mes(?:es)?\b/g, (tudo, n: string) => { const k = numero(n); if (!(k > 0 && k <= 60)) return tudo; ultimos = [mesAtual - k, mesAtual - 1]; return ' '; });
  if (ultimos) return porExtenso([{ de: ultimos[0], ate: ultimos[1] }]);
  t = t.replace(/\bultimos (\d|[a-z]+) anos\b/g, (tudo, n: string) => { const k = numero(n); return k > 1 && k < 10 ? (ano - k) + ' a ' + (ano - 1) : tudo; })
    .replace(/\b(ano retrasado)\b/g, String(ano - 2)).replace(/\b(ano (passado|anterior)|ultimo ano)\b/g, String(ano - 1))
    .replace(/\b(([nd]?est[ea]|[nd]?ess[ea]|[nd]?o) ano( atual| corrente| todo| inteiro)?|ano (atual|corrente))\b(?! (de )?20\d\d)/g, s => (/^[nd]?o ano$/.test(s) ? s : (/^d/.test(s) ? 'de ' : '') + ano))
    .replace(/\b(mes (passado|anterior)|ultimo mes)\b/g, mmaaaa(mesAtual - 1)).replace(/\b([nd]?est[ea] mes|[nd]?ess[ea] mes|mes (atual|corrente))\b/g, mmaaaa(mesAtual));
  const ateHoje = /\b(ate (o dia de )?(hoje|agora|o momento|o atual)|(pra|para) ca|em diante)\b/.test(t) || /\b(desde|a partir)\b/.test(t);
  // "01 a 11/2026", "1 a 11 de 2026": os dois são meses
  t = t.replace(/\b(\d{1,2}) ?(?:a|ate|ao|-) ?(\d{1,2})(?: ?\/ ?| de )(20\d{2})\b/g, (tudo, a: string, b: string, y: string) => (mesOk(+a) && mesOk(+b) ? dois(+a) + '/' + y + ' a ' + dois(+b) + '/' + y : tudo));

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
      const n = numero(x[13]), tam = x[14] === 'semestre' ? 6 : 3, y = x[15] ? +x[15] : ano;
      if (n * tam > 12) return null;
      partes.push({ ...p, tipo: 'meses', de: y * 12 + (n - 1) * tam, ate: y * 12 + n * tam - 1 });
    } else partes.push({ ...p, tipo: 'meses', de: +x[16]! * 12, ate: +x[16]! * 12 + 11, anos: true });
  }
  if (!partes.length || partes.some(p => (p.tipo !== 'meses' && !mesOk(p.mes)))) return null;

  // o ano dito à parte ("janeiro a novembro, ano 2026") é o dos meses que estão sem ele
  const semAno = (p: Parte) => p.tipo !== 'meses' && p.ano === undefined;
  if (partes.some(semAno)) {
    const k = partes.findIndex(p => p.tipo === 'meses' && p.anos);
    if (k >= 0) { const y = Math.floor((partes[k] as { de: number }).de / 12); partes.splice(k, 1); const u = partes.filter(semAno).pop()!; if (u.tipo !== 'meses') u.ano = y; }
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

  const ligados = (k: number) => /^[ ,]*(-|a\b|ao\b|ate\b)/.test(t.slice(partes[k]!.f, partes[k + 1]!.i)) || (partes.length === 2 && /\bentre\b/.test(t.slice(0, partes[0]!.i)));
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
    if (a.d === 1 && b.d === ultimoDia(b.mes, b.ano!)) return porExtenso([{ de: a.ano! * 12 + a.mes - 1, ate: b.ano! * 12 + b.mes - 1 }]);
    return ligados(0) ? 'de ' + diz(a) + ' a ' + diz(b) : null;
  }
  const faixa = (p: Parte): Faixa => (p.tipo === 'meses' ? { de: p.de, ate: p.ate, anos: p.anos } : { de: (p as { ano: number }).ano * 12 + (p as { mes: number }).mes - 1, ate: (p as { ano: number }).ano * 12 + (p as { mes: number }).mes - 1 });
  const faixas: Faixa[] = [faixa(partes[0]!)];
  for (let k = 1; k < partes.length; k++) {
    const n = faixa(partes[k]!), u = faixas[faixas.length - 1]!;
    if (ligados(k - 1)) { if (n.ate < u.de) return null; u.ate = n.ate; u.anos = u.anos && n.anos; } else faixas.push(n);
  }
  if (partes.length === 1 && ateHoje) { if (faixas[0]!.de > mesAtual) return null; faixas[0]!.ate = mesAtual; faixas[0]!.anos = false; }
  return porExtenso(faixas);
}

interface Faixa { de: number; ate: number; anos?: boolean }
const mesOk = (m: number): boolean => m >= 1 && m <= 12;
const ultimoDia = (mes: number, ano: number): number => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
const diaOk = (d: { d: number; mes: number; ano?: number }): boolean => mesOk(d.mes) && d.d >= 1 && d.d <= ultimoDia(d.mes, d.ano!);
const lista = (x: string[]): string => (x.length < 2 ? x.join('') : x.slice(0, -1).join(', ') + ' e ' + x[x.length - 1]);

function porExtenso(faixas: Faixa[]): string {
  // seguidos um do outro viram um só ("janeiro, fevereiro e março")
  const f: Faixa[] = [];
  for (const x of [...faixas].sort((a, b) => a.de - b.de)) { const u = f[f.length - 1]; if (u && x.de <= u.ate + 1) { u.ate = Math.max(u.ate, x.ate); u.anos = u.anos && x.anos; } else f.push({ ...x }); }
  const y = (m: number) => Math.floor(m / 12), nome = (m: number) => MESES[m % 12]!;
  const diz = (x: Faixa): string => {
    if (x.anos) return y(x.de) === y(x.ate) ? String(y(x.de)) : y(x.de) + (y(x.ate) - y(x.de) === 1 ? ' e ' : ' a ') + y(x.ate);
    if (x.de === x.ate) return nome(x.de) + ' de ' + y(x.de);
    return nome(x.de) + (y(x.de) === y(x.ate) ? '' : ' de ' + y(x.de)) + ' a ' + nome(x.ate) + ' de ' + y(x.ate);
  };
  if (f.length > 1 && f.every(x => x.de === x.ate && !x.anos && y(x.de) === y(f[0]!.de))) return 'de ' + lista(f.map(x => nome(x.de))) + ' de ' + y(f[0]!.de);
  return 'de ' + lista(f.map(diz));
}
