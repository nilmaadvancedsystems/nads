// ViewModel da casca da Área do Cliente (Vitor, 16/10/2026): o token do link, o que o espelho mostra e a aba aberta.
// Acompanha o link inteiro; cada aba tira o que precisa daqui. As abas seguem o protótipo do Vitor: Visão geral,
// Documentos (com o Enviar), Guias e obrigações (com a Agenda), Departamento pessoal e Solicitações. Os links antigos
// (/agenda e /enviar) continuam abrindo a aba nova certa. Com o banco (17/10/2026), as abas sem fonte (Central de
// documentos e Departamento pessoal) somem do menu, e o link antigo delas cai numa aba que existe.
import { areaCliente as ac, formatos } from '@nads/core';
import { definirLateralOculta, lerLateralOculta, useRetorno, type NomeIcone } from '@nads/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCelular } from '../partes/useCelular';
import { useLocation, useNavigate, useParams } from 'react-router';
import { AREA_VAZIA, type ContaDoCliente, type EstadoDaArea } from '../dados/areaCliente';
import { repoAreaCliente } from '../dados/repo';
import { abasDoCelular, diaRelativo, seloDoRegime, tokenDoLink, iniciaisDaEmpresa, linkDoWhatsapp, WHATSAPP_DO_ESCRITORIO, nomeDaPessoa, notificacoes, perfisComEste, ultimaEmpresa, comAsDaConta, type PerfilGuardado } from '../dados/regras';
import { esquecerAsDaConta, guardarPerfis, lerPerfis } from '../dados/perfis';
import { adotarMarcasAntigas, guardarGuiaPaga, guiasPagasAqui, semAsPagasAqui } from '../dados/guiasPagas';
import { avisoLido, guardarLidas, lidasDoSino, pedeAcao, soAsQueAindaExistem } from '../dados/sinoLido';
import { TOKEN_COMO_NO_BANCO, TOKEN_DE_EXEMPLO, TOKEN_SEM_GUIA_A_PAGAR } from '../dados/areaCliente.memoria';
import { guiasDoMomento } from '../dados/visaoGeral';
import { bibliotecaDoCliente, pastaDoDocumento, PASTAS_DA_BIBLIOTECA } from '../dados/biblioteca';
import { indiceDaBusca, type ItemDaBusca } from '../dados/busca';
import { oculto } from '../dados/ocultos';
import { pedidosFeitos } from '../dados/pedidosFeitos';
import { acharParte, passosComDados, passosDaTela, passosDoTutorial, passosQueExistem, telasComTutorial, type PassoDoTutorial } from '../dados/tutorial';
import { lerPrimeirosPassos, marcarTelaVista, marcarTourConcluido, ocultarPrimeirosPassos, primeirosPassos } from '../dados/primeirosPassos';
import { adiarRenovacao, LINK_DA_RENOVACAO, pedeRenovacao } from '../dados/avisoDoCertificado';
import { jaViuOTutorial, marcarTutorialVisto } from '../dados/tutorialVisto';
import { useCopiar } from './useCopiar';
import { usePolitica } from './usePolitica';
import { anotarQueMexeu, esquecerQueMexeu, fechouPorParada, guardarQueFechouPorParada, paradaDesde, PARADA_MS, soNestaVisita } from '../dados/visita';
import type { VeioParaAPorta } from './usePortaDaArea';

const NO_APP = import.meta.env.VITE_APLICATIVO === 'app-cliente';

export type IdAba = 'inicio' | 'documentos' | 'guias' | 'dp' | 'solicitacoes' | 'chamados' | 'faturamento' | 'empresa' | 'contato';
/** As abas do menu; as do Administrativo (12/11/2026: o Faturamento, os Dados cadastrais e o Fale com o escritório, que
 *  eram janelas) vêm embaixo do título dele. */
export const ABAS: { id: IdAba; rotulo: string; icone: NomeIcone; administrativo?: boolean; /** está no cabeçalho: não repete no menu (29/12/2026: "documentos e guias pode tirar") */ noTopo?: boolean }[] = [
  // (17/11/2026: "remove esse boa tarde e esse inicio ... uma tela de guias e documentos la") era Visão geral; (28/12/2026: "esses 3 ficaram meio q a mesma coisa") os três com nome curto e diferente
  { id: 'inicio', rotulo: 'Início', icone: 'home' },
  { id: 'documentos', rotulo: 'Documentos', icone: 'pastaAberta', noTopo: true },
  { id: 'dp', rotulo: 'RH', icone: 'equipe' }, // (16/11/2026: "muda isso para RH") era Registro
  // o histórico do RH e dos recálculos (30/12/2026: "pode colocar no menu superior"); 'chamados', a de antes, continua oculta
  { id: 'solicitacoes', rotulo: 'Solicitações', icone: 'caixaEntrada' },
  { id: 'chamados', rotulo: 'Solicitações', icone: 'mensagem' },
  // com os impostos do ano dentro (23/11/2026: "impostos entram dentro do faturamento")
  { id: 'faturamento', rotulo: 'Faturamento e impostos', icone: 'barChart', administrativo: true },
  { id: 'empresa', rotulo: 'Dados cadastrais', icone: 'predio', administrativo: true },
  { id: 'contato', rotulo: 'Fale com o escritório', icone: 'atendimento', administrativo: true },
];
/** O que a aba aberta pelo irPara já faz ao abrir: abrir a conversa de um chamado, ou o formulário com o assunto e o título. */
export interface PedidoDaTela { chamado?: string; /** Guias já em "Todas" (o aviso de guia nova) */ todas?: true; novoChamado?: { tipo: ac.TipoDeChamado; titulo: string; /** qual documento, já escolhido (a certidão que vence) */ documento?: string }; /** a busca já preenchida (a busca geral, 13/11/2026) */ busca?: string }
// a tela Guias veio para o Início, em Minhas guias (29/12/2026); os links e os avisos com /guias continuam abrindo
const APELIDOS: Record<string, IdAba> = { guias: 'inicio', agenda: 'inicio', vencimentos: 'inicio', enviar: 'documentos', falar: 'contato', impostos: 'faturamento' };

export function useAreaCliente() {
  const { token = '', aba } = useParams();
  const navegar = useNavigate();
  // a raiz pedida de propósito (o Sair, "Entrar com e-mail e senha"): mostra a entrada em vez de abrir a última empresa (23/12/2026)
  // quando a Área fecha por ficar parada a página recarrega, e o motivo vem do recado guardado na aba (24/12/2026)
  const [recado] = useState<VeioParaAPorta | null>(() => (fechouPorParada() ? { porta: true, motivo: 'parada' } : null));
  useEffect(() => { guardarQueFechouPorParada(false); }, []);
  const doEstado = useLocation().state as VeioParaAPorta | null | undefined;
  const veio: VeioParaAPorta | null = doEstado ?? recado;
  const pediuAPorta = !token && veio?.porta === true;
  // a pergunta e o aviso do "Confirmar que recebi" (18/11/2026, ficha confirmar-entrega)
  const { modal, toast: toastDoRetorno } = useRetorno();
  const copiar = useCopiar();
  // a área é a DESTE link: ao trocar de empresa (ou sair), a da anterior não vale nem por um instante (23/12/2026: o nome dela
  // ia parar no link novo, na lista de empresas do aparelho)
  const [aberta, setAberta] = useState<{ token: string; area: EstadoDaArea }>({ token, area: AREA_VAZIA });
  const areaBruta = aberta.token === token ? aberta.area : AREA_VAZIA;
  // (26/11/2026: "tem como eu fazer um jeito de remover isso da tela em algum botao? caso a pessoa ja tenha pago") as guias
  // que o cliente marcou "Já paguei" neste aparelho saem do "A pagar" em todas as abas
  const [pagasAqui, setPagasAqui] = useState(() => guiasPagasAqui(token));
  const tokenDaTela = useRef(token);
  useEffect(() => { tokenDaTela.current = token; setPagasAqui(guiasPagasAqui(token)); }, [token]);
  useEffect(() => { const novas = adotarMarcasAntigas(token, areaBruta.guias); if (novas) setPagasAqui(novas); }, [token, areaBruta.guias]);
  const area = useMemo(() => (pagasAqui.size ? { ...areaBruta, guias: semAsPagasAqui(areaBruta.guias, pagasAqui) } : areaBruta), [areaBruta, pagasAqui]);
  // (28/12/2026) a Central de documentos (e a busca por documento) continua com todas: o "Já paguei" tira só do "A pagar"
  const todasAsGuias = areaBruta.guias;
  // o dia de hoje fixo enquanto a página está aberta (a situação das guias vem dele)
  const [hoje] = useState(() => new Date());

  // a tela de senha do link entrou: assina de novo. Quando a Área caiu na tela de senha com tudo parado (o Sair de outra
  // aba), ou quando a conta já era a mesma (o login não avisa de novo), ninguém mais ouvia e a tela ficava no "Entrar" (24/12/2026)
  const [vez, setVez] = useState(0);
  const reabrir = useCallback(() => setVez(v => v + 1), []);
  useEffect(() => repoAreaCliente.assinar(token, a => setAberta({ token, area: a })), [token, vez]);

  // as abas que este link consegue mostrar (o banco ainda não tem documentos do escritório nem o pessoal)
  // os Dados cadastrais só com a ficha da empresa (o banco ainda não tem)
  // a Central de documentos sempre (12/11/2026, a biblioteca: as guias, o DP, as DANFEs e o que o cliente enviou também moram lá)
  const abas = ABAS.filter(a => (a.id !== 'dp' || area.secoes.dp) && (a.id !== 'empresa' || !!area.ficha) && (a.id !== 'faturamento' || !oculto('faturamento.tela')) && (a.id !== 'chamados' || !oculto('chamados.tela')));
  const pedida: IdAba = ABAS.find(a => a.id === aba)?.id ?? APELIDOS[aba ?? ''] ?? 'inicio';
  // escondida: Solicitações abre o Fale com o escritório; o resto volta para o Início
  // o aviso do WhatsApp ("o escritório respondeu") abre /chamados: cai no histórico, quando ele tem algo
  const atual: IdAba = abas.some(a => a.id === pedida) ? pedida : pedida === 'chamados' ? (pedidosFeitos(area.chamados, area.envios).length ? 'solicitacoes' : 'contato') : 'inicio';
  // no celular o menu é uma gaveta (como no protótipo): abre pelo ☰ e fecha ao escolher uma aba
  const [menuAberto, setMenuAberto] = useState(false);
  // no PC a lateral recolhe só para os ícones, como a do app (Vitor, 17/10/2026: "coloca pra esconder a aba lateral assim
  // como no app"): a mesma preferência do nads, guardada no navegador (lerLateralOculta/definirLateralOculta, com try/catch)
  const [recolhidaNoPc, setRecolhida] = useState(lerLateralOculta);
  const alternarLateral = () => { const nova = !recolhidaNoPc; setRecolhida(nova); definirLateralOculta(nova); };
  // no celular a gaveta é sempre a inteira (27/11/2026: a lateral recolhida no PC fazia a gaveta do celular abrir só com os
  // ícones, sem os nomes e com o claro/escuro um embaixo do outro)
  const celular = useCelular();
  const recolhida = recolhidaNoPc && !celular;
  // a gaveta fecha com o Esc
  useEffect(() => {
    if (!menuAberto) return;
    const tecla = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setMenuAberto(false); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [menuAberto]);
  const irPara = (id: IdAba, pedido?: PedidoDaTela) => { setMenuAberto(false); navegar('/cliente/' + encodeURIComponent(token) + '/' + id, { state: pedido ?? null }); window.scrollTo(0, 0); };
  const empresas = area.resumo?.empresas ?? [];
  const empresa = empresas.length > 1 ? empresas[0].nome + ' e mais ' + (empresas.length - 1) : empresas[0]?.nome ?? '';
  const cnpj = empresas.length === 1 ? empresas[0].cnpj : '';
  // o link de uma pessoa física (o robô grava o CPF no mesmo campo)
  const rotuloDoDocumento = formatos.limparDocumento(cnpj).length === 11 ? 'CPF' : 'CNPJ';

  const guias = guiasDoMomento(area.guias, hoje);
  // o lido do sino (guardado neste aparelho); também guarda os documentos novos já vistos ('dv-<id>')
  const [lidas, setLidas] = useState<Set<string>>(() => lidasDoSino(token));
  useEffect(() => { setLidas(lidasDoSino(token)); }, [token]);
  // os documentos novos que ainda não foram vistos (23/11/2026: "quando eu clico ela nao some?"): abrir a Central marca
  // todos como vistos neste aparelho; a bolinha e o aviso do sino somem. As guias vencidas continuam até serem pagas.
  const docsNovos = area.documentos.filter(d => d.novo);
  const docsNaoVistos = docsNovos.filter(d => !lidas.has('dv-' + d.id));
  // o número ao lado do item do menu, como no protótipo: os documentos novos e as guias vencidas
  const contadores: Partial<Record<IdAba, number>> = {
    documentos: docsNaoVistos.filter(d => pastaDoDocumento(d) !== 'guias').length,
    inicio: guias.filter(g => g.situacao === 'vencida').length,
  };
  const escritorio = area.resumo?.escritorio ?? {};

  // a troca de empresa (12/11/2026): esta empresa entra na lista do aparelho; as outras aparecem no menu do topo
  const [perfis, setPerfis] = useState<PerfilGuardado[]>(lerPerfis);
  // sem link (o app instalado abre pela raiz, 13/11/2026): vai para a última empresa aberta neste aparelho
  useEffect(() => {
    if (token || pediuAPorta) return;
    const ultima = ultimaEmpresa(lerPerfis());
    if (ultima) navegar('/cliente/' + encodeURIComponent(ultima), { replace: true });
  }, [token, navegar, pediuAPorta]);
  const nomeDaEmpresa = area.valido ? (empresas.length > 1 ? empresas.map(e => e.nome).join(' · ') : empresas[0]?.nome ?? '') : '';
  useEffect(() => {
    // quem não marcou "Continuar conectado" não deixa a empresa anotada no aparelho (23/12/2026)
    if (!area.carregado || !area.valido || !nomeDaEmpresa || soNestaVisita()) return;
    const lista = perfisComEste(lerPerfis(), { token, nome: nomeDaEmpresa, documento: cnpj, ...(area.logo ? { logo: area.logo } : {}), usadoEm: new Date().toISOString() });
    guardarPerfis(lista);
    setPerfis(lista);
  }, [token, area.carregado, area.valido, nomeDaEmpresa, cnpj, area.logo]);
  // nos exemplos, as duas versões entram na lista para dar para testar a troca sem abrir outro link
  const ehExemplo = area.exemplos || token === TOKEN_DE_EXEMPLO || token.startsWith(TOKEN_COMO_NO_BANCO) || token === TOKEN_SEM_GUIA_A_PAGAR;
  const exemplos: PerfilGuardado[] = ehExemplo ? [
    { token: TOKEN_DE_EXEMPLO, nome: 'Personaly Company (exemplo completo)', documento: '00.000.000/0001-91', usadoEm: '' },
    { token: TOKEN_COMO_NO_BANCO, nome: 'Personaly Company (como no banco)', documento: '00.000.000/0001-91', usadoEm: '' },
  ].filter(e => !perfis.some(p => p.token === e.token)) : [];
  // quem entrou com a senha (19/11/2026, senha parte 2; o dono: "as 3"): o Sair e as empresas que o login abre no menu de troca
  const [conta, setConta] = useState<ContaDoCliente | null>(null);
  useEffect(() => repoAreaCliente.acompanharConta(setConta), []);
  // no app do Android, o arquivo que o celular não abriu (dados/baixar.ts)
  useEffect(() => {
    const falhou = () => toastDoRetorno('Não deu para abrir o arquivo neste celular. Veja se há espaço livre e tente de novo.');
    window.addEventListener('cli-falhou-abrir', falhou);
    return () => window.removeEventListener('cli-falhou-abrir', falhou);
  }, [toastDoRetorno]);
  const [saindo, setSaindo] = useState(false);
  // sair: o aparelho esquece as empresas desta pessoa e a entrada volta (23/12/2026)
  // no app do Android a entrada é outra (colar o link ou ler o QR): lá o Sair só sai, como antes
  const irParaAPorta = useCallback((motivo?: VeioParaAPorta['motivo']) => {
    if (NO_APP) navegar('/?nova', { replace: true });
    else navegar('/cliente', { replace: true, state: { porta: true, motivo } satisfies VeioParaAPorta });
    window.scrollTo(0, 0); }, [navegar]);
  const sair = useCallback(async (motivo: VeioParaAPorta['motivo'] = 'saiu') => {
    setSaindo(true);
    try {
      if (NO_APP) { await repoAreaCliente.sair(); return; }
      const dela = conta?.empresas.map(e => e.token) ?? [];
      await repoAreaCliente.sair();
      esquecerQueMexeu();
      setPerfis(esquecerAsDaConta(dela));
      // a marca "só nesta visita" fica até a próxima entrada: o Voltar do navegador não anota de novo a empresa de quem saiu.
      // Fechou por ficar parada: a página recarrega na entrada, para não sobrar na tela uma janela aberta (uma ficha, um
      // documento) nem os dados da empresa na memória; o aviso vai guardado na aba (24/12/2026)
      if (motivo === 'parada') { guardarQueFechouPorParada(true); window.location.replace('/cliente'); return; }
      irParaAPorta(motivo);
    } finally { setSaindo(false); setMenuAberto(false); }
  }, [conta, irParaAPorta]);
  // sem o "Continuar conectado", a Área fecha depois de meia hora sem ninguém mexer (também na escolha da empresa)
  useEffect(() => {
    // só a entrada feita NESTA aba conta: o login que chega de outra aba (de quem marcou "Continuar conectado" lá) não é
    // desta visita, e esta aba não o derruba (24/12/2026)
    const desde = paradaDesde();
    if (!conta || !desde) return;
    // a página recarregou e o login em uso passou a ser o do aparelho (outra aba entrou com "Continuar conectado"): não é
    // desta visita. A hora sai e esta aba não o derruba
    if (!repoAreaCliente.loginSoDestaAba()) { esquecerQueMexeu(); return; }
    // a contagem segue a hora guardada na aba: recarregar a página não dá meia hora nova (24/12/2026)
    let ultimo = desde;
    let anotado = ultimo;
    let fechando = false;
    const venceu = () => Date.now() - ultimo >= PARADA_MS;
    const fechar = () => { fechando = true; void sair('parada'); };
    // a hora guardada já venceu (a página recarregou, a aba ficou para trás): fecha sem esperar o relógio
    if (venceu()) { fechar(); return; }
    // confere pelo relógio e na volta à aba: o computador que dormiu fecha assim que acorda
    const conferir = () => {
      if (fechando || !venceu()) return fechando;
      clearInterval(relogio);
      fechar();
      return true;
    };
    const relogio = setInterval(conferir, 15_000);
    window.addEventListener('focus', conferir);
    window.addEventListener('pageshow', conferir);
    // quem mexe depois do prazo não ganha meia hora nova: fecha
    const mexeu = () => {
      if (conferir()) return;
      ultimo = Date.now();
      if (ultimo - anotado >= 15_000) { anotado = ultimo; anotarQueMexeu(ultimo); }
    };
    // com captura: a rodinha do mouse e a rolagem dentro de uma janela (um documento aberto) também contam
    const eventos = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
    eventos.forEach(e => window.addEventListener(e, mexeu, { passive: true, capture: true }));
    return () => {
      clearInterval(relogio);
      window.removeEventListener('focus', conferir);
      window.removeEventListener('pageshow', conferir);
      eventos.forEach(e => window.removeEventListener(e, mexeu, { capture: true }));
    };
    // `vez`: a entrada pela tela de senha do link (reabrir) faz o relógio ler a hora de novo, também quando a conta é a mesma
  }, [conta, sair, vez]);
  const outrasEmpresas = comAsDaConta([...perfis, ...exemplos], conta?.empresas ?? [], token).map(p => ({ ...p, iniciais: iniciaisDaEmpresa(p.nome), quando: p.usadoEm ? diaRelativo(p.usadoEm, hoje) : '' }));
  const trocarDeEmpresa = (outro: string) => { setMenuAberto(false); navegar('/cliente/' + encodeURIComponent(outro) + '/' + atual); window.scrollTo(0, 0); };

  // a busca geral (13/11/2026): o índice do que a área tem; o Ctrl+K (ou a barra "/", fora de um campo) abre
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [termoDaBusca, setTermoDaBusca] = useState('');
  const indiceDaArea = useMemo(() => indiceDaBusca({
    abas: abas.map(a => ({ id: a.id, rotulo: a.rotulo, icone: a.icone })),
    guias: guias.map(g => ({ id: g.id, nome: ac.rotuloDaGuia(g), competencia: g.competencia, vencimento: g.vencimento, situacao: ac.ROTULO_DA_SITUACAO_DA_GUIA[g.situacao].toLowerCase() })),
    documentos: area.secoes.documentos || area.documentosDp.length || todasAsGuias.length
      ? bibliotecaDoCliente({ guias: todasAsGuias, documentosDp: area.documentosDp, danfes: area.danfes, documentos: area.secoes.documentos ? area.documentos : [], envios: area.envios })
        .filter(i => i.origem.tipo !== 'guia' || !guias.some(g => g.id === i.origem.id)) // a que está a pagar já entra acima
        .map(i => ({ chave: i.chave, nome: i.nome, detalhe: i.detalhe, pasta: PASTAS_DA_BIBLIOTECA.find(p => p.id === i.pasta)?.rotulo ?? '', guia: i.pasta === 'guias' }))
      : [],
    chamados: area.chamados.map(ch => ({ id: ch.id, titulo: ch.titulo, situacao: ac.ROTULO_DA_SITUACAO_DO_CHAMADO[ch.situacao] })),
    funcionarios: (area.pessoal?.funcionarios ?? []).map(f => ({ id: f.id, nome: nomeDaPessoa(f.nome), ativo: f.ativo })),
  }), [abas, guias, area, todasAsGuias]);
  useEffect(() => {
    if (!area.valido || oculto('topo.busca')) return;
    const tecla = (ev: KeyboardEvent) => {
      const noCampo = ev.target instanceof HTMLElement && ev.target.closest('input, textarea, select, [contenteditable="true"]');
      if ((ev.key === 'k' || ev.key === 'K') && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); setBuscaAberta(true); }
      else if (ev.key === '/' && !noCampo && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); setBuscaAberta(true); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [area.valido]);

  // o tutorial guiado (13/11/2026): abre sozinho na primeira vez neste aparelho e pelo "Ver o tutorial" do menu; o jeito
  // (PC ou celular) pela largura da tela na hora de abrir
  const [tutorial, setTutorial] = useState<'pc' | 'celular' | null>(null);
  // os passos guardados (o mesmo objeto entre um desenho e outro: o tutorial acompanha o passo pelo objeto)
  const idsDasAbas = abas.map(a => a.id).join(',');
  // só de uma tela (15/11/2026: o "?" ao lado do título): os passos dela que estão na tela; null, o tutorial inteiro
  const [soDaTela, setSoDaTela] = useState<PassoDoTutorial[] | null>(null);
  const passosDoTutorialMemo = useMemo(() => (!tutorial ? [] : soDaTela ?? passosDoTutorial(tutorial, idsDasAbas.split(','))), [tutorial, idsDasAbas, soDaTela]);
  const modoDaTela = (): 'pc' | 'celular' => (window.matchMedia('(max-width: 767px)').matches ? 'celular' : 'pc');
  // quem já viu escolhe a tela logo no começo (28/12/2026)
  const [jaViu, setJaViu] = useState(false);
  const abrirTutorial = () => { setMenuAberto(false); setSoDaTela(null); setJaViu(jaViuOTutorial(token)); setTutorial(modoDaTela()); };
  const temNaArea = { folha: !!area.pessoal?.historico?.length, faturamento: !!area.faturamento?.empresas?.length && !oculto('faturamento.tela') };
  const passosDe = (aba: string) => passosComDados(passosDaTela(modoDaTela(), idsDasAbas.split(','), aba), temNaArea);
  const temDaTela = passosDe(atual).length > 0;
  const abrirDaTela = (aba: string = atual) => { setMenuAberto(false); setSoDaTela(passosQueExistem(passosDe(aba), s => !!acharParte(s))); setTutorial(modoDaTela()); };
  /** do cartão do começo ou do fim: vai para a tela e, quando ela desenhar, mostra os passos dela */
  const telaAgora = useRef(atual);
  const espera = useRef(0);
  useEffect(() => { telaAgora.current = atual; }, [atual]);
  useEffect(() => () => window.clearTimeout(espera.current), []);
  const abrirTelaNoTutorial = (aba: string) => {
    marcarTutorialVisto(token);
    setGuardado(marcarTourConcluido(token));
    setTutorial(null);
    irPara(aba as IdAba);
    const partes = passosDe(aba).map(p => p.clicar ?? p.alvo!);
    let vezes = 0, chegou = false;
    const tentar = () => {
      chegou ||= telaAgora.current === aba;
      // a pessoa já foi para outra tela: o tutorial não a puxa de volta
      if (chegou && telaAgora.current !== aba) return;
      // a primeira parte pode não existir nesta empresa: no fim da espera, vale qualquer uma; sem nenhuma, fica só a tela
      const achou = vezes < 12 ? !!partes[0] && !!acharParte(partes[0]) : partes.some(s => !!acharParte(s));
      if (chegou && achou) abrirDaTela(aba);
      else if (++vezes < 25) espera.current = window.setTimeout(tentar, 80);
    };
    window.clearTimeout(espera.current);
    espera.current = window.setTimeout(tentar, 120);
  };

  // os primeiros passos (15/11/2026): o que já foi feito, guardado neste navegador; cada tela aberta conta
  const [guardado, setGuardado] = useState(() => lerPrimeirosPassos(token));
  useEffect(() => { setGuardado(lerPrimeirosPassos(token)); }, [token]);
  useEffect(() => { if (area.carregado && area.valido && token) setGuardado(marcarTelaVista(token, atual)); }, [token, atual, area.carregado, area.valido]);
  const listaDosPrimeiros = area.carregado && area.valido
    ? primeirosPassos({ abas: idsDasAbas.split(','), guardado, temEnvio: area.envios.length > 0, temPedido: area.chamados.length > 0 })
    : null;
  // o aceite da política de privacidade, uma vez por versão (22/11/2026, ficha aceite-lgpd); no exemplo, só com ?politica
  // no endereço (24/11/2026: "quero ver como os termos da lgpd aparecem"; nada é gravado). O tutorial espera o "Concordo"
  // (24/11/2026: "Corrigir os dois"; antes, ele abria por cima da política)
  const verPolitica = area.exemplos && typeof location !== 'undefined' && new URLSearchParams(location.search).has('politica');
  // (24/11/2026: "eu abri no meu proprio navegador que ja tinha aceitado e nao foi") no exemplo, o ?politica mostra tudo de
  // novo para demonstrar: a política mesmo já aceita e o tutorial mesmo já visto
  const politicaPendente = usePolitica(token, area.carregado && area.valido && !area.pedeLogin && (!area.exemplos || verPolitica), verPolitica);
  useEffect(() => {
    if (area.carregado && area.valido && token && !politicaPendente && (verPolitica || !jaViuOTutorial(token))) setTutorial(window.matchMedia('(max-width: 767px)').matches ? 'celular' : 'pc');
  }, [area.carregado, area.valido, token, politicaPendente, verPolitica]);

  // o certificado vencido (30/12/2026): depois da política e do tutorial, um de cada vez. No exemplo, só com ?certificado no endereço
  const [certAdiado, setCertAdiado] = useState('');
  const verCert = area.exemplos && typeof location !== 'undefined' && new URLSearchParams(location.search).has('certificado');
  const cert = verCert && area.certificado ? { ...area.certificado, validoAte: '2026-12-18' } : area.certificado;
  const certVencido = area.carregado && area.valido && !area.pedeLogin && !!token && !politicaPendente && !tutorial && certAdiado !== token
    && pedeRenovacao(token, cert, hoje) ? cert : null;
  const adiarCert = () => { if (certVencido) { adiarRenovacao(token, certVencido); setCertAdiado(token); } };

  // o sino: o que pede atenção; "Marcar como lidas" esconde as que já estavam lá. Desde 17/11/2026 (ficha
  // aviso-de-resposta do plano do Acessórias) o lido fica guardado neste aparelho e não volta a cada visita (sinoLido.ts)
  // cada notificação com o ícone e o tom pelo que é (12/11/2026: o sino refeito): a guia, os documentos, a resposta, o certificado
  const avisos = notificacoes({ ...area, guias }, hoje, g => g.tipo === 'outra' ? 'Guia' : g.tipo === 'DARF' && g.tributo ? 'DARF ' + g.tributo : g.tipo).map(n => ({
    ...n,
    icone: (n.id.startsWith('g-') ? 'recibo' : n.id.startsWith('docs-') ? 'pastaAberta' : n.id.startsWith('cert-') ? 'escudo' : n.id.startsWith('p-') ? 'upload' : n.id.startsWith('rec-') ? 'alert' : n.id.startsWith('com-') ? 'sino' : 'mensagem') as NomeIcone,
    tom: n.id.startsWith('g-') && n.titulo.endsWith('vencida') ? 'ruim' : n.id.startsWith('rec-') ? 'ruim' : n.id.startsWith('g-') || n.id.startsWith('cert-') || n.id.startsWith('p-') || n.id.startsWith('t-') ? 'atencao' : n.id.startsWith('c-') ? 'bom' : 'neutro',
  }));
  const lida = (id: string) => avisoLido(id, lidas, area.envios);
  const naoLidas = avisos.filter(n => !lida(n.id));
  /** marca como lidos e guarda (só os que ainda estão no sino, para a lista não crescer à toa) */
  const guardar = (novas: Set<string>) => {
    setLidas(novas);
    // os documentos vistos ficam enquanto o documento ainda é novo (depois não precisam mais)
    const vistos = docsNovos.map(d => 'dv-' + d.id).filter(id => novas.has(id));
    guardarLidas(token, [...soAsQueAindaExistem(novas, avisos), ...vistos]);
  };
  // abriu Documentos (ou as guias, pelo aviso): os novos daquela tela ficam vistos e o aviso deles sai do sino
  const lugar = aba === 'guias' ? 'guias' : atual;
  const novosDaqui = docsNaoVistos.filter(d => (pastaDoDocumento(d) === 'guias' ? 'guias' : 'documentos') === lugar);
  const chaveDosNaoVistos = novosDaqui.map(d => d.id).join(',');
  useEffect(() => {
    if (!chaveDosNaoVistos || !area.carregado) return;
    guardar(new Set([...lidas, ...novosDaqui.map(d => 'dv-' + d.id), ...avisos.filter(n => n.id.startsWith('docs-') && n.ir === lugar).map(n => n.id)]));
  }, [lugar, chaveDosNaoVistos, area.carregado]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    token, area, todasAsGuias, hoje, logo: area.logo, aba: atual, abas,
    /** "Já paguei": a guia sai do "A pagar" neste aparelho */
    /** guarda na hora; a tela só tira a guia da lista depois do `antes` (o carimbo batendo nela, 29/12/2026) */
    marcarGuiaPaga: (id: string, antes?: Promise<void>) => {
      const g = areaBruta.guias.find(x => x.id === id);
      if (!g) return;
      const novas = guardarGuiaPaga(token, g);
      // trocou de empresa no meio: a lista na tela já é outra
      if (antes) void antes.then(() => { if (tokenDaTela.current === token) setPagasAqui(guiasPagasAqui(token)); }); else setPagasAqui(novas);
    },
    // a barra de baixo do celular (13/11/2026): as abas principais e o "Mais", aceso quando a aba aberta não está nela
    abasDeBaixo: abasDoCelular(abas.map(a => a.id)).map(id => {
      const a = abas.find(x => x.id === id)!;
      return { id, icone: a.icone, rotulo: a.rotulo, ativa: atual === id, conta: contadores[id] ?? 0 };
    }),
    maisAtivo: !abasDoCelular(abas.map(a => a.id)).includes(atual),
    outrasEmpresas, trocarDeEmpresa, conta, sair, saindo, veio, reabrir, irParaAPorta, noApp: NO_APP, iniciais: iniciaisDaEmpresa(empresa), contadores, menuAberto, setMenuAberto, recolhida, alternarLateral, irPara, empresa, cnpj, rotuloDoDocumento, exemplos: area.exemplos,
    secoes: area.secoes, temFicha: !!area.ficha,
    // o "Marcar como lidas" não alcança o que pede ação (22/12/2026)
    avisos, naoLidas: naoLidas.length, lida, haParaMarcar: naoLidas.some(n => !pedeAcao(n.id)),
    // os documentos novos também ficam vistos um a um, para não voltarem ao destaque quando um deles é baixado
    /** os documentos do escritório que a pessoa ainda não abriu (o Início conta estes) */
    naoVistos: docsNaoVistos.map(d => d.id),
    marcarLidas: () => guardar(new Set([...lidas, ...avisos.filter(n => !pedeAcao(n.id)).map(n => n.id), ...docsNovos.map(d => 'dv-' + d.id)])),
    /** um aviso lido (o cliente abriu a solicitação respondida) */
    /** abre o que o aviso pede: o formulário do Mandei, ou a aba (o envio do tipo certo a tela abre) (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e pedidos-do-mandei; frase do dono: "No sino") */
    /** "Confirmar que recebi" a entrega (plano do Acessórias, 18/11/2026, ficha confirmar-entrega): pergunta antes e manda o pedido ao robô */
    async confirmarEntrega(entregaId: string, titulo: string) {
      const ok = await modal({ titulo: 'Confirma que recebeu?', texto: titulo + '. Ao confirmar, o escritório fica sabendo que chegou.',
        botoes: [{ rotulo: 'Confirmar que recebi', valor: true, variante: 'btn-primary' }, { rotulo: 'Ainda não', valor: false, variante: 'btn-outline' }] });
      if (!ok) return;
      try { await repoAreaCliente.confirmarRecebido(token, entregaId); guardar(new Set([...lidas, 'ent-' + entregaId])); toastDoRetorno('Obrigado, anotamos que chegou.'); }
      catch (e) { toastDoRetorno(e instanceof Error ? e.message : 'Não deu para confirmar agora. Tente de novo.'); }
    },
    /** "Não tive movimento" (22/11/2026, Documentos do cliente): pergunta antes e manda o pedido ao robô, que marca o mês */
    async marcarSemMovimento(competencia: string, mes: string) {
      const ok = await modal({ titulo: 'Não houve movimento em ' + mes + '?', texto: 'O escritório fica sabendo que não houve movimento em ' + mes + ' e para de pedir os documentos deste mês.',
        botoes: [{ rotulo: 'Confirmar', valor: true, variante: 'btn-primary' }, { rotulo: 'Voltar', valor: false, variante: 'btn-outline' }] });
      if (!ok) return;
      try { await repoAreaCliente.marcarSemMovimento(token, competencia); toastDoRetorno('Pronto: avisamos o escritório que não houve movimento em ' + mes + '.'); }
      catch (e) { toastDoRetorno(e instanceof Error ? e.message : 'Não deu para avisar agora. Tente de novo.'); }
    },
    /** o comunicado do escritório inteiro (22/11/2026, ficha comunicados) */
    abrirComunicado: (c: { titulo: string; texto: string }) => void modal({ titulo: c.titulo, texto: c.texto, botoes: [{ rotulo: 'Entendi', valor: null, variante: 'btn-primary' }] }),
    abrirAviso: (n: { ir: string; codigo?: string; chamado?: string; pedir?: { documento: string; detalhe: string }; id: string }) => {
      if (n.ir === 'mandei' && n.codigo) { setMenuAberto(false); navegar('/mandei/' + encodeURIComponent(n.codigo)); return; }
      // a resposta do escritório: abre aquela solicitação (a tela é recriada, mesmo já estando nela) e o aviso fica lido
      if (n.chamado) { if (!lidas.has(n.id)) guardar(new Set([...lidas, n.id])); irPara('chamados', { chamado: n.chamado }); return; }
      // a certidão ou o certificado que vence: o pedido já preenchido
      if (n.pedir) { irPara('chamados', { novoChamado: { tipo: 'documento', documento: n.pedir.documento, titulo: n.pedir.detalhe } }); return; }
      if (n.ir !== 'mandei') irPara(n.ir as IdAba, n.id.startsWith('docs-') && n.ir === 'guias' ? { todas: true } : undefined);
    },
    marcarLida: (id: string) => { if (!lidas.has(id)) guardar(new Set([...lidas, id])); },
    copiar,
    // a troca de empresa mais completa (13/11/2026: "muito simples"): o regime no selo e o link desta área para copiar
    regime: area.ficha?.regime ?? area.faturamento?.empresas?.[0]?.regime ?? '',
    seloDoRegime: seloDoRegime(area.ficha?.regime ?? area.faturamento?.empresas?.[0]?.regime ?? ''),
    /** abre outra empresa pelo link colado; devolve o erro em português, ou '' */
    abrirPeloLink: (texto: string) => { const t = tokenDoLink(texto); if (!t) return 'Não parece um link da Área do Cliente. Copie o link inteiro que o escritório enviou.'; trocarDeEmpresa(t); return ''; },
    tutorial: {
      modo: tutorial, abrir: abrirTutorial, daTela: temDaTela ? abrirDaTela : null,
      passos: passosDoTutorialMemo, jaViu, abrirTela: abrirTelaNoTutorial, telas: tutorial ? telasComTutorial(tutorial, abas).filter(a => passosDe(a.id).length > 0) : [],
      fechar: (concluiu: boolean) => { marcarTutorialVisto(token); setTutorial(null); if (concluiu && !soDaTela) { setGuardado(marcarTourConcluido(token)); irPara('inicio'); } setSoDaTela(null); },
      irPara: (aba: string) => irPara(aba as IdAba),
    },
    primeiros: listaDosPrimeiros && {
      ...listaDosPrimeiros,
      ocultar: () => setGuardado(ocultarPrimeirosPassos(token)),
      abrirTutorial,
    },
    certificadoVencido: certVencido && {
      certificado: certVencido, hoje, iniciais: iniciaisDaEmpresa(certVencido.titular), cancelar: adiarCert,
      // num link de várias empresas, a logo pode não ser a da empresa do certificado
      logo: (area.resumo?.empresas?.length ?? 0) > 1 ? null : area.logo,
      renovar: () => { adiarCert(); window.open(LINK_DA_RENOVACAO, '_blank', 'noopener'); },
    },
    busca: {
      aberta: buscaAberta, abrir: () => setBuscaAberta(true), fechar: () => { setBuscaAberta(false); setTermoDaBusca(''); }, inicial: termoDaBusca,
      // sem licença para ler o que foi copiado, abre a busca vazia, para colar com o Ctrl+V
      colar: async () => { setTermoDaBusca((await navigator.clipboard?.readText().catch(() => '') ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)); setBuscaAberta(true); },
      indice: indiceDaArea,
      escolher: (i: ItemDaBusca) => { setBuscaAberta(false); setTermoDaBusca(''); irPara(i.ir as IdAba, i.pedido); },
    },
    contato: { ...escritorio, whatsapp: WHATSAPP_DO_ESCRITORIO, whatsappLink: linkDoWhatsapp(WHATSAPP_DO_ESCRITORIO), equipe: area.atendimento?.equipe ?? 'Nilma Contabilidade', horario: area.atendimento?.horario ?? '', setores: area.atendimento?.setores ?? [] },
  };
}

export type AreaCliente = ReturnType<typeof useAreaCliente>;
/** o que cada aba recebe da casca */
export type DaCasca = Pick<AreaCliente, 'token' | 'area' | 'hoje' | 'irPara' | 'copiar'> & {
  /** marca um aviso do sino como lido (as Solicitações, ao abrir uma respondida; ficha aviso-de-resposta, 17/11/2026) */
  marcarLida?: AreaCliente['marcarLida'];
  /** "Já paguei" (26/11/2026): tira a guia do "A pagar" neste aparelho */
  marcarGuiaPaga?: AreaCliente['marcarGuiaPaga'];
  /** as guias com as do "Já paguei", para a Central de documentos (28/12/2026); sem = as de area.guias */
  todasAsGuias?: AreaCliente['todasAsGuias'];
};
