// A janela flutuante de uma empresa no Cadastro, por cima da lista: no topo, "‹ Empresas" (voltar), a empresa
// e o ✕; na lateral, as abas dela; no meio, a aba aberta. Esc fecha; clicar fora não fecha (pedido do Vitor, 06/11/2026).
// A mesma janela abre pelo cartão da empresa no cabeçalho (27/10/2026: "era pra seguir o layout do cadastro"), por cima
// da tela e sem mexer no endereço (local); para quem não mexe no Cadastro, só a aba Dados da empresa, com o que veio
// de fora (soLeitura), sem editar nada.
import { BotaoFechar, Icone, useEntradaAnimada, useIndicador, useJanela } from '@nads/ui';
import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { ContasBancarias } from '../bancos/ContasBancarias';
import { ContasPadrao } from '../contas-padrao/ContasPadrao';
import { AreaDoClienteDaEmpresa, ContatoDaEmpresa, DadosDaEmpresa, ParametrosContabeis, ParametrosFiscais, SciDaEmpresa } from '../empresa/DadosDaEmpresa';
import { DocumentosDoFiscal } from '../fiscal/DocumentosDoFiscal';
import { ParcelamentosDaEmpresa } from '../fiscal/ParcelamentosDaEmpresa';
import { HistoricoCadastro } from '../historico/HistoricoCadastro';
import { ObrigacoesDaEmpresa } from '../obrigacoes/ObrigacoesDaEmpresa';
import { PlanoDeContas } from '../plano/PlanoDeContas';
import { useNovidade } from '../../../../../comum/novidades';
import { useJanelaDaEmpresa } from './useJanelaDaEmpresa';
import { SenhasNoCadastro } from '../../senhas/SenhasNoCadastro';
import { CodigoDoSimplesNoCadastro } from '../../senhas/CodigoDoSimplesNoCadastro';
import { LinkDoClienteNaEmpresa } from '../../area-cliente/LinkDoClienteNaEmpresa';
import { ABRIR_A_CONVERSA } from '../../../../../comum/abrirWhatsapp';

/**
 * Uma parte das Particularidades (o Contábil, o Fiscal) que abre e fecha no clique do título; começa fechada. Com a novidade
 * 'particularidades-abertas' (21/12/2026: "deixa sem o dropdown, nao gostei"), sempre aberta, com o título em cima.
 */
function DropdownDasParticularidades({ titulo, children }: { titulo: string; children: ReactNode }) {
  const aberta = useNovidade('particularidades-abertas');
  if (aberta) return (
    <section className="cad-particularidades-aberta">
      <h3 className="cad-particularidades-aberta-titulo">{titulo}</h3>
      {children}
    </section>
  );
  return (
    <details className="cad-particularidades-parte">
      <summary className="cad-particularidades-grupo"><Icone nome="chevronRight" className="cad-particularidades-seta" />{titulo}</summary>
      <div className="cad-particularidades-corpo">{children}</div>
    </details>
  );
}

function Aba({ rota, aba, simples, verContabil }: { rota: string; aba: string; simples: boolean; verContabil: boolean }) {
  switch (aba) {
    // o código de acesso do Simples à mostra em cima dos dados (03/11/2026: "aparecer no cadastro como informação facil")
    case 'empresa': return <><CodigoDoSimplesNoCadastro rota={rota} simples={simples} /><DadosDaEmpresa rota={rota} /></>;
    case 'contabil': return <><SciDaEmpresa rota={rota} /><ParametrosContabeis rota={rota} /></>;
    // o Contato e a Área do Cliente em abas à parte (26/11/2026: "Contato e area do cliente em menu separado")
    case 'contato': return <ContatoDaEmpresa rota={rota} />;
    case 'area-cliente': return <AreaDoClienteDaEmpresa rota={rota} />;
    // os dois Parâmetros numa aba só (26/11/2026): em primeiro o SCI ("nao e contabil nem fiscal, pode deixar em primeiro de
    // todos"); depois o do Contábil (para quem vê o Contábil) e o do Fiscal, cada um num dropdown ("Coloca um dropdown")
    case 'particularidades': return (
      <>
        <SciDaEmpresa rota={rota} />
        {verContabil && <DropdownDasParticularidades titulo="Contábil"><ParametrosContabeis rota={rota} /></DropdownDasParticularidades>}
        <DropdownDasParticularidades titulo="Fiscal"><ParametrosFiscais rota={rota} /></DropdownDasParticularidades>
      </>
    );
    case 'obrigacoes': return <ObrigacoesDaEmpresa rota={rota} />;
    case 'fiscal': return <ParametrosFiscais rota={rota} />;
    case 'fiscal-docs': return <DocumentosDoFiscal rota={rota} />;
    case 'parcelamentos': return <ParcelamentosDaEmpresa rota={rota} />;
    case 'simples': return simples ? <SenhasNoCadastro rota={rota} parte="simples" /> : <DadosDaEmpresa rota={rota} />;
    case 'plano': return <PlanoDeContas rota={rota} />;
    case 'contas-padrao': return <ContasPadrao rota={rota} />;
    case 'historico': return <HistoricoCadastro rota={rota} />;
    case 'senhas': return <SenhasNoCadastro rota={rota} />;
    default: return <ContasBancarias rota={rota} />;
  }
}

/**
 * O que falta no cadastro, numa linha no topo da aba Empresa (13/10/2026; enxuto depois: "achei com muita informação"):
 * o placar e os itens que faltam, cada um levando à aba dele. Completo, some.
 */
function ResumoDoCadastro({ vm }: { vm: ReturnType<typeof useJanelaDaEmpresa> }) {
  const r = vm.resumo;
  if (!r.carregado || r.completos === r.itens.length) return null;
  const faltam = r.itens.filter(i => !i.tem);
  return (
    <div className="cad-resumo-linha">
      <span className="cad-resumo-barra" aria-hidden="true"><span style={{ width: Math.round((r.completos / r.itens.length) * 100) + '%' }} /></span>
      <b>Cadastro {r.completos}/{r.itens.length}</b>
      <span className="fraco">Falta:</span>
      {faltam.map(i => (
        <button key={i.id} type="button" className="cad-resumo-falta" onClick={e => { if (i.aba !== vm.aba) vm.irPara(i.aba); else e.currentTarget.closest('.cad-janela')?.querySelector('[data-resumo="' + i.id + '"]')?.scrollIntoView({ block: 'center' }); }}
          title={i.aba !== vm.aba ? 'Abrir ' + i.rotulo : 'Ir para ' + i.rotulo}>{i.rotulo}</button>
      ))}
    </div>
  );
}

export function JanelaDaEmpresa({ rota, aba, local, soLeitura }: {
  rota: string; aba: string;
  local?: { irPara: (id: string) => void; fechar: () => void };
  /** quem não mexe no Cadastro: no lugar das abas, só esta (a Dados da empresa, sem editar) */
  soLeitura?: ReactNode;
}) {
  const vm = useJanelaDaEmpresa(rota, aba, local);
  const abas = soLeitura ? vm.abas.filter(a => a.id === 'empresa').map(a => ({ ...a, ativa: true, pendente: 0 })) : vm.abas;
  const { fechar } = vm;

  // a página de trás não rola com a janela aberta
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = antes; };
  }, []);
  // revisão da UI, 16/10/2026: Esc, foco preso e o foco de volta pela peça useJanela (antes, um Esc à mão por janela)
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  // 19/12/2026: abrir o WhatsApp daqui (o Conversar do Contato) fecha esta janela, como no Entregas e na Tarefa: aberta por baixo
  // dele, ela prendia o Tab e levava o foco dos campos do WhatsApp para os do Cadastro, escondidos atrás. A de uma aba escondida fica.
  useEffect(() => {
    const sair = () => { const el = janela.current; if (el && !el.closest('[data-aba-escondida],[data-janela-escondida]')) fechar(); };
    window.addEventListener(ABRIR_A_CONVERSA, sair);
    return () => window.removeEventListener(ABRIR_A_CONVERSA, sair);
  }, [fechar]);

  // a aba ativa: o fundo e a barrinha deslizam até ela; o conteúdo da aba chega do jeito do app
  const abasInd = useIndicador<HTMLElement>('.cad-janela-aba.ativa', [vm.aba], 'fundo');
  const conteudoDaAba = useEntradaAnimada<HTMLDivElement>(null, [vm.aba], 'repetida');

  return (
    // data-volta-para: ao fechar, a janela encolhe de volta para a linha desta empresa na lista (mesmo aberta por link)
    <div className="cad-janela-fundo" data-volta-para={!local && vm.empresa.codigo != null ? '[data-empresa="' + vm.empresa.codigo + '"]' : undefined}>
      <div ref={janela} className="cad-janela" role="dialog" aria-modal="true" aria-label={'Cadastro de ' + vm.nomeNaTela}>
        <header className="cad-janela-topo">
          {!local && (
            <button type="button" className="btn btn-ghost" onClick={fechar} title="Voltar para a lista de empresas">
              <Icone nome="chevronLeft" />Empresas
            </button>
          )}
          <span className="cad-janela-empresa">
            <b className="num">{vm.empresa.codigo ?? '—'}</b>
            <span className="cad-janela-nome">{vm.nomeNaTela}</span>
            {vm.regime && <span className="badge badge-neutral cad-regime">{vm.regime}</span>}
            {vm.resumo.cnpj && <span className="fraco num">{vm.resumo.cnpj}</span>}
          </span>
          <BotaoFechar onClick={fechar} />
        </header>
        <div className="cad-janela-corpo">
          <nav ref={abasInd} className="cad-janela-abas com-indicador" aria-label="Abas da empresa">
            {abas.map((a, i) => (
              <Fragment key={a.id}>
                {/* o nome do grupo, quando muda (Dados · Bancos · Contabilidade · Acessos · Registro) */}
                {(i === 0 || abas[i - 1].grupo !== a.grupo) && <span className="cad-janela-grupo">{a.grupo}</span>}
                <button type="button" className={'cad-janela-aba' + (a.ativa ? ' ativa' : '')} aria-current={a.ativa ? 'page' : undefined}
                  onClick={() => vm.irPara(a.id)} title={a.pendente ? (a.pendente === 1 ? 'Falta 1 item' : 'Faltam ' + a.pendente + ' itens') : undefined}>
                  <Icone nome={a.icone} />{a.rotulo}
                  {a.pendente > 0 && <span className="cad-janela-pendente" aria-label={'faltam ' + a.pendente}>{a.pendente}</span>}
                </button>
              </Fragment>
            ))}
          </nav>
          <div ref={conteudoDaAba} className="cad-janela-conteudo">
            {/* o título da página, como no Notion: "Contábil · Parâmetros" */}
            {vm.abaAberta && <h2 className="cfg-titulo">{vm.abaAberta.grupo !== 'Empresa' && <span className="fraco">{vm.abaAberta.grupo} · </span>}{vm.abaAberta.rotulo}</h2>}
            {soLeitura ? <><CodigoDoSimplesNoCadastro rota={rota} simples={vm.simples} />{soLeitura}</> : <>
              {vm.aba === 'empresa' && <ResumoDoCadastro vm={vm} />}
              <Aba rota={rota} aba={vm.aba} simples={vm.simples} verContabil={vm.verContabil} />
              {/* o link da Área do Cliente (Vitor, 16/10/2026): gerar, copiar, WhatsApp, trocar e revogar */}
              {vm.aba === 'area-cliente' && vm.empresa.codigo != null && <LinkDoClienteNaEmpresa codigo={vm.empresa.codigo} nome={vm.empresa.nome} />}
            </>}
          </div>
        </div>
      </div>
    </div>
  );
}
