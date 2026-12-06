// Vários holerites de uma vez (Vitor, 04/12/2026: "coloca algo automático, onde eu só upo um tanto de arquivo e ele já cai pra
// pessoa"): de cada arquivo do DP ("000010-VITOR EDUARDO DIAS OLIVEIRA.PDF", o Demonstrativo de Pagamento de Salário do
// Alterdata) sai a matrícula, o nome, o CPF, o mês (Ref.: 11/2026) e o líquido; a pessoa da equipe é a sugerida pelo nome e
// quem envia confere antes (a Carteira guarda pelo uid, nunca pelo nome).

export interface HoleriteLido {
  matricula: string;
  /** o nome do funcionário como no holerite (ou no nome do arquivo) */
  nome: string;
  /** só os números, '' quando não veio */
  cpf: string;
  /** 'AAAA-MM', '' quando não veio */
  competencia: string;
  /** o Valor Líquido, null quando não veio */
  liquido: number | null;
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');
const numeroBr = (t: string) => Number(t.replace(/\./g, '').replace(',', '.'));

/** O que o holerite diz: o nome do arquivo primeiro ("000010-NOME.PDF"), o texto do PDF completa. */
export function lerHolerite(texto: string, nomeDoArquivo: string): HoleriteLido {
  const t = String(texto || '').replace(/\s+/g, ' ');
  const base = String(nomeDoArquivo || '').replace(/\.[^.]+$/, '').trim();
  const doArquivo = base.match(/^(\d{3,8})\s*[-_ ]\s*(.+)$/);
  let matricula = doArquivo ? doArquivo[1] : '';
  let nome = doArquivo ? doArquivo[2].replace(/[_]+/g, ' ').trim() : '';
  if (!nome) {
    // sem o nome no arquivo: a linha "000010 VITOR EDUARDO DIAS OLIVEIRA" do texto (maiúsculas até o CPF ou o cargo)
    const m = t.match(/\b(\d{6})\s+([A-ZÀ-Ú][A-ZÀ-Ú'.]*(?:\s+[A-ZÀ-Ú][A-ZÀ-Ú'.]*)+?)\s+(?:CPF|[A-ZÀ-Ú]+\s+DE\s)/);
    if (m) { matricula = matricula || m[1]; nome = m[2]; }
  }
  const cpf = (t.match(/CPF:?\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2})/) || [])[1] || '';
  const ref = t.match(/Ref\.?:?\s*(\d{2})\/(\d{4})/);
  // o PDF traz o número depois ou antes do rótulo, conforme a ordem dos textos ("159,00 Valor Líquido")
  const liq = t.match(/Valor\s+L[ií]quido\s+([\d.]+,\d{2})/i) || t.match(/([\d.]+,\d{2})\s+Valor\s+L[ií]quido/i);
  return {
    matricula, nome: nome.replace(/\s+/g, ' ').trim().toUpperCase(), cpf: cpf.replace(/\D/g, ''),
    competencia: ref && Number(ref[1]) >= 1 && Number(ref[1]) <= 12 ? ref[2] + '-' + ref[1] : '',
    liquido: liq ? numeroBr(liq[1]) : null,
  };
}

const PALAVRAS_FRACAS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E']);
const palavras = (t: string, menor = 2) => semAcento(String(t || '').toUpperCase()).replace(/[^A-Z ]+/g, ' ').split(' ').filter(p => p.length >= menor && !PALAVRAS_FRACAS.has(p));

export interface PessoaParaHolerite { uid: string; nome: string; sobrenome?: string; email?: string }

/**
 * A pessoa da equipe com o nome do holerite: o primeiro nome tem de bater (o nome ou o começo do e-mail) e cada sobrenome a mais
 * que bate desempata. Sem ninguém, ou com dois empatados, null (quem envia escolhe).
 */
export function pessoaDoHolerite(nomeDoHolerite: string, equipe: readonly PessoaParaHolerite[]): string | null {
  const alvo = palavras(nomeDoHolerite);
  if (!alvo.length) return null;
  const pontos = equipe.map(p => {
    const doNome = palavras((p.nome || '') + ' ' + (p.sobrenome || ''), 1);
    const doEmail = palavras(String(p.email || '').split('@')[0].replace(/[._-]+/g, ' '), 1);
    const primeiro = doNome[0] === alvo[0] || doEmail[0] === alvo[0];
    if (!primeiro) return { uid: p.uid, pts: 0 };
    const resto = new Set([...doNome.slice(1), ...doEmail.slice(1)]);
    // "Gustavo.S": a inicial do sobrenome também conta, um pouco
    const iniciais = new Set([...resto].filter(x => x.length === 1));
    let pts = 10;
    for (const a of alvo.slice(1)) { if (resto.has(a)) pts += 5; else if (iniciais.has(a[0])) pts += 1; }
    return { uid: p.uid, pts };
  }).filter(x => x.pts > 0).sort((a, b) => b.pts - a.pts);
  if (!pontos.length) return null;
  if (pontos.length > 1 && pontos[1].pts === pontos[0].pts) return null;
  return pontos[0].uid;
}
