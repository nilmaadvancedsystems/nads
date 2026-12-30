// O lote de boletos de honorários (10/11/2026). Interface + a versão de exemplo, em que nada grava no banco nem manda e-mail: o
// disparo só simula o caminho (na fila, enviando, enviado ou erro). A versão do banco é boletos.firestore.ts.
import { financeiro, robos, type empresas } from '@nads/core';
import type { ListaAoVivo } from './agentes';

/** o boleto lido na tela, com os bytes do PDF (que vão para o banco em pedaços) */
export type BoletoNovo = Omit<financeiro.BoletoDoLote, 'id'> & { bytes: Uint8Array };
/** o que a revisão muda: o cliente, para quem vai e o tirar do lote; o lido do PDF não muda */
export type MudancaDoBoleto = Partial<Pick<financeiro.BoletoDoLote, 'contratoId' | 'achadoPor' | 'destinatarios' | 'fora'>>;

/** a chave boletos de config/whatsapp e a trava (liberado: false = o WhatsApp vai ao escritório como TESTE) */
export interface WhatsappDosBoletos { carregado: boolean; ligado: boolean; liberado: boolean }

export interface RepoBoletos {
  readonly exemplos: boolean;
  /** os boletos da competência (ao vivo) */
  boletos(competencia: string): ListaAoVivo<financeiro.BoletoDoLote>;
  /** os e-mails do cadastro do cliente do contrato */
  emailsDoContrato(contrato: financeiro.ContratoDeHonorario): Promise<string[]>;
  /** o WhatsApp para onde o robô mandaria o boleto; '' = falta no cadastro, null = não deu para saber (30/12/2026) */
  whatsappDoContrato(contrato: financeiro.ContratoDeHonorario): Promise<string | null>;
  /** grava o boleto e o PDF; `andamento` só conta o que entrou inteiro. Para no primeiro erro, sem deixar boleto sem o PDF */
  adicionar(novos: BoletoNovo[], andamento?: (feitos: number, total: number) => void): Promise<void>;
  alterar(id: string, mudar: MudancaDoBoleto): Promise<void>;
  /** apaga o boleto e o PDF (só o que não está na fila, enviando ou enviado; 10/11/2026) */
  excluir(id: string): Promise<void>;
  /** apaga vários; o que não saiu continua inteiro (com o PDF). `erro` é o motivo do primeiro que falhou */
  excluirVarios(boletos: readonly financeiro.BoletoDoLote[]): Promise<{ feitos: number; erro: string }>;
  /** põe os boletos na fila de envio (o robô manda), pela via escolhida (e-mail, WhatsApp ou os dois; 17/12/2026) */
  disparar(boletos: readonly financeiro.BoletoDoLote[], via: financeiro.ViaDoBoleto): Promise<void>;
  /** se a chave boletos do WhatsApp (Central dos robôs › Ajustes › WhatsApp) está ligada (ao vivo) */
  whatsappLigado(): WhatsappDosBoletos;
  /** os bytes do PDF (null quando não há) */
  pdf(id: string): Promise<Uint8Array | null>;
  /** o PDF chegou inteiro ao banco? (a subida interrompida deixava o boleto sem ele) */
  pdfInteiro(id: string): Promise<boolean>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

/**
 * O WhatsApp do cliente do boleto, como o robô acha (whatsapp.js › telefoneDoCliente; 30/12/2026): o de Empresas › Contato, pelo
 * código; sem ele, o telefone do cliente no Entregas (`doEntregas`, os documentos de clientes). O contrato antigo vale mesmo com
 * o cliente inativo, como no robô; o criado pela tela, só com o ativo. '' = falta no cadastro; null = não deu para saber.
 */
export function whatsappDoBoleto(c: financeiro.ContratoDeHonorario, cadastros: ReturnType<empresas.cadastro.RepoCadastro['todos']>, doEntregas: readonly Record<string, unknown>[]): string | null {
  const codigo = Number(c.codigo);
  if (!Number.isInteger(codigo) || codigo <= 0) return c.clienteId ? null : '';
  const doNads = [...cadastros.porId.values()].filter(x => x.codigo === codigo).map(x => robos.numeroDoWhatsapp(x.contato?.whatsapp)).find(Boolean);
  if (doNads) return doNads;
  const dele = doEntregas.filter(d => Number(String(d.codigoOrigem ?? '').trim()) === codigo && (!!c.clienteId || d.ativo !== false));
  const fone = dele.map(d => robos.numeroDoWhatsapp(d.telefone)).find(Boolean);
  if (fone) return fone;
  // sem as listas, ou ligado a um cliente que não está nelas com este código: quem sabe é o robô
  return !cadastros.carregada || cadastros.falhou || !doEntregas.length || (c.clienteId && !dele.length) ? null : '';
}

const EMAILS: Record<string, string[]> = {
  h1: ['financeiro@alfa.exemplo.com.br'], h2: ['contato@beta.exemplo.com.br', 'dono@beta.exemplo.com.br'], h3: ['adm@gama.exemplo.com.br'], h4: ['padaria@delta.exemplo.com.br'],
  h5: [], h7: ['eta@agro.exemplo.com.br'], h8: ['financeiro@recusa.exemplo.com.br'],
};
const hojeIso = () => new Date().toISOString().slice(0, 10);

/** Nos exemplos: uma linha de cada situação, na competência que a tela abre. */
export function criarBoletosMemoria(): RepoBoletos {
  let ver = 0, proximo = 1;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const pdfs = new Map<string, Uint8Array>();
  const competencia = financeiro.competenciaAnterior(hojeIso());
  // o vencimento dos exemplos: o dia 28 do mês seguinte à competência
  const [ano, mes] = competencia.split('-').map(Number);
  const dia28 = mes === 12 ? `${ano + 1}-01-28` : `${ano}-${String(mes + 1).padStart(2, '0')}-28`;
  const LINHA = '75691000090000000000000000000000000000000000000';
  const b = (id: string, contratoId: string, arquivo: string, valor: number | null, extra: Partial<financeiro.BoletoDoLote> = {}): financeiro.BoletoDoLote => ({
    id, competencia, arquivo, contratoId, achadoPor: contratoId ? 'documento' : '', linha: valor == null ? '' : LINHA, valor, vencimento: valor == null ? null : dia28,
    destinatarios: EMAILS[contratoId] ?? [], ...extra,
  });
  let boletos: financeiro.BoletoDoLote[] = [
    b('b1', 'h1', 'Boleto ALFA.pdf', 850),
    b('b2', 'h2', 'Boleto BETA.pdf', 420),
    b('b3', 'h3', 'Boleto GAMA.pdf', 1200, { envio: { status: 'enviado', para: EMAILS.h3, em: new Date().toISOString(), por: 'Exemplo' } }),
    b('b4', 'h4', 'Boleto DELTA.pdf', 300),
    b('b5', 'h5', 'Boleto EPSILON.pdf', 650),
    b('b7', 'h7', 'Boleto ETA.pdf', 910),
    b('b8', 'h8', 'Boleto TETA.pdf', 1500, { envio: { status: 'erro', para: EMAILS.h8, em: new Date().toISOString(), por: 'Exemplo', erro: 'O servidor do cliente recusou o e-mail: caixa cheia.' } }),
    b('b9', '', 'Fatura_SEM_IDENTIFICACAO.pdf', 450),
    b('b10', '', 'digitalizado.pdf', null),
  ];
  const alterar = (id: string, mudar: Partial<financeiro.BoletoDoLote>) => { boletos = boletos.map(x => (x.id === id ? { ...x, ...mudar } : x)); mudou(); };
  return {
    exemplos: true,
    boletos: c => ({ carregada: true, lista: boletos.filter(x => x.competencia === c), erro: '' }),
    emailsDoContrato: async c => [...(EMAILS[c.id] ?? [])],
    // nos exemplos, o da Beta falta
    whatsappDoContrato: async c => (c.id === 'h2' ? '' : '5538999990000'),
    async adicionar(novos, andamento) {
      novos.forEach(({ bytes, ...n }, i) => { const id = 'novo' + proximo++; pdfs.set(id, bytes); boletos = [...boletos, { ...n, id }]; andamento?.(i + 1, novos.length); });
      mudou();
    },
    async alterar(id, mudar) { alterar(id, mudar); },
    async excluir(id) { boletos = boletos.filter(x => x.id !== id); mudou(); },
    async excluirVarios(lista) {
      const ids = new Set(lista.map(x => x.id));
      boletos = boletos.filter(x => !ids.has(x.id));
      mudou();
      return { feitos: lista.length, erro: '' };
    },
    async disparar(lista, via) {
      for (const x of lista) {
        const envio = (status: financeiro.StatusDoEnvio, erro?: string): financeiro.EnvioDoBoleto => ({ status, para: x.destinatarios, em: new Date().toISOString(), por: 'Exemplo', via, ...(erro ? { erro } : {}) });
        alterar(x.id, { envio: envio('fila') });
        setTimeout(() => alterar(x.id, { envio: envio('enviando') }), 700);
        setTimeout(() => {
          const recusa = x.destinatarios.some(e => e.includes('recusa'));
          alterar(x.id, { envio: recusa ? envio('erro', 'O servidor do cliente recusou o e-mail: caixa cheia.') : envio('enviado') });
        }, 1500);
      }
    },
    whatsappLigado: () => ({ carregado: true, ligado: true, liberado: false }),
    pdf: async id => pdfs.get(id) ?? null,
    pdfInteiro: async () => true,
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
