// Fiscal › Relatório › Enviar guias (03/11/2026: "A parte de gmail tem que funcionar assim como o envios do dp, ele sobe o
// arquivo e envia direto via gmail para o cliente, ao enviar o arquivo ele lê e ja coloca os valores na tabela"): a janela
// do lote de guias, aberta pelo botão "Enviar guias" do Relatório, nas peças da janela do lote do DP (dp/JanelaDoLote.tsx).
// Refeita em 04/11/2026 ("Precisa ter uma aba de enviados e uma aba de 'para enviar' para nao misturar, a ui ta bem
// confusa também"): três abas só. "Para enviar": subir as guias em cima e, embaixo, o lote aberto em passos (o que precisa
// de você, os clientes prontos e o Disparar), sem os já enviados. "Enviados": os e-mails que saíram na competência da
// apuração (o registro do robô; fica mesmo depois que o lote some). "Modelo do e-mail": o assunto e o texto
// (config/envioFiscal), como o do DP › Envios.
import { AgendarEnvio } from '../../janela/AgendarEnvio';
import { BotaoAcao, BotaoIcone, CampoArquivos, ConfigLinha, ConfigSecao, Esqueleto, Icone, LogoEcontador, LogoGmail, LogoSciReport, LogoWhatsApp, MenuSuspenso, Segmentado, SeletorMes, Vazio } from '@nads/ui';
import { useState, type ReactNode } from 'react';
import { fraseDoSciReport, type GuiaDoLote, type ViaDaGuia } from '../../../dados/loteFiscal';
import { JanelaLateral } from '../../janela/JanelaLateral';
import { useEnvioDeGuias, type VmEnvioDeGuias } from './useEnvioDeGuias';
import type { RegimeDoRelatorio } from './useRelatorioGeral';

const hora = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const mesAno = (c: string) => (c ? c.slice(5) + '/' + c.slice(0, 4) : '—');
const STATUS_DO_LOTE: Record<string, { classe: string; rotulo: string }> = {
  enviando: { classe: 'badge badge-warn', rotulo: 'Subindo' }, pendente: { classe: 'badge badge-neutral', rotulo: 'Na fila do robô' },
  lendo: { classe: 'badge badge-warn', rotulo: 'Lendo' }, lido: { classe: 'badge badge-neutral', rotulo: 'Pronto para conferir' },
  disparar: { classe: 'badge badge-warn', rotulo: 'Na fila para disparar' }, disparando: { classe: 'badge badge-warn', rotulo: 'Disparando' },
  disparado: { classe: 'badge badge-parada', rotulo: 'Faltou alguém' }, erro: { classe: 'badge badge-parada', rotulo: 'Não deu' },
};
/** o tipo da guia como no nome do arquivador: "DAS", "DARF PIS", "DAE ICMS" */
// o DARF de mais de um tributo: "DARF PIS + COFINS" (05/11/2026)
// o que não é guia (escolhido como OUTRO: o relatório da Antecipação ICMS-ES que vai junto, 12/11/2026) aparece pelo nome do arquivo
const naoEGuia = (a: GuiaDoLote) => a.escolha?.tipo === 'OUTRO';
// o leitor não achou o tipo: vale o da escolha (o tipo do menu leva a pasta: "DAE" do ICMS-ST; 26/11/2026)
const tipoDaGuia = (a: GuiaDoLote) => naoEGuia(a) ? a.nome.replace(/\.[^.]+$/, '') : [a.leitura?.tipo || a.escolha?.tipo,(a.leitura?.partes?.length ?? 0) > 1 ? a.leitura!.partes!.map(p => p.tributo).join(' + ') : a.leitura?.tributo].filter(Boolean).join(' ') || '?';
// só as logos, o nome na dica (30/11/2026: "coloca so a logo ao invez do nome")
const VIAS: { valor: ViaDaGuia; rotulo: string; icone?: ReactNode; soIcone?: boolean }[] = [
  { valor: 'email', rotulo: 'Gmail', icone: <LogoGmail />, soIcone: true }, { valor: 'impresso', rotulo: 'Impresso', icone: <Icone nome="printer" width={16} height={16} />, soIcone: true },
  { valor: 'econtador', rotulo: 'eContador', icone: <LogoEcontador />, soIcone: true }, { valor: 'scireport', rotulo: 'SCI Report', icone: <LogoSciReport />, soIcone: true },
  { valor: 'zap', rotulo: 'WhatsApp', icone: <LogoWhatsApp />, soIcone: true },
];
// o ícone do WhatsApp é a imagem que o Vitor mandou (12/11/2026, ticket 1ORUBY: "O icone"), em logos-bancos/whatsapp.png
const ROTULO_DA_VIA: Record<ViaDaGuia, string> = { email: 'Gmail', impresso: 'Impresso', econtador: 'eContador', scireport: 'SCI Report', zap: 'WhatsApp' };
/** o número do wa.me para ler: '5527999990000' -> '(27) 99999-0000' */
const foneLegivel = (n: string) => { const d = n.replace(/^55/, ''); return '(' + d.slice(0, 2) + ') ' + d.slice(2, -4) + '-' + d.slice(-4); };

/** escolher o cliente na lista do escritório, com a busca (o mesmo menu do lote do DP) */
function MenuDeCliente({ vm, arquivo }: { vm: VmEnvioDeGuias; arquivo: GuiaDoLote }) {
  const [busca, setBusca] = useState('');
  const x = vm.efetivo(arquivo);
  const atual = x.codigo != null ? vm.clientes.find(c => c.codigo === x.codigo) : null;
  const q = busca.trim().toLowerCase();
  const achados = (q ? vm.clientes.filter(c => (c.codigo + ' ' + c.nome).toLowerCase().includes(q)) : vm.clientes).slice(0, 60);
  return (
    <MenuSuspenso rotulo={atual ? atual.codigo + ' · ' + atual.nome : 'Escolher o cliente'} className={'btn btn-outline dp-lote-cliente' + (atual ? '' : ' ativo')} largura={340} dica="O cliente da guia"
      conteudo={fechar => (
        <>
          <label className="busca-curta">
            <Icone nome="search" width={16} height={16} />
            <input type="text" placeholder="Buscar cliente" aria-label="Buscar cliente" value={busca} autoFocus onChange={e => setBusca(e.target.value)} />
          </label>
          {achados.map(c => (
            <button key={c.codigo} type="button" className="popover-item" role="menuitem" onClick={() => { fechar(); setBusca(''); void vm.escolher(arquivo, { cliente: c.codigo }); }}>
              <span className="popover-texto"><b>{c.codigo}</b><br /><span className="hint">{c.nome}</span></span>
            </button>
          ))}
          {!achados.length && <p className="hint">Nenhum cliente com essa busca.</p>}
        </>
      )} />
  );
}

/**
 * o tipo da guia, para trocar (26/11/2026): só os tipos do regime da empresa (no Presumido PIS, COFINS, IRPJ, CSLL, ICMS, ISS,
 * IBS, CBS e o parcelamento; no Simples as colunas do Simples); cada tipo é a coluna do Relatório que recebe o valor
 */
function MenuDeTipo({ vm, arquivo, compacto }: { vm: VmEnvioDeGuias; arquivo: GuiaDoLote; compacto?: boolean }) {
  const atual = vm.efetivo(arquivo).coluna;
  const tipos = vm.tiposDe(arquivo);
  // o DARF de mais de um tributo vai dividido (cada um na coluna dele) até a pessoa escolher uma coluna só
  const r = vm.noRelatorio(arquivo);
  return (
    <MenuSuspenso rotulo={r.dividida ? 'Tipos: ' + r.coluna : atual ? 'Tipo: ' + vm.rotuloDaColuna(atual) : 'Outro (sem coluna)'} className={compacto ? 'btn btn-ghost btn-sm' : 'btn btn-outline'} titulo={'Tipos do ' + tipos.grupo} compacto={compacto} flutuante direita
      dica="O tipo da guia, pelo regime da empresa: diz a coluna do Relatório que recebe o valor"
      itens={tipos.lista.map(c => ({ rotulo: c.rotulo, marcado: !r.dividida && c.valor === atual, onClick: () => void vm.escolher(arquivo, { coluna: c.valor }) }))} />
  );
}

/**
 * Os e-mails do cliente que recebem neste lote (31/12/2026: "quero opcao de enviar ou nao"). Com um só, o texto. Com mais de
 * um, o menu de marcar (o mesmo ✓ dos outros menus), que fica aberto enquanto a pessoa marca e desmarca.
 */
function ParaQuem({ vm, g, mexe }: { vm: VmEnvioDeGuias; g: VmEnvioDeGuias['grupos'][number]; mexe: boolean }) {
  const recebem = g.emails.filter(e => e.recebe).map(e => e.email);
  const texto = g.resultado?.para.length ? g.resultado.para.join(', ') : recebem.join(', ') || g.email;
  if (!mexe || g.emails.length < 2) return <span className="guias-cliente-para-texto" title={texto}>{texto}</span>;
  return (
    <>
      <span className="guias-cliente-para-texto" title={texto}>{texto}</span>
      <MenuSuspenso rotulo={recebem.length === g.emails.length ? 'Todos os ' + g.emails.length + ' e-mails' : recebem.length + ' de ' + g.emails.length + ' e-mails'} className="btn btn-ghost btn-sm" compacto
        titulo={'E-mails que recebem as guias de ' + (g.nome || g.codigo)} dica="Escolher quais e-mails do cadastro recebem as guias deste lote"
        conteudo={() => g.emails.map(e => (
          <button key={e.email} type="button" className="popover-item" role="menuitemcheckbox" aria-checked={e.recebe} onClick={() => void vm.mudarEmail(g.codigo, e.email, !e.recebe)}>
            <span className="popover-marca">{e.recebe && <Icone nome="check" />}</span>
            <span className="popover-texto">{e.email}</span>
          </button>
        ))} />
    </>
  );
}

/**
 * Os clientes prontos, um bloco por cliente (31/12/2026: "tudo bugado, retrabalha a UI dessa tela inteira"; a tabela de
 * 04/11 rolava para o lado e a lixeira presa cobria o valor): em cima o cliente, a apuração e o Envio; embaixo para onde vai
 * e uma linha por guia, com o vencimento, o valor, a coluna do Relatório e o Tirar. Nada rola para o lado.
 */
function ListaDosProntos({ vm, grupos, mexe }: { vm: VmEnvioDeGuias; grupos: VmEnvioDeGuias['grupos']; mexe: boolean }) {
  return (
    <ul className="guias-clientes">
      {grupos.map(g => {
        const erro = g.resultado?.status === 'erro' ? g.resultado.erro : g.via === 'email' && !g.email ? 'sem e-mail no cadastro' : g.via === 'zap' && !g.whatsapp ? 'sem WhatsApp no Cadastro nem no Entregas' : '';
        const jaNaRota = g.resultado?.jaNaRota || [];
        return (
          <li key={g.chave} className="guias-cliente">
            <div className="guias-cliente-topo">
              <div className="guias-cliente-quem">
                <b><span className="num fraco">{g.codigo}</span> {g.nome || 'Cliente ' + g.codigo}</b>
                <span className="fraco">Apuração de {mesAno(g.competencia)}
                  {/* a empresa de outro regime (26/11/2026): os tipos e o Relatório são os do regime dela */}
                  {g.outroRelatorio && <span title={'O robô preenche o Relatório do ' + g.outroRelatorio}> · {g.outroRelatorio}</span>}
                </span>
              </div>
              {mexe ? <Segmentado valor={g.via} opcoes={VIAS} onMudar={v => void vm.mudarVia(g.codigo, v)} /> : <span className="fraco">{ROTULO_DA_VIA[g.via]}</span>}
            </div>
            <div className="guias-cliente-para">
              {erro ? <span className="fgts-pedido-erro">{erro}</span>
                : g.via === 'email' ? <ParaQuem vm={vm} g={g} mexe={mexe} />
                : g.via === 'impresso' ? <span className="guias-cliente-para-texto">{jaNaRota.length ? 'Já estava na rota do Entregas: ' + jaNaRota.join(', ') : 'Vai para a rota do Entregas, com as guias para imprimir'}</span>
                : g.via === 'econtador' ? <span className="guias-cliente-para-texto">Vai pelo eContador do Alterdata</span>
                : g.via === 'scireport' ? <span className="guias-cliente-para-texto">{fraseDoSciReport(g.resultado?.sciReport) || 'Vai pelo SCI Report'}</span>
                : (
                  // o WhatsApp (12/11/2026): a conversa com a mensagem do modelo e as guias baixadas para anexar
                  <>
                    <span className="guias-cliente-para-texto">{foneLegivel(g.whatsapp)}</span>
                    {g.whatsapp && <button type="button" className="link-btn" title="Abre a conversa com a mensagem do Modelo do e-mail e baixa as guias para anexar" onClick={() => vm.abrirWhatsApp(g)}>Abrir a conversa</button>}
                  </>
                )}
            </div>
            <ul className="guias-cliente-guias">
              {g.arquivos.map(a => {
                const r = vm.noRelatorio(a);
                return (
                  <li key={a.id} className="guias-linha">
                    <span className="guias-linha-nome">
                      <button type="button" className="link-btn" title={'Ver a guia: ' + (a.leitura?.nomeFinal || a.nome)} onClick={() => vm.abrirDoLote(a)}>{tipoDaGuia(a)}</button>
                      {a.leitura?.vencimento && !naoEGuia(a) && <span className="fraco">vence {a.leitura.vencimento.replace(/-/g, '/')}</span>}
                    </span>
                    <span className="num guias-linha-valor">{(!naoEGuia(a) && r.valor) || <span className="fraco">—</span>}</span>
                    {mexe ? <MenuDeTipo vm={vm} arquivo={a} compacto /> : <span className="fraco">{r.coluna || 'sem coluna'}</span>}
                    {mexe && <BotaoIcone icone="lixeira" pequeno titulo="Tirar esta guia do lote" onClick={() => void vm.tirar(a, true)} />}
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

/** "Enviados": os e-mails de guias que saíram na apuração escolhida, um bloco por envio (o mesmo desenho do "Para enviar") */
function Enviados({ vm }: { vm: VmEnvioDeGuias }) {
  return (
    <div className="card">
      <div className="dp-lote-topo">
        <h3>Enviados{vm.enviados.length ? ' · ' + vm.enviados.length : ''}</h3>
        <span className="tarefas-barra-espaco" />
        <SeletorMes valor={vm.competenciaEnviados} onMudar={vm.setCompetenciaEnviados} rotulo="Apuração" />
      </div>
      {!vm.enviadosCarregados ? <Esqueleto linhas={3} /> : vm.enviados.length ? (
        <ul className="guias-clientes">
          {vm.enviados.map(x => {
            // cada guia abre pelo id no Drive; os envios de antes do id, pelo nome na pasta do cliente
            const gs = x.guiasDrive.length ? x.guiasDrive : x.guias.map(nome => ({ nome, id: '' }));
            return (
              <li key={x.id} className="guias-cliente">
                <div className="guias-cliente-topo">
                  <div className="guias-cliente-quem">
                    <b><span className="num fraco">{x.codigo}</span> {x.empresa || 'Cliente ' + x.codigo}</b>
                    <span className="fraco">{hora(x.enviadoEm)}{x.por ? ' · por ' + x.por : ''}</span>
                  </div>
                  <span className="badge badge-neutral">{ROTULO_DA_VIA[x.via]}</span>
                </div>
                <div className="guias-cliente-para">
                  <span className="guias-cliente-para-texto">{x.via === 'impresso' ? 'Foi para a rota do Entregas' : x.via === 'econtador' ? 'Foi pelo eContador' : x.via === 'scireport' ? 'Foi pelo SCI Report' : x.via === 'zap' ? 'Foi pelo WhatsApp' : x.para.join(', ') || '—'}</span>
                  {x.via === 'zap' && <button type="button" className="link-btn" title="Abre a conversa do cliente com a mensagem do Modelo do e-mail" onClick={() => vm.abrirWhatsAppDoEnviado(x)}>Abrir a conversa</button>}
                </div>
                {gs.length > 0 && (
                  <ul className="guias-cliente-guias">
                    {gs.map((g, k) => (
                      <li key={g.id || g.nome + k} className="guias-linha guias-linha-so-nome">
                        <span className="guias-linha-nome"><button type="button" className="link-btn" title={'Ver a guia: ' + g.nome} onClick={() => vm.abrirEnviada(g, x.codigo)}>{g.nome}</button></span>
                      </li>
                    ))}
                  </ul>
                )}
                {x.avisosDaArea?.map(a => <span key={a} className="registro-dica"><Icone nome="alert" />Área do Cliente: {a}.</span>)}
              </li>
            );
          })}
        </ul>
      ) : <p className="hint dp-lote-texto">Nenhuma guia do {vm.grupo.rotulo} enviada com a apuração de {mesAno(vm.competenciaEnviados)}.</p>}
    </div>
  );
}

/** "Modelo do e-mail": o assunto, o texto e a prévia */
function Modelo({ vm }: { vm: VmEnvioDeGuias }) {
  return (
    <>
      <ConfigSecao titulo="E-mail ao cliente">
        <ConfigLinha titulo="Assunto" descricao="Pode usar {cliente}, {competencia} e {mes} (o mês da apuração). Vazio volta ao padrão.">
          <input key={'assunto|' + vm.modelo.assunto} type="text" className="nf-entrada largo" aria-label="Assunto do e-mail" maxLength={200}
            defaultValue={vm.modelo.assunto} placeholder={vm.modelo.padrao.assunto}
            onBlur={e => { if (e.target.value.trim() !== vm.modelo.assunto) void vm.gravarModelo({ assunto: e.target.value, texto: vm.modelo.texto }); }} />
        </ConfigLinha>
        <ConfigLinha titulo="Texto" descricao="O mesmo vale aqui: {cliente}, {competencia} e {mes}. A lista das guias vai depois, no cartão dos anexos. Vazio volta ao padrão.">
          <textarea key={'texto|' + vm.modelo.texto} className="nf-entrada nf-texto largo" rows={8} aria-label="Texto do e-mail" maxLength={5000}
            defaultValue={vm.modelo.texto} placeholder={vm.modelo.padrao.texto}
            onBlur={e => { if (e.target.value.trim() !== vm.modelo.texto) void vm.gravarModelo({ assunto: vm.modelo.assunto, texto: e.target.value }); }} />
        </ConfigLinha>
      </ConfigSecao>
      <div className="card">
        <h3>Prévia</h3>
        <div className="dp-envio-previa">
          <b>{vm.previa.assunto}</b>
          <p>{vm.previa.texto}</p>
        </div>
      </div>
    </>
  );
}

/**
 * As guias do mês já arquivadas no Drive (17/11/2026, ficha E15): marcar e criar o lote. Só desenha. Um bloco por cliente,
 * com o botão em cima (31/12/2026, o mesmo desenho do "Para enviar").
 */
function JaNaPasta({ vm, criado }: { vm: VmEnvioDeGuias; criado: () => void }) {
  const p = vm.pasta;
  if (!p.carregadas) return <Esqueleto linhas={3} />;
  const porCliente = new Map<number, typeof p.guias>();
  for (const g of p.guias) porCliente.set(g.codigo, [...(porCliente.get(g.codigo) || []), g]);
  return (
    <div className="card">
      <div className="dp-lote-topo">
        <h3>Já na pasta do Drive</h3>
        <span className="tarefas-barra-espaco" />
        {p.guias.length > 0 && (
          <BotaoAcao carregando={p.criando} textoCarregando="Criando…" disabled={!p.marcadas} onClick={() => { void p.criarLote().then(ok => { if (ok) criado(); }); }}>
            <Icone nome="clipe" width={16} height={16} />Criar o lote{p.marcadas ? ' · ' + p.marcadas + (p.marcadas === 1 ? ' guia' : ' guias') : ''}
          </BotaoAcao>
        )}
      </div>
      <p className="hint dp-lote-texto">{p.erro || (!p.guias.length ? 'Nenhuma guia deste grupo na pasta do Drive neste mês.' : 'O que o robô já arquivou na pasta FISCAL de cada cliente. Vira um lote sem subir de novo, e você revisa antes de disparar.')}</p>
      {!p.erro && p.guias.length > 0 && (
        <ul className="guias-clientes">
          {[...porCliente.entries()].map(([codigo, guias]) => (
            <li key={codigo} className="guias-cliente">
              <div className="guias-cliente-quem"><b><span className="num fraco">{codigo}</span> {guias[0].cliente}</b></div>
              <ul className="guias-cliente-guias">
                {guias.map(g => (
                  <li key={g.driveId} className="guias-linha guias-linha-so-nome">
                    <label className="guias-linha-marca"><input type="checkbox" checked={g.marcada} onChange={() => p.alternar(g.driveId)} /><span>{g.nome}</span></label>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function JanelaDasGuias({ regime, competencia, fechar }: { regime: RegimeDoRelatorio; competencia: string; fechar: () => void }) {
  const vm = useEnvioDeGuias(regime, competencia);
  const [topico, setTopico] = useState<'enviar' | 'enviados' | 'modelo'>('enviar');
  // as guias de baixo vão para o lote aberto (lido, antes do disparo; 05/11/2026) ou, se a pessoa escolher, para um lote novo
  const [loteNovo, setLoteNovo] = useState(false);
  const noLote = vm.podeAdicionar && !loteNovo;
  const lote = vm.atual;
  const s = !lote ? null : vm.parado ? { classe: 'badge badge-parada', rotulo: vm.parado.fase === 'envio' ? 'Envio parou' : vm.parado.fase === 'disparo' ? 'Disparo parado' : 'Parado' }
    : STATUS_DO_LOTE[lote.status] || { classe: 'badge badge-neutral', rotulo: lote.status };
  // depois de disparado, ainda dá para corrigir quem deu erro e disparar de novo (o robô pula quem já recebeu)
  const mexe = !!lote && (lote.status === 'lido' || lote.status === 'disparado');
  const andando = !!lote && ['enviando', 'pendente', 'lendo', 'disparar', 'disparando'].includes(lote.status);
  // os já enviados saem daqui: ficam só em "Enviados"
  const prontos = vm.grupos.filter(g => g.resultado?.status !== 'enviado');
  const fora = vm.tirados.length + vm.comErro.length;
  // escolher ou arrastar só junta à lista; o botão Subir manda ao robô (24/11/2026: "quero um botao para subir ao inves de
  // subir automatico")
  const soltar = (fs: File[]) => vm.escolherParaSubir(fs);
  const quantas = vm.aSubir.length;
  const subir = (
    <div className="dp-lote-subir" onDragOver={ev => ev.preventDefault()} onDrop={ev => { ev.preventDefault(); if (!vm.subindo) soltar(Array.from(ev.dataTransfer.files)); }}>
      {vm.subindo
        ? <p className="hint">Subindo {vm.subindo.feitos} de {vm.subindo.total}…</p>
        : <CampoArquivos id="fiscal-guias-arquivos" aceitar=".pdf" rotulo={quantas ? 'Escolher mais guias (PDF)' : !lote ? 'Escolher os PDFs no computador' : 'Arraste as guias (PDF) para cá ou escolha'} onEscolher={soltar} />}
      {quantas > 0 && !vm.subindo && (
        <>
          <ul className="dp-lote-lista">
            {vm.aSubir.map(a => (
              <li key={a.i + a.nome} className="dp-lote-arquivo">
                <span className="dp-lote-nome" title={a.nome}>{a.nome}</span>
                <BotaoIcone icone="x" pequeno titulo={'Tirar ' + a.nome + ' da lista'} onClick={() => vm.tirarDaSubida(a.i)} />
              </li>
            ))}
          </ul>
          <div className="dp-lote-subir-acoes">
            <button type="button" className="btn btn-ghost" onClick={vm.limparSubida}>Limpar</button>
            <button type="button" className="btn btn-primary" onClick={() => void vm.subirEscolhidas(noLote)}>
              <Icone nome="upload" width={16} height={16} />Subir {quantas + (quantas === 1 ? ' guia' : ' guias')}
            </button>
          </div>
        </>
      )}
    </div>
  );
  const andamento = !lote || vm.parado ? '' : andando
    ? vm.envio || (lote.status === 'disparar' || lote.status === 'disparando' ? 'O robô está enviando os e-mails e pondo os impressos na rota…' : 'O robô está lendo as guias (' + (lote.lidos || 0) + ' de ' + lote.total + ')…')
    : lote.status === 'erro' ? 'O robô não conseguiu terminar este lote.' + (vm.podeLerDeNovo ? ' Peça a leitura de novo, ou exclua e suba as guias outra vez.' : lote.disparadoPor ? ' Confira em "Enviados" quem já recebeu.' : ' Exclua o lote e suba as guias de novo.')
    : prontos.length + (prontos.length === 1 ? ' cliente pronto' : ' clientes prontos') + (vm.faltam.length ? ' · ' + vm.faltam.length + ' para você escolher' : '') + (fora ? ' · ' + fora + ' fora' : '') + '. Fica aqui por 3 dias até você disparar ou excluir.';
  // a pasta do Drive deixou de ser uma aba (31/12/2026, "refaz completamente"): é outro jeito de começar um lote, na mesma tela
  const [pastaAberta, setPastaAberta] = useState(false);
  const naPasta = vm.pasta.guias.length;
  const guiasProntas = prontos.reduce((n, g) => n + g.arquivos.length, 0);
  return (
    <JanelaLateral rotulo="Enviar guias" topico={topico} mudar={setTopico} fechar={fechar} classe="fgts-janela guias-janela"
      topicos={[
        { id: 'enviar', rotulo: 'Para enviar', icone: 'aviao', contador: vm.paraDisparar },
        { id: 'enviados', rotulo: 'Enviados', icone: 'check', contador: vm.enviados.length },
        { id: 'modelo', rotulo: 'Modelo do e-mail', icone: 'envelope' },
      ]}
      resumo={<div className="usuario-quem"><b>Fiscal › {vm.grupo.rotulo}</b><span className="fraco">Guias do mês ao cliente</span></div>}
      // o Agendar e o Disparar ficam presos embaixo, sempre à vista, com a conta do que vai (31/12/2026)
      pe={topico === 'enviar' && lote && mexe && !andando ? (
        <>
          <span className="fraco guias-pe-conta">{prontos.length ? prontos.length + (prontos.length === 1 ? ' cliente' : ' clientes') + ' · ' + guiasProntas + (guiasProntas === 1 ? ' guia' : ' guias') : 'Nenhum cliente pronto'}{vm.faltam.length ? ' · ' + vm.faltam.length + (vm.faltam.length === 1 ? ' guia espera você' : ' guias esperam você') : ''}</span>
          {/* o envio agendado (17/11/2026, ficha E17): o dia e a hora, e o robô só dispara depois */}
          <AgendarEnvio desabilitado={!vm.paraDisparar || vm.disparando} agendar={(data, hora) => void vm.disparar({ data, hora })} />
          <BotaoAcao carregando={vm.disparando} textoCarregando="Pedindo…" disabled={!vm.paraDisparar} onClick={() => void vm.disparar()}>
            <Icone nome="aviao" width={16} height={16} />Disparar
          </BotaoAcao>
        </>
      ) : undefined}>
      {topico === 'modelo' ? <Modelo vm={vm} /> : topico === 'enviados' ? <Enviados vm={vm} /> : (
        <>
          {vm.carregando ? <Esqueleto linhas={4} /> : !lote ? (
            <>
              {/* sem lote: a tela é o lugar de soltar as guias, com pouco texto; os tipos de cada regime saíram daqui (estão no
                  menu Tipo de cada guia) */}
              <div className="guias-inicio" onDragOver={ev => ev.preventDefault()} onDrop={ev => { ev.preventDefault(); if (!vm.subindo) soltar(Array.from(ev.dataTransfer.files)); }}>
                <Vazio icone="upload" titulo="Suba as guias do mês" texto="Arraste os PDFs para cá ou escolha no computador. O robô lê o cliente, o valor e o mês de cada guia. Nada sai antes de você disparar." />
                {subir}
              </div>
              {naPasta > 0 && <JaNaPasta vm={vm} criado={() => setPastaAberta(false)} />}
            </>
          ) : (
            <>
              {/* o lote aberto: o que é, como está e o Excluir; os clientes embaixo e o Disparar no pé da janela */}
              <div className="guias-lote-topo">
                <div className="guias-lote-quem">
                  <h3>Lote de {hora(lote.criadoEm)} {s && <span className={s.classe}>{s.rotulo}</span>}</h3>
                  {andamento && <span className="fraco">{andamento}</span>}
                </div>
                {vm.paraEnviar.length > 1 && (
                  <MenuSuspenso rotulo={'Outros lotes · ' + (vm.paraEnviar.length - 1)} className="btn btn-ghost" titulo="Lotes para enviar" direita
                    itens={vm.paraEnviar.slice(0, 10).map(l => ({ rotulo: hora(l.criadoEm) + ' · ' + l.total + (l.total === 1 ? ' guia' : ' guias') + ' · ' + (STATUS_DO_LOTE[l.status]?.rotulo || l.status), marcado: l.id === lote.id, onClick: () => vm.escolherLote(l.id) }))} />
                )}
                {!!vm.parado?.chegaram && (
                  <button type="button" className="btn btn-primary" onClick={() => void vm.seguirComAsQueChegaram()}>Seguir com as que chegaram · {vm.parado.chegaram}</button>
                )}
                {vm.podeLerDeNovo && (
                  <button type="button" className="btn btn-primary" onClick={() => void vm.lerDeNovo()}>Ler de novo</button>
                )}
                {vm.podeExcluir && <BotaoIcone icone="lixeira" titulo="Excluir este lote" onClick={() => void vm.excluirLote()} />}
              </div>
              {vm.agendado && (
                <p className="hint"><span className="badge badge-info">Agendado</span> Sai {vm.agendado}, na primeira vez que o robô passar depois dessa hora. <button type="button" className="btn btn-ghost" onClick={() => void vm.cancelarAgendamento()}>Cancelar agendamento</button></p>
              )}
              {andando && !vm.agendado && !vm.parado && (
                <span className="tarefas-barra fgts-barra" role="progressbar" aria-valuemin={0} aria-valuemax={lote.total} aria-valuenow={lote.lidos} aria-label="Guias lidas">
                  <span style={{ width: (lote.status === 'lendo' ? Math.max(5, (lote.lidos / Math.max(1, lote.total)) * 100) : lote.status === 'pendente' ? 3 : 100) + '%' }} />
                </span>
              )}
              {lote.erro && <p className="fgts-pedido-erro">{lote.erro}</p>}
              {vm.parado && <p className="fgts-pedido-erro" role="alert">{vm.parado.texto}</p>}

              {/* primeiro o que trava: as guias que o robô não soube de quem são */}
              {vm.faltam.length > 0 && (
                <div className="card">
                  <h3>Precisam de você · {vm.faltam.length}</h3>
                  <ul className="guias-clientes">
                    {vm.faltam.map(a => {
                      const x = vm.efetivo(a);
                      return (
                        <li key={a.id} className="guias-cliente">
                          <div className="guias-cliente-quem">
                            <button type="button" className="link-btn" title={'Ver a guia: ' + a.nome} onClick={() => vm.abrirDoLote(a)}><b>{a.nome}</b></button>
                            <span className="fraco">{a.leitura?.semTexto ? 'PDF sem texto (escaneado)' : a.leitura?.cliente != null ? tipoDaGuia(a) + ': o mês da apuração não está escrito na guia' : 'o leitor não reconheceu o cliente'}</span>
                          </div>
                          {mexe && (
                            <div className="dp-lote-falta-campos">
                              <MenuDeCliente vm={vm} arquivo={a} />
                              <MenuDeTipo vm={vm} arquivo={a} />
                              <SeletorMes valor={x.competencia || vm.competenciaDoLote} onMudar={c => void vm.escolher(a, { competencia: c })} rotulo="Apuração" />
                              <button type="button" className="link-btn" onClick={() => void vm.tirar(a, true)}>Tirar</button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}


              {!andando && prontos.length > 0 && (
                <div className="card">
                  <h3>Prontos para enviar · {prontos.length}</h3>
                  <ListaDosProntos vm={vm} grupos={prontos} mexe={mexe} />
                </div>
              )}

              {fora > 0 && (
                <div className="card">
                  <h3>Fora do lote · {fora}</h3>
                  <ul className="dp-lote-lista">
                    {vm.tirados.map(a => (
                      <li key={a.id} className="dp-lote-arquivo">
                        <span className="dp-lote-nome" title={a.nome}>{a.nome}</span>
                        {mexe && <button type="button" className="link-btn" onClick={() => void vm.tirar(a, false)}>Pôr de volta</button>}
                        <BotaoIcone icone="lixeira" pequeno titulo={'Excluir ' + a.nome + ' da lista'} onClick={() => vm.excluirDeFora(a)} />
                      </li>
                    ))}
                    {vm.comErro.map(a => (
                      <li key={a.id} className="dp-lote-arquivo">
                        <span className="dp-lote-nome" title={a.nome}>{a.nome}</span>
                        <span className="fgts-pedido-erro">{a.erro || 'não deu para ler'}</span>
                        <BotaoIcone icone="lixeira" pequeno titulo={'Excluir ' + a.nome + ' da lista'} onClick={() => vm.excluirDeFora(a)} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}


              {/* mais guias: no mesmo lote, enquanto não disparou (05/11/2026); senão, ou se a pessoa escolher, outro lote. Do
                  computador ou da pasta do Drive, na mesma faixa */}
              <div className="card">
                <h3>{noLote ? 'Pôr mais guias neste lote' : 'Subir outro lote'}</h3>
                {subir}
                {(vm.podeAdicionar || naPasta > 0) && (
                  <p className="hint dp-lote-texto">
                    {vm.podeAdicionar && <>{noLote ? 'O robô lê só as novas, e elas entram na lista de cima. ' : 'As guias vão para um lote separado. '}
                      <button type="button" className="link-btn" onClick={() => setLoteNovo(!loteNovo)}>{noLote ? 'Subir num lote novo' : 'Pôr neste lote'}</button></>}
                    {naPasta > 0 && <>{vm.podeAdicionar && ' · '}<button type="button" className="link-btn" onClick={() => setPastaAberta(!pastaAberta)}>{pastaAberta ? 'Esconder as da pasta do Drive' : naPasta + (naPasta === 1 ? ' guia já na pasta do Drive' : ' guias já na pasta do Drive')}</button></>}
                  </p>
                )}
              </div>
              {pastaAberta && naPasta > 0 && <JaNaPasta vm={vm} criado={() => setPastaAberta(false)} />}
            </>
          )}
        </>
      )}
    </JanelaLateral>
  );
}
