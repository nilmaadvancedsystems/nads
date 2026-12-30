// A casca da Área do Cliente (Vitor, 16/10/2026: "quero assim, só que no design do app"): o layout do protótipo
// AreaCliente.HTML, tela por tela, montado com as peças do nads. O menu lateral do protótipo (Visão geral, Central de
// documentos, Guias e obrigações, Departamento pessoal, Solicitações e chamados; em Administrativo, Dados cadastrais e Fale
// com o escritório) no subnav-item do nads, com o rodapé do atendimento; no alto, a empresa com o CNPJ, o sino dos avisos e
// Nova solicitação. Desde 29/12/2026 o menu do computador fica no alto ("remover o menu lateral e deixar superior"); a gaveta é só do celular, no Mais. Link desconhecido ou trocado: só o aviso, sem dado nenhum.
// Versão D (acabamento premium sóbrio): a marca em duas linhas, o item aberto no fundo carmim suave, o atendimento com o
// N da Nilma no rodapé, a empresa com a plaquinha do prédio, o esqueleto no formato da página e os estados vazios.
// Com o banco (17/10/2026): o que não tem fonte some (Dados cadastrais sem a ficha; a Central de documentos, e então o
// "Enviar documento" vai para o topo); sem token (a raiz do site), o aviso para usar o link que o escritório mandou.
// Polida de 17/10/2026: a gaveta do celular leva o foco para o ✕ ao abrir e devolve ao Mais ao fechar; o WhatsApp do cartão
// de atendimento abre a conversa. "Melhora mais" de 17/10/2026: na Visão geral o envio fica no cartão dela, sem o botão do topo.
import { Avatar } from '../partes/Avatar';
import { ACEITA_FOTO } from '../partes/foto';
import { useCelular } from '../partes/useCelular';
import { useFotoDoPerfil } from './useFotoDoPerfil';
import { usePuxarParaFechar } from '../partes/usePuxarParaFechar';
import { AbasDoInicio } from '../partes/AbasDoInicio';
import { oculto } from '../dados/ocultos';
import { Icone, JogoDeIcones, MarcaN, MenuSuspenso, useRetorno } from '@nads/ui';
import { MenuDaPagina } from '../partes/MenuDaPagina';
import type { OpcaoDaTela } from '../partes/opcoesDaTela';
import { semNatal } from '../dados/aparencia';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useHref, useLocation } from 'react-router';
import { Aparencia } from '../partes/Aparencia';
import { BuscaGeral } from '../partes/BuscaGeral';
import { JanelaDoCertificado } from '../partes/JanelaDoCertificado';
import { Tutorial } from '../partes/Tutorial';
import { AjudaDaTelaContexto } from '../partes/AjudaDaTela';
import { TelaAbertaContexto } from '../partes/MarcaDaTela';
import { ConferindoOLink, EsqueletoDaArea } from '../partes/EsqueletoDaArea';
import { ICONES_DO_CLIENTE } from '../partes/iconesDoCliente';
import { Vazio } from '../partes/Vazio';
import { Chamados } from './Chamados';
import { EntrarComSenha } from './EntrarComSenha';
import { PortaDaArea } from './PortaDaArea';
import { LinkQueNaoAbre } from './LinkQueNaoAbre';
import { DepartamentoPessoal } from './DepartamentoPessoal';
import { Documentos } from './Documentos';
import { Faturamento } from './Administrativo';
import { Empresa } from './Empresa';
import { Contato } from './Contato';
import { Solicitacoes } from './Solicitacoes';
import { Conversinha } from './Conversinha';
import { useConversinha } from './useConversinha';
import { Inicio } from './Inicio';
import { useJanelaDeEnvio, useJanelaDeEnvioDoTipo, useJanelaDaPendencia } from './JanelaDeEnvio';
import { useAreaCliente } from './useAreaCliente';
import { LogoDaEmpresa } from '../partes/LogoDaEmpresa';
import { esquecerQuadro, trocarDeMarca, voltarAoQuadro } from '../partes/movimentosDaTela';
import { formatos } from '@nads/core';
import '../cliente.css';

// a Área inteira com os ícones dela (15/11/2026: "podia melhorar os icones"), até o que abre por cima (janelas, menus)
export function AreaDoCliente() {
  useLayoutEffect(semNatal, []);
  return <JogoDeIcones desenhos={ICONES_DO_CLIENTE}><Area /></JogoDeIcones>;
}

function Area() {
  const vm = useAreaCliente();
  const { toast } = useRetorno();
  const { area } = vm;
  // a tela recriada a cada navegação: o que a busca geral pede (a busca preenchida, a solicitação) vale de novo
  const { key: chaveDaTela } = useLocation();
  const daCasca = { token: vm.token, area, hoje: vm.hoje, irPara: vm.irPara, copiar: vm.copiar, exemplos: vm.exemplos, marcarLida: vm.marcarLida, marcarGuiaPaga: vm.marcarGuiaPaga, todasAsGuias: vm.todasAsGuias };
  // o link que pede senha e ninguém entrou: a tela de entrar no lugar da área (18/11/2026: "a area de cliente vai ter senha de acesso")
  const valido = area.carregado && area.valido && !area.pedeLogin;
  // o "?" que abre o tutorial só da tela aberta; some durante o tutorial
  const ajudaDaTela = vm.tutorial.modo || !vm.tutorial.daTela ? null : () => vm.tutorial.daTela?.();
  const c = vm.contato;
  const abrirEnvio = useJanelaDeEnvio(daCasca);
  const conversa = useConversinha(daCasca);
  const raiz = useRef<HTMLDivElement>(null);
  /** o nome da empresa na tela da senha enquanto a pessoa entra (null: ninguém entrando) */
  const [entrandoEm, setEntrandoEm] = useState<string | null>(null);
  const enderecoDaArea = useHref('/cliente/' + encodeURIComponent(vm.token));
  /** a dica do menu com o atalho: "RH (Alt+4)" */
  const dicaDaAba = (a: { id: string; rotulo: string }) => a.rotulo + ' (Alt+' + (vm.abas.findIndex(x => x.id === a.id) + 1) + ')';
  // o aviso "Falta mandar" do sino abre o envio já no tipo (17/11/2026, ficha o-que-falta-mandar)
  const abrirEnvioDoTipo = useJanelaDeEnvioDoTipo(daCasca);
  const abrirPendencia = useJanelaDaPendencia(daCasca);
  // o aceite da política de privacidade fica em useAreaCliente (24/11/2026: o tutorial espera o "Concordo")
  // o menu do celular: o foco vai para o ✕ quando abre e volta para o Mais quando fecha
  const xDaGaveta = useRef<HTMLButtonElement>(null);
  /** onde o RH põe os dois pedidos dele: no celular, na barrinha com a empresa; no computador, à direita do menu */
  const [topo, setTopo] = useState<HTMLElement | null>(null);
  const celular = useCelular();
  const perfil = useFotoDoPerfil(vm.token);
  const botaoMais = useRef<HTMLButtonElement>(null);
  const puxar = usePuxarParaFechar(() => vm.setMenuAberto(false));
  const gavetaAbriu = useRef(false);
  useEffect(() => {
    if (vm.menuAberto) xDaGaveta.current?.focus();
    else if (gavetaAbriu.current) botaoMais.current?.focus({ preventScroll: true });
    gavetaAbriu.current = vm.menuAberto;
  }, [vm.menuAberto]);


  /** de volta ao Início, a tela encolhe para dentro do quadro de onde saiu (29/12/2026) */
  const irPeloMenu = (id: typeof vm.aba) => { if (id === 'inicio') voltarAoQuadro(() => vm.irPara(id)); else { esquecerQuadro(); vm.irPara(id); } };

  /** com o assunto (Fale com o escritório), a mensagem já vai começada; sem ele, só abre a conversa */
  const abrirWhatsapp = (assunto?: unknown) => {
    if (vm.exemplos) { toast('Na versão de exemplo o WhatsApp não abre.'); return; }
    window.open(c.whatsappLink + (typeof assunto === 'string' ? '?text=' + encodeURIComponent(assunto) : ''), '_blank', 'noopener');
  };

  /** o botão direito fora da página (28/12/2026: "botao direito na pesquisa" e "sidebar"): a busca, a seção da lateral, e o resto */
  const opcoesDaCasca = ({ busca, secao }: { busca: boolean; secao: string }): { titulo: string; opcoes: OpcaoDaTela[] } => {
    const paginas = vm.abas.map((a): OpcaoDaTela => ({ rotulo: a.rotulo, icone: a.icone, vista: vm.aba === a.id, fazer: () => vm.irPara(a.id) }));
    if (busca) return { titulo: '', opcoes: [{ rotulo: 'Buscar', icone: 'search', fazer: vm.busca.abrir }, { rotulo: 'Colar e buscar', icone: 'copiar', fazer: () => void vm.busca.colar() }, ...paginas] };
    const a = vm.abas.find(x => x.id === secao);
    if (a) return { titulo: a.rotulo, opcoes: [
      { rotulo: 'Abrir', icone: a.icone, fazer: () => vm.irPara(a.id) },
      ...(vm.noApp ? [] : [{ rotulo: 'Abrir em outra aba', icone: 'link' as const, fazer: () => { window.open(enderecoDaArea + '/' + a.id, '_blank'); } }]),
    ] };
    const chave = raiz.current?.querySelector<HTMLElement>('.cli-eclipse');
    const escuro = chave?.getAttribute('aria-checked') === 'true';
    return { titulo: '', opcoes: [
      ...(oculto('chamados.tela') ? [] : [{ rotulo: 'Nova solicitação', icone: 'plus' as const, fazer: () => vm.irPara('chamados') }]),
      { rotulo: 'Enviar documento', icone: 'upload', fazer: () => void abrirEnvio() },
      // pelo botão da Aparência, que também cuida do OLED
      { rotulo: escuro ? 'Modo claro' : 'Modo escuro', icone: escuro ? 'sun' : 'moon', fazer: () => chave?.click() },
      { rotulo: 'Ver o tutorial', icone: 'ajuda', fazer: vm.tutorial.abrir },
      ...paginas,
    ] };
  };

  // sem empresa, ou com o link pedindo a senha: a tela de entrar inteira, com a cara do site (23/12/2026)
  if (!vm.token) return <PortaDaArea veio={vm.veio} />;
  // a senha entrou e as bolinhas ainda estão virando o sinal de certo: o banco já abriu a área, mas a troca espera (29/12/2026)
  const nomeNaPorta = area.carregado && area.pedeLogin ? area.pedeLogin.nome : entrandoEm;
  if (nomeNaPorta !== null) return <EntrarComSenha token={vm.token} nome={nomeNaPorta} segurar={setEntrandoEm} aoEntrar={vm.reabrir} onOutraEmpresa={() => vm.irParaAPorta()} />;
  if (area.carregado && !area.valido && !area.pedeLogin) return <LinkQueNaoAbre erro={area.erro} empresas={vm.outrasEmpresas} abrir={vm.trocarDeEmpresa} entrar={() => vm.irParaAPorta()} tentar={vm.reabrir} noApp={vm.noApp} />;
  if (!area.carregado && !area.abrindo) return <ConferindoOLink />;

  return (
    // durante o tutorial a tela não faz a entrada animada a cada troca de aba (13/11/2026: "toda vez que clico no próximo roda a animação de carregando")
    <div ref={raiz} data-movimento-leve="" className="cli-app cli-raiz cli-gaveta" data-sem-animacao={vm.tutorial.modo ? '' : undefined}>
      {valido && (
        <>
          <aside className={'cli-lateral' + (vm.menuAberto ? ' aberta' : '')} id="cli-lateral" aria-label="Menu">
            <div>
              <div className="cli-marca" {...puxar}>
                <span className="brand-mark" aria-hidden="true"><MarcaN /></span>
                <span className="cli-marca-nome"><b>Nilma</b><small>Contabilidade</small></span>
                <button type="button" ref={xDaGaveta} className="drawer-x" aria-label="Fechar o menu" onClick={() => vm.setMenuAberto(false)}><Icone nome="x" width={16} height={16} /></button>
              </div>
              <nav className="cli-menu" aria-label="Seções">
                {/* só o que não está na barra de baixo nem nas abas do alto (29/12/2026: "tira isso do mais, o que ja temos acesso sem ele") */}
                {vm.abas.filter(a => !a.noTopo && !vm.abasDeBaixo.some(b => b.id === a.id)).map(a => (
                  <button key={a.id} type="button" data-secao={a.id} title={dicaDaAba(a)} className={'subnav-item cli-sec sec-' + a.id + (vm.aba === a.id ? ' active' : '')} aria-current={vm.aba === a.id ? 'page' : undefined} onClick={() => irPeloMenu(a.id)}>
                    <span className="cli-sec-ico" aria-hidden="true"><Icone nome={a.icone} width={17} height={17} /></span><span>{a.rotulo}</span>
                  </button>
                ))}
              </nav>
            </div>
            <div>
            {/* o cartão "Seu atendimento" do pé saiu (12/11/2026: "remove esse seu atendimento"): o contato fica em Fale com o escritório */}
            {/* a aparência (13/11/2026: o modo OLED): sistema, claro, escuro e OLED; no celular, no Mais */}
            <Aparencia />
            {/* o tutorial guiado de novo (13/11/2026); no celular, aparece no Mais */}
            <div className="cli-menu cli-menu-tutorial">
              <button type="button" className="subnav-item" title="Ver o tutorial" onClick={vm.tutorial.abrir}>
                <Icone nome="ajuda" width={16} height={16} /><span>Ver o tutorial</span>
              </button>
            </div>
            {/* o Sair à vista para quem entrou com e-mail e senha (23/12/2026); no celular, no Mais */}
            {vm.conta && (
              <div className="cli-menu">
                <button type="button" className="subnav-item" title={'Sair (' + vm.conta.email + ')'} disabled={vm.saindo} onClick={() => void vm.sair()}>
                  <Icone nome="logOut" width={16} height={16} /><span>{vm.saindo ? 'Saindo…' : 'Sair'}</span>
                </button>
              </div>
            )}
            </div>
          </aside>
          {vm.menuAberto && <div className="cli-fundo-gaveta" onClick={() => vm.setMenuAberto(false)} aria-hidden="true" />}
        </>
      )}
      {/* sem-lateral: o conteúdo usa a tela inteira, o menu vem por cima */}
      <div className="cli-corpo sem-lateral">
        <header ref={setTopo} className="cli-topo">
          <div className="cli-topo-meio">
            {/* a empresa no topo; com outras empresas abertas neste aparelho, vira a troca de empresa (12/11/2026) */}
            {(() => {
              const ficha = (
                <>
                  {valido && perfil.foto ? <span className="cli-empresa-ico cli-empresa-logo cli-empresa-foto"><img src={perfil.foto} alt="" /></span> : valido && vm.logo
                    ? <span className="cli-empresa-ico cli-empresa-logo"><LogoDaEmpresa src={vm.logo} alt={'Logo de ' + vm.empresa} /></span>
                    : <span className="cli-empresa-ico" data-iniciais={valido ? vm.iniciais : undefined} aria-hidden="true">{valido ? <Icone nome="predio" width={18} height={18} /> : <span className="cli-empresa-n"><MarcaN /></span>}</span>}
                  <div className="cli-empresa-txt">
                    <b>{valido ? vm.empresa : 'Nilma Contabilidade'}</b>
                    {valido && vm.cnpj && <small>{vm.rotuloDoDocumento} {vm.cnpj}</small>}
                  </div>
                </>
              );
              // sempre o botão com a seta (12/11/2026: "isso não está com o dropdown"); sem outra empresa, o menu explica
              if (!valido) return <div className="cli-empresa">{ficha}</div>;
              return (
                <MenuSuspenso className="cli-empresa cli-empresa-troca" titulo="Perfil e troca de empresa" dica="Perfil e troca de empresa" largura={380} rotulo={ficha}
                  conteudo={fechar => (
                    <div className="cli-troca">
                      {/* a empresa aberta no alto e, embaixo, uma linha para cada coisa (29/12/2026: "melhora esse menu"; antes, botões soltos) */}
                      <div className="cli-troca-aberta">
                        <span className={'cli-troca-retrato' + (!perfil.foto && vm.logo ? ' so-logo' : '')}><Avatar nome={vm.empresa} foto={perfil.foto ?? vm.logo ?? undefined} tamanho={48} onFoto={a => void perfil.por(a)} ocupado={perfil.ocupado} /></span>
                        <span className="cli-troca-txt">
                          <b className="cli-troca-nome">{vm.empresa}</b>
                          <small>{[vm.cnpj && vm.rotuloDoDocumento + ' ' + vm.cnpj, vm.regime].filter(Boolean).map(t => <span key={t}>{t}</span>)}</small>
                        </span>
                      </div>
                      <div className="cli-troca-grupo">
                        {vm.temFicha && <button type="button" className="cli-troca-opcao" onClick={() => { fechar(); vm.irPara('empresa'); }}><Icone nome="predio" width={18} height={18} />Dados cadastrais</button>}
                        {/* o perfil do cliente, com a foto de quem quiser (29/12/2026: "tem o perfil do cliente, a foto se quiser") */}
                        <label className={'cli-troca-opcao' + (perfil.ocupado ? ' ocupado' : '')}>
                          <Icone nome="camera" width={18} height={18} />Alterar foto
                          <input type="file" className="sr-only" accept={ACEITA_FOTO} disabled={perfil.ocupado} onChange={ev => { const f = ev.target.files?.[0]; ev.target.value = ''; if (f) void perfil.por(f); }} />
                        </label>
                        {perfil.foto && <button type="button" className="cli-troca-opcao" onClick={perfil.tirar}><Icone nome="x" width={18} height={18} />Tirar a foto</button>}
                      </div>
                      {vm.outrasEmpresas.length > 0 && (
                        <>
                          <p className="cli-troca-titulo">Trocar de empresa</p>
                          {/* sem tirar da lista (29/12/2026: "a empresa cadastrada ao usuario e permanente") */}
                          {vm.outrasEmpresas.map(p => (
                            <div key={p.token} className="cli-troca-linha">
                              <button type="button" className="cli-troca-item" onClick={e => trocarDeMarca(e.currentTarget.querySelector('.cli-troca-marca'), () => { fechar(); vm.trocarDeEmpresa(p.token); })}>
                                <span className="cli-troca-marca">{p.logo ? <LogoDaEmpresa src={p.logo} alt="" /> : p.iniciais}</span>
                                <span className="cli-troca-txt">
                                  <b className="cli-troca-um" title={p.nome}>{p.nome}</b>
                                  {p.documento && <small>{(formatos.limparDocumento(p.documento).length === 11 ? 'CPF ' : 'CNPJ ') + p.documento}</small>}
                                </span>
                                {p.quando && <span className="cli-troca-quando">{p.quando}</span>}
                              </button>
                            </div>
                          ))}
                        </>
                      )}
                      {/* as outras empresas vêm do login, que o escritório define (23/11/2026: "melhor o escritorio setar isso por cada
                          login"); antes, um campo de colar o link */}
                      {/* o que ficava no pé do menu lateral, no computador (29/12/2026); no celular, no Mais */}
                      {!celular && (
                        <div className="cli-troca-grupo">
                          <div className="cli-troca-aparencia"><Icone nome="moon" width={18} height={18} /><Aparencia /></div>
                          <button type="button" className="cli-troca-opcao" onClick={() => { fechar(); vm.tutorial.abrir(); }}><Icone nome="ajuda" width={18} height={18} />Ver o tutorial</button>
                        </div>
                      )}
                      {/* quem entrou com a senha (19/11/2026, senha parte 2): o e-mail e o Sair deste aparelho */}
                      {vm.conta && (
                        <div className="cli-troca-grupo">
                          <button type="button" className="cli-troca-opcao" disabled={vm.saindo} onClick={() => { fechar(); void vm.sair(); }}>
                            <Icone nome="logOut" width={18} height={18} /><span className="cli-troca-txt"><span>{vm.saindo ? 'Saindo…' : 'Sair'}</span><small title={vm.conta.email}>{vm.conta.email}</small></span>
                          </button>
                        </div>
                      )}
                    </div>
                  )} />
              );
            })()}
          </div>
          {/* as abas do Início no cabeçalho (29/12/2026: "coloca isso no cabecalho"), fora das telas: não se mexem quando a tela troca.
              No computador, todas as telas; no RH do celular, os dois pedidos dele no lugar */}
          {valido && !(celular && vm.aba === 'dp') && (
            <AjudaDaTelaContexto.Provider value={vm.aba === 'inicio' || vm.aba === 'documentos' ? ajudaDaTela : null}>
              <AbasDoInicio aba={vm.aba} telas={vm.abas.filter(a => a.id !== 'empresa')} irPara={daCasca.irPara} />
            </AjudaDaTelaContexto.Provider>
          )}
          {valido && (
            <div className="cli-topo-dir">
              {/* a busca geral (13/11/2026): no computador, o campo com o Ctrl K; no celular, só a lupa */}
              {!oculto('topo.busca') && <button type="button" className="cli-busca-topo" data-tutorial="busca" onClick={vm.busca.abrir} aria-label="Buscar na área (Ctrl+K)" title="Buscar (Ctrl+K)">
                <Icone nome="search" width={18} height={18} /><span className="cli-so-largo cli-busca-topo-txt">Buscar guia, documento, pedido…</span><kbd className="cli-tecla cli-so-largo">Ctrl K</kbd>
              </button>}
              {!oculto('topo.sino') && <MenuSuspenso className="icon-btn cli-sino" icone="sino" semSeta direita dica="Notificações" titulo="Notificações"
                rotulo={vm.naoLidas > 0 ? <span className="cli-sino-conta" aria-label={vm.naoLidas + ' notificação(ões) nova(s)'}>{vm.naoLidas}</span> : null}
                conteudo={fecharMenu => (
                  <div className="cli-avisos">
                    <div className="cli-avisos-topo">
                      <span>Notificações</span>
                      {vm.haParaMarcar && <button type="button" className="btn btn-ghost" onClick={vm.marcarLidas}>Marcar como lidas</button>}
                    </div>
                    {vm.avisos.length ? vm.avisos.map(n => (
                      <button key={n.id} type="button" className={'cli-aviso-item' + (vm.lida(n.id) ? ' lida' : '')} onClick={() => { fecharMenu(); if (n.confirmarEntrega) { void vm.confirmarEntrega(n.confirmarEntrega, n.texto.split(':')[0]); } else if (n.comunicado) { vm.marcarLida(n.id); vm.abrirComunicado(n.comunicado); } else if (n.pendencia) { const p = n.pendencia; void abrirPendencia(p, n.texto).then(sem => { if (sem) void vm.marcarSemMovimento(p.competencia, p.mes); }); } else if (n.enviar) abrirEnvioDoTipo(n.enviar, n.prefixo); else vm.abrirAviso(n); }}>
                        <span className={'cli-notif-ico t-' + n.tom} aria-hidden="true"><Icone nome={n.icone} width={16} height={16} /></span>
                        <span className="cli-notif-txt"><b>{n.titulo}</b><span>{n.texto}</span></span>
                        <Icone nome="chevronRight" width={16} height={16} className="cli-notif-seta" />
                      </button>
                    )) : <Vazio icone="sino" titulo="Nada novo" texto="Quando o escritório mandar algo, aparece aqui." />}
                  </div>
                )} />}
              {/* neutro (28/12/2026: "dois botoes disputando atencao"): o vermelho é do Enviar documento */}
              {vm.aba !== 'chamados' && !oculto('chamados.tela') && <button type="button" className="btn cli-so-largo" onClick={() => vm.irPara('chamados')}><Icone nome="plus" width={16} height={16} />Nova solicitação</button>}
              {/* na barra do alto, ao lado do sino (29/12/2026: "colocando esse botao la em cima, na barra de notificacoes"); no celular,
                  só o ícone. O Início, Documentos e Solicitações já têm o seu na página, e o RH e o Fale com o escritório não têm
                  ("remove esse botao do rh", "remoce enviar documento daqui") */}
              {!['inicio', 'chamados', 'documentos', 'dp', 'solicitacoes', 'contato'].includes(vm.aba) && <button type="button" className="btn btn-primary cli-topo-enviar cli-ini-enviar" onClick={abrirEnvio} title="Enviar documento" aria-label="Enviar documento">
                <Icone nome="upload" width={17} height={17} /><span>Enviar documento</span>
              </button>}
            </div>
          )}
        </header>
        <main className={'cli-main' + (vm.aba === 'inicio' || vm.aba === 'documentos' ? ' das-abas' : '')}>
          {!area.carregado ? <EsqueletoDaArea /> : (
            // o "?" ao lado do título abre o tutorial só desta tela (15/11/2026); some durante o tutorial
            <TelaAbertaContexto.Provider value={vm.abas.find(a => a.id === vm.aba) ?? null}>
            <AjudaDaTelaContexto.Provider value={ajudaDaTela}>
              {vm.aba === 'inicio' && <Inicio key={chaveDaTela} {...daCasca} naoVistos={vm.naoVistos} onWhatsapp={c.whatsappLink ? abrirWhatsapp : undefined} />}
              {vm.aba === 'documentos' && <Documentos key={chaveDaTela} {...daCasca} onWhatsapp={c.whatsappLink ? abrirWhatsapp : undefined} />}
              {vm.aba === 'dp' && <DepartamentoPessoal key={chaveDaTela} {...daCasca} topo={topo} />}
              {/* não é recriada a cada navegação (o rascunho de uma nova solicitação se perderia): só ao trocar de empresa; a
                  solicitação pedida abre dentro dela (useChamados) */}
              {vm.aba === 'chamados' && <Chamados key={vm.token} {...daCasca} />}
              {vm.aba === 'solicitacoes' && <Solicitacoes {...daCasca} />}
              {vm.aba === 'faturamento' && <Faturamento {...daCasca} />}
              {vm.aba === 'empresa' && <Empresa {...daCasca} />}
              {vm.aba === 'contato' && <Contato {...daCasca} contato={c} onWhatsapp={c.whatsappLink ? abrirWhatsapp : undefined} />}
            </AjudaDaTelaContexto.Provider>
            </TelaAbertaContexto.Provider>
          )}
        </main>
      </div>
      {/* o botão direito com as opções da página e os atalhos do teclado (28/12/2026) */}
      {valido && <MenuDaPagina raiz={raiz} perguntar={oculto('chamados.tela') && c.whatsappLink ? abrirWhatsapp : conversa.abrir}
        daCasca={opcoesDaCasca}
        atalhos={[
          ...vm.abas.map((a, i) => ({ rotulo: a.rotulo, atalho: 'Alt+' + (i + 1), fazer: () => vm.irPara(a.id) })),
          ...(oculto('chamados.tela') ? [] : [{ rotulo: 'Nova solicitação', atalho: 'Alt+N', fazer: () => vm.irPara('chamados') }]),
          { rotulo: 'Enviar documento', atalho: 'Alt+U', fazer: () => void abrirEnvio() },
        ]} />}
      {valido && <Conversinha vm={conversa} />}
      {vm.tutorial.modo && valido && <Tutorial passos={vm.tutorial.passos} abaAtual={vm.aba} irPara={vm.tutorial.irPara} onFechar={vm.tutorial.fechar}
        key={vm.tutorial.passos[0]?.id} telas={vm.tutorial.telas} jaViu={vm.tutorial.jaViu} abrirTela={vm.tutorial.abrirTela} />}
      {vm.certificadoVencido && <JanelaDoCertificado {...vm.certificadoVencido}
        {...(vm.exemplos ? { renovar: () => { vm.certificadoVencido?.cancelar(); toast('Na versão de exemplo o WhatsApp não abre.'); } } : {})} />}
      {vm.busca.aberta && <BuscaGeral inicial={vm.busca.inicial} indice={vm.busca.indice} onEscolher={vm.busca.escolher} onFechar={vm.busca.fechar} />}
      {/* a barra de abas de baixo, no celular (13/11/2026: "cara de app no celular"); o Mais abre o menu inteiro */}
      {valido && (
        <nav className="cli-abas-baixo" aria-label="Seções principais">
          {vm.abasDeBaixo.map(a => (
            <button key={a.id} type="button" className={'cli-aba-baixo cli-sec sec-' + a.id + (a.ativa ? ' ativa' : '')} aria-current={a.ativa ? 'page' : undefined} onClick={() => irPeloMenu(a.id)}>
              <span className="cli-aba-baixo-ico"><Icone nome={a.icone} width={20} height={20} />{a.conta > 0 && <span className="cli-aba-baixo-conta">{a.conta}</span>}</span>
              <span>{a.rotulo}</span>
            </button>
          ))}
          <button type="button" ref={botaoMais} data-tutorial="mais" className={'cli-aba-baixo' + (vm.maisAtivo ? ' ativa' : '')} aria-expanded={vm.menuAberto} aria-controls="cli-lateral" onClick={() => vm.setMenuAberto(true)}>
            <span className="cli-aba-baixo-ico"><Icone nome="menu" width={20} height={20} /></span>
            <span>Mais</span>
          </button>
        </nav>
      )}
    </div>
  );
}
