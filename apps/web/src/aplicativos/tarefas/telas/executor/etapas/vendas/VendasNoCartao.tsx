// A etapa Vendas no cartão (Vitor, 06/11/2026: "o Conciliadorzinho também, ele vai estar se a empresa vender por cartões,
// depois da Conferência fiscal"): o Conciliadorzinho inteiro aqui dentro, sem o site dele. As etapas do passo a passo
// (Bandeiras, o extrato de cada bandeira, Notas, Contas, Totais, Arquivos) ficam nas abas do cabeçalho.
import { empresas } from '@nads/core';
import { LOGOS_BANDEIRAS } from '@nads/ui';
import { useEffect, useState } from 'react';
import { BANDEIRAS_DE_TESTE } from '../../../../etapas/conciliadorzinho/casca/dadosDeTeste';
import { useTesteDaTela } from '../../../../etapas/conciliadorzinho/casca/useTesteDaTela';
import { maquininhaCompleta, useMaquininhaDaEtapa, usePrimeiraVez, type Maquininha } from './useVendasNoCartao';
import { LugarDasAcoes, TopoProvider } from '../../../../../../comum/topo';
import { useCascaConciliador } from '../../../../etapas/conciliadorzinho/casca/useCascaConciliador';
import { SessaoProvider, useSessao } from '../../../../etapas/conciliadorzinho/casca/sessao';
import { Arquivos } from '../../../../etapas/conciliadorzinho/telas/arquivos/Arquivos';
import { Bandeiras } from '../../../../etapas/conciliadorzinho/telas/bandeiras/Bandeiras';
import { Contas } from '../../../../etapas/conciliadorzinho/telas/contas/Contas';
import { Extrato } from '../../../../etapas/conciliadorzinho/telas/extrato/Extrato';
import { Notas } from '../../../../etapas/conciliadorzinho/telas/notas/Notas';
import { Totais } from '../../../../etapas/conciliadorzinho/telas/totais/Totais';
import { useAbasDaEtapa, useEtapaAberta, useRequisitosDaEtapa } from '../contexto';

/** As contas de teste das bandeiras de teste (o ⚡ da primeira vez; nada vai para o banco). */
const MAQUININHA_DE_TESTE: Maquininha = { bandeiras: BANDEIRAS_DE_TESTE, contas: { cielo: '90657', getnet: '90658' } };

/**
 * A primeira vez da etapa (Vitor, 21/12/2026: "Na hora, primeira vez, ao inves de ir em cadastro, pede ja o usuario para registrar
 * as bandeiras e colocar a conta contabil... ao inves de tentar adivinhar no balancete"; "Usuario colocou vc ja deixa no cadastro"):
 * as logos para marcar, a conta de cada bandeira marcada e Salvar, que grava no Cadastro da empresa.
 */
function PrimeiraVez({ atual, onTeste }: { atual: Maquininha; onTeste: (m: Maquininha) => void }) {
  const e = useEtapaAberta();
  const vm = usePrimeiraVez(e.nome, e.codigo, atual);
  useAbasDaEtapa([], () => {});
  useRequisitosDaEtapa({ pronto: true, faltam: [], semCheckAoVer: true });
  useTesteDaTela([{ id: 'bandeiras', rotulo: 'Bandeiras e contas de teste (Cielo e Getnet)', fazer: () => onTeste(MAQUININHA_DE_TESTE) }]);
  return (
    <section>
      {/* o Salvar na mesma linha do título (21/12/2026: "deixa alinhado com o outro texto") */}
      <header className="topbar" style={{ alignItems: 'baseline' }}>
        <div><h2 className="page-title">Bandeiras da maquininha</h2></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
          <LugarDasAcoes />
          {/* o Salvar em cima, à direita, como as outras telas (21/12/2026: "superior direito... tira esse negocio de falta conta") */}
          <button className="btn btn-primary" type="button" disabled={!vm.pode} onClick={() => { void vm.salvar(); }}>{vm.salvando ? 'Salvando…' : 'Salvar no cadastro'}</button>
        </div>
      </header>
      <p className="hint" style={{ margin: '0 0 16px' }}>Marque as bandeiras da maquininha desta empresa e a conta contábil de cada uma. Fica gravado no Cadastro da empresa para as próximas competências.</p>
      <div className="cfg-linhas">
        <div className="cfg-linha">
          <div className="cfg-linha-texto"><span className="cfg-linha-titulo">Bandeiras</span></div>
          <div className="cfg-linha-controle">
            <div className="bandeira-grid compacta">
              {vm.todas.map(b => {
                const marcada = vm.marcada(b.id);
                return (
                  <label key={b.id} className={'bandeira-opcao' + (marcada ? ' on' : '')} title={b.nome + (marcada ? ': marcada' : '')}>
                    <input type="checkbox" className="sr-only" checked={marcada} onChange={x => vm.marcar(b.id, x.target.checked)} />
                    <span className="bandeira-logo" aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGOS_BANDEIRAS[b.id] }} />
                    <span className="bandeira-nome">{b.nome}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
        {vm.marcadas.map(b => {
          const nome = vm.nomeDaConta(b.id);
          const digitada = !!vm.conta(b.id).trim();
          return (
            <div className="cfg-linha" key={b.id}>
              <div className="cfg-linha-texto">
                <span className="cfg-linha-titulo">Conta contábil da {b.nome}</span>
                {digitada && (nome
                  ? <span className="cfg-linha-desc">{nome}</span>
                  : vm.temPlano && <span className="cfg-linha-aviso">Essa conta não está no balancete da empresa.</span>)}
              </div>
              <div className="cfg-linha-controle">
                <input type="text" inputMode="numeric" autoComplete="off" placeholder="ex: 90657" aria-label={'Conta contábil da ' + b.nome}
                  value={vm.conta(b.id)} onChange={x => vm.setConta(b.id, x.target.value)} style={{ width: 140 }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** A conta de cada bandeira vem do Cadastro da empresa (21/12/2026), quando a tela ainda não tem. */
function useContasDoCadastro(contas: Maquininha['contas'] | undefined) {
  const s = useSessao();
  useEffect(() => {
    if (!contas) return;
    const faltam = s.estado.bandeiras.filter(b => !s.estado.dados[b]?.conta.trim() && contas[b as keyof typeof contas]);
    if (!faltam.length) return;
    s.mudar(e => {
      const dados = { ...e.dados };
      for (const b of faltam) { const d = dados[b] || { arquivos: [], conta: '' }; if (!d.conta.trim()) dados[b] = { ...d, conta: contas[b as keyof typeof contas] || '' }; }
      return { ...e, dados };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contas, s.estado.bandeiras.join(',')]);
}

function Tela({ contas }: { contas?: Maquininha['contas'] }) {
  const s = useSessao();
  useContasDoCadastro(contas);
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

function Pagina({ contas }: { contas?: Maquininha['contas'] }) {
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
      <Tela contas={contas} />
    </section>
  );
}

export function VendasNoCartao() {
  const e = useEtapaAberta();
  const empresa = { nome: e.nome, codigo: e.codigo };
  const rota = empresas.rotaDaEmpresa({ ...empresa, regime: '' });
  // as bandeiras e as contas do Cadastro (a novidade 'bandeiras-no-cadastro'; Vitor, 21/12/2026): sem a tela Bandeiras; faltando
  // alguma, a primeira vez pede aqui mesmo e grava no Cadastro. O ⚡ põe as de teste só na tela.
  const doCadastro = useMaquininhaDaEtapa(e.nome, e.codigo);
  const [teste, setTeste] = useState<Maquininha | null>(null);
  if (doCadastro === null) return null;
  const m = teste || doCadastro;
  if (m && !maquininhaCompleta(m)) return <TopoProvider><PrimeiraVez atual={m} onTeste={setTeste} /></TopoProvider>;
  const chave = rota + (m ? '|' + m.bandeiras.join(',') : '');
  return (
    // key = empresa (e as bandeiras do Cadastro): trocar começa do zero (nada é guardado)
    <SessaoProvider key={chave} empresa={empresa} rota={rota} meses={e.periodo?.length ? e.periodo : e.meses} bandeiras={m?.bandeiras}>
      <TopoProvider>
        <Pagina contas={m?.contas} />
      </TopoProvider>
    </SessaoProvider>
  );
}
