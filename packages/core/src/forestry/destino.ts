// A conta de destino de cada nota. O CFOP não decide (o 1556 já foi para peças, obra e floresta) e cada filial tem as contas
// dela, então a sugestão é por empresa: o histórico do fornecedor no ano, a categoria do Aegro nas notas já lançadas e, por
// último, a conta da mesma família que a empresa mais usa. Testada em 08/12/2026 nas notas de 08 a 10/2026, cada uma fora da
// própria conta: o fornecedor sempre na mesma conta (3 ou mais) acertou 299 de 309; a "alta" e a "boa", 101 de 111.
import { cruzar, idsDasNotas } from './cruzar';
import { semAcento } from './planilha';
import type { BaseDoAlterdata, Certeza, LinhaDoAegro, NotaDoAlterdata, TipoDaNota } from './tipos';

type Conta = Map<string, number>;
const somar = (m: Map<string, Conta>, chave: string, conta: string, q: number) => { const c = m.get(chave) || m.set(chave, new Map()).get(chave)!; c.set(conta, (c.get(conta) || 0) + q); };
const total = (c?: Conta) => (c ? [...c.values()].reduce((a, b) => a + b, 0) : 0);
export const maior = (c?: Conta): [string, number] => (c && c.size ? [...c].reduce((a, b) => (b[1] > a[1] ? b : a)) : ['', 0]);
const semZero = (c: string) => c.replace(/^0+/, '');

/** A categoria do Aegro e o nome da conta da mesma família. */
const FAMILIAS: readonly (readonly [RegExp, RegExp])[] = [
  [/^4\.2\.12\.8|^4\.1\.5|^4\.2\.15\.1|^4\.2\.10\.7/, /COMBUSTIVE.*LUBRIF/], [/^4\.2\.12\.[679]/, /PECAS.*VEICULOS/],
  [/^4\.1\.6\.[126]/, /^PECAS\s+E ACESSORIOS$|PECAS PARA MANUT/], [/^4\.2\.4\.4/, /HONORARIO.*CONTAB/], [/^4\.2\.8\.1/, /SISTEMA/],
  [/^4\.1\.9\.2|^4\.2\.2\.3/, /INTERNET/], [/^4\.1\.9\.1|^4\.2\.2\.2/, /ENERGIA/], [/^4\.1\.8\.19|^4\.2\.2\.(7|11)/, /GENEROS/], [/EPI/, /EPI|EQUIPAMENTOS? DE PROTECAO/],
  [/^4\.2\.2\.8/, /EXPEDIENTE/], [/^4\.2\.2\.6/, /LIMPEZA/], [/^4\.1\.3\.1/, /^FERRAMENTAS/], [/^4\.1\.1\./, /FLORESTA.* EM FORMACAO/],
  [/^4\.4\.8\.3/, /CASA DE BOMBA/], [/^4\.4\.8\.2/, /TANQUE/], [/^4\.4\.3\.4/, /OBRA EM ANDAMENTO - INFRAESTRUTURA/], [/^4\.4\.8\.1/, /CONJUNTO DE IRRIGACAO/],
];

/** As categorias da nota, da maior para a menor (pela base das contas; sem ela, pela do extrato). */
export function categoriasDaNota(linhas: readonly LinhaDoAegro[]): { nome: string; valor: number }[] {
  const base = linhas.some(l => l.base === 'conta') ? 'conta' : 'extrato';
  const m = new Map<string, number>();
  for (const l of linhas) if (l.base === base) for (const c of l.categorias) m.set(c.nome, (m.get(c.nome) || 0) + c.valor);
  return [...m].map(([nome, valor]) => ({ nome, valor: Math.round(valor * 100) / 100 })).sort((a, b) => b.valor - a.valor);
}

export interface Sugestao { conta: string; certeza: Certeza; porque: string; /** o fornecedor foi sempre para esta conta */ sempre: boolean }

export interface Memoria {
  descricao(empresa: number, conta: string): string;
  contaDoFornecedor(empresa: number, cnpj: string): { conta: string; duvida: boolean };
  historico(empresa: number, cnpj: string, tipo: TipoDaNota): { conta: string; vezes: number }[];
  /** as contas em que a empresa mais lança nota deste tipo */ contasDaEmpresa(empresa: number, tipo: TipoDaNota): string[];
  /** o histórico padrão de costume: o do fornecedor naquela conta; sem ele, o da conta; '' = nenhum */ historicoDe(empresa: number, cnpj: string, tipo: TipoDaNota, conta: string): string;
  /** os históricos padrão da empresa, os mais usados primeiro */ historicos(empresa: number): { codigo: string; nome: string; vezes: number }[];
  textoDoHistorico(codigo: string): string;
  sugerir(n: Pick<NotaDoAlterdata, 'e' | 'f' | 't'>, categoria: string): Sugestao;
}

/** anteriores: as notas dos meses de trás, já lançadas (ensinam a categoria pelas que também estão na planilha). */
export function criarMemoria(base: BaseDoAlterdata, anteriores: readonly NotaDoAlterdata[], planilha: readonly LinhaDoAegro[]): Memoria {
  const nomes = new Map(base.contas.map(c => [c[0] + '|' + semZero(c[1]), c[3]]));
  const descricao = (e: number, conta: string) => nomes.get(base.planos[e] + '|' + semZero(conta)) || '';
  const porFornecedor = new Map<string, Conta>(), porEmpresa = new Map<string, Conta>(), porCategoria = new Map<string, Conta>(), credito = new Map<string, Conta>();
  for (const [e, f, t, conta, q] of base.historico) if (/^\d+$/.test(conta)) { somar(porFornecedor, e + '|' + f + '|' + t, conta, q); somar(porEmpresa, e + '|' + t, conta, q); }
  for (const [plano, f, conta, q] of base.fornecedores) somar(credito, plano + '|' + f, conta, q);
  // os históricos padrão; o de 6 dígitos fica de fora, porque na planilha o código vai como número e viraria outro
  const padroes = (base.historicos || []).filter(h => h[1].length <= 5);
  const textos = new Map(padroes.map(h => [semZero(h[1]), h[2]]));
  const textoDoHistorico = (codigo: string) => textos.get(semZero(codigo)) || '';
  // não se sugere o que tem lacuna para preencher ("?", "<>") nem o de pagamento e adiantamento: numa nota, foi erro de lançamento
  const sugerivel = (codigo: string) => { const x = textoDoHistorico(codigo); return !!x && !/[?<>]/.test(x) && !/PAGAMENTO|\bPAGO\b|ADIANTAMENTO/.test(semAcento(x)) && !['251', '252'].includes(codigo); };
  const histDaConta = new Map<string, Conta>(), histDoFornecedor = new Map<string, Conta>(), histDaEmpresa = new Map<string, Conta>();
  for (const [e, t, conta, h, q] of base.usoHistorico || []) if (h) { somar(histDaConta, e + '|' + t + '|' + semZero(conta), semZero(h), q); somar(histDaEmpresa, String(e), semZero(h), q); }
  for (const [e, f, t, h, q] of base.histFornecedor || []) if (h) somar(histDoFornecedor, e + '|' + f + '|' + t, semZero(h), q);
  const lancadas = anteriores.filter(n => /^\d+$/.test(n.d) && !/aproximado|parcial/.test(n.k));
  const cruzadas = cruzar(lancadas, planilha);
  const ids = idsDasNotas(lancadas);
  for (const n of lancadas) {
    const x = cruzadas.get(ids.get(n)!);
    if (x?.como === 'numero') somar(porCategoria, n.e + '|' + n.t + '|' + categoriasDaNota(x.linhas)[0]?.nome, n.d, 1);
  }
  // a lista de cada empresa uma vez só (a tela pede uma por nota, a cada tecla; 10/12/2026)
  const daEmpresa = new Map<string, string[]>();
  return {
    descricao,
    contaDoFornecedor(e, f) {
      const c = credito.get(base.planos[e] + '|' + f);
      const [conta, q] = maior(c);
      return { conta, duvida: !!conta && q < 0.8 * total(c) };
    },
    historico: (e, f, t) => [...(porFornecedor.get(e + '|' + f + '|' + t) || [])].map(([conta, vezes]) => ({ conta, vezes })).sort((a, b) => b.vezes - a.vezes),
    contasDaEmpresa(e, t) {
      const k = e + '|' + t;
      let contas = daEmpresa.get(k);
      if (!contas) { contas = [...(porEmpresa.get(k) || [])].sort((a, b) => b[1] - a[1]).map(c => c[0]); daEmpresa.set(k, contas); }
      return contas;
    },
    textoDoHistorico,
    historicoDe(e, f, t, conta) {
      const daConta = histDaConta.get(e + '|' + t + '|' + semZero(conta));
      const doFornecedor = f === 'PF' ? undefined : histDoFornecedor.get(e + '|' + f + '|' + t);
      // o do fornecedor só vale se a conta também o usa: trocar peças por obra troca o histórico
      const [h] = maior(new Map([...(doFornecedor || [])].filter(([x]) => daConta?.has(x) && sugerivel(x))));
      return h || maior(new Map([...(daConta || [])].filter(([x]) => sugerivel(x))))[0];
    },
    historicos(e) {
      const usos = histDaEmpresa.get(String(e));
      return padroes.map(h => ({ codigo: semZero(h[1]), nome: h[2], vezes: usos?.get(semZero(h[1])) || 0 }))
        .sort((a, b) => b.vezes - a.vezes || a.nome.localeCompare(b.nome, 'pt-BR'));
    },
    sugerir({ e, f, t }, categoria) {
      const hf = f === 'PF' ? undefined : porFornecedor.get(e + '|' + f + '|' + t);
      const [a, qa] = maior(hf);
      const tf = total(hf);
      const sempre = !!a && hf!.size === 1 && tf >= 3;
      const dizer = (conta: string, certeza: Certeza, porque: string): Sugestao => ({ conta, certeza, porque, sempre });
      if (!categoria) return sempre ? dizer(a, 'boa', 'O fornecedor foi sempre para esta conta') : dizer(a, 'conferir', a ? 'A conta mais usada do fornecedor' : '');
      const hc = porCategoria.get(e + '|' + t + '|' + categoria);
      const [b, qb] = maior(hc);
      const familia = FAMILIAS.find(x => x[0].test(categoria))?.[1];
      const daEmpresa = porEmpresa.get(e + '|' + t);
      const naFamilia = (conta: string) => !!familia && familia.test(semAcento(descricao(e, conta)));
      let daFamilia = '';
      if (familia && (t === 'NF' || /^4\.2\.4\.4|^4\.2\.8\.1/.test(categoria))) daFamilia = maior(new Map([...(daEmpresa || [])].filter(([conta]) => naFamilia(conta))))[0];
      // o serviço tomado costuma ir para uma conta só em cada filial
      if (t === 'SERV' && !daFamilia) { const [x, q] = maior(daEmpresa); if (q >= 0.6 * total(daEmpresa)) daFamilia = x; }
      const combina = !!a && (a === b || a === daFamilia || naFamilia(a));
      if (combina && tf >= 2 && qa === tf) return dizer(a, 'alta', 'O fornecedor e a categoria dão a mesma conta');
      if (sempre) return dizer(a, 'boa', 'O fornecedor foi sempre para esta conta');
      if (combina) return dizer(a, qa / tf >= 0.6 ? 'boa' : 'conferir', 'O fornecedor e a categoria dão a mesma conta');
      if (daFamilia && daFamilia === b) return dizer(b, a ? 'conferir' : 'boa', 'A conta desta categoria na empresa');
      if (b && !a && qb >= 2 && qb / total(hc) >= 0.75) return dizer(b, 'boa', 'A conta desta categoria na empresa');
      if (daFamilia || b) return dizer(daFamilia || b, 'conferir', 'Pela categoria da planilha');
      return dizer(a, 'conferir', a ? 'A conta mais usada do fornecedor' : '');
    },
  };
}
