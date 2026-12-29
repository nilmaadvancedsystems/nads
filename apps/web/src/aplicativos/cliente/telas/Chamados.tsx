// As Solicitações da Área do Cliente como uma caixa de entrada (28/12/2026, pelo jeito do Front e do Intercom): um quadro só, a
// lista à esquerda e a conversa (ou a nova solicitação) à direita, separadas por um fio. No celular, uma de cada vez. Só desenha: useChamados.ts.
import './solicitacoes.css';
import { CampoData, CampoEscolha, Icone, MenuSuspenso, formatoPeloNome, type NomeIcone } from '@nads/ui';
import type { areaCliente as ac } from '@nads/core';
import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { IconeDoArquivo } from '../partes/IconeDoArquivo';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { MarcaDoEscritorio } from '../partes/MarcaDoEscritorio';
import { Fatos, Quadro } from '../partes/Quadro';
import { Vazio } from '../partes/Vazio';
import { WhatsAppContorno } from '../partes/WhatsAppContorno';
import { FormDoPedido } from './DepartamentoPessoal';
import type { DaCasca } from './useAreaCliente';
import { useChamados } from './useChamados';

const VAZIO_DO_FILTRO: Record<string, string> = { todas: 'Nenhuma solicitação.', abertas: 'Nada em andamento no escritório.', respondidas: 'Nenhuma resposta esperando você.', concluidas: 'Nenhuma solicitação concluída.' };
const ICONE_DO_ASSUNTO: Record<ac.TipoDeChamado, NomeIcone> = { admissao: 'usuario', ferias: 'calendar', demissao: 'logOut', duvida: 'ajuda', documento: 'arquivo', outro: 'mensagem' };

/** O alto da conversa: o título, a situação (o ponto e o texto) com o assunto, e o WhatsApp à direita (discreto; `soLa`, quando a conversa só continua lá). */
const Cabeca = ({ titulo, situacao, rotulo, detalhes, whatsapp, soLa }: { titulo: string; situacao: string; rotulo: string; detalhes: ReactNode; whatsapp: string; soLa?: boolean }) => (
  <header className="cli-cx-cabeca">
    <div>
      <h2>{titulo}</h2>
      <p className="cli-q-sub"><span className={'cli-cx-sit s-' + situacao.replace(' ', '-')}>{rotulo}</span>{detalhes}</p>
    </div>
    {whatsapp && <a className={soLa ? 'cli-q-pilula pequena' : 'cli-cx-whats'} href={whatsapp} target="_blank" rel="noreferrer"><span className="cli-st-logo" aria-hidden="true"><WhatsAppContorno /></span>Falar no WhatsApp</a>}
  </header>
);

/** A caixa de escrever: o clipe, o texto e o enviar. Os arquivos também entram soltos em cima dela. */
function Escrever({ texto, onTexto, onEnviar, enviando, anexando, onArquivos, aceitar, limite, erro }: { texto: string; onTexto: (t: string) => void; onEnviar: () => void; enviando: boolean; anexando: boolean; onArquivos: (fs: File[]) => void; aceitar: string; limite: string; erro: string }) {
  const [sobre, setSobre] = useState(false);
  // o limite só aparece para quem vai anexar (o clipe tocado ou um arquivo por cima da caixa); no erro, a mensagem já diz
  const [noClipe, setNoClipe] = useState(false);
  const soltou = (ev: DragEvent) => { ev.preventDefault(); setSobre(false); if (!anexando) onArquivos(Array.from(ev.dataTransfer.files)); };
  return (
    <footer className="cli-cx-pe">
      {erro && <p className="cli-erro" role="alert">{erro}</p>}
      <div className={'cli-cx-escrever' + (sobre ? ' sobre' : '')} onDrop={soltou}
        onDragOver={ev => { ev.preventDefault(); if (!anexando) setSobre(true); }} onDragLeave={ev => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setSobre(false); }}>
        <label className={'cli-cx-clipe' + (anexando ? ' is-locked' : '')} title={'Anexar arquivos de até ' + limite + ' cada'}>
          <Icone nome="clipe" width={20} height={20} />
          <input type="file" className="sr-only" multiple accept={aceitar} disabled={anexando} aria-label={'Anexar arquivos de até ' + limite + ' cada'} onFocus={() => setNoClipe(true)} onBlur={() => setNoClipe(false)}
            onChange={ev => { setNoClipe(false); const fs = Array.from(ev.target.files ?? []); ev.target.value = ''; if (fs.length) onArquivos(fs); }} />
        </label>
        <textarea rows={1} maxLength={2000} aria-label="Escrever para o escritório" placeholder="Escreva para o escritório…" value={texto} disabled={enviando} onChange={e => onTexto(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onEnviar(); } }} />
        <button type="button" className="cli-cx-enviar" aria-label="Enviar" title="Enviar (Ctrl+Enter)" disabled={enviando || !texto.trim()} onClick={onEnviar}><Icone nome="seta" width={17} height={17} /></button>
      </div>
      <p className="cli-cx-dica" role="status">{anexando ? 'Enviando o arquivo…' : enviando ? 'Enviando…' : (sobre || noClipe) && !erro ? 'Arquivos de até ' + limite + ' cada' : ''}</p>
    </footer>
  );
}

export function Chamados(props: DaCasca) {
  const vm = useChamados(props);
  const idPrioridade = useId(), idAnexo = useId();
  const s = vm.atual;
  // sem nenhuma solicitação, o lado direito já traz os assuntos
  const escolhendo = !vm.tipo && (vm.modo === 'nova' || !vm.total);
  // como num chat: abre na última mensagem e, quando a conversa ganha uma, desce até ela (23/11/2026: "deve descer para baixo
  // assim que eu enviar um documento"). Só rola a conversa por dentro, nunca a página
  const rolo = useRef<HTMLDivElement>(null);
  const visto = useRef({ id: '', n: 0 });
  // no celular a conversa só tem altura depois de aberta: abrir o painel também conta
  const idAberta = s ? (vm.painelNoCelular ? 'aberta-' : '') + s.id : '';
  const nMensagens = s?.nMensagens ?? 0;
  useEffect(() => {
    const antes = visto.current;
    visto.current = { id: idAberta, n: nMensagens };
    const el = rolo.current;
    if (!el || !idAberta || (antes.id === idAberta && nMensagens <= antes.n)) return;
    const suave = antes.id === idAberta && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: suave ? 'smooth' : 'auto' });
  }, [idAberta, nMensagens]);
  return (
    <>
      <div className="cli-cx-topo">
        <div className="cli-titulo"><div><MarcaDaTela /><h1 className="page-title">Solicitações</h1><AjudaDaTela /></div></div>
        {/* com a nova aberta, a cor fica no Enviar dela */}
        <button type="button" className={'cli-q-pilula' + (vm.modo === 'nova' ? '' : ' principal')} data-tutorial="nova-solicitacao" aria-label="Nova solicitação" onClick={() => vm.nova()}><Icone nome="plus" width={15} height={15} /><span>Nova<span className="cli-cx-resto"> solicitação</span></span></button>
      </div>

      <Quadro className={'cli-cx' + (vm.painelNoCelular ? ' painel-aberto' : '')}>
        <div className="cli-sc-lista">
          <div className="cli-sc-filtros" role="tablist" aria-label="Filtrar as solicitações">
            {vm.filtros.map(f => (
              <button key={f.id} type="button" role="tab" aria-selected={f.ativo} className="cli-cx-filtro" onClick={() => vm.escolherFiltro(f.id)}>
                {f.rotulo}{f.n > 0 && (f.id === 'abertas' || f.id === 'respondidas') && <span className={f.id === 'respondidas' ? 'espera' : undefined}>{f.n}</span>}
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

          {/* a nova é a de antes do redesenho (29/12/2026: "volta com a original"): o assunto em cartões e, depois, o formulário */}
          {escolhendo ? (
              <div className="cli-cx-nova">
                <div className="cli-sol-cabeca"><h2>Nova solicitação</h2><p className="hint">Sobre o que é?</p></div>
                <div className="cli-sol-assuntos">
                  {vm.tipos.map(t => (
                    <button key={t.valor} type="button" className="cli-sol-assunto" onClick={() => vm.nova(t.valor)}>
                      <span className="cli-sol-assunto-ico"><Icone nome={ICONE_DO_ASSUNTO[t.valor]} width={18} height={18} /></span>
                      <b>{t.rotulo}</b>
                      <span className="hint">{t.dica}</span>
                    </button>
                  ))}
                </div>
                {vm.modo === 'nova' && <div className="cli-sol-rodape"><button type="button" className="btn btn-ghost" onClick={vm.cancelarNova}>Cancelar</button></div>}
              </div>
          ) : vm.modo === 'nova' && vm.tipo ? (
              <div className="cli-cx-nova" key={vm.tipo}>
                <div className="cli-sol-cabeca cli-sol-cabeca-nova">
                  <h2>Nova solicitação</h2>
                  {/* o assunto escolhido num selo, com o trocar ao lado (12/11/2026: "melhora isso também") */}
                  <span className="cli-sol-assunto-selo">
                    <span className="cli-sol-assunto-ico"><Icone nome={ICONE_DO_ASSUNTO[vm.tipo]} width={15} height={15} /></span>
                    {vm.rotuloDoTipo}
                    {/* (23/11/2026: "ao apertar em trocar aparece um dropdown") */}
                    <MenuSuspenso className="cli-link-mini cli-sol-trocar" rotulo="Trocar" semSeta direita flutuante titulo="Trocar o assunto"
                      itens={vm.tipos.map(t => ({ rotulo: t.rotulo, icone: ICONE_DO_ASSUNTO[t.valor], marcado: t.valor === vm.tipo, onClick: () => vm.escolherTipo(t.valor) }))} />
                  </span>
                </div>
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
                      <div className="field cli-sol-prazo">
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
                      <div className="cli-sol-anexo tem">
                        <Icone nome="clipe" width={16} height={16} />
                        <span className="cli-sol-anexo-txt"><b>{vm.anexo.name}</b><span className="hint">anexado</span></span>
                        <button type="button" className="icon-btn" title="Tirar o anexo" aria-label="Tirar o anexo" onClick={() => vm.mudarAnexo(null)}><Icone nome="x" width={16} height={16} /></button>
                      </div>
                    ) : (
                      <label className="cli-sol-anexo" htmlFor={idAnexo}>
                        <Icone nome="clipe" width={16} height={16} />
                        <span className="cli-sol-anexo-txt"><b>Anexar um arquivo</b><span className="hint">opcional · PDF, imagem, XML ou ZIP até {vm.limite}</span></span>
                      </label>
                    )}
                    <input id={idAnexo} type="file" className="sr-only" accept={vm.aceitar} onChange={e => { vm.mudarAnexo(e.target.files?.[0] ?? null); e.target.value = ''; }} />
                    {vm.erro && <p className="cli-erro" role="alert">{vm.erro}</p>}
                  </div>
                )}
                <div className="cli-sol-rodape">
                  <button type="button" className="btn btn-ghost" onClick={vm.cancelarNova}>Cancelar</button>
                  <button type="button" className="btn btn-primary" disabled={vm.enviando} onClick={vm.criar}><Icone nome="seta" width={16} height={16} />{vm.enviando ? 'Enviando…' : vm.tipo === 'admissao' ? 'Liberar admissão preliminar' : 'Enviar solicitação'}</button>
                </div>
              </div>
          ) : vm.atendimento ? (
            <>
              {/* o atendimento do WhatsApp (28/12/2026): só para acompanhar; a conversa continua lá */}
              <Cabeca {...vm.atendimento} soLa detalhes={<span>Atendimento pelo WhatsApp</span>} />
              <div className="cli-cx-rolo"><Fatos className="cli-cx-dados" itens={vm.atendimento.dados.map(([rotulo, valor]) => ({ rotulo, valor }))} /></div>
            </>
          ) : s ? (
            <>
              <Cabeca {...s} detalhes={<><span>{s.assunto}</span>{s.passo && <span>Passo {s.passo.n} de {s.passo.total}: {s.passo.nome}</span>}</>} />
              <div className="cli-cx-rolo" key={s.id} ref={rolo}>
                {s.conversa.map(d => (
                  <section key={d.chave} className="cli-cx-dia">
                    <h3>{d.dia}</h3>
                    <ol>
                      {d.grupos.map(g => (
                        <li key={g.chave} className={'cli-cx-grupo' + (g.deVoce ? ' voce' : '')}>
                          {!g.deVoce && <MarcaDoEscritorio tamanho={34} />}
                          <div>
                            <p className="cli-cx-quem"><b>{g.autor}</b><small>{g.hora}</small></p>
                            {g.falas.map(m => (
                              <div key={m.chave} className="cli-cx-balao">
                                {m.texto && <p>{m.texto}</p>}
                                {/* o arquivo que o escritório mandou na resposta, com o Baixar (26/11/2026) */}
                                {m.anexo && (
                                  <div className="cli-cx-anexo">
                                    <IconeDoArquivo formato={formatoPeloNome(m.anexo.nome)} tamanho={26} />
                                    <span title={m.anexo.nome}>{m.anexo.nome}</span>
                                    <button type="button" className="cli-q-ver" disabled={m.anexo.baixando} onClick={m.anexo.baixar}><Icone nome="download" width={16} height={16} />{m.anexo.baixando ? 'Baixando…' : 'Baixar'}</button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}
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
