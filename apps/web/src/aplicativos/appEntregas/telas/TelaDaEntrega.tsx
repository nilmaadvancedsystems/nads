// A entrega em tela cheia no app (01/12/2026, 2ª versão): a mesma parada do nads (useJanelaDaParada — os documentos e a
// edição, o lembrete, entregue ou não, o motivo num toque, o Pix do honorário, quem recebeu, a assinatura, "não assinou", a
// foto, o lugar, o link do cliente, remover da rota), desenhada como tela de app: o topo com Voltar, as seções em cartões, o
// "Entregue / Não entregue" num seletor grande e o botão de confirmar sempre embaixo, ao alcance do dedo. Só o Diretor (e o
// admin) confirma entrega (06/11/2026); os outros veem a entrega só para ler, como no site.
import { entregas } from '@nads/core';
import { BotaoAcao, CampoAssinatura, Icone } from '@nads/ui';
import { useState, type ReactNode } from 'react';
import { ehDiretor } from '../../tarefas/casca/navegacao';
import { useOperador } from '../../tarefas/casca/operador';
import { JanelaDaEntregaFeita } from '../../tarefas/telas/entregas/JanelasDoCliente';
import { useJanelaDaParada } from '../../tarefas/telas/entregas/useJanelaDaParada';
import { useQr } from '../../tarefas/telas/entregas/useQr';
import { vibrar } from '../dados/aparelho';
import { MesComSetas } from './pecas';

type Entrega = ReturnType<typeof entregas.entregaDoDocumento>;

export function TelaDaEntrega({ entrega, assinatura }: { entrega: Entrega; assinatura?: { assinatura: string; recebedor: string } }) {
  const diretor = ehDiretor(useOperador().operador);
  if (!diretor) return <JanelaDaEntregaFeita entrega={entrega} nome={entrega.clienteNome} clienteId={entrega.clienteId || null} voltar={null} />;
  return <Tela entrega={entrega} assinatura={assinatura} />;
}

/** A moldura das telas cheias do app: o topo com Voltar e o título, o corpo que rola e o pé preso embaixo. */
export function TelaCheia({ titulo, sub, voltar, acao, pe, children }: { titulo: string; sub?: string; voltar: () => void; acao?: ReactNode; pe?: ReactNode; children: ReactNode }) {
  return (
    <div className="appx-tela" role="dialog" aria-modal="true" aria-label={titulo}>
      <header className="appx-tela-topo">
        <button type="button" className="appx-botao-redondo" aria-label="Voltar" onClick={voltar}><Icone nome="chevronLeft" /></button>
        <div className="appx-tela-titulo"><h2>{titulo}</h2>{sub && <p>{sub}</p>}</div>
        {acao}
      </header>
      <div className="appx-tela-corpo">{children}</div>
      {pe && <footer className="appx-tela-pe">{pe}</footer>}
    </div>
  );
}

/** "Entregue | Não entregue": o seletor grande do topo da entrega. */
export function EntregueOuNao({ falha, mudar }: { falha: boolean; mudar: (v: boolean) => void }) {
  return (
    <div className="appx-escolha" role="radiogroup" aria-label="Como foi a entrega">
      <button type="button" role="radio" aria-checked={!falha} className={!falha ? 'ok ativa' : ''} onClick={() => { vibrar('leve'); mudar(false); }}><Icone nome="checkCircle" />Entregue</button>
      <button type="button" role="radio" aria-checked={falha} className={falha ? 'falha ativa' : ''} onClick={() => { vibrar('leve'); mudar(true); }}><Icone nome="alert" />Não entregue</button>
    </div>
  );
}

/** A foto: um quadro grande que abre a câmera; com a foto, ela mesma e "Tirar outra". */
export function QuadroDaFoto({ id, rotulo, foto, anexar, tirar, erro }: { id: string; rotulo: string; foto: string | null; anexar: (f: File[]) => void; tirar: () => void; erro?: string }) {
  return (
    <section className="appx-secao">
      <h3>{rotulo}</h3>
      {foto ? (
        <div className="appx-foto">
          <img src={foto} alt="Foto da entrega" />
          <button type="button" className="appx-botao-claro" onClick={tirar}><Icone nome="x" />Tirar outra</button>
        </div>
      ) : (
        <label className="appx-foto-vazia" htmlFor={id}>
          <Icone nome="camera" />
          <b>Tirar foto</b>
          <span>a câmera abre (ou escolha da galeria)</span>
          <input id={id} type="file" accept="image/*" capture="environment" onChange={ev => { const l = Array.from(ev.target.files || []); ev.target.value = ''; if (l.length) anexar(l); }} />
        </label>
      )}
      {erro && <p className="appx-erro"><Icone nome="alert" />{erro}</p>}
    </section>
  );
}

/** Os motivos num toque e o texto livre de "não entregue". */
export function MotivoDaFalha({ id, motivos, marcado, usar, texto, mudar, erro }: { id: string; motivos: readonly string[]; marcado: string; usar: (m: string) => void; texto: string; mudar: (v: string) => void; erro?: string }) {
  return (
    <section className="appx-secao">
      <h3>O que aconteceu</h3>
      <div className="appx-chips">{motivos.map(m => <button key={m} type="button" className={'appx-chip' + (marcado === m ? ' ativa' : '')} onClick={() => usar(m)}>{m}</button>)}</div>
      <textarea id={id} className="appx-campo" rows={3} value={texto} onChange={ev => mudar(ev.target.value)} placeholder="Ex.: estabelecimento fechado, ninguém atendeu…" />
      {erro && <p className="appx-erro"><Icone nome="alert" />{erro}</p>}
    </section>
  );
}

/** Quem recebeu: o campo e os nomes de sempre num toque. */
export function QuemRecebeu({ id, valor, mudar, sugeridos }: { id: string; valor: string; mudar: (v: string) => void; sugeridos: readonly string[] }) {
  return (
    <section className="appx-secao">
      <h3><label htmlFor={id}>Quem recebeu</label></h3>
      <input id={id} className="appx-campo" type="text" autoComplete="off" value={valor} onChange={ev => mudar(ev.target.value)} placeholder="Nome de quem assinou pelo cliente" />
      {sugeridos.length > 0 && <div className="appx-chips">{sugeridos.map(n => <button key={n} type="button" className={'appx-chip' + (valor === n ? ' ativa' : '')} onClick={() => mudar(n)}>{n}</button>)}</div>}
    </section>
  );
}

function Tela({ entrega, assinatura }: { entrega: Entrega; assinatura?: { assinatura: string; recebedor: string } }) {
  const vm = useJanelaDaParada(entrega, assinatura);
  const e = vm.entrega;
  const qrPix = useQr(vm.pixCodigo, 180);
  return (
    <TelaCheia titulo={e.clienteNome || 'Entrega'} sub={vm.sub} voltar={vm.fechar}
      acao={vm.podeEditar ? <button type="button" className="appx-botao-redondo perigo" aria-label="Remover da rota" onClick={() => void vm.removerDaRota()}><Icone nome="lixeira" /></button> : undefined}
      pe={<BotaoAcao className={'appx-botao-grande' + (vm.falha ? ' falha' : '')} carregando={vm.salvando} textoCarregando="Salvando…" onClick={() => { vibrar('leve'); void vm.confirmar(); }}>
        <Icone nome={vm.falha ? 'alert' : 'check'} />{vm.rotuloDoBotao}
      </BotaoAcao>}>

      {vm.dica && <p className="appx-dica"><Icone nome="lampada" />{vm.dica}.</p>}

      <section className="appx-secao">
        <h3>Documentos{vm.podeEditar && !vm.edicao && <button type="button" className="appx-link" onClick={vm.abrirEdicao}><Icone nome="lapis" />Editar</button>}</h3>
        {!vm.edicao ? <div className="appx-chips">{vm.fichas.map((f, i) => <span key={i} className="appx-ficha">{f}</span>)}</div> : (
          <EdicaoNoCelular vm={vm} />
        )}
      </section>

      {vm.lembretes.length > 0 && (
        <section className="appx-aviso-amarelo" role="note">
          <Icone nome="sino" />
          <div><b>Pra falar com o cliente</b>{vm.lembretes.map((t, i) => <p key={i}>{t}</p>)}</div>
        </section>
      )}

      <EntregueOuNao falha={vm.falha} mudar={vm.setFalha} />

      {vm.falha ? (
        <MotivoDaFalha id="appx-falha" motivos={vm.motivos} marcado={vm.motivoMarcado} usar={vm.usarMotivo} texto={vm.motivoFalha} mudar={vm.setMotivoFalha} erro={vm.erros.motivo} />
      ) : (
        <>
          {vm.soHonorario && (
            <section className="appx-secao">
              <label className="appx-interruptor"><span><b>Pagamento via Pix</b><small>o cliente paga o honorário na hora</small></span>
                <input type="checkbox" role="switch" checked={vm.pix} onChange={ev => vm.setPix(ev.target.checked)} /></label>
              {vm.pix && (
                <div className="appx-pix">
                  <input className="appx-campo" type="text" inputMode="decimal" placeholder="Valor (R$ 0,00)" aria-label="Valor do honorário" value={vm.pixValor} onChange={ev => vm.setPixValor(ev.target.value)} />
                  {vm.pixSemChave ? <p className="appx-suave">Sem chave Pix cadastrada em Escritório.</p> : qrPix && (
                    <div className="appx-pix-qr">
                      <img src={qrPix} alt="QR do Pix do escritório" width={180} height={180} />
                      <p className="appx-suave">{vm.pixSub}</p>
                      <button type="button" className="appx-botao-claro" onClick={() => void vm.copiarPix(vm.pixCodigo)}><Icone nome="copiar" />Copiar código Pix</button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          <QuemRecebeu id="appx-recebedor" valor={vm.recebedor} mudar={vm.setRecebedor} sugeridos={vm.sugeridos} />

          <section className="appx-secao">
            <h3>Assinatura</h3>
            {!vm.semAssinatura && (
              <>
                <div className="appx-assinatura">
                  <CampoAssinatura valor={vm.assinatura} onMudar={vm.setAssinatura} altura={220} telaCheia rotulo="Assinatura de quem recebeu"
                    textoPronta={vm.doCelular ? 'Assinado no celular do cliente.' : 'Assinatura colhida.'} />
                </div>
                <button type="button" className="appx-botao-claro" onClick={vm.assinarNoCelular}><Icone nome="celular" />Assinar no celular do cliente</button>
              </>
            )}
            <label className="appx-interruptor"><span><b>Entreguei, mas não assinou</b><small>a foto vale como comprovante</small></span>
              <input type="checkbox" role="switch" checked={vm.semAssinatura} onChange={ev => vm.setSemAssinatura(ev.target.checked)} /></label>
            {vm.semAssinatura && <textarea className="appx-campo" rows={2} value={vm.motivoSemAssinatura} onChange={ev => vm.setMotivoSemAssinatura(ev.target.value)} placeholder="Por que não assinou (opcional): deixei na portaria…" aria-label="Por que não assinou" />}
            {vm.erros.assinatura && <p className="appx-erro"><Icone nome="alert" />{vm.erros.assinatura}</p>}
          </section>
        </>
      )}

      <QuadroDaFoto id={'appx-foto-' + e.id} rotulo={vm.rotuloDaFoto} foto={vm.foto} anexar={fs => void vm.anexarFoto(fs)} tirar={vm.tirarFoto} erro={vm.erros.foto} />

      <p className="appx-lugar"><Icone nome="mapaPin" />{vm.localizacao}</p>

      {vm.linkDoCliente && <LinkDoCliente link={vm.linkDoCliente} />}
    </TelaCheia>
  );
}

/** O link do cliente (o QR só é desenhado ao abrir). */
function LinkDoCliente({ link }: { link: string }) {
  const [aberto, setAberto] = useState(false);
  const qr = useQr(aberto ? link : '', 220);
  return (
    <section className="appx-secao">
      <button type="button" className="appx-botao-claro" aria-expanded={aberto} onClick={() => setAberto(a => !a)}><Icone nome="qrCode" />{aberto ? 'Esconder o link do cliente' : 'Mostrar o link do cliente'}</button>
      {aberto && qr && <img className="appx-qr" src={qr} alt="QR do link do cliente" width={220} height={220} />}
    </section>
  );
}

type VmDaParada = ReturnType<typeof useJanelaDaParada>;

function somarMes(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

/** Editar os documentos e a competência da parada (quem pôs na rota, ou o admin): o mês, a região, os documentos em pílulas,
 * o "Outro", os valores, o funcionário, os documentos a mais da parada e Salvar / Cancelar. */
function EdicaoNoCelular({ vm }: { vm: VmDaParada }) {
  const ed = vm.edicao;
  if (!ed) return null;
  const linhas = [...vm.tipos.filter(t => ed.marcados.includes(t.chave)).map(t => ({ rotulo: t.rotulo, semValor: !!t.semValor, pedeFuncionario: !!t.pedeFuncionario })),
    ...(ed.outro.trim() ? [{ rotulo: ed.outro.trim(), semValor: false, pedeFuncionario: false }] : [])].filter(l => !l.semValor);
  return (
    <div className="appx-edicao">
      <span className="appx-rotulo">Competência</span>
      <MesComSetas mes={entregas.rotuloDaCompetencia(ed.competencia)} anterior={() => vm.mudarEdicao({ competencia: somarMes(ed.competencia, -1) })} proximo={() => vm.mudarEdicao({ competencia: somarMes(ed.competencia, 1) })} />
      <span className="appx-rotulo">Região da rota</span>
      <div className="appx-chips">{vm.zonas.map(z => <button key={z.valor} type="button" aria-pressed={ed.zona === z.valor} className={'appx-chip' + (ed.zona === z.valor ? ' ativa' : '')} onClick={() => vm.mudarEdicao({ zona: ed.zona === z.valor ? '' : z.valor })}>{z.rotulo}</button>)}</div>
      <span className="appx-rotulo">Documentos entregues</span>
      <div className="appx-chips">{vm.tipos.map(t => {
        const on = ed.marcados.includes(t.chave);
        return <button key={t.chave} type="button" aria-pressed={on} className={'appx-chip' + (on ? ' ativa' : '')}
          onClick={() => vm.mudarEdicao({ marcados: on ? ed.marcados.filter(k => k !== t.chave) : [...ed.marcados, t.chave] })}>{t.rotulo}</button>;
      })}</div>
      <input className="appx-campo" type="text" value={ed.outro} onChange={e => vm.mudarEdicao({ outro: e.target.value })} placeholder="Outro documento (opcional): contrato social, procuração…" aria-label="Outro documento" />
      {linhas.length > 0 && (
        <>
          <span className="appx-rotulo">Valores</span>
          <ul className="appx-docs">{linhas.map(l => (
            <li key={l.rotulo}>
              <div className="appx-doc">
                <b className="appx-doc-nome">{l.rotulo}</b>
                <input className="appx-campo appx-doc-valor" type="text" inputMode="decimal" placeholder="R$ 0,00" aria-label={'Valor de ' + l.rotulo} value={ed.valores[l.rotulo] || ''}
                  onChange={e => vm.mudarEdicao({ valores: { ...ed.valores, [l.rotulo]: e.target.value } })} />
              </div>
              {l.pedeFuncionario && <input className="appx-campo" type="text" placeholder="Nome do funcionário" aria-label={'Nome do funcionário para ' + l.rotulo} value={ed.funcionarios[l.rotulo] || ''}
                onChange={e => vm.mudarEdicao({ funcionarios: { ...ed.funcionarios, [l.rotulo]: e.target.value } })} />}
            </li>
          ))}</ul>
        </>
      )}
      {ed.aMais.length > 0 && (
        <>
          <span className="appx-rotulo">Também nesta parada</span>
          <ul className="appx-docs">{ed.aMais.map((a, k) => (
            <li key={k}><div className="appx-doc">
              <b className="appx-doc-nome">{a.tipo}{a.funcionario ? ' · ' + a.funcionario : ''}</b>
              <input className="appx-campo appx-doc-valor" type="text" inputMode="decimal" placeholder="R$ 0,00" aria-label={'Valor de ' + a.tipo} value={a.valor} onChange={e => vm.mudarValorAMais(k, e.target.value)} />
              <button type="button" className="appx-botao-redondo perigo" aria-label={'Tirar ' + a.tipo + ' da parada'} onClick={() => vm.tirarAMais(k)}><Icone nome="x" /></button>
            </div></li>
          ))}</ul>
        </>
      )}
      <div className="appx-dia-extras">
        <button type="button" className="appx-botao-claro" onClick={vm.cancelarEdicao}>Cancelar</button>
        <BotaoAcao className="appx-botao-grande" carregando={vm.salvandoEdicao} textoCarregando="Salvando…" onClick={() => { vibrar('leve'); void vm.salvarEdicao(); }}><Icone nome="check" />Salvar</BotaoAcao>
      </div>
    </div>
  );
}
