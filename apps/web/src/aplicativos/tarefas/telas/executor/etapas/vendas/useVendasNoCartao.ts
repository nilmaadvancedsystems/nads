// ViewModel da etapa Vendas no cartão: as bandeiras da maquininha e a conta contábil de cada uma, no Cadastro da empresa (a novidade
// 'bandeiras-no-cadastro'; Vitor, 21/12/2026: "bandeiras, eu acho que deveria estar no cadastro da empresa"; "pede ja o usuario para
// registrar as bandeiras e colocar a conta contabil... ao inves de tentar adivinhar no balancete"). Sem a novidade, undefined: a tela
// Bandeiras de antes; com ela e o Cadastro ainda carregando, null.
import { empresas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useCallback, useMemo, useState } from 'react';
import { useContabilDaEmpresa } from '../../../../../../comum/contabilDaEmpresa';
import { useNovidade } from '../../../../../../comum/novidades';
import { useOperador } from '../../../../casca/operador';
import { useGravarCadastro, useMaquininhaDoCartao, type MaquininhaDoCartao } from '../../../../dados/repo';
import { useContasDoBalancete } from '../../../../etapas/conferencia/importadosNaEtapa';

export type Maquininha = MaquininhaDoCartao;
type Bandeira = empresas.cadastro.BandeiraDoCartao;
type Segmento = empresas.cadastro.SegmentoFiscal;

/** Os segmentos que valem (o do Cadastro ou o da planilha do Fiscal); sem o Serviço quando o Cadastro diz que a empresa não presta
 * serviço (Vitor, 21/12/2026: "ela marcando que nao presta servico la em cima pode remover direto"). */
export const segmentosDa = (m: Maquininha, codigo: number | null): Segmento[] =>
  (empresas.parametrosFiscaisQueValem(codigo, m.fiscal).valores.segmentos || []).filter(x => !(x === 'servico' && m.prestaServico === false));

/** Os segmentos que a pessoa pode marcar (sem o Serviço quando a empresa não presta serviço). */
const segmentosPossiveis = (m: Maquininha) => empresas.cadastro.SEGMENTOS_FISCAIS.filter(x => !(x.id === 'servico' && m.prestaServico === false));

/**
 * Tem tudo para a etapa: ao menos uma bandeira com a conta, a conta de vendas de cada segmento (ao menos um), a de taxas e a do
 * caixa (Vitor, 21/12/2026: "nessa tela inicial vc ja pede tudo que precisa... o usuario so sai importando e fazendo o fluxo").
 */
export const maquininhaCompleta = (m: Maquininha, codigo: number | null) => {
  const sg = segmentosDa(m, codigo);
  return m.bandeiras.length > 0 && m.bandeiras.every(b => !!m.contas[b]?.trim())
    && sg.length > 0 && sg.every(x => !!m.contasDeVendas[x]?.trim())
    && !!m.taxas.trim() && !!m.caixa.trim();
};

export function useMaquininhaDaEtapa(nome: string, codigo: number | null): Maquininha | null | undefined {
  const doCadastro = useNovidade('bandeiras-no-cadastro');
  const m = useMaquininhaDoCartao(doCadastro ? nome : null, codigo);
  return doCadastro ? m : undefined;
}

/** As contas do plano da empresa (o balancete da Conferência e o dinâmico): só para mostrar o nome da conta digitada. */
function useNomesDasContas(nome: string, codigo: number | null): Map<string, string> {
  const contas = useContasDoBalancete(nome);
  const linhas = useContabilDaEmpresa(nome, codigo).dinamico?.d?.linhas || null;
  return useMemo(() => {
    const nomes = new Map<string, string>();
    for (const c of contas || []) if (c.codigo) nomes.set(c.codigo, c.nome);
    for (const l of linhas || []) if (l.codigo && !nomes.has(l.codigo)) nomes.set(l.codigo, l.descricao);
    return nomes;
  }, [contas, linhas]);
}

/**
 * A primeira vez da etapa: a pessoa marca as bandeiras e digita a conta de cada uma; Salvar grava no Cadastro da empresa (e a
 * etapa segue com elas). Começa com o que o Cadastro já tem.
 */
export function usePrimeiraVez(nome: string, codigo: number | null, atual: Maquininha) {
  const [bandeiras, setBandeiras] = useState<Bandeira[]>(() => [...atual.bandeiras]);
  const [contas, setContas] = useState<Partial<Record<Bandeira, string>>>(() => ({ ...atual.contas }));
  const segmentosDeAntes = segmentosDa(atual, codigo);
  const [segmentos, setSegmentos] = useState<Segmento[]>(() => [...segmentosDeAntes]);
  const [contasDeVendas, setContasDeVendas] = useState<Partial<Record<Segmento, string>>>(() => ({ ...atual.contasDeVendas }));
  const [taxas, setTaxas] = useState(atual.taxas);
  // o caixa já vem 10101 (o padrão do Conciliadorzinho, "O caixa é 10101?"); a pessoa troca se for outro
  const [caixa, setCaixa] = useState(atual.caixa || '10101');
  const [salvando, setSalvando] = useState(false);
  const nomes = useNomesDasContas(nome, codigo);
  const gravar = useGravarCadastro();
  const por = useOperador().operador?.nome || '';
  const { toast } = useRetorno();
  const marcadas = empresas.cadastro.BANDEIRAS_DO_CARTAO.filter(b => bandeiras.includes(b.id));
  const faltaConta = marcadas.filter(b => !empresas.cadastro.contaDaBandeiraLimpa(contas[b.id] || ''));
  const segmentosMarcados = empresas.cadastro.SEGMENTOS_FISCAIS.filter(x => segmentos.includes(x.id));
  const faltaVendas = segmentosMarcados.filter(x => !empresas.cadastro.contaDaBandeiraLimpa(contasDeVendas[x.id] || ''));
  const salvar = useCallback(async () => {
    setSalvando(true);
    try {
      const mudouSegmento = segmentos.length !== segmentosDeAntes.length || segmentos.some(x => !segmentosDeAntes.includes(x));
      await gravar(nome, codigo, c => {
        const agora = new Date();
        let novo = empresas.cadastro.definirMaquininha(c, bandeiras, contas, por, agora);
        if (mudouSegmento) novo = empresas.cadastro.definirParametrosFiscais(novo, { segmentos: empresas.cadastro.SEGMENTOS_FISCAIS.map(x => x.id).filter(x => segmentos.includes(x)) }, por, agora);
        for (const x of segmentos) novo = empresas.cadastro.definirContaDeVendas(novo, x, contasDeVendas[x] || '', por, agora);
        return empresas.cadastro.definirContasDoCartao(novo, { taxas, caixa }, por, agora);
      });
      toast('Tudo da maquininha gravado no Cadastro da empresa.');
    } catch { toast('Não deu para gravar no Cadastro. Tente de novo.'); }
    setSalvando(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gravar, nome, codigo, bandeiras, contas, segmentos, contasDeVendas, taxas, caixa, por, toast]);
  return {
    todas: empresas.cadastro.BANDEIRAS_DO_CARTAO,
    marcada: (b: Bandeira) => bandeiras.includes(b),
    marcar(b: Bandeira, sim: boolean) { setBandeiras(x => (sim ? [...x, b] : x.filter(y => y !== b))); },
    marcadas,
    conta: (b: Bandeira) => contas[b] || '',
    setConta(b: Bandeira, v: string) { setContas(x => ({ ...x, [b]: v.replace(/[^0-9.-]/g, '') })); },
    /** o nome da conta digitada no plano da empresa (só confere; nada é escolhido sozinho) */
    nomeDaConta: (b: Bandeira) => { const c = (contas[b] || '').trim(); return c ? nomes.get(c) ?? null : null; },
    temPlano: nomes.size > 0,
    /** os segmentos (o Segmento do Fiscal) e a conta de vendas de cada um */
    segmentos: segmentosPossiveis(atual),
    // a linha Segmento só quando o Cadastro não diz um só (Vitor, 21/12/2026: "isso so se na empresa tiver mais de um no cadastro"):
    // com um, ele vale direto; sem nenhum, a pessoa escolhe; com mais de um, escolhe entre os do Cadastro
    mostrarSegmento: segmentosDeAntes.length !== 1,
    segmentoMarcado: (x: Segmento) => segmentos.includes(x),
    marcarSegmento(x: Segmento) { setSegmentos(l => (l.includes(x) ? l.filter(y => y !== x) : [...l, x])); },
    segmentosMarcados,
    contaDeVendas: (x: Segmento) => contasDeVendas[x] || '',
    setContaDeVendas(x: Segmento, v: string) { setContasDeVendas(l => ({ ...l, [x]: v.replace(/[^0-9.-]/g, '') })); },
    nomeDaContaDeVendas: (x: Segmento) => { const c = (contasDeVendas[x] || '').trim(); return c ? nomes.get(c) ?? null : null; },
    /** a conta de taxas da maquininha e a do caixa */
    taxas, setTaxas: (v: string) => setTaxas(v.replace(/[^0-9.-]/g, '')),
    caixa, setCaixa: (v: string) => setCaixa(v.replace(/[^0-9.-]/g, '')),
    nomeDe: (conta: string) => { const c = conta.trim(); return c ? nomes.get(c) ?? null : null; },
    pode: marcadas.length > 0 && !faltaConta.length && segmentosMarcados.length > 0 && !faltaVendas.length
      && !!empresas.cadastro.contaDaBandeiraLimpa(taxas) && !!empresas.cadastro.contaDaBandeiraLimpa(caixa) && !salvando,
    salvando,
    salvar,
  };
}
