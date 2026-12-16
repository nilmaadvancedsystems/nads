// O "Chamar na mesa" do treinamento (10/12/2026): a interface e a versão de teste. A do banco é mesa.firestore.ts (coleções
// nadsMesa, as chamadas, e nadsMesaPares, quem supervisiona quem). A de teste é a do ⚡ do modo desenvolvedor: guarda neste
// navegador (localStorage) e avisa as outras abas, para ver as duas pontas ao mesmo tempo — numa aba o júnior chama, na outra o
// supervisor recebe. Em cada aba se escolhe quem ela é (sessionStorage); nada vai para o banco.
import { tarefas } from '@nads/core';

type Chamada = tarefas.mesa.ChamadaNaMesa;
export interface PessoaDaMesa { uid: string; nome: string }

export interface RepoMesa {
  readonly exemplos: boolean;
  /** quem está nesta ponta (null = sem login) */
  eu(): PessoaDaMesa | null;
  /** quem supervisiona quem (o uid do júnior → o uid do supervisor), ao vivo */
  pares(): { carregados: boolean; pares: tarefas.mesa.ParesDaMesa };
  /** grava (ou tira, com null) o supervisor de um júnior; só quem administra a equipe */
  salvarPar(juniorUid: string, supervisorUid: string | null): Promise<void>;
  /** as chamadas abertas que eu fiz (o júnior), ao vivo */
  minhas(): { carregadas: boolean; chamadas: Chamada[] };
  /** as chamadas abertas para mim (o supervisor), ao vivo */
  paraMim(): { carregadas: boolean; chamadas: Chamada[] };
  /** o histórico (10/12/2026: "coloca tbm para quem enviou o historico disso"): as chamadas que eu fiz e as que recebi, abertas e
   *  encerradas, as mais novas primeiro (até 200 de cada lado) */
  historico(): { carregadas: boolean; enviadas: Chamada[]; recebidas: Chamada[] };
  /** chama o par ou os supervisores do departamento (o primeiro que responde atende); a imagem é o print marcado (data URL em JPEG) ou null. Devolve o id */
  chamar(supervisores: readonly PessoaDaMesa[], texto: string, imagem: string | null): Promise<string>;
  responder(id: string, r: tarefas.mesa.RespostaDoSupervisor): Promise<void>;
  encerrar(id: string, como: 'entendido' | 'cancelada'): Promise<void>;
  /** o print marcado da chamada (data URL), ou null */
  imagem(id: string): Promise<string | null>;
  assinar(f: () => void): () => void;
  versao(): number;
}

/** O maior print guardado (o banco aceita até ~1 MB por documento). */
export const MAIOR_IMAGEM = 900_000;

// ---------- o teste do ⚡ (duas abas, um navegador) ----------

const CHAVE = 'nads-mesa-teste';
const CHAVE_SER = 'nads-mesa-teste-ser';

/** As duas pessoas do teste (fictícias: nada é de alguém da equipe). */
export const PESSOAS_DO_TESTE = {
  junior: { uid: 'teste-mesa-junior', nome: 'Matheus (teste)' },
  supervisor: { uid: 'teste-mesa-supervisor', nome: 'Fabiana (teste)' },
} as const;
export type LadoDoTeste = keyof typeof PESSOAS_DO_TESTE;

interface Guardado { chamadas: Chamada[]; imagens: Record<string, string>; pares: Record<string, string> }

function lerGuardado(): Guardado {
  try {
    const x = JSON.parse(localStorage.getItem(CHAVE) || 'null') as Partial<Guardado> | null;
    if (x && Array.isArray(x.chamadas)) return { chamadas: x.chamadas, imagens: x.imagens || {}, pares: x.pares || {} };
  } catch { /* começa vazio */ }
  return { chamadas: [], imagens: {}, pares: { [PESSOAS_DO_TESTE.junior.uid]: PESSOAS_DO_TESTE.supervisor.uid } };
}

/** O lado desta aba no teste (cada aba é uma pessoa). */
export function ladoNoTeste(): LadoDoTeste {
  try { return sessionStorage.getItem(CHAVE_SER) === 'supervisor' ? 'supervisor' : 'junior'; } catch { return 'junior'; }
}

export function criarMesaDeTeste(): RepoMesa & { lado(): LadoDoTeste; mudarLado(l: LadoDoTeste): void; limpar(): void } {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  let g = lerGuardado();
  const gravar = (novo: Guardado) => {
    // só os 3 prints mais novos (o localStorage é pequeno)
    const comImagem = novo.chamadas.filter(c => novo.imagens[c.id]).map(c => c.id).slice(-3);
    novo = { ...novo, imagens: Object.fromEntries(comImagem.map(id => [id, novo.imagens[id]])), chamadas: novo.chamadas.slice(-30) };
    g = novo;
    try { localStorage.setItem(CHAVE, JSON.stringify(novo)); } catch { /* cheio: fica só nesta aba */ }
    mudou();
  };
  // a outra aba mexeu
  const daOutraAba = (e: StorageEvent) => { if (e.key === CHAVE) { g = lerGuardado(); mudou(); } };
  if (typeof window !== 'undefined') window.addEventListener('storage', daOutraAba);
  const eu = () => PESSOAS_DO_TESTE[ladoNoTeste()];
  const mudar = (id: string, f: (c: Chamada) => Partial<Chamada>) => {
    const c = g.chamadas.find(x => x.id === id);
    if (!c) throw new Error('Chamada não encontrada.');
    gravar({ ...g, chamadas: g.chamadas.map(x => (x.id === id ? { ...x, ...f(x) } : x)) });
  };
  return {
    exemplos: true,
    eu,
    lado: ladoNoTeste,
    mudarLado(l) { try { sessionStorage.setItem(CHAVE_SER, l); } catch { /* vale só agora */ } mudou(); },
    limpar() { try { localStorage.removeItem(CHAVE); } catch { /* nada */ } g = lerGuardado(); mudou(); },
    pares: () => ({ carregados: true, pares: g.pares }),
    async salvarPar(j, s) { const pares = { ...g.pares }; if (s) pares[j] = s; else delete pares[j]; gravar({ ...g, pares }); },
    minhas: () => ({ carregadas: true, chamadas: g.chamadas.filter(c => c.aberta && c.juniorUid === eu().uid) }),
    paraMim: () => ({ carregadas: true, chamadas: g.chamadas.filter(c => c.aberta && tarefas.mesa.paraEstaPessoa(c, eu().uid)) }),
    historico: () => ({
      carregadas: true,
      enviadas: g.chamadas.filter(c => c.juniorUid === eu().uid).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm)),
      recebidas: g.chamadas.filter(c => tarefas.mesa.paraEstaPessoa(c, eu().uid)).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm)),
    }),
    async chamar(supervisores, texto, imagem) {
      if (imagem && imagem.length > MAIOR_IMAGEM) throw new Error('O print ficou grande demais. Corte um pedaço menor da tela.');
      const id = 'mesa-' + Date.now().toString(36);
      const c: Chamada = { id, ...tarefas.mesa.novaChamada({ junior: eu(), supervisores, texto, temImagem: !!imagem, agora: new Date() }) };
      gravar({ ...g, chamadas: [...g.chamadas, c], imagens: imagem ? { ...g.imagens, [id]: imagem } : g.imagens });
      return id;
    },
    async responder(id, r) { mudar(id, c => tarefas.mesa.responder(c, r, new Date(), eu())); },
    async encerrar(id, como) { mudar(id, c => tarefas.mesa.encerrar(c, como, new Date())); },
    async imagem(id) { return g.imagens[id] || null; },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}

/** Sem banco (os exemplos do computador de quem desenvolve): a mesma de teste. */
export const criarMesaMemoria = criarMesaDeTeste;
