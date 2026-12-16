// O envio do relatório do PGDAS-D ao cliente (16/12/2026, Fiscal › Relatório › Extratos do PGDAS-D). A tela lê o extrato e
// desenha o PDF; aqui ela entrega os PDFs prontos ao robô (lotesPgdas, robo/lote-pgdas.js), que manda o e-mail. Enquanto o
// envio aos clientes não for liberado no robô (modo teste), tudo sai SÓ para o escritório. Interface + a versão de exemplo;
// a do banco é envioPgdas.firestore.ts.

/** os números do relatório que o e-mail mostra (o robô monta o e-mail com eles; robo/email-html.js, htmlDoRelatorioPgdas) */
export interface ResumoDoRelatorio {
  rbt12: number;
  media: number;
  mesesNaMedia: number;
  faixa: number;
  faixaTexto: string;
  percentualDoLimite: number;
  limite: number;
  rascunho: boolean;
  das: { valor: number; vencimento: string } | null;
  aliquotas: { atividade: string; aliquotaEfetiva: number }[];
  meses: { rotulo: string; valor: number }[];
}

/** o PDF pronto de um cliente, com o que o robô precisa para mandar */
export interface ItemParaEnviar {
  codigo: number;
  empresa: string;
  cnpj: string;
  /** a apuração, 'AAAA-MM' */
  periodo: string;
  /** o nome do arquivo ("Resumo do Simples 09-2026 - EMPRESA.pdf") */
  nome: string;
  /** relatório em rascunho (a regra do IBS/CBS não validada): o robô nunca o manda ao cliente */
  rascunho: boolean;
  pdf: Uint8Array;
  /** os números do relatório, para o corpo do e-mail */
  resumo: ResumoDoRelatorio;
}

export interface ResultadoDoEnvio {
  chave: string;
  codigo: number;
  periodo: string;
  empresa: string;
  status: 'enviado' | 'erro';
  erro: string;
  para: string[];
  /** true = foi só ao escritório (modo teste, rascunho ou cliente sem e-mail) */
  teste: boolean;
  motivoDoTeste: string;
  /** o relatório foi ao cliente mas não foi gravado no Drive */
  erroNoDrive: string;
}

export interface LotePgdas {
  id: string;
  /** 'enviando' → 'disparar' → 'disparando' → 'disparado' (ou 'erro') */
  status: string;
  criadoEm: string;
  total: number;
  erro: string;
  resultados: ResultadoDoEnvio[];
}

export interface RepoEnvioPgdas {
  exemplos: boolean;
  /** grava o lote com os PDFs e pede o disparo ao robô; devolve o id do lote */
  enviar(itens: readonly ItemParaEnviar[], andamento: (feitos: number, total: number) => void): Promise<string>;
  /** acompanha o lote ao vivo (null = não existe mais) */
  acompanhar(lote: string, chegou: (l: LotePgdas | null) => void): () => void;
  /** exclui o lote (o robô apaga o lote e os PDFs) */
  excluir(lote: string): Promise<void>;
  assinar(f: () => void): () => void;
  versao(): number;
}

/** '09/2026' → '2026-09' */
export const periodoIso = (periodo: string): string => {
  const m = /^(\d{2})\/(\d{4})$/.exec(periodo);
  return m ? m[2] + '-' + m[1] : '';
};

/** o único destino do modo teste (o mesmo do robô, robo/lote-pgdas.js, INTERNOS) */
export const EMAIL_DO_TESTE = 'nilmacontabilidade@gmail.com';

/** Os exemplos (sem banco): o disparo anda sozinho e responde como o robô em modo teste (só o escritório). */
export function criarEnvioPgdasMemoria(): RepoEnvioPgdas {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const lotes = new Map<string, LotePgdas>();
  const quem = new Map<string, Set<(l: LotePgdas | null) => void>>();
  const avisar = (id: string) => { for (const f of quem.get(id) || []) f(lotes.get(id) ?? null); mudou(); };
  return {
    exemplos: true,
    async enviar(itens, andamento) {
      const id = 'ex-pgdas-' + Date.now();
      lotes.set(id, { id, status: 'disparar', criadoEm: new Date().toISOString(), total: itens.length, erro: '', resultados: [] });
      andamento(itens.length, itens.length);
      avisar(id);
      setTimeout(() => { const l = lotes.get(id); if (l) { lotes.set(id, { ...l, status: 'disparando' }); avisar(id); } }, 600);
      setTimeout(() => {
        const l = lotes.get(id);
        if (!l) return;
        lotes.set(id, {
          ...l, status: 'disparado',
          resultados: itens.map(i => ({
            chave: i.codigo + '_' + i.periodo, codigo: i.codigo, periodo: i.periodo, empresa: i.empresa, status: 'enviado' as const, erro: '', para: [EMAIL_DO_TESTE],
            teste: true, motivoDoTeste: 'o envio do relatório aos clientes ainda não foi liberado (modo teste)', erroNoDrive: '',
          })),
        });
        avisar(id);
      }, 1800);
      return id;
    },
    acompanhar(id, chegou) {
      if (!quem.has(id)) quem.set(id, new Set());
      quem.get(id)!.add(chegou);
      chegou(lotes.get(id) ?? null);
      return () => { quem.get(id)?.delete(chegou); };
    },
    async excluir(id) { lotes.delete(id); avisar(id); },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
