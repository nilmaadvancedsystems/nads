// A etapa Vendas no cartão (Vitor, 06/11/2026: "o Conciliadorzinho também, ele vai estar se a empresa vender por cartões,
// depois da Conferência fiscal"): o Conciliadorzinho inteiro aqui dentro, sem o site dele. As etapas do passo a passo
// (Bandeiras, o extrato de cada bandeira, Notas, Contas, Totais, Arquivos) ficam nas abas do cabeçalho.
import { empresas } from '@nads/core';
import { useEffect } from 'react';
import { contaDaBandeira } from '../../../../etapas/conciliadorzinho/casca/contaDaBandeira';
import { BANDEIRAS_DE_TESTE } from '../../../../etapas/conciliadorzinho/casca/dadosDeTeste';
import { useTesteDaTela } from '../../../../etapas/conciliadorzinho/casca/useTesteDaTela';
import { useBandeirasDaEtapa, usePlanoDasBandeiras } from './useVendasNoCartao';
import { LugarDasAcoes, TopoProvider } from '../../../../../../comum/topo';
import { useCascaConciliador } from '../../../../etapas/conciliadorzinho/casca/useCascaConciliador';
import { comBandeiras, SessaoProvider, useSessao } from '../../../../etapas/conciliadorzinho/casca/sessao';
import { Arquivos } from '../../../../etapas/conciliadorzinho/telas/arquivos/Arquivos';
import { Bandeiras } from '../../../../etapas/conciliadorzinho/telas/bandeiras/Bandeiras';
import { Contas } from '../../../../etapas/conciliadorzinho/telas/contas/Contas';
import { Extrato } from '../../../../etapas/conciliadorzinho/telas/extrato/Extrato';
import { Notas } from '../../../../etapas/conciliadorzinho/telas/notas/Notas';
import { Totais } from '../../../../etapas/conciliadorzinho/telas/totais/Totais';
import { useAbasDaEtapa, useEtapaAberta, useRequisitosDaEtapa } from '../contexto';

/** Sem bandeira no Cadastro (a novidade 'bandeiras-no-cadastro'): diz onde marcar; o ⚡ põe as de teste só na tela. */
function SemBandeiras() {
  const s = useSessao();
  useTesteDaTela([{ id: 'bandeiras', rotulo: 'Bandeiras de teste (Cielo e Getnet)', fazer: () => { s.mudar(e => comBandeiras(e, BANDEIRAS_DE_TESTE)); s.definirEtapa(`extrato-${BANDEIRAS_DE_TESTE[0]}`); } }]);
  return (
    <div className="card" style={{ padding: 16 }}>
      <p style={{ margin: 0 }}>Esta empresa ainda não tem as bandeiras da maquininha no cadastro.</p>
      <p className="hint" style={{ margin: '8px 0 0' }}>Marque no Cadastro da empresa › Particularidades › Contábil › Receitas, em Possui maquininha › Bandeiras.</p>
    </div>
  );
}

/** A conta de cada bandeira pelo nome no plano (o balancete), quando a tela ainda não tem (Vitor, 21/12/2026). */
function useContasPeloPlano() {
  const s = useSessao();
  const plano = usePlanoDasBandeiras(s.empresa.nome, s.empresa.codigo);
  useEffect(() => {
    if (!s.doCadastro || !plano.length) return;
    const faltam = s.estado.bandeiras.filter(b => !s.estado.dados[b]?.conta.trim() && contaDaBandeira(b, plano));
    if (!faltam.length) return;
    s.mudar(e => {
      const dados = { ...e.dados };
      for (const b of faltam) { const d = dados[b] || { arquivos: [], conta: '' }; if (!d.conta.trim()) dados[b] = { ...d, conta: contaDaBandeira(b, plano)?.codigo || '' }; }
      return { ...e, dados };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plano, s.estado.bandeiras.join(','), s.doCadastro]);
}

function Tela() {
  const s = useSessao();
  useContasPeloPlano();
  if (s.doCadastro && !s.estado.bandeiras.length) return <SemBandeiras />;
  // etapa que saiu da lista (trocou as bandeiras) ou ainda travada: a última possível
  const atual = s.lista.find(x => x.id === s.etapa && s.podeAbrir(x.id)) || s.lista[Math.min(s.estado.alcancada, s.lista.length - 1)];
  if (atual.bandeira) return <Extrato key={atual.bandeira} bandeira={atual.bandeira} />;
  switch (atual.id) {
    case 'bandeiras': return <Bandeiras />;
    case 'notas': return <Notas />;
    case 'contas': return <Contas />;
    case 'totais': return <Totais />;
    case 'arquivos': return <Arquivos />;
    default: return null;
  }
}

function Pagina() {
  const vm = useCascaConciliador();
  useAbasDaEtapa(vm.abas, vm.onAba);
  const sessao = useSessao();
  // como antes, a etapa não trava o Próximo: a pessoa confere e segue; o check de etapa vista só com a conciliação feita
  useRequisitosDaEtapa({ pronto: true, faltam: [], semCheckAoVer: !sessao.estado.resultado });
  return (
    <section>
      <header className="topbar">
        <div><h2 className="page-title">{vm.titulo}</h2></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {vm.temArquivos && <button className="btn btn-outline" type="button" onClick={() => { void vm.cancelar(); }}>Cancelar</button>}
          <LugarDasAcoes />
        </div>
      </header>
      {vm.etapaDeTotal && <p className="page-eyebrow" style={{ marginBottom: 12 }}>{vm.etapaDeTotal}</p>}
      <Tela />
    </section>
  );
}

export function VendasNoCartao() {
  const e = useEtapaAberta();
  const empresa = { nome: e.nome, codigo: e.codigo };
  const rota = empresas.rotaDaEmpresa({ ...empresa, regime: '' });
  // as bandeiras do Cadastro (a novidade 'bandeiras-no-cadastro'; Vitor, 21/12/2026: "pode tirar daqui"): sem a tela Bandeiras
  const bandeiras = useBandeirasDaEtapa(e.nome, e.codigo);
  if (bandeiras === null) return null;
  const chave = rota + (bandeiras ? '|' + bandeiras.join(',') : '');
  return (
    // key = empresa (e as bandeiras do Cadastro): trocar começa do zero (nada é guardado)
    <SessaoProvider key={chave} empresa={empresa} rota={rota} meses={e.periodo?.length ? e.periodo : e.meses} bandeiras={bandeiras}>
      <TopoProvider>
        <Pagina />
      </TopoProvider>
    </SessaoProvider>
  );
}
