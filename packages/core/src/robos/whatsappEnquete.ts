// O menu e a nota como enquete (21/12/2026, o dono: "vamos tentar"). Botão de verdade não existe pelo QR code (Baileys), mas a
// enquete aparece no celular e o cliente só toca. A chave enquetes (config/whatsapp) liga; o texto de sempre vai antes, e o
// número digitado continua valendo. O voto vira o mesmo texto que o cliente digitaria (o número da opção, a nota) e segue o
// fluxo de hoje. Só a lógica: robo/whatsapp.js manda a enquete, guarda o segredo dela e decifra o voto.
import { MAX_OPCOES_DA_ENQUETE } from './whatsappEspecial';

/** a saída de quem tocou na opção errada na enquete de antes (23/12/2026, o Vitor: "coloca uma opção de selecionei errado, e o emojizinho chorando");
 *  só na enquete que vem logo depois do menu, nas próximas não */
export const SELECIONEI_ERRADO = 'Selecionei errado 😢';

export interface OpcaoDaEnquete { rotulo: string; digita: string }
/** 'assunto' e 'pessoa' = as de quem não tem cadastro (whatsappSemCadastro.ts); 'documento' e 'finalidade', as do balancete (whatsappDocumento.ts); 'ajuda', 'imposto' e 'duvida', as dos impostos (whatsappImposto.ts); 'empresa', 'porte' e 'contador', as da empresa (whatsappEmpresa.ts); 'espera' = aguardar mais 5 minutos (whatsappEsperaDoAceite.ts) */
export type TipoDaEnquete = 'menu' | 'nota' | 'assunto' | 'pessoa' | 'documento' | 'finalidade' | 'ajuda' | 'imposto' | 'duvida' | 'empresa' | 'porte' | 'contador' | 'tema' | 'reforma' | 'espera';
export interface EnqueteDoRobo { tipo: TipoDaEnquete; pergunta: string; opcoes: OpcaoDaEnquete[] }
/** o que o robô guarda de cada enquete mandada (no arquivo local, por ENQUETE_VALE_MS): o segredo decifra o voto */
export interface EnqueteGuardada { numero: string; tipo: TipoDaEnquete; opcoes: OpcaoDaEnquete[]; segredo: string; em: number; }

/** depois disso o voto não vale mais (e a enquete sai do arquivo) */
export const ENQUETE_VALE_MS = 3 * 86400000;

// o que o texto dizia ("responda só com o número") e o que diz com a enquete embaixo
const TROCAS: readonly [string, string][] = [
  // 21/12/2026 ("mesma coisa"): com a enquete, a lista numerada sai do texto (a enquete já mostra as opções com a explicação);
  // o número digitado continua valendo
  ['*Escolha uma opção* e responda só com o número:', '*Toque numa opção* na enquete abaixo 👇'],
  ['Desculpe, não entendi. 🙂 Responda só com o número de uma das opções:', 'Desculpe, não entendi. 🙂 Toque numa opção da enquete abaixo 👇'],
  ['Responda só com o número.', 'Toque na enquete abaixo 👇'],
];
/** "1️⃣ Guias do mês _(detalhe)_", "0️⃣ Encerrar", "10 – Empresa" */
const LINHA_DA_OPCAO = /^(?:(\d)️?⃣|(\d{2,}) –) (.+)$/u;

/**
 * O menu (e a pergunta da empresa) com a enquete: o texto com a frase trocada e as opções da enquete, com os mesmos rótulos.
 * null = o texto não pede o número de uma opção, ou as opções não cabem numa enquete (mais de 12, ou repetidas).
 */
export function enqueteDoTexto(texto: string): { texto: string; enquete: EnqueteDoRobo } | null {
  const troca = TROCAS.filter(([de]) => texto.includes(de));
  if (!troca.length) return null;
  const opcoes: OpcaoDaEnquete[] = [];
  for (const linha of texto.split('\n')) {
    const m = LINHA_DA_OPCAO.exec(linha.trim());
    if (!m) continue;
    // 21/12/2026 ("a enquete mais bonita e mais completa, como a mensagem antiga de menu"): a opção com o número em emoji e a
    // explicação entre parênteses, como na lista
    const rotulo = ((m[1] ? m[1] + '️⃣ ' : '') + m[3]).replace(/[*_~]/g, '').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (rotulo) opcoes.push({ rotulo, digita: m[1] ?? m[2] });
  }
  if (opcoes.length < 2 || opcoes.length > MAX_OPCOES_DA_ENQUETE || new Set(opcoes.map(o => o.rotulo)).size !== opcoes.length) return null;
  const empresa = texto.includes('mais de uma empresa');
  const linhas = troca.reduce((t, [de, para]) => t.split(de).join(para), texto).split('\n').filter(l => !LINHA_DA_OPCAO.test(l.trim()));
  // o cumprimento com a empresa ("Bom dia! 👋 Você está no atendimento de *X*.") sobe para o título da enquete
  const i = empresa ? -1 : linhas.findIndex(l => l.includes('Você está no atendimento de'));
  const cumprimento = i < 0 ? '' : linhas[i].replace(/[*_~]/g, '').trim();
  if (i >= 0) linhas.splice(i, 1);
  return {
    texto: linhas.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
    enquete: { tipo: 'menu', pergunta: empresa ? 'Qual empresa?' : ((cumprimento ? cumprimento + '\n\n' : '') + 'O que você precisa?').slice(0, 255), opcoes },
  };
}

/** A nota da pesquisa de satisfação (1 a 5), depois da pergunta de sempre. */
export const ENQUETE_DA_NOTA: EnqueteDoRobo = {
  tipo: 'nota',
  pergunta: 'Que nota você dá para o atendimento?',
  opcoes: [['5', 'Ótimo'], ['4', 'Bom'], ['3', 'Regular'], ['2', 'Ruim'], ['1', 'Péssimo']].map(([n, r]) => ({ rotulo: n + ' - ' + r, digita: n })),
};

/** O especial da conversa do nads (a tela já mostra a enquete da equipe assim). */
export const especialDaEnquete = (e: EnqueteDoRobo) => ({ tipo: 'enquete' as const, pergunta: e.pergunta, opcoes: e.opcoes.map(o => o.rotulo), varias: false });

/** O conteúdo que a Baileys manda (escolha única); o segredo é o que decifra o voto depois. */
export const conteudoDaEnquete = (e: EnqueteDoRobo, segredo: Uint8Array) => ({ poll: { name: e.pergunta, values: e.opcoes.map(o => o.rotulo), selectableCount: 1, messageSecret: segredo } });

/**
 * A opção votada: `escolhidas` são os hashes (hex) que vêm no voto, `hash` faz o hash (sha256, hex) do rótulo. null = tirou o
 * voto, ou votou em algo que não está nas opções.
 */
export function opcaoVotada(opcoes: readonly OpcaoDaEnquete[], escolhidas: readonly string[], hash: (rotulo: string) => string): OpcaoDaEnquete | null {
  const ultima = escolhidas[escolhidas.length - 1];
  return ultima ? opcoes.find(o => hash(o.rotulo) === ultima) ?? null : null;
}

/** O que aparece na conversa do nads no lugar do número. */
export const textoDoVoto = (rotulo: string): string => '📊 Votou: ' + rotulo;
/** o que o cliente recebe logo depois de tocar numa opção do menu (21/12/2026) */
export const textoDaEscolha = (rotulo: string): string => '✅ Você escolheu: *' + rotulo + '*';

/** As enquetes guardadas sem as vencidas. */
export function enquetesQueValem(guardadas: Record<string, EnqueteGuardada>, agora: number): Record<string, EnqueteGuardada> {
  return Object.fromEntries(Object.entries(guardadas || {}).filter(([, e]) => e && agora - Number(e.em) < ENQUETE_VALE_MS));
}

/**
 * O voto vale? Só na enquete mais nova do mesmo tipo para o número (o voto num menu velho não faz nada) e no prazo.
 * `mesmo` compara os números (com e sem o 9).
 */
export function enqueteDoVoto(guardadas: Record<string, EnqueteGuardada>, id: string, numero: string, agora: number, mesmo: (a: string, b: string) => boolean): EnqueteGuardada | null {
  const e = guardadas[id];
  if (!e || agora - e.em >= ENQUETE_VALE_MS || !mesmo(e.numero, numero)) return null;
  const maisNova = Object.values(guardadas).some(o => o !== e && o.tipo === e.tipo && o.em > e.em && mesmo(o.numero, numero));
  return maisNova ? null : e;
}

