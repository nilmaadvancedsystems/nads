// O jeito de falar da Sona, num lugar só (23/12/2026, o Vitor: "esses treinamentos de comunicação, vai colocando em algo para o robô
// entender"). O que ele ensina entra aqui de três formas: a regra que vira código (não repetir palavra), a que confere as frases
// prontas (errosDaFrase, usada nos testes) e a que a IA lê (JEITO_QUE_O_VITOR_ENSINOU). A lista para gente ler, com os exemplos dele,
// está em .claude/skills/atendente-humano/SKILL.md: regra nova entra nos dois. Só a lógica.

/** quantas mensagens da Sona até uma palavra de confirmação poder voltar ("dá um intervalo entre 4 mensagens") */
export const MENSAGENS_SEM_REPETIR = 4;

// as palavras que cansam quando voltam logo ("certinho duas vezes, tenta não repetir de maneira seguida"), por família, e o peso
export const FAMILIAS: readonly [RegExp, number][] = [
  [/\bcert(o|a|inho|inha|eza)\b/, 3], [/\bperfeito\b/, 3], [/\bcombinado\b/, 3], [/\bclaro\b/, 3], [/\bentend(i|ido)\b/, 3], [/\botimo\b/, 3], [/\bmaravilha\b/, 3],
  [/\bpront(o|inho)\b/, 3], [/\bobrigada\b/, 3], [/\banot(ei|ado)\b/, 3], [/\b(tudo|ta) bem\b|\bta bom\b/, 3], [/\bque bom\b/, 3], [/\bpode deixar\b/, 3], [/\bsem problema\b/, 3],
  [/\bdesculpa\b/, 3], [/\bcom prazer\b/, 3], [/\bentao\b/, 2], [/\bajud(ar|a|o)\b/, 2], [/😊/u, 1],
];
export const semAcento = (f: string): string => f.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** quanto a frase repete do que a Sona disse nas últimas mensagens (0 = nada) */
function repeticao(f: string, ditas: readonly string[]): number {
  const nova = semAcento(f), antes = ditas.slice(-MENSAGENS_SEM_REPETIR).map(semAcento);
  return (antes.includes(nova) ? 5 : 0) + FAMILIAS.reduce((s, [r, peso]) => s + (r.test(nova) && antes.some(a => r.test(a)) ? peso : 0), 0);
}

/** A fala da Sona numa resposta: o sorteio e o que ela já disse (cada frase escolhida entra em `ditas`). */
export interface Voz { sorteio: number; vez: number; ditas: string[] }
export const vozDaSona = (sorteio = 0, ditas: readonly string[] = []): Voz => ({ sorteio: Math.min(0.999999, Math.max(0, sorteio)), vez: 0, ditas: [...ditas] });
/** Uma das frases, sorteada entre as que menos repetem as últimas mensagens; `naOrdem` = a primeira que serve, sem sorteio. */
export function dizer(voz: Voz, frases: readonly string[], trocas: Record<string, string> = {}, naOrdem = false): string {
  const prontas = frases.map(f => f.replace(/\{(\w+)\}/g, (_, k: string) => trocas[k] ?? ''));
  const pesos = prontas.map(f => repeticao(f, voz.ditas)), menor = Math.min(...pesos);
  const servem = prontas.filter((_, i) => pesos[i] === menor);
  const s = naOrdem ? 0 : (voz.sorteio * (1 + 10 * voz.vez)) % 1;
  if (!naOrdem) voz.vez++;
  const f = servem[Math.floor(s * servem.length)]!;
  voz.ditas.push(f);
  return f;
}
/** o assunto no meio da frase: "Impostos e guias" → "impostos e guias", mas a sigla fica: "DRE, balancete" */
export const noMeioDaFrase = (t: string): string => (/^\p{Lu}{2}/u.test(t) ? t : t.slice(0, 1).toLowerCase() + t.slice(1));

/** o que guardar do que ela disse, para a próxima resposta */
export const ultimasDitas = (antes: readonly string[] | undefined, novas: readonly (string | undefined)[]): string[] =>
  [...(antes || []), ...novas.filter((x): x is string => !!x)].slice(-MENSAGENS_SEM_REPETIR);

/**
 * Sem o ponto no fim da mensagem (23/12/2026, o Vitor: "não fica colocando ponto no final de cada frase"): "Que bom. 😊" → "Que bom 😊".
 * Só na mensagem de uma linha; as reticências e o ponto do meio ficam.
 */
export const semPontoFinal = (t: string): string => (/\n/.test(t.trim()) ? t : t.replace(/(^|[^.])\.(\s*(?:\p{Extended_Pictographic}(?:\u{FE0F}|\p{Emoji_Modifier})*\s*)*)$/u, '$1$2'));

/** O que há de errado numa frase pronta da Sona ('' = nada): vírgula e ponto final, sem setor, cadastro nem promessa. */
export function errosDaFrase(f: string): string {
  const erros: [RegExp, string][] = [
    [/:/, 'dois-pontos'], [/["“”']/, 'aspas'], [/!/, 'exclamação (prefira vírgula e ponto)'], [/\b(setor|departamento|cadastro|sistema(?! (vai )?bloque))\b/i, 'palavra de sistema'],
    [/\bobrigado\b/i, 'a Sona é ela (obrigada)'], [/j[aá] avisei|te responde por aqui/i, '"já avisei a equipe"'], [/responda? menu|digite/i, 'comando de robô'], [/[{}]|undefined/, 'faltou preencher'],
  ];
  return erros.filter(([r]) => r.test(f)).map(([, e]) => e).join(', ');
}

/** O mesmo jeito, para a IA que atende quem tem cadastro (vai na pergunta; curto, há limite de tamanho). */
export const JEITO_QUE_O_VITOR_ENSINOU = [
  '- Não repita a mesma palavra de confirmação ("Certinho", "Perfeito", "Combinado", "Claro", "Obrigada") nem a mesma frase em 4 mensagens seguidas: olhe a CONVERSA e varie.',
  '- Seja direta: uma ideia por mensagem, sem explicar o que já ficou claro, e sem ponto no final da mensagem.',
  '- No texto corrido, prefira vírgula e ponto final. Evite exclamação, aspas e dois-pontos.',
];
