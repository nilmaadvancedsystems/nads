// O que os aplicativos pedem e gravam do cadastro. A tela nunca sabe onde o dado mora.
// A lógica (carregar só a empresa pedida, nunca gravar antes de ela chegar, gravar só o que mudou) fica aqui,
// uma vez só; quem fala com o banco é a "porta": no site, os dados/cadastro.firestore.ts de cada aplicativo
// (a Tarefas e o Extratudo); nos exemplos, a porta em memória (repo.memoria.ts).
import { criarEscutas } from '../../escutas';
import { slug } from '../../formatos';
import { cadastroDoDocumento, cadastroVazio, camposNulosQueORegraRecusa, gravacaoDoCadastro, planoDoDocumento } from './regras';
import type { CadastroDaEmpresa, PlanoDeContas } from './tipos';

type Doc = Record<string, unknown> | null;

/** Quem fala com o banco (ou com o navegador, nos exemplos). id = slug(nome da empresa). */
export interface PortaCadastro {
  /** ouve o cadastro da empresa; devolve como parar */
  ouvirCadastro(id: string, aoChegar: (doc: Doc) => void, aoFalhar: (err: Error) => void): () => void;
  /** ouve o plano de contas da empresa */
  ouvirPlano(id: string, aoChegar: (doc: Doc) => void, aoFalhar: (err: Error) => void): () => void;
  /** ouve todos os cadastros (sem os planos): para a lista de empresas */
  ouvirTodos(aoChegar: (docs: { id: string; doc: Record<string, unknown> }[]) => void, aoFalhar: (err: Error) => void): () => void;
  /**
   * grava só estes campos do cadastro (cada um inteiro; os outros ficam como estão no banco, inclusive os que esta versão
   * não conhece), tira os de `apagar` e, se vier, troca o plano (juntos, num lote). 30/10/2026: antes era o documento
   * inteiro (gravar), e a aba antiga apagava os campos novos
   */
  gravarCampos(id: string, campos: Record<string, unknown>, apagar: readonly string[], plano?: Record<string, unknown>): Promise<void>;
}

export interface RepoCadastro {
  /** true = dados de exemplo */
  readonly exemplos: boolean;
  /** o cadastro da empresa, ao vivo. Pedir já começa a ouvir. */
  cadastro(nome: string, codigo: number | null): CadastroDaEmpresa;
  plano(nome: string): PlanoDeContas | null;
  /** o cadastro quando chegar do banco (para quem precisa dele uma vez, como o check automático da Tarefas) */
  obter(nome: string, codigo: number | null): Promise<CadastroDaEmpresa>;
  /** o cadastro e o plano já chegaram? (antes disso, nada é gravado) */
  carregada(nome: string): boolean;
  /**
   * false = não deu para ler (por exemplo, sem o login do Entregas): conta como carregada, mas vazia, e
   * nunca grava. Quem usa o cadastro segue com o que tinha antes.
   */
  disponivel(nome: string): boolean;
  /**
   * Grava (a tela já vê na hora). A promessa diz se o banco aceitou (false = não gravou: o erro já foi avisado e a tela
   * volta ao que está no banco); 19/11/2026: o Consultar na Receita dizia "Gravado" mesmo quando o banco recusava.
   */
  salvar(nome: string, c: CadastroDaEmpresa): Promise<boolean>;
  /**
   * Todos os cadastros (sem os planos), por id (slug do nome), para a lista de empresas. Pedir já começa a ouvir.
   * carregada = já chegou (ou falhou: aí vem vazio). falhou = a leitura deu erro e ainda não voltou: o vazio NÃO quer
   * dizer "nenhuma empresa tem responsável" (30/10/2026: a Clara barrada nas empresas dela). A leitura tenta de novo sozinha.
   */
  todos(): { carregada: boolean; falhou: boolean; porId: ReadonlyMap<string, CadastroDaEmpresa> };
  /** troca o plano (e grava o cadastro junto, com o registro no histórico) */
  salvarPlano(nome: string, p: PlanoDeContas, c: CadastroDaEmpresa): Promise<boolean>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
  /** quem mostra os erros do banco (o toast da tela) */
  definirAviso(fn: (mensagem: string) => void): void;
}

interface Carga {
  codigo: number | null;
  cadastro: CadastroDaEmpresa;
  cadastroChegou: boolean;
  plano: PlanoDeContas | null;
  planoChegou: boolean;
  /** a leitura falhou: vazio e sem gravar */
  falhou: boolean;
  /** o documento já existe no banco (a primeira gravação leva o histórico junto) */
  existe: boolean;
  /** os campos gravados como null que a regra do banco recusa (a próxima gravação apaga; camposNulosQueORegraRecusa) */
  nulos: string[];
}

/** Passado isto, a lista do banco vale mesmo que não tenha trazido a gravação daqui. */
const LISTA_ALCANCA_MS = 5 * 60 * 1000;

export function criarRepoCadastro(porta: PortaCadastro, exemplos: boolean): RepoCadastro {
  const cargas = new Map<string, Carga>();
  let lista: { carregada: boolean; falhou: boolean; porId: ReadonlyMap<string, CadastroDaEmpresa> } | null = null;
  /**
   * O que foi gravado aqui e a lista ainda não trouxe (30/12/2026: "porque eu nao consigo clicar para selecionar e deselecionar"):
   * a lista vem do espelho, que o robô só refaz uns 10 s depois. Sem isto a tela mostrava a marca antiga, e o clique seguinte partia dela.
   */
  const meus = new Map<string, { cadastro: CadastroDaEmpresa; ate: number }>();
  let doBanco: ReadonlyMap<string, CadastroDaEmpresa> = new Map();
  const comOsMeus = (): ReadonlyMap<string, CadastroDaEmpresa> => {
    if (!meus.size) return doBanco;
    const m = new Map(doBanco);
    for (const [id, meu] of meus) {
      // a lista já alcançou (ou passou), ou demorou demais: vale o que está nela
      if ((doBanco.get(id)?.atualizadoEm || '') >= (meu.cadastro.atualizadoEm || '') || Date.now() > meu.ate) meus.delete(id);
      else m.set(id, meu.cadastro);
    }
    return m;
  };
  const refazerALista = () => { if (lista?.carregada && !lista.falhou) lista = { ...lista, porId: comOsMeus() }; };
  /** as tentativas seguidas que falharam (a próxima espera mais: 2 s, 5 s, 15 s, depois 30 s) */
  let falhasDaLista = 0;
  let ver = 0;
  const ouvintes = new Set<() => void>();
  let avisar = (m: string) => console.warn(m);
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const escutas = criarEscutas(mudou);

  /**
   * Ouve a lista de todos os cadastros. Se a leitura falha (a permissão negada num carregamento cedo demais, a rede), a
   * lista fica marcada como falha (vazia, mas sem fingir que chegou) e tenta de novo depois de um tempo.
   */
  function ouvirALista(): void {
    let parou = false;
    let parar: () => void = () => {};
    parar = porta.ouvirTodos(docs => {
      const m = new Map<string, CadastroDaEmpresa>();
      for (const { id, doc } of docs) {
        const nome = typeof doc.nome === 'string' ? doc.nome : id;
        m.set(id, cadastroDoDocumento(nome, typeof doc.codigo === 'number' ? doc.codigo : null, doc));
      }
      falhasDaLista = 0;
      doBanco = m;
      lista = { carregada: true, falhou: false, porId: comOsMeus() };
      mudou();
    }, err => {
      if (parou) return;
      parou = true;
      parar();
      // o que já tinha chegado continua valendo enquanto tenta de novo; sem nada, a lista fica marcada como falha
      const tinha = lista && lista.carregada && !lista.falhou ? lista.porId : null;
      lista = tinha ? { carregada: true, falhou: false, porId: tinha } : { carregada: true, falhou: true, porId: new Map() };
      mudou();
      if (!/permission|insufficient/i.test(err.message) && falhasDaLista === 0) avisar('Não consegui ler a lista do cadastro na nuvem: ' + err.message);
      const espera = [2000, 5000, 15000][falhasDaLista] ?? 30000;
      falhasDaLista++;
      globalThis.setTimeout(ouvirALista, espera);
    });
  }

  function carregar(nome: string, codigo: number | null = null): Carga {
    const pronta = cargas.get(nome);
    if (pronta) {
      escutas.usar(nome);
      if (pronta.codigo == null && codigo != null) pronta.codigo = codigo;
      return pronta;
    }
    const c: Carga = { codigo, cadastro: cadastroVazio(nome, codigo), cadastroChegou: false, plano: null, planoChegou: false, falhou: false, existe: false, nulos: [] };
    cargas.set(nome, c);
    const id = slug(nome);
    const falhou = (err: Error) => {
      const antes = c.falhou;
      c.falhou = true;
      c.cadastroChegou = true;
      c.planoChegou = true;
      mudou();
      // sem permissão (sem o login do Entregas) não é erro: o aplicativo segue como antes
      if (!antes && !/permission|insufficient/i.test(err.message)) avisar('Não consegui ler o cadastro de "' + nome + '" na nuvem: ' + err.message);
    };
    const pararCadastro = porta.ouvirCadastro(id, doc => {
      c.cadastro = cadastroDoDocumento(nome, c.codigo, doc);
      c.existe = !!doc;
      c.nulos = camposNulosQueORegraRecusa(doc);
      c.cadastroChegou = true;
      // o documento ao vivo é mais novo que a lista: se outra pessoa mexeu (ou o banco recusou), vale o dele
      const meu = meus.get(id);
      if (meu) { meu.cadastro = c.cadastro; refazerALista(); }
      mudou();
    }, falhou);
    const pararPlano = porta.ouvirPlano(id, doc => {
      c.plano = planoDoDocumento(doc);
      c.planoChegou = true;
      mudou();
    }, falhou);
    escutas.guardar(nome, () => { pararCadastro(); pararPlano(); cargas.delete(nome); });
    return c;
  }

  const chegou = (c: Carga) => c.cadastroChegou && c.planoChegou;

  function gravar(nome: string, c: CadastroDaEmpresa, p?: PlanoDeContas): Promise<boolean> {
    const carga = carregar(nome);
    if (!chegou(carga)) return Promise.resolve(false); // antes de a empresa chegar do banco, nunca grava
    if (carga.falhou) { avisar('O cadastro de "' + nome + '" não está disponível (entre com a conta do Entregas).'); return Promise.resolve(false); }
    const antes = carga.cadastro;
    carga.cadastro = { ...c, codigo: c.codigo ?? carga.codigo };
    if (p) carga.plano = p;
    const id = slug(nome);
    meus.set(id, { cadastro: carga.cadastro, ate: Date.now() + LISTA_ALCANCA_MS });
    refazerALista();
    mudou(); // a tela já vê a mudança; o banco confirma pelo ouvinte
    // só o que mudou (30/10/2026): o resto do documento fica como está no banco
    // e o que está null no banco e a regra recusa (19/11/2026: a 610 com bancos: null não gravava mais nada)
    const { campos, apagar } = gravacaoDoCadastro(antes, carga.cadastro, carga.existe, carga.nulos);
    return porta.gravarCampos(id, campos, apagar, p ? { ...p } : undefined).then(
      () => true,
      (err: Error) => { meus.delete(id); refazerALista(); mudou(); avisar('Não deu para salvar o cadastro de "' + nome + '" na nuvem: ' + err.message); return false; },
    );
  }

  return {
    exemplos,
    cadastro: (nome, codigo) => carregar(nome, codigo).cadastro,
    plano: nome => carregar(nome).plano,
    obter(nome, codigo) {
      const c = carregar(nome, codigo);
      if (chegou(c)) return Promise.resolve(c.cadastro);
      return new Promise(resolver => {
        // (esperando, conta como leitura: a escuta não se encerra no meio)
        const f = () => { escutas.usar(nome); if (chegou(c)) { ouvintes.delete(f); resolver(c.cadastro); } };
        ouvintes.add(f);
      });
    },
    carregada: nome => chegou(carregar(nome)),
    disponivel: nome => !carregar(nome).falhou,
    todos() {
      if (!lista) {
        lista = { carregada: false, falhou: false, porId: new Map() };
        ouvirALista();
      }
      return lista;
    },
    salvar: (nome, c) => gravar(nome, c),
    salvarPlano: (nome, p, c) => gravar(nome, c, p),
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
    definirAviso(fn) { avisar = fn; },
  };
}
