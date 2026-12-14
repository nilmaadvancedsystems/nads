// A frase da notificação de uma atualização da tarefa (Vitor, 14/12/2026: "Iniciar uma tarefa, vc sabe que e iniciar uma tarefa,
// ao inves de clara atualizou tal coisa, coloca 'Clara iniciou ATUALIZACAO NADS'"): pelo que o histórico já grava ("Iniciou a
// tarefa", "Anexou o arquivo x.pdf"…), o verbo de verdade no lugar do "atualizou". Nada muda no banco: as tarefas antigas ganham
// a frase nova também; o que não se reconhece continua "atualizou", com o texto do histórico embaixo.
import type { Nota } from './delegadas';

/**
 * Quem fez + **acao** + o título da tarefa + **depois**: "Clara **iniciou** ATUALIZAÇÃO NADS", "Clara **passou** FOLHA **para
 * Heverton**". O detalhe é a 2ª linha (o parecer, o arquivo, o prazo de antes e o de agora) e outros, o resto que a pessoa fez
 * na mesma leva, sem repetir o que já está na frase.
 */
export interface FraseDaAtualizacao { acao: string; depois: string; detalhe: string; outros: string[] }

interface Regra {
  /** a menor fala mais alto: concluir vale mais que anexar, na mesma leva */
  peso: number;
  re: RegExp;
  /** a frase para uma linha (m = o que a expressão pegou) */
  um: (m: RegExpMatchArray) => { acao: string; depois?: string; detalhe?: string };
  /** a frase para várias linhas iguais ("anexou 3 arquivos em"); sem isto, vale a da mais nova */
  varios?: (n: number) => string;
}

const sem = (s: string) => s.trim();

const REGRAS: readonly Regra[] = [
  { peso: 1, re: /^Concluiu (a tarefa|pela Rota.*)$/, um: m => ({ acao: 'concluiu', detalhe: m[1].startsWith('pela Rota') ? 'Pela Rota: ' + sem(m[1].replace(/^pela Rota:?/, '')) : '' }) },
  { peso: 1, re: /^Mudou o status de .+ para Concluída$/, um: () => ({ acao: 'concluiu' }) },
  { peso: 1, re: /^Mudou o status de .+ para Cancelada$/, um: () => ({ acao: 'cancelou' }) },
  { peso: 2, re: /^Conferiu: veio tudo$/, um: () => ({ acao: 'conferiu os documentos de', detalhe: 'Veio tudo' }) },
  { peso: 2, re: /^Confirmou o recebimento$/, um: () => ({ acao: 'confirmou o recebimento de' }) },
  { peso: 2, re: /^Contestou os documentos$/, um: () => ({ acao: 'contestou os documentos de' }) },
  { peso: 2, re: /^Enviou os documentos para conferir$/, um: () => ({ acao: 'enviou os documentos de', detalhe: 'Para conferir' }) },
  { peso: 3, re: /^Iniciou a tarefa$/, um: () => ({ acao: 'iniciou' }) },
  { peso: 3, re: /^Retomou a tarefa$/, um: () => ({ acao: 'retomou' }) },
  { peso: 3, re: /^Pausou a tarefa$/, um: () => ({ acao: 'pausou' }) },
  { peso: 3, re: /^Mudou o status de Pendente para Em andamento$/, um: () => ({ acao: 'iniciou' }) },
  { peso: 3, re: /^Mudou o status de Pausada para Em andamento$/, um: () => ({ acao: 'retomou' }) },
  { peso: 3, re: /^Mudou o status de .+ para Pausada$/, um: () => ({ acao: 'pausou' }) },
  { peso: 3, re: /^Mudou o status de (.+) para (.+)$/, um: m => ({ acao: 'mudou a situação de', detalhe: 'De ' + m[1] + ' para ' + m[2] }) },
  { peso: 4, re: /^Delegou de .+ para (.+)$/, um: m => ({ acao: 'passou', depois: 'para ' + m[1] }) },
  { peso: 5, re: /^Escreveu um parecer$/, um: () => ({ acao: 'comentou em' }) },
  { peso: 6, re: /^Mudou o prazo de (.+) para (.+)$/, um: m => ({ acao: 'mudou o prazo de', detalhe: 'De ' + m[1] + ' para ' + m[2] }) },
  { peso: 6, re: /^Pôs o prazo (.+)$/, um: m => ({ acao: 'pôs prazo em', detalhe: 'Prazo ' + m[1] }) },
  { peso: 6, re: /^Tirou o prazo (.+)$/, um: m => ({ acao: 'tirou o prazo de', detalhe: 'Era ' + m[1] }) },
  { peso: 7, re: /^Anexou o arquivo (.+)$/, um: m => ({ acao: 'anexou um arquivo em', detalhe: m[1] }), varios: n => 'anexou ' + n + ' arquivos em' },
  { peso: 7, re: /^Tirou o arquivo (.+)$/, um: m => ({ acao: 'tirou um arquivo de', detalhe: m[1] }), varios: n => 'tirou ' + n + ' arquivos de' },
  { peso: 8, re: /^Marcou como feita: (.+)$/, um: m => ({ acao: 'marcou uma conta como feita em', detalhe: m[1] }), varios: n => 'marcou ' + n + ' contas como feitas em' },
  { peso: 8, re: /^Desmarcou: (.+)$/, um: m => ({ acao: 'desmarcou uma conta em', detalhe: m[1] }), varios: n => 'desmarcou ' + n + ' contas em' },
  { peso: 9, re: /^Tarefa em conjunto com (.+)$/, um: m => ({ acao: 'chamou ' + m[1] + ' para' }) },
  { peso: 9, re: /^Marcou (.+) na tarefa em conjunto$/, um: m => ({ acao: 'chamou ' + m[1] + ' para' }) },
  { peso: 9, re: /^Tirou (.+) da tarefa em conjunto$/, um: m => ({ acao: 'tirou ' + m[1] + ' de' }) },
  { peso: 10, re: /^Observou em (.+?): (.+)$/, um: m => ({ acao: 'comentou um item de', detalhe: m[1] + ': ' + m[2] }), varios: n => 'comentou ' + n + ' itens de' },
  { peso: 10, re: /^Mudou a observação de (.+)$/, um: m => ({ acao: 'mudou a observação de um item de', detalhe: m[1] }) },
  { peso: 10, re: /^Marcou (.+)$/, um: m => ({ acao: 'marcou um item de', detalhe: m[1] }), varios: n => 'marcou ' + n + ' itens de' },
  { peso: 10, re: /^Desmarcou (.+)$/, um: m => ({ acao: 'desmarcou um item de', detalhe: m[1] }), varios: n => 'desmarcou ' + n + ' itens de' },
  { peso: 10, re: /^Incluiu (.+)$/, um: m => ({ acao: 'incluiu um item em', detalhe: m[1] }), varios: n => 'incluiu ' + n + ' itens em' },
  { peso: 11, re: /^Trocou o cliente de (.+) para (.+)$/, um: m => ({ acao: 'trocou o cliente de', detalhe: 'De ' + m[1] + ' para ' + m[2] }) },
  { peso: 11, re: /^Vinculou o cliente (.+)$/, um: m => ({ acao: 'pôs um cliente em', detalhe: m[1] }), varios: n => 'pôs ' + n + ' clientes em' },
  { peso: 11, re: /^Tirou o cliente (.+)$/, um: m => ({ acao: 'tirou um cliente de', detalhe: m[1] }), varios: n => 'tirou ' + n + ' clientes de' },
  { peso: 12, re: /^Mudou a prioridade de (.+) para (.+)$/, um: m => ({ acao: 'mudou a prioridade de', detalhe: 'De ' + m[1] + ' para ' + m[2] }) },
  { peso: 13, re: /^Mudou o título para "(.*)"$/, um: () => ({ acao: 'renomeou a tarefa para' }) },
  { peso: 13, re: /^Mudou a descrição$/, um: () => ({ acao: 'mudou a descrição de' }) },
  { peso: 14, re: /^Tirou (.+)$/, um: m => ({ acao: 'tirou um item de', detalhe: m[1] }), varios: n => 'tirou ' + n + ' itens de' },
];

const regraDe = (texto: string) => REGRAS.find(r => r.re.test(texto)) || null;

/**
 * A frase de uma leva do histórico (os textos que a mesma pessoa fez, o mais novo primeiro). O parecer, quando é o verbo, vai
 * por inteiro na 2ª linha: o último parecer comum (nem cobrança nem resposta) de quem fez.
 */
export function fraseDaAtualizacao(textos: readonly string[], pareceres: readonly Nota[] = [], por = ''): FraseDaAtualizacao {
  const comRegra = textos.map(texto => ({ texto, regra: regraDe(texto) }));
  const reconhecidos = comRegra.filter((x): x is { texto: string; regra: Regra } => !!x.regra);
  if (!reconhecidos.length) return { acao: 'atualizou', depois: '', detalhe: '', outros: [...textos] };
  // o de menor peso; no empate, o mais novo (o primeiro)
  const principal = reconhecidos.reduce((a, b) => (b.regra.peso < a.regra.peso ? b : a));
  const iguais = reconhecidos.filter(x => x.regra === principal.regra);
  const um = principal.regra.um(principal.texto.match(principal.regra.re)!);
  const acao = iguais.length > 1 && principal.regra.varios ? principal.regra.varios(iguais.length) : um.acao;
  let detalhe = iguais.length > 1 && principal.regra.varios
    ? iguais.map(x => principal.regra.um(x.texto.match(principal.regra.re)!).detalhe || '').filter(Boolean).join(', ')
    : um.detalhe || '';
  if (principal.regra.re.source === '^Escreveu um parecer$') {
    const p = [...pareceres].reverse().find(x => !x.tipo && (!por || x.por === por));
    if (p) detalhe = '“' + p.texto.replace(/\s+/g, ' ').trim() + '”';
  }
  const ficam = new Set(principal.regra.varios ? iguais.map(x => x.texto) : [principal.texto]);
  return { acao, depois: um.depois || '', detalhe, outros: textos.filter(t => !ficam.has(t)) };
}

/** O plural de dias: "1 dia", "3 dias". */
export const dias = (n: number): string => n + (Math.abs(n) === 1 ? ' dia' : ' dias');

/** Quanto falta para o certificado vencer, para a frase: "vence hoje", "vence amanhã", "vence em 3 dias", "venceu ontem", "venceu há 2 dias". */
export function quandoOCertificadoVence(diasAteVencer: number): string {
  if (diasAteVencer === 0) return 'vence hoje';
  if (diasAteVencer === 1) return 'vence amanhã';
  if (diasAteVencer > 1) return 'vence em ' + dias(diasAteVencer);
  if (diasAteVencer === -1) return 'venceu ontem';
  return 'venceu há ' + dias(-diasAteVencer);
}
