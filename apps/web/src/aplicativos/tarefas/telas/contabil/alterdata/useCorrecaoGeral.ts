// ViewModel da Correção geral da empresa (07/12/2026): lê os meses guardados, o que o robô achou e o que já foi decidido; a área e
// a conta abertas são da tela. O próximo que falta abre sozinho depois de cada decisão.
import { empresas, tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { competenciasDaTela } from '../../../casca/navegacao';
import { MESES_LADO_A_LADO, montarCorrecao, proximoItem, SEM_CORRECAO, type AreaId, type CorrecaoGuardada, type Item } from '../../../dados/correcaoGeral';
import { caminhoDaConta, linhaDoTempo, problemasDe, textoParaMandar, type EmpresaConferida } from '../../../dados/errosDoBalancete';
import { useAlterdata, useRepo } from '../../../dados/repo';

const menosMeses = (c: string, n: number) => { const x = Number(c.slice(0, 4)) * 12 + Number(c.slice(5, 7)) - 1 - n; return Math.floor(x / 12) + '-' + String((x % 12) + 1).padStart(2, '0'); };
type Lido = { chave: string; historico: readonly EmpresaConferida[]; erro: string };
type Decisao = { chave: string; valor: CorrecaoGuardada; podeGuardar: boolean };

export function useCorrecaoGeral(codigo: number, competencia: string) {
  const alterdata = useAlterdata();
  const { toast } = useRetorno();
  const [vez, setVez] = useState(0);
  const [lido, setLido] = useState<Lido | null>(null);
  const [decisao, setDecisao] = useState<Decisao | null>(null);
  const [area, setArea] = useState<AreaId | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const chave = codigo + '|' + competencia + '|' + vez;

  useEffect(() => {
    let vale = true;
    alterdata.historicoDosErros(codigo, competencia).then(
      historico => { if (vale) setLido({ chave, historico, erro: '' }); },
      (e: unknown) => { if (vale) setLido({ chave, historico: [], erro: (e as { code?: string })?.code === 'permission-denied' ? 'Você não tem acesso a esses dados no banco.' : e instanceof Error ? e.message : String(e) }); },
    );
    // sem acesso às decisões, a correção aparece do mesmo jeito; só não dá para decidir
    alterdata.correcao(codigo, competencia).then(
      valor => { if (vale) setDecisao({ chave, valor, podeGuardar: true }); },
      () => { if (vale) setDecisao({ chave, valor: SEM_CORRECAO, podeGuardar: false }); },
    );
    return () => { vale = false; };
  }, [alterdata, codigo, competencia, chave]);

  const competencias = Array.from({ length: MESES_LADO_A_LADO }, (_, i) => menosMeses(competencia, MESES_LADO_A_LADO - 1 - i));
  const balancetes = competencias.map(c => alterdata.balancete(codigo, c));
  const pronto = lido?.chave === chave && decisao?.chave === chave && balancetes.every(b => b.carregado);
  const historico = lido?.chave === chave ? lido.historico : [];
  const guardada = decisao?.chave === chave ? decisao.valor : SEM_CORRECAO;
  const conferida = historico.find(h => h.competencia === competencia) || null;
  const meses = balancetes.map(b => b.dados);
  const atual = meses[meses.length - 1];
  const nomeDoMes = (c: string) => new Date(Number(c.slice(0, 4)), Number(c.slice(5, 7)) - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
  const correcao = montarCorrecao({ conferida, meses, guardada, mesAntes: nomeDoMes(competencias[competencias.length - 2]) });

  // abre no primeiro que falta
  const primeiro = correcao.itens.find(i => !i.aceite) || null;
  const areaAberta = correcao.areas.find(a => a.id === (area ?? primeiro?.area ?? 'fecha'))!;
  const idAberto = aberto ?? areaAberta.itens.find(i => !i.aceite)?.id ?? '';

  const abrir = (i: Item | null) => { if (i) { setArea(i.area); setAberto(i.id); } else setAberto(''); };
  const guardar = async (mudar: (c: CorrecaoGuardada) => CorrecaoGuardada) => {
    setGuardando(true);
    try {
      // lê de novo antes: outra pessoa pode ter decidido outra conta
      const nova = mudar(await alterdata.correcao(codigo, competencia));
      await alterdata.guardarCorrecao(codigo, competencia, nova);
      setDecisao({ chave, valor: nova, podeGuardar: true });
      return true;
    } catch { toast('Não consegui guardar. Tente de novo.'); return false; } finally { setGuardando(false); }
  };
  const assinado = () => ({ por: alterdata.quem(), em: new Date().toISOString() });

  return {
    carregando: !pronto,
    erro: (lido?.chave === chave && lido.erro) || balancetes[balancetes.length - 1].erro,
    tentarDeNovo: () => setVez(v => v + 1),
    rotulo: t.rotuloCompetencia(competencia),
    competencias,
    nomeDoMes,
    temBalancete: !!atual,
    conferida,
    /** a lista do robô parou em 300: ainda não dá para dizer que acabou */
    cortada: !!conferida?.erros && conferida.total > conferida.erros.length,
    ...correcao,
    areaAberta,
    setArea: (a: AreaId) => { setArea(a); setAberto(null); },
    aberto: idAberto,
    alternar: (id: string) => { setArea(areaAberta.id); setAberto(idAberto === id ? '' : id); },
    proximo: (id: string) => proximoItem(correcao.itens, id),
    abrir,
    /** os últimos meses guardados, com a quantidade de erros de cada um */
    linha: [...historico].sort((a, b) => a.competencia.localeCompare(b.competencia)).slice(-12).map(h => ({ mes: h.competencia, erros: h.erros ? problemasDe(h.erros).length : null })),
    detalhe: (i: Item) => i.problema && ({
      ...i.problema,
      tempo: linhaDoTempo(i.problema, historico, competencia),
      caminho: atual && i.problema.erro.conta != null ? caminhoDaConta(i.problema.erro, atual) : null,
    }),
    doMes: (n: number) => meses[n],
    podeGuardar: !!decisao?.podeGuardar,
    guardando,
    aceitar: async (i: Item, motivo: string) => {
      const proximo = proximoItem(correcao.itens, i.id);
      if (await guardar(c => ({ ...c, aceites: { ...c.aceites, [i.id]: { motivo, saldo: i.saldo, ...assinado() } } }))) abrir(proximo);
    },
    desfazer: (i: Item) => guardar(c => ({ concluida: null, aceites: Object.fromEntries(Object.entries(c.aceites).filter(([k]) => k !== i.id)) })),
    concluida: correcao.faltam ? null : guardada.concluida,
    concluir: async () => { if (await guardar(c => ({ ...c, concluida: assinado() }))) toast('Correção concluída.'); },
    reabrir: () => guardar(c => ({ ...c, concluida: null })),
    copiar: (empresa: string) => {
      const abertos = correcao.itens.filter(i => !i.aceite);
      const erros = abertos.flatMap(i => (i.problema ? [i.problema.erro, ...i.problema.lancamentos] : []));
      const contas = correcao.areas.flatMap(a => a.contas);
      const conferir = abertos.filter(i => i.grau === 'conferir').map(i => {
        const c = contas.find(x => x.item === i)!.conta;
        return '- ' + (c.reduzida > 0 ? c.reduzida + ' ' : '') + c.descricao + ': ' + i.titulo.toLowerCase();
      });
      const cabeca = codigo + ' · ' + empresa + '\n' + competencia.slice(5, 7) + '/' + competencia.slice(0, 4) + '\n';
      const texto = [erros.length ? textoParaMandar({ codigo, competencia, empresa, geradoEm: '', total: erros.length, erros }) : cabeca, ...(conferir.length ? ['', 'Conferir (pode estar certo):', ...conferir] : [])].join('\n');
      void navigator.clipboard.writeText(texto).then(() => toast('Correções copiadas.'), () => toast('Não consegui copiar.'));
    },
  };
}
export type ProblemaNaTela = NonNullable<ReturnType<ReturnType<typeof useCorrecaoGeral>['detalhe']>>;

/** A página da empresa: a empresa pela rota e o mês no endereço (?competencia=2026-11). */
export function useMesNaEmpresa() {
  const { empresa: rota = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const pedida = params.get('competencia') || '';
  return {
    e: empresas.empresaPelaRota(useRepo().listarEmpresas(), rota),
    competencia: /^\d{4}-\d{2}$/.test(pedida) ? pedida : competenciasDaTela(1)[0],
    ir: (c: string) => { if (c) setParams(p => { const n = new URLSearchParams(p); n.set('competencia', c); return n; }, { replace: true }); },
  };
}
