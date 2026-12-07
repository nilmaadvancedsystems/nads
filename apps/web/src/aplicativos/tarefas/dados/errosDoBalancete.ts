// Os erros do balancete do Alterdata (Vitor, 07/12/2026: "eu quero que esteja la os errados para o supervisor ver e corrigir",
// "quero bem explicado o que esta errado"): o robô noturno confere cada mês e guarda, no próprio documento de
// balancetesAlterdata, a lista `erros` (até 300) e o total em `resumo.erros`. O documento de antes disso não tem a lista: a
// empresa está "ainda não conferida", nunca "sem erro".

export interface ErroDoBalancete {
  /** 'nao-fecha' (débito e crédito do mês diferentes), 'sem-contrapartida' ou a regra do Fechamento (caixa, clientes…) */
  tipo: string;
  titulo: string;
  conta: number | null;
  nome: string;
  /** como no Alterdata: devedor negativo, credor positivo */
  saldo: number;
  data: string;
  lote: string;
  /** o que está errado e o que conferir no Alterdata, pronto para ler */
  explica: string;
}

export interface EmpresaConferida {
  codigo: number;
  empresa: string;
  geradoEm: string;
  /** null = o robô ainda não conferiu este mês */
  erros: readonly ErroDoBalancete[] | null;
  /** o total (a lista guardada para em 300) */
  total: number;
}

const texto = (v: unknown) => (v == null ? '' : String(v));
const ORDEM: Record<string, number> = { 'nao-fecha': 0, 'sem-contrapartida': 1 };
const ordem = (e: ErroDoBalancete) => ORDEM[e.tipo] ?? 2;

/** O documento do banco → a empresa conferida, com o mês que não fecha na frente. */
export function empresaConferida(d: Record<string, unknown>): EmpresaConferida {
  const erros = Array.isArray(d.erros) ? (d.erros as Record<string, unknown>[]).map((e): ErroDoBalancete => ({
    tipo: texto(e.tipo), titulo: texto(e.titulo), conta: e.conta == null ? null : Number(e.conta), nome: texto(e.nome).replace(/\s+/g, ' ').trim(),
    saldo: Number(e.saldo) || 0, data: texto(e.data), lote: texto(e.lote), explica: texto(e.explica),
  })).sort((a, b) => ordem(a) - ordem(b)) : null;
  const resumo = (d.resumo || {}) as Record<string, unknown>;
  return { codigo: Number(d.codigo) || 0, empresa: texto(d.empresa), geradoEm: texto(d.geradoEm), erros, total: Math.max(Number(resumo.erros) || 0, erros?.length || 0) };
}

export const naoFecha = (e: EmpresaConferida) => !!e.erros?.some(x => x.tipo === 'nao-fecha');

/** Só as empresas com erro: as que não fecham primeiro, depois as com mais erros, depois o código. */
export function empresasComErro(lista: readonly EmpresaConferida[]): EmpresaConferida[] {
  return lista.filter(e => e.total > 0).sort((a, b) => Number(naoFecha(b)) - Number(naoFecha(a)) || b.total - a.total || a.codigo - b.codigo);
}

/** Nos exemplos: empresas e erros inventados. */
export function errosDeExemplo(): EmpresaConferida[] {
  const geradoEm = '2026-12-07T07:40:00.000Z';
  const doc = (i: number, erros?: Partial<ErroDoBalancete>[]) => empresaConferida({ codigo: 9001 + i, empresa: 'EMPRESA DE EXEMPLO ' + (i + 1), geradoEm, ...(erros ? { erros, resumo: { erros: erros.length } } : {}) });
  return [
    doc(0, [
      { tipo: 'clientes', titulo: 'Cliente credor', conta: 10234, nome: 'CLIENTE DE EXEMPLO LTDA', saldo: 500, explica: 'O cliente está credor em 500,00: recebeu mais do que vendeu. Confira no razão se falta lançar uma nota de venda ou se o recebimento é de outro cliente.' },
      { tipo: 'despesas', titulo: 'Despesa credora', conta: 31305, nome: 'ENERGIA ELÉTRICA', saldo: 82.4, explica: 'A despesa está credora em 82,40, e despesa fica devedora. Confira se o lançamento foi invertido ou se o estorno entrou na conta errada.' },
    ]),
    doc(1, [
      { tipo: 'caixa', titulo: 'Caixa credor', conta: 101, nome: 'CAIXA GERAL', saldo: 1250, explica: 'O caixa está credor em 1.250,00: saiu mais dinheiro do que entrou. Confira se um pagamento lançado no caixa saiu do banco ou se falta uma venda à vista.' },
      { tipo: 'sem-contrapartida', titulo: 'Débito sem crédito', conta: 40231, nome: 'FORNECEDOR DE EXEMPLO ME', saldo: -320.15, data: '2026-11-12', lote: '00017', explica: 'Este lançamento tem só o débito. Abra o lote 00017 do dia 12/11 no Alterdata e complete a conta do crédito.' },
      { tipo: 'nao-fecha', titulo: 'Débito e crédito não batem', saldo: -320.15, explica: 'O mês tem 320,15 a mais de débito. Complete os lançamentos sem contrapartida listados abaixo.' },
    ]),
    doc(2, []),
    doc(3),
  ];
}
