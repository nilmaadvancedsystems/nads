// As Solicitações da Área do Cliente como uma caixa de entrada (28/12/2026, pelo jeito do Front e do Intercom): um quadro só, a
// lista à esquerda e a conversa (ou a nova solicitação) à direita, separadas por um fio. No celular, uma de cada vez. Só desenha: useChamados.ts.
import './solicitacoes.css';
import { CampoData, CampoEscolha, Icone, MenuSuspenso, formatoPeloNome, type NomeIcone } from '@nads/ui';
import type { areaCliente as ac } from '@nads/core';
import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { Avatar } from '../partes/Avatar';
import { IconeDoArquivo } from '../partes/IconeDoArquivo';
import { LogoDaEmpresa } from '../partes/LogoDaEmpresa';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { MarcaDoEscritorio } from '../partes/MarcaDoEscritorio';
import { Fatos, LinhaDoQuadro, ListaDoQuadro, Quadro } from '../partes/Quadro';
import { Vazio } from '../partes/Vazio';
import { WhatsAppContorno } from '../partes/WhatsAppContorno';
import { FormDoPedido } from './DepartamentoPessoal';
import type { DaCasca } from './useAreaCliente';
import { useChamados } from './useChamados';

const VAZIO_DO_FILTRO: Record<string, string> = { todas: 'Nenhuma solicitação.', abertas: 'Nada em andamento no escritório.', respondidas: 'Nenhuma resposta esperando você.', concluidas: 'Nenhuma solicitação concluída.' };
const ICONE_DO_ASSUNTO: Record<ac.TipoDeChamado, NomeIcone> = { admissao: 'usuario', ferias: 'calendar', demissao: 'logOut', duvida: 'ajuda', documento: 'arquivo', outro: 'mensagem' };
/** os assuntos mais comuns, nas pílulas do alto */
const ATALHOS: { tipo: ac.TipoDeChamado; rotulo: string }[] = [{ tipo: 'documento', rotulo: 'Pedir documento' }, { tipo: 'duvida', rotulo: 'Tirar dúvida' }, { tipo: 'admissao', rotulo: 'Contratar' }, { tipo: 'ferias', rotulo: 'Férias' }];

/** O alto da conversa: o título, a situação (o ponto e o texto) com o assunto, e o WhatsApp à direita. */
const Cabeca = ({ titulo, situacao, rotulo, detalhes, whatsapp }: { titulo: string; situacao: string; rotulo: string; detalhes: ReactNode; whatsapp: string }) => (
  <header className="cli-cx-cabeca">
    <div>
      <h2>{titulo}</h2>
      <p className="cli-q-sub"><span className={'cli-cx-sit s-' + situacao.replace(' ', '-')}>{rotulo}</span>{detalhes}</p>
    </div>
    {whatsapp && <a className="cli-q-pilula pequena" href={whatsapp} target="_blank" rel="noreferrer"><span className="cli-st-logo" aria-hidden="true"><WhatsAppContorno /></span>Falar no WhatsApp</a>}
  </header>
);

/** A caixa de escrever: o clipe, o texto e o enviar. Os arquivos também entram soltos em cima dela. */
function Escrever({ texto, onTexto, onEnviar, enviando, anexando, onArquivos, aceitar, limite, erro }: { texto: string; onTexto: (t: string) => void; onEnviar: () => void; enviando: boolean; anexando: boolean; onArquivos: (fs: File[]) => void; aceitar: string; limite: string; erro: string }) {
  const [sobre, setSobre] = useState(false);
  const soltou = (ev: DragEvent) => { ev.preventDefault(); setSobre(false); if (!anexando) onArquivos(Array.from(ev.dataTransfer.files)); };
  return (
    <footer className="cli-cx-pe">
      <div className={'cli-cx-escrever' + (sobre ? ' sobre' : '')} onDrop={soltou}
        onDragOver={ev => { ev.preventDefault(); if (!anexando) setSobre(true); }} onDragLeave={ev => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setSobre(false); }}>
        <label className={'cli-cx-clipe' + (anexando ? ' is-locked' : '')} title="Anexar arquivos">
          <Icone nome="clipe" width={18} height={18} />
          <input type="file" className="sr-only" multiple accept={aceitar} disabled={anexando} aria-label="Anexar arquivos"
            onChange={ev => { const fs = Array.from(ev.target.files ?? []); ev.target.value = ''; if (fs.length) onArquivos(fs); }} />
        </label>
        <textarea rows={1} maxLength={2000} aria-label="Escrever para o escritório" placeholder="Escreva para o escritório…" value={texto} disabled={enviando} onChange={e => onTexto(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onEnviar(); } }} />
        <button type="button" className="cli-cx-enviar" aria-label="Enviar" title="Enviar (Ctrl+Enter)" disabled={enviando || !texto.trim()} onClick={onEnviar}><Icone nome="seta" width={17} height={17} /></button>
      </div>
      <p className="cli-cx-dica" role="status">{anexando ? 'Enviando o arquivo…' : enviando ? 'Enviando…' : <>Arquivos de até {limite} cada<span className="cli-so-pc">, no clipe ou arrastados para a caixa</span></>}</p>
      {erro && <p className="cli-erro" role="alert">{erro}</p>}
    </footer>
  );
}

export function Chamados(props: DaCasca) {
  const vm = useChamados(props);
  const idPrioridade = useId();
  const s = vm.atual;
  // sem nenhuma solicitação, o lado direito já traz os assuntos
  const escolhendo = !vm.tipo && (vm.modo === 'nova' || !vm.total);
  // como num chat (23/11/2026: "deve descer para baixo assim que eu enviar um documento"): quando a conversa aberta ganha
  // uma mensagem, a tela desce até o fim dela; abrir outra solicitação não mexe
  const fim = useRef<HTMLDivElement>(null);
  const visto = useRef({ id: '', n: 0 });
  const idAberta = s?.id ?? '';
  const nMensagens = s ? s.conversa.length : 0;
  useEffect(() => {
    const antes = visto.current;
    visto.current = { id: idAberta, n: nMensagens };
    if (idAberta && antes.id === idAberta && nMensagens > antes.n) fim.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [idAberta, nMensagens]);
  return (
    <>
      <div className="cli-titulo"><div><MarcaDaTela /><h1 className="page-title">Solicitações</h1><AjudaDaTela /></div></div>
      {/* com a nova aberta, a cor fica no Enviar dela */}
      <div className="cli-q-pilulas" role="group" aria-label="Ações">
        <button type="button" className={'cli-q-pilula' + (vm.modo === 'nova' ? '' : ' principal')} data-tutorial="nova-solicitacao" onClick={() => vm.nova()}><Icone nome="plus" width={15} height={15} />Nova solicitação</button>
        {ATALHOS.map(a => <button key={a.tipo} type="button" className="cli-q-pilula" onClick={() => vm.nova(a.tipo)}><Icone nome={ICONE_DO_ASSUNTO[a.tipo]} width={15} height={15} />{a.rotulo}</button>)}
      </div>

      <Quadro className={'cli-cx' + (vm.painelNoCelular ? ' painel-aberto' : '')}>
        <div className="cli-sc-lista">
          <div className="cli-sc-filtros" role="tablist" aria-label="Filtrar as solicitações">
            {vm.filtros.map(f => (
              <button key={f.id} type="button" role="tab" aria-selected={f.ativo} className="cli-cx-filtro" onClick={() => vm.escolherFiltro(f.id)}>
                {f.rotulo}{f.n > 0 && <span className={f.id === 'respondidas' ? 'espera' : undefined}>{f.n}</span>}
              </button>
            ))}
          </div>
          {vm.lista.length ? (
            <ul className="cli-sc-itens">
              {vm.lista.map(c => (
                <li key={c.id}>
                  {/* o ponto só na respondida, que espera a pessoa; a situação de todas vai para o leitor de tela */}
                  <button type="button" className={'cli-cx-item' + (c.situacao === 'respondido' ? ' espera' : '')} aria-current={c.escolhida ? 'true' : undefined} onClick={() => vm.abrir(c.id)}>
                    <span><b>{c.titulo}</b><small>{c.atualizada}</small></span>
                    <span><span className="cli-cx-previa"><span className="sr-only">{c.rotulo}. </span>{c.noWhatsapp ? 'WhatsApp · ' : c.previaDoEscritorio ? c.quemRespondeu + ': ' : ''}{c.previa}</span>{c.situacao === 'respondido' && <i aria-hidden="true" />}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : vm.total ? (
            <p className="cli-cx-vazio">{VAZIO_DO_FILTRO[vm.filtros.find(f => f.ativo)?.id ?? 'todas']} <button type="button" className="cli-link-mini" onClick={() => vm.escolherFiltro('todas')}>Ver todas</button></p>
          ) : <Vazio icone="mensagem" titulo="Nenhuma solicitação ainda" texto="Use a Nova solicitação para pedir o que precisar ao escritório." />}
        </div>

        <div className="cli-cx-painel" aria-live="polite">
          <button type="button" className="cli-cx-voltar" onClick={vm.voltar}><Icone nome="chevronLeft" width={16} height={16} />Solicitações</button>

          {escolhendo ? (
              <>
                <header className="cli-cx-cabeca"><div><h2>Nova solicitação</h2><p className="cli-q-sub">Sobre o que é?</p></div></header>
                <div className="cli-cx-rolo">
                  <ListaDoQuadro>
                    {vm.tipos.map(t => <LinhaDoQuadro key={t.valor} marca={<Icone nome={ICONE_DO_ASSUNTO[t.valor]} width={15} height={15} />} nome={t.rotulo} sub={t.dica} onAbrir={() => vm.nova(t.valor)} />)}
                  </ListaDoQuadro>
                </div>
                {vm.modo === 'nova' && <footer className="cli-cx-pe cli-cx-botoes"><button type="button" className="cli-q-pilula" onClick={vm.cancelarNova}>Cancelar</button></footer>}
              </>
          ) : vm.modo === 'nova' && vm.tipo ? (
              <>
                <header className="cli-cx-cabeca">
                  <div>
                    <h2>Nova solicitação</h2>
                    {/* (23/11/2026: "ao apertar em trocar aparece um dropdown") */}
                    <div className="cli-q-sub">{vm.rotuloDoTipo}
                      <MenuSuspenso className="cli-q-ver" rotulo="Trocar" semSeta flutuante titulo="Trocar o assunto"
                        itens={vm.tipos.map(t => ({ rotulo: t.rotulo, icone: ICONE_DO_ASSUNTO[t.valor], marcado: t.valor === vm.tipo, onClick: () => vm.escolherTipo(t.valor) }))} />
                    </div>
                  </div>
                </header>
                <div className="cli-cx-rolo" key={vm.tipo}>
                {/* cada assunto com a sua tela (23/11/2026: "cada solicitacao tenha uma tela diferente"): os do DP com o
                    formulário do RH; o documento com a lista; a dúvida e o outro assunto com o texto livre */}
                {vm.doDp && vm.dadosDp ? (
                  <div className="cli-sol-form cli-sol-form-dp">
                    <FormDoPedido key={vm.tipo} pedido={vm.tipo as 'admissao' | 'ferias' | 'demissao'} inicial={vm.dadosDp} erro={vm.erro} nomes={vm.nomes} cargos={vm.cargos} equipe={vm.equipe} hoje={vm.hoje} aoMudar={vm.mudarDadosDp} />
                  </div>
                ) : (
                  <div className="cli-sol-form">
                    <div className="cli-sol-form-linha">
                      {vm.tipo === 'documento' ? (
                        <div className="field">
                          <label>Qual documento</label>
                          <CampoEscolha rotulo="Qual documento" valor={vm.documento} opcoes={vm.documentos} onMudar={vm.mudarDocumento} />
                        </div>
                      ) : (
                        <div className="field">
                          <label htmlFor="cli-titulo-chamado">{vm.tipo === 'duvida' ? 'Sobre o que é a dúvida' : 'Assunto'}</label>
                          <input id="cli-titulo-chamado" type="text" value={vm.titulo} onChange={e => vm.mudarTitulo(e.target.value)} placeholder={vm.tipo === 'duvida' ? 'Ex.: pró-labore, nota fiscal, imposto' : 'Ex.: mudança de endereço da empresa'} />
                        </div>
                      )}
                      <div className="field">
                        <span className="cli-sol-form-rotulo" id={idPrioridade}>Prioridade</span>
                        <span className="cli-sol-prioridade" role="radiogroup" aria-labelledby={idPrioridade}>
                          {vm.prioridades.map(p => <button key={p} type="button" role="radio" aria-checked={vm.prioridade === p} className={'p-' + p.toLowerCase() + (vm.prioridade === p ? ' on' : '')} onClick={() => vm.mudarPrioridade(p)}>{p}</button>)}
                        </span>
                      </div>
                    </div>
                    {vm.tipo === 'documento' && (
                      <div className="field">
                        <label htmlFor="cli-prazo">Preciso até <span className="cli-pf-opc">opcional</span></label>
                        <CampoData id="cli-prazo" rotulo="Preciso até" valor={vm.prazo} onMudar={vm.mudarPrazo} />
                      </div>
                    )}
                    <div className="field">
                      <label htmlFor="cli-texto">{vm.tipo === 'documento' ? <>Detalhes {vm.documento !== 'Outro documento' && <span className="cli-pf-opc">opcional</span>}</> : vm.tipo === 'duvida' ? 'Sua dúvida' : 'O que você precisa'}</label>
                      <textarea id="cli-texto" rows={4} value={vm.texto} onChange={e => vm.mudarTexto(e.target.value)}
                        placeholder={vm.tipo === 'documento' ? 'Ex.: para a licitação da prefeitura; a guia do DAS de outubro' : vm.tipo === 'duvida' ? 'Escreva a pergunta do jeito que vier. O escritório responde aqui.' : 'Os dados, os nomes, os prazos ou o que mais for importante.'} />
                    </div>
                    {vm.anexo ? (
                      <div className="cli-cx-anexo">
                        <Icone nome="clipe" width={16} height={16} />
                        <span title={vm.anexo.name}>{vm.anexo.name}</span>
                        <button type="button" className="icon-btn" title="Tirar o anexo" aria-label="Tirar o anexo" onClick={() => vm.mudarAnexo(null)}><Icone nome="x" width={16} height={16} /></button>
                      </div>
                    ) : (
                      <label className="cli-cx-anexo">
                        <Icone nome="clipe" width={16} height={16} />
                        <span>Anexar um arquivo <small>opcional · PDF, imagem, XML ou ZIP até {vm.limite}</small></span>
                        <input type="file" className="sr-only" accept={vm.aceitar} onChange={e => { vm.mudarAnexo(e.target.files?.[0] ?? null); e.target.value = ''; }} />
                      </label>
                    )}
                  </div>
                )}
                </div>
                <footer className="cli-cx-pe">
                  {/* o erro perto do Enviar, sempre à vista (o do DP sai dentro do formulário dele) */}
                  {vm.erro && !vm.doDp && <p className="cli-erro" role="alert">{vm.erro}</p>}
                  <div className="cli-cx-botoes">
                    <button type="button" className="cli-q-pilula" onClick={vm.cancelarNova}>Cancelar</button>
                    <button type="button" className="cli-q-pilula principal" disabled={vm.enviando} onClick={vm.criar}>{vm.enviando ? 'Enviando…' : vm.tipo === 'admissao' ? 'Liberar admissão preliminar' : 'Enviar solicitação'}</button>
                  </div>
                </footer>
              </>
          ) : vm.atendimento ? (
            <>
              {/* o atendimento do WhatsApp (28/12/2026): só para acompanhar; a conversa continua lá */}
              <Cabeca {...vm.atendimento} detalhes={<span>Atendimento pelo WhatsApp</span>} />
              <div className="cli-cx-rolo"><Fatos className="cli-cx-dados" itens={vm.atendimento.dados.map(([rotulo, valor]) => ({ rotulo, valor }))} /></div>
            </>
          ) : s ? (
            <>
              <Cabeca {...s} detalhes={<><span>{s.assunto}</span>{s.passo && <span>Passo {s.passo.n} de {s.passo.total}: {s.passo.nome}</span>}</>} />
              {/* a chave: cada conversa abre do começo */}
              <div className="cli-cx-rolo" key={s.id}>
                <ol className="cli-sol-tempo">
                  {[{ chave: 'pedido', deVoce: true, texto: s.pedido, quando: s.abertaEm, autor: '', anexo: null }, ...s.conversa].map(m => (
                    <li key={m.chave} className={'cli-cx-fala' + (m.deVoce ? '' : ' escritorio')}>
                      {m.deVoce
                        ? <span className="cli-sol-quem cli-sc-voce" aria-hidden="true">{vm.empresa.logo ? <LogoDaEmpresa src={vm.empresa.logo} alt="" /> : <Avatar nome={vm.empresa.nome} tamanho={30} />}</span>
                        : <MarcaDoEscritorio tamanho={30} />}
                      <div>
                        <p className="cli-cx-quem"><b>{m.deVoce ? 'Você' : m.autor || 'Escritório'}</b><small>{!m.deVoce && m.autor && 'Escritório · '}{m.quando}</small></p>
                        {m.texto && <p className="cli-cx-texto">{m.texto}</p>}
                        {/* o arquivo que o escritório mandou na resposta, com o Baixar (26/11/2026) */}
                        {m.anexo && (
                          <div className="cli-cx-anexo">
                            <IconeDoArquivo formato={formatoPeloNome(m.anexo.nome)} tamanho={24} />
                            <span title={m.anexo.nome}>{m.anexo.nome}</span>
                            <button type="button" className="cli-q-ver" disabled={m.anexo.baixando} onClick={m.anexo.baixar}><Icone nome="download" width={15} height={15} />{m.anexo.baixando ? 'Baixando…' : 'Baixar'}</button>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                  {!s.respostas.length && <li className="cli-cx-espera">Aguardando a resposta do escritório.</li>}
                </ol>
                {/* a avaliação da concluída (18/11/2026): só o escritório vê; não é conversa */}
                {s.avaliar && (
                  <div className="cli-cx-avaliar">
                    {s.notaDada && !vm.reavaliar ? (
                      <p>
                        <span className="cli-cx-nota" aria-label={s.notaDada + ' de 5'}>{'★'.repeat(s.notaDada)}<span>{'★'.repeat(5 - s.notaDada)}</span></span>
                        Obrigado pela avaliação.
                        <button type="button" className="cli-q-ver" onClick={vm.mudarNota}>Mudar</button>
                      </p>
                    ) : (
                      <>
                        <p>Como foi o atendimento?{vm.nota > 0 && <small>{vm.rotuloDaNota(vm.nota)}</small>}</p>
                        <div className="cli-cx-estrelas" role="radiogroup" aria-label="Nota de 1 a 5">
                          {[1, 2, 3, 4, 5].map(n => (
                            <button key={n} type="button" role="radio" aria-checked={vm.nota === n} aria-label={n + ' de 5'} className={n <= vm.nota ? 'on' : ''} onClick={() => vm.escolherNota(n)}>★</button>
                          ))}
                        </div>
                        {vm.nota > 0 && (
                          <>
                            <div className="field"><textarea rows={2} maxLength={vm.maiorComentario} aria-label="Comentário (opcional)" value={vm.comentario} onChange={e => vm.mudarComentario(e.target.value)} placeholder="Quer contar mais alguma coisa? (opcional, só o escritório vê)" /></div>
                            <button type="button" className="cli-q-pilula" disabled={vm.avaliando} onClick={() => vm.avaliar(s.id)}>{vm.avaliando ? 'Enviando…' : 'Enviar avaliação'}</button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                )}
                <div ref={fim} aria-hidden="true" />
              </div>
              {/* (26/11/2026: "libera o cliente para digitar o que quer") o cliente escreve na própria solicitação */}
              {s.aceitaArquivo && (
                <Escrever key={'escrever-' + s.id} texto={s.escrito} onTexto={t => vm.mudarEscrito(s.id, t)} onEnviar={() => vm.escrever(s.id)} enviando={s.escrevendo}
                  anexando={s.anexando} onArquivos={fs => vm.anexar(s.id, fs)} aceitar={vm.aceitar} limite={vm.limite} erro={s.erroDoAnexo} />
              )}
            </>
          ) : (
            <Vazio icone="mensagem" titulo="Escolha uma solicitação" texto="Ou use a Nova solicitação para pedir algo ao escritório." />
          )}
        </div>
      </Quadro>
    </>
  );
}
