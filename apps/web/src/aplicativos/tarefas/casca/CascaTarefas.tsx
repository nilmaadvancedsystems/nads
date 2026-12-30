// View da casca da Tarefas (a Casca comum do nads). telaInteira: sem a barra lateral e sem o título (o Drive).
import { InfinitoAnimado, MinimumAnimado } from '@nads/ui';
import { Casca, Icone, MenuSuspenso, type NomeIcone } from '@nads/ui';
import { type ReactNode } from 'react';
import { LugarDasAcoes, useLateralDoTopo, useTituloDoTopo, useTrilhaDoTopo } from '../../../comum/topo';
import { useAvisoDeBloqueio, useModoDesenvolvedor } from '../../../comum/modoDesenvolvedor';
import type { IdAplicacao } from './navegacao';
import { useCascaTarefas } from './useCascaTarefas';
import { JanelaDosFeedbacks } from '../telas/feedback/FeedbacksDoNads';
import { abrirFeedbacks, fecharFeedbacks, useFeedbacksAbertos } from './mesa/estadoDoPopup';
import { peDaGaveta } from './PeDaGaveta';
import { baixarOAplicativo, podeBaixarOAplicativo } from './baixarAplicativo';
import { AvisoDeCertificados } from './AvisoDeCertificados';
import { CobrancaDeTeste, JanelaDaCobranca } from './JanelaDaCobranca';
import { LembreteDaFoto } from './LembreteDaFoto';
import { PopupDeCertificados } from './PopupDeCertificados';
import { FelizNadstalDaVez } from './FelizNadstalDaVez';
import { useAvisoDosMeusFeedbacks } from './useAvisoDosMeusFeedbacks';
import { CartaoDaEmpresa } from './CartaoDaEmpresa';
import { useCorreioDeTarefas } from './useCorreioDeTarefas';
import { AvisoDaReinf } from './AvisoDaReinf';
import { AvisosDaEquipe } from './AvisosDaEquipe';
import { useMuralNovo } from './useMuralNovo';
import { useNovidade } from '../../../comum/novidades';
import { PopupDoPerfil } from './mesa/PopupDoPerfil';
import { CentralDeNotificacoes } from '../telas/inicio/CentralDeNotificacoes';
import { BaterPonto } from '../telas/ponto/BaterPonto';
import { AtualizarOAplicativo } from './AtualizarOAplicativo';
import { BotaoDosDownloads } from './BotaoDosDownloads';
import { BotaoDasAnotacoes } from '../telas/anotacoes/BotaoDasAnotacoes';
import { abrirSuporte, useEstadoDoSuporte } from '../telas/suporte/estadoDoSuporte';

/**
 * O avatar no canto do cabeçalho (como o do Entregas e o do GitHub): as iniciais; aberto, a Minha página e sair. Sem o
 * "Enviar feedback" (Vitor, 28/10/2026: "para enviar, deixe só o balão"; para ver, só o pé do menu lateral). A Central de
 * tarefas (28/10/2026: o delegador "irá estar em perfil"), logo depois da Minha conta.
 */
function AvatarDaPessoa({ vm, abrirCentral }: { vm: ReturnType<typeof useCascaTarefas>; abrirCentral: () => void }) {
  // as notificações na foto, em popup (10/12/2026, a novidade 'chamar-na-mesa': "essa aba de notificações eu quero trocar para a
  // foto de perfil e em formato de popup"), com os mesmos itens do menu de antes embaixo
  const popup = useNovidade('notificacoes-no-perfil');
  // o Suporte, que era o botão do canto (21/12/2026: "coloca o botao de suporte como opcao no popup de perfil e deixa apenas o
  // whatsapp la em baixo"), com os pedidos em aberto ao lado
  const doSuporte = useEstadoDoSuporte();
  const suporte = { rotulo: 'Suporte', icone: 'mensagem' as const, numero: doSuporte.pedidos, onClick: abrirSuporte };
  const aplicativo = podeBaixarOAplicativo() ? [{ rotulo: 'Baixar o aplicativo', icone: 'download' as const, onClick: baixarOAplicativo }] : [];
  if (popup) return (<>
    <CentralDeNotificacoes />
    <PopupDoPerfil nome={vm.perfil.nome} foto={vm.perfil.foto} itens={[
      { rotulo: 'Minha conta', icone: 'usuario', onClick: () => vm.abrirPessoal('conta') },
      { rotulo: 'Minhas tarefas', icone: 'checklist', onClick: abrirCentral },
      suporte,
      ...aplicativo,
      ...(vm.podeDev ? [{ rotulo: 'Modo desenvolvedor', icone: 'settings' as const, marcado: vm.dev, onClick: () => vm.setDev(!vm.dev) }] : []),
      'separador',
      { rotulo: vm.perfil.sair, icone: 'logOut', onClick: vm.trocarPessoa },
    ]} />
  </>);
  return (
    <MenuSuspenso rotulo={vm.perfil.foto ? <img className="gh-avatar-foto" src={vm.perfil.foto} alt="" /> : vm.perfil.iniciais} className={'gh-avatar' + (vm.naPessoal ? ' ativo' : '')} dica={vm.perfil.nome} titulo={vm.perfil.nome} direita animado
      itens={[
        { rotulo: 'Minha conta', icone: 'usuario', onClick: () => vm.abrirPessoal('conta') },
        { rotulo: 'Minhas tarefas', icone: 'checklist', onClick: abrirCentral },
        { rotulo: suporte.numero ? 'Suporte (' + suporte.numero + ')' : 'Suporte', icone: suporte.icone, onClick: abrirSuporte },
        ...aplicativo,
        // só ver tudo, sem alterar nada (Vitor, 06/10/2026); só para quem tem o papel Desenvolvedor (06/11/2026)
        ...(vm.podeDev ? [{ rotulo: 'Modo desenvolvedor', icone: 'settings' as const, marcado: vm.dev, onClick: () => vm.setDev(!vm.dev) }] : []),
        'separador',
        { rotulo: vm.perfil.sair, icone: 'logOut', onClick: vm.trocarPessoa },
      ]} />
  );
}

/**
 * A empresa aberta (27/10/2026): no cabeçalho, o cartão dela; na barra lateral, as páginas dela (Tarefas, Visão geral,
 * Drive e, no Fiscal, as ferramentas) no lugar das de Minhas empresas.
 */
export interface EmpresaDaCasca {
  codigo: number | null; nome: string; rota: string;
  paginas: { id: string; rotulo: string; icone: NomeIcone; titulo: string }[];
  pagina: string;
  onPagina: (id: string) => void;
}

/** semLateral: sem a barra lateral, mas com o título (Minhas empresas, uma tela só; 27/10/2026). */
export function CascaTarefas({ app, pagina, telaInteira, semLateral, larga, empresa, children }: { app: IdAplicacao; pagina: string; telaInteira?: boolean; semLateral?: boolean; larga?: boolean; empresa?: EmpresaDaCasca; children: ReactNode }) {
  const vm = useCascaTarefas(app, pagina);
  // a barra lateral que a página pôs (o <LateralDoTopo>; o minimum, 30/11/2026) vale no lugar da do aplicativo
  const lateralDaPagina = useLateralDoTopo();
  const secoes = lateralDaPagina ? lateralDaPagina.secoes : empresa ? empresa.paginas.map(p => ({ id: p.id, rotulo: p.rotulo, icone: p.icone, grupo: 1, ativa: p.id === empresa.pagina })) : vm.secoes;
  // o título que a página pôs (o <TituloDoTopo>) vale no lugar do do menu
  const tituloDaPagina = useTituloDoTopo();
  // o minimum sem empresa aberta fica sem título (25/11/2026: "Remova" o "minimum" do topo da tela inicial)
  const titulo = empresa ? empresa.paginas.find(p => p.id === empresa.pagina)?.titulo || '' : tituloDaPagina.texto || (app === 'shadersci' || app === 'lancatudo' ? '' : vm.titulo);
  const seloDoTitulo = !empresa && tituloDaPagina.texto ? tituloDaPagina.selo : undefined;
  const trocarDoTitulo = !empresa && tituloDaPagina.texto ? tituloDaPagina.trocar : undefined;
  const trilha = useTrilhaDoTopo();
  const [dev] = useModoDesenvolvedor();
  const certificadoEmPopup = useNovidade('certificado-em-popup');
  // o minimum (25/11/2026: "Troca o nome tarefas, pela logo do minimum, deixando ela centralizada no cabeçalho"): a logo no
  // centro; o clique volta aos apps da empresa aberta (tira o ?m=), ou fica na escolha da empresa
  // a logo do minimum saiu do cabeçalho (16/12/2026: "isso aqui tá estranho, tira a logo do minimum"); a aba minimum continua
  const marcaNoCentro = undefined;
  // o minimum: a empresa aberta no cabeçalho, do lado do N (16/12/2026: "coloca o número da empresa do lado do N"), com o mesmo
  // menu do título (os apps e o Trocar de empresa); o título grande da página sai
  const empresaNoTopo = (app === 'shadersci' || app === 'lancatudo') && !empresa && tituloDaPagina.texto ? tituloDaPagina : null;
  const itensDaEmpresa = empresaNoTopo?.trocar?.menu?.flatMap(i => [...(i.separado ? ['separador' as const] : []), { rotulo: i.rotulo, icone: i.icone, onClick: i.onClick }]);
  // o código em negrito e a razão social em cinza (cortada com … se for longa)
  const [codigoNoTopo, ...resto] = (empresaNoTopo?.texto || '').split(' · ');
  const rotuloDaEmpresa = <><b className="gh-empresa-cod">{resto.length ? codigoNoTopo : ''}</b><span className="gh-empresa-nome">{resto.length ? resto.join(' · ') : codigoNoTopo}</span></>;
  const cartaoDoMinimum = empresaNoTopo ? (
    itensDaEmpresa?.length
      ? <MenuSuspenso rotulo={rotuloDaEmpresa} className="gh-empresa-topo" dica={empresaNoTopo.trocar?.titulo} itens={itensDaEmpresa} />
      : <button type="button" className="gh-empresa-topo" title={empresaNoTopo.trocar?.titulo} onClick={empresaNoTopo.trocar?.onClick}>{rotuloDaEmpresa}<Icone nome="caretDown" /></button>
  ) : undefined;
  const feedbacks = useFeedbacksAbertos();
  // o aviso da tarefa nova (28/10/2026); a Central virou o módulo Minhas tarefas (30/10/2026), sem o correio no pé do menu
  useCorreioDeTarefas();
  // os avisos novos do mural: o número no Início da gaveta e o aviso quando chega (06/11/2026)
  const mural = useMuralNovo();
  useAvisoDeBloqueio();
  // o feedback que o admin pôs em Resolvendo: avisa quem mandou (26/10/2026)
  useAvisoDosMeusFeedbacks();
  return (
    <Casca sistema="NADS" marcaNoCentro={marcaNoCentro} temaNaGaveta={false} empresa={vm.empresa} versao={vm.versao} trilha={trilha} secoes={secoes} paginas={vm.paginas} titulo={telaInteira || vm.semTitulo || empresaNoTopo ? '' : titulo} seloDoTitulo={telaInteira || vm.semTitulo || empresaNoTopo ? undefined : seloDoTitulo} trocarDoTitulo={telaInteira || vm.semTitulo || empresaNoTopo ? undefined : trocarDoTitulo} saudacao={vm.saudacao}
      lateral={!telaInteira && lateralDaPagina ? undefined : telaInteira || semLateral || vm.soAbas ? 'nenhuma' : undefined} larga={telaInteira || larga}
      acoes={telaInteira || vm.semTitulo || (empresa && !titulo) ? undefined : <LugarDasAcoes />} onSecao={lateralDaPagina ? lateralDaPagina.onSecao : empresa ? empresa.onPagina : vm.onSecao} onPagina={vm.onPagina} onInicio={vm.inicio} onAplicativos={vm.abrirInicio}
      contadorDoInicio={mural.naoLidos ? String(mural.naoLidos) : undefined}
      // o Chamar na mesa fica só no balão do suporte (Vitor, 10/12/2026: "Chamar só no suporte")
      onEmpresa={vm.trocarPessoa} aplicativos={vm.aplicacoes} onAplicativo={vm.onAplicacao} aoPassarNoAplicativo={vm.adiantarAplicacao} aoPassarNaSecao={lateralDaPagina || empresa ? undefined : vm.adiantarSecao}
      cartaoNoTopo={empresa ? <CartaoDaEmpresa empresa={empresa} /> : undefined} aoLadoDoN={cartaoDoMinimum}
      marca={app === 'lancatudo' ? <InfinitoAnimado /> : app === 'shadersci' ? <MinimumAnimado comLuminaria /> : undefined}
      // o Bater ponto (17/12/2026) só aparece para quem bate o ponto pelo nads (meio período); à direita dele, as Anotações (21/12/2026)
      topoDireita={<><AtualizarOAplicativo /><BotaoDosDownloads /><BaterPonto /><BotaoDasAnotacoes /><AvatarDaPessoa vm={vm} abrirCentral={vm.abrirTarefas} /></>}
      // o pé da gaveta: Feedbacks, Ferramentas e Configurações (PeDaGaveta.tsx; o mesmo dentro da Tarefa)
      peDaGaveta={peDaGaveta(vm, abrirFeedbacks)}>
      {feedbacks && <JanelaDosFeedbacks fechar={fecharFeedbacks} />}
      {/* os certificados vencidos ou vencendo (19/10/2026): só o admin */}
      {/* no dev, o certificado vencendo numa janela, para quem é responsável pela empresa (e o admin, todas; 10/12/2026) */}
      {certificadoEmPopup ? <PopupDeCertificados /> : <AvisoDeCertificados ligado={vm.admin} />}
      {children}
      {/* a cobrança de quem delegou, por cima de tudo até responder (16/11/2026); no modo desenvolvedor não abre (27/11/2026: "isso
          ta bugado no modo dev, remove isso!"): fora dele, segue igual */}
      {!dev && <JanelaDaCobranca />}
      {/* a de exemplo do ⚡ Dados de teste (10/12/2026) */}
      {dev && <CobrancaDeTeste />}
      {/* no lugar da janela do e-mail pessoal (o e-mail passa a ser obrigatório no cadastro), o lembrete da foto de perfil
          para quem ainda não tem (Vitor, 10/12/2026; só no modo desenvolvedor) */}
      <LembreteDaFoto />
      {/* a REINF cobrada pelo DP, a transmitida que a pessoa cobrou e o lembrete do prazo (14/12/2026; só no dev) */}
      <AvisoDaReinf />
      {/* a cobrança da tarefa, o que volta dela, os documentos e as reuniões: o aviso na tela e no computador (22/12/2026) */}
      <AvisosDaEquipe />
      {/* o Feliz NADStal, uma vez por pessoa no ano, quando o tema de Natal valer para todos (fora do modo desenvolvedor) */}
      <FelizNadstalDaVez />
    </Casca>
  );
}
