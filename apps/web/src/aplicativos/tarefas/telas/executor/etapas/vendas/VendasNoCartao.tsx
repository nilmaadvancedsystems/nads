// A etapa Vendas no cartão (Vitor, 06/11/2026: "o Conciliadorzinho também, ele vai estar se a empresa vender por cartões,
// depois da Conferência fiscal"): o Conciliadorzinho inteiro aqui dentro, sem o site dele. As etapas do passo a passo
// (Bandeiras, o extrato de cada bandeira, Notas, Contas, Totais, Arquivos) ficam nas abas do cabeçalho.
import { empresas } from '@nads/core';
import { LOGOS_BANDEIRAS } from '@nads/ui';
import { useEffect, useState } from 'react';
import { BANDEIRAS_DE_TESTE } from '../../../../etapas/conciliadorzinho/casca/dadosDeTeste';
import { useTesteDaTela } from '../../../../etapas/conciliadorzinho/casca/useTesteDaTela';
import { maquininhaCompleta, segmentosDa, useMaquininhaDaEtapa, usePrimeiraVez, type Maquininha } from './useVendasNoCartao';
import { LugarDasAcoes, TopoProvider } from '../../../../../../comum/topo';
import { useCascaConciliador } from '../../../../etapas/conciliadorzinho/casca/useCascaConciliador';
import { SessaoProvider, useSessao } from '../../../../etapas/conciliadorzinho/casca/sessao';
import { Arquivos } from '../../../../etapas/conciliadorzinho/telas/arquivos/Arquivos';
import { Bandeiras } from '../../../../etapas/conciliadorzinho/telas/bandeiras/Bandeiras';
import { Contas } from '../../../../etapas/conciliadorzinho/telas/contas/Contas';
import { Extrato } from '../../../../etapas/conciliadorzinho/telas/extrato/Extrato';
import { ExtratosDasBandeiras } from '../../../../etapas/conciliadorzinho/telas/extratos/ExtratosDasBandeiras';
import { Notas } from '../../../../etapas/conciliadorzinho/telas/notas/Notas';
import { Totais } from '../../../../etapas/conciliadorzinho/telas/totais/Totais';
import { useAbasDaEtapa, useEtapaAberta, useRequisitosDaEtapa } from '../contexto';

/** As contas de teste das bandeiras de teste (o ⚡ da primeira vez; nada vai para o banco). */
const MAQUININHA_DE_TESTE: Maquininha = {
  bandeiras: BANDEIRAS_DE_TESTE, contas: { cielo: '90657', getnet: '90658' }, fiscal: { segmentos: ['comercio'] }, contasDeVendas: { comercio: '40101' },
  taxas: '32032', caixa: '10101', prestaServico: false,
};

/** Uma linha de conta da primeira vez: o título, o nome da conta no plano (ou o aviso de que não está) e a caixa do código. */
function LinhaDeConta({ titulo, valor, nome, temPlano, exemplo, onMudar }: {
  titulo: string; valor: string; nome: string | null; temPlano: boolean; exemplo: string; onMudar: (v: string) => void;
}) {
  return (
    <div className="cfg-linha">
      <div className="cfg-linha-texto">
        <span className="cfg-linha-titulo">{titulo}</span>
        {!!valor.trim() && (nome
          ? <span className="cfg-linha-desc">{nome}</span>
          : temPlano && <span className="cfg-linha-aviso">Essa conta não está no balancete da empresa.</span>)}
      </div>
      <div className="cfg-linha-controle">
        <input type="text" inputMode="numeric" autoComplete="off" placeholder={'ex: ' + exemplo} aria-label={titulo}
          value={valor} onChange={x => onMudar(x.target.value)} style={{ width: 140 }} />
      </div>
    </div>
  );
}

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
        <div><h2 className="page-title">Cadastro da maquininha</h2></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
          <LugarDasAcoes />
          {/* o Salvar em cima, à direita, como as outras telas (21/12/2026: "superior direito... tira esse negocio de falta conta") */}
          <button className="btn btn-primary" type="button" disabled={!vm.pode} onClick={() => { void vm.salvar(); }}>{vm.salvando ? 'Salvando…' : 'Salvar no cadastro'}</button>
        </div>
      </header>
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
        {vm.marcadas.map(b => (
          <LinhaDeConta key={b.id} titulo={'Conta contábil da ' + b.nome} valor={vm.conta(b.id)} nome={vm.nomeDaConta(b.id)} temPlano={vm.temPlano}
            exemplo="90657" onMudar={v => vm.setConta(b.id, v)} />
        ))}
        {/* o segmento da empresa (o do Fiscal) e a conta de vendas de cada um (21/12/2026: "Peca para colocar as vendas em cada um deles") */}
        {vm.mostrarSegmento && (
          <div className="cfg-linha">
            <div className="cfg-linha-texto"><span className="cfg-linha-titulo">Segmento</span></div>
            <div className="cfg-linha-controle">
              <span className="cfg-chips">
                {vm.segmentos.map(x => {
                  const on = vm.segmentoMarcado(x.id);
                  return <button key={x.id} type="button" className={'chip-f' + (on ? ' on' : '')} aria-pressed={on} onClick={() => vm.marcarSegmento(x.id)}>{x.rotulo}</button>;
                })}
              </span>
            </div>
          </div>
        )}
        {vm.segmentosMarcados.map(x => (
          <LinhaDeConta key={x.id} titulo={'Conta de vendas · ' + x.rotulo} valor={vm.contaDeVendas(x.id)} nome={vm.nomeDaContaDeVendas(x.id)}
            temPlano={vm.temPlano} exemplo="40101" onMudar={v => vm.setContaDeVendas(x.id, v)} />
        ))}
        {/* as contas que a etapa Contas contábeis pedia, agora aqui (Vitor, 21/12/2026: "pede tudo nessa primeira, pra ja ficar gravado") */}
        <LinhaDeConta titulo="Conta de taxas da maquininha" valor={vm.taxas} nome={vm.nomeDe(vm.taxas)} temPlano={vm.temPlano} exemplo="32032" onMudar={vm.setTaxas} />
        <LinhaDeConta titulo="Conta do caixa" valor={vm.caixa} nome={vm.nomeDe(vm.caixa)} temPlano={vm.temPlano} exemplo="10101" onMudar={vm.setCaixa} />
      </div>
    </section>
  );
}

/**
 * A conta de cada bandeira, os segmentos e a conta de vendas de cada um vêm do Cadastro da empresa (21/12/2026), quando a tela
 * ainda não tem.
 */
function useDoCadastro(m: Maquininha | null | undefined, codigo: number | null) {
  const s = useSessao();
  const contas = m?.contas;
  const taxas = m?.taxas || '';
  const caixa = m?.caixa || '';
  const segmentos = m ? segmentosDa(m, codigo).map(id => ({
    id, rotulo: empresas.cadastro.SEGMENTOS_FISCAIS.find(x => x.id === id)?.rotulo || id, conta: m.contasDeVendas[id] || '',
  })).filter(x => x.conta) : [];
  const chaveSeg = segmentos.map(x => x.id + ':' + x.conta).join(',');
  useEffect(() => {
    if (!contas) return;
    const faltam = s.estado.bandeiras.filter(b => !s.estado.dados[b]?.conta.trim() && contas[b as keyof typeof contas]);
    const mudaSeg = chaveSeg !== s.estado.segmentos.map(x => x.id + ':' + x.conta).join(',');
    const ct = s.estado.contas;
    const mudaContas = !!(taxas && !ct.taxas.trim()) || !!(caixa && ct.caixaPadrao === null);
    if (!faltam.length && !mudaSeg && !mudaContas) return;
    s.mudar(e => {
      const dados = { ...e.dados };
      for (const b of faltam) { const d = dados[b] || { arquivos: [], conta: '' }; if (!d.conta.trim()) dados[b] = { ...d, conta: contas[b as keyof typeof contas] || '' }; }
      return {
        ...e, dados,
        ...(mudaSeg ? { segmentos } : {}),
        // as contas da conciliação vêm do Cadastro (21/12/2026: sem a etapa Contas contábeis)
        contas: {
          ...e.contas,
          vendas: e.contas.vendas.trim() || segmentos[0]?.conta || '',
          taxas: e.contas.taxas.trim() || taxas,
          ...(e.contas.caixaPadrao === null && caixa ? { caixaPadrao: caixa === '10101', caixa } : {}),
        },
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contas, chaveSeg, taxas, caixa, s.estado.bandeiras.join(',')]);
}

function Tela({ maquininha, codigo }: { maquininha?: Maquininha | null; codigo: number | null }) {
  const s = useSessao();
  useDoCadastro(maquininha, codigo);
  // etapa que saiu da lista (trocou as bandeiras) ou ainda travada: a última possível
  const atual = s.lista.find(x => x.id === s.etapa && s.podeAbrir(x.id)) || s.lista[Math.min(s.estado.alcancada, s.lista.length - 1)];
  if (atual.bandeira) return <Extrato key={atual.bandeira} bandeira={atual.bandeira} />;
  switch (atual.id) {
    case 'bandeiras': return <Bandeiras />;
    case 'extratos': return <ExtratosDasBandeiras />;
    case 'notas': return <Notas />;
    case 'contas': return <Contas />;
    case 'totais': return <Totais />;
    case 'arquivos': return <Arquivos />;
    default: return null;
  }
}

function Pagina({ maquininha, codigo }: { maquininha?: Maquininha | null; codigo: number | null }) {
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
      <Tela maquininha={maquininha} codigo={codigo} />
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
  if (m && !maquininhaCompleta(m, e.codigo)) return <TopoProvider><PrimeiraVez atual={m} onTeste={setTeste} /></TopoProvider>;
  const chave = rota + (m ? '|' + m.bandeiras.join(',') : '');
  return (
    // key = empresa (e as bandeiras do Cadastro): trocar começa do zero (nada é guardado)
    <SessaoProvider key={chave} empresa={empresa} rota={rota} meses={e.periodo?.length ? e.periodo : e.meses} bandeiras={m?.bandeiras}>
      <TopoProvider>
        <Pagina maquininha={m} codigo={e.codigo} />
      </TopoProvider>
    </SessaoProvider>
  );
}
