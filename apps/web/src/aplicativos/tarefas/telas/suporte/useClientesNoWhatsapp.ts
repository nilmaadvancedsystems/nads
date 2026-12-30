// ViewModel da aba WhatsApp do balão do canto e do módulo WhatsApp (08/12/2026: "o responsavel pela empresa vai responder ...
// direto pelo robo", "esse chatzinho", "deixa mais whatsapp" e "procura todas as funcoes que tem no whatsapp"): as conversas
// que esperam esta pessoa (sempre ao vivo, para o aviso), as recentes (só com a aba aberta) e a conversa aberta: o texto, os
// arquivos, o áudio, citar, reagir, editar, apagar, encaminhar, o contato e a busca. Tudo sai pelo chip do robô; quem responde é
// do core (robos/whatsappParaAPessoa.ts). Fixar e arquivar são de cada um, neste navegador.
import { empresas as empresasDoCore, robos, usuarios } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useGuardado } from '../../../../comum/guardado';
import { useNovidade } from '../../../../comum/novidades';
import { consultoriaMarcada } from '../../../robos/dados/consultoria';
import { conversasDoWhatsapp } from '../../../robos/dados/repo';
import { caminhoDoCadastro } from '../../casca/navegacao';
import { useOperador } from '../../casca/operador';
import { useAcesso, useRepo, useRepoPessoal } from '../../dados/repo';
import { roboDePcDoUsuario } from '../../dados/notasDoFiscal.firestore';
import { copiarTexto } from '../dp/copiarTexto';
import { eComEsta, estaComOutro, useOlhandoONads, type EventoDoZap, type PartesDoAviso } from './avisoDoComputador';
import { buscarEmTodas, termoDaBusca } from './buscaNasConversas';
import { linksDoTexto, semPrefixoDeArquivo } from './formatoDoZap';
import { salvarLink, salvarTexto } from './gravador';
import { contatoDaConversa, empresaDaConversa, nomeNaLista, nomeNormal, tituloDaConversa } from './nomeNaTela';
import { guardarResposta, lerRespostas, nomeDoContato, preencherMarcadores, type RespostaRapida } from './respostasRapidas';
import { criarTextoDoCampo } from './textoDoCampo';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ARQUIVOS = 10;
const POR_VEZ = 100;
const LINK_VALE_MS = 25 * 60 * 1000;
/** o evento que abre a janela do WhatsApp na conversa (19/12/2026: mora em comum/abrirWhatsapp, para o resto do nads usar) */
export { ABRIR_A_CONVERSA } from '../../../../comum/abrirWhatsapp';
export const REACOES =['👍', '❤️', '😂', '😮', '😢', '🙏'];
export type FiltroDasConversas = 'todas' | 'nao-lidas' | 'favoritas' | 'grupos' | 'atendimentos' | 'arquivadas' | 'sem-resposta' | 'sem-aceite' | 'consultorias' | `setor:${string}` | `lista:${string}`;
/** uma lista de conversas da pessoa (o "+" dos filtros) */
export interface ListaDeConversas { id: string; nome: string; conversas: string[] }
/** as cores do balão das minhas mensagens (a cor fica no CSS, .balao-<id>) */
export const BALOES = [{ id: 'verde', nome: 'verde' }, { id: 'azul', nome: 'azul' }, { id: 'cinza', nome: 'cinza' }, { id: 'roxo', nome: 'roxo' }, { id: 'rosa', nome: 'rosa' }, { id: 'laranja', nome: 'laranja' }] as const;
/** o painel da direita, como no WhatsApp Web */
export type PainelDaConversa = '' | 'dados' | 'pesquisa' | 'mensagem' | 'protocolos';

const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));
const valida = (iso: string) => Number.isFinite(Date.parse(iso));
const hora = (iso: string) => (valida(iso) ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');
/** Hoje, Ontem ou a data, como no WhatsApp */
function dia(iso: string): string {
  if (!valida(iso)) return '';
  const d = new Date(iso), ontem = new Date();
  ontem.setDate(ontem.getDate() - 1);
  return d.toDateString() === new Date().toDateString() ? 'Hoje' : d.toDateString() === ontem.toDateString() ? 'Ontem' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
/** o que o cliente escreveu por último (depois dele o robô pode ter falado) */
const ultimaDoCliente = (c: robos.ConversaNaTela) => [...c.mensagens].reverse().find(m => m.de === 'cliente');
/** As partes da notificação: a empresa (e o setor) e as últimas mensagens que o cliente mandou em seguida, ou o que ele pediu. */
export function partesDoAviso(c: robos.ConversaNaTela, previa: boolean, pedido?: readonly string[]): PartesDoAviso {
  const seguidas: string[] = [];
  for (const m of [...c.mensagens].reverse()) { if (m.de !== 'cliente') break; if (m.texto && !m.apagada) seguidas.unshift(m.texto.replace(/\s+/g, ' ').trim().slice(0, 140)); }
  const empresa = empresaDaConversa(c), setor = c.atendimento?.status === 'aberto' ? robos.NOME_DO_SETOR[c.atendimento.setor] : '';
  const linha = [empresa !== tituloDaConversa(c) && empresa, setor, !pedido && seguidas.length > 1 && seguidas.length + ' mensagens'].filter(Boolean).join(' · ');
  const itens = !previa ? ['Mensagem nova'] : pedido?.length ? pedido.slice(0, 3).map(p => '• ' + p) : seguidas.length ? seguidas.slice(-3) : [ultimaDoCliente(c)?.texto || c.ultimaTexto];
  return { nome: tituloDaConversa(c), linha, itens: itens.filter(Boolean), podeIa: !c.grupo && !!c.codigo && !robos.aIaJaRespondeu(c.mensagens) };
}
export const textoDoAviso = (...a: Parameters<typeof partesDoAviso>): string => { const p = partesDoAviso(...a); return [p.linha, ...p.itens].filter(Boolean).join('\n'); };
/** as de um clique no cartão do aplicativo, para quem não guardou respostas rápidas */
const DE_UM_CLIQUE = ['Já vejo para você', 'Só um momento'];
const inicial = (nome: string) => (/[\p{L}\p{N}]/u.exec(nome)?.[0] || '?').toUpperCase();
const com = (lista: readonly string[], id: string) => (lista.includes(id) ? lista.filter(x => x !== id) : [...lista, id]);

/** os papéis de parede das Configurações (a cor fica no CSS, .papel-<id>) */
export const PAPEIS = [{ id: 'padrao', nome: 'padrão' }, { id: 'verde', nome: 'verde' }, { id: 'azul', nome: 'azul' }, { id: 'roxo', nome: 'roxo' }, { id: 'vinho', nome: 'vinho' }, { id: 'terra', nome: 'terra' }] as const;
/** 21/12/2026 ("coloca o barulho de uma coruja como opção"): o toque da mensagem nova, o do WhatsApp ou o da coruja */
export type TipoDeToque = 'zap' | 'coruja';
export interface PrefsDoZap { papel: typeof PAPEIS[number]['id']; desenhos: boolean; balao: typeof BALOES[number]['id']; letra: 'pequena' | 'media' | 'grande'; enter: boolean; avisos: boolean; previa: boolean; som: boolean; toque: TipoDeToque }
/** as classes da aparência escolhida, na caixa de fora */
export const classesDoZap = (p: PrefsDoZap): string => ' papel-' + p.papel + ' balao-' + p.balao + ' letra-' + p.letra + (p.desenhos ? '' : ' liso');
const PREFS: PrefsDoZap = { papel: 'padrao', desenhos: true, balao: 'verde', letra: 'media', enter: true, avisos: true, previa: true, som: true, toque: 'zap' };

/** quem escreveu no grupo: o código interno do WhatsApp (o LID, 15 dígitos) não é telefone, e não aparece */
/** a data e a hora dos Dados da mensagem ('' = não se sabe) */
const quando = (iso?: string) => (iso && valida(iso) ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
/** a data curta da mensagem, para copiar (19/12/2026) */
const dataCurta = (iso: string) => (valida(iso) ? new Date(iso).toLocaleDateString('pt-BR') : '');
const quemNoGrupo = (por = '') => (/^\d{14,}$/.test(por.replace(/\D/g, '')) && !/[a-z]/i.test(por) ? 'Participante' : por);

/** uma mensagem que ainda está saindo */
interface Saindo { conversa: string; texto: string }
/** O arquivo de uma mensagem: buscando, o link (a foto, o áudio e o vídeo abrem na conversa) ou o erro. */
interface ArquivoBuscado { buscando?: boolean; url?: string; erro?: string; em: number }
/** O arquivo da mensagem na tela */
export interface ArquivoNaTela extends Partial<ArquivoBuscado> { miniatura?: string; id: string; nome: string; tipo: robos.MidiaDaMensagem['tipo']; detalhe: string; segundos?: number; voz?: boolean
  /** 21/12/2026: as alturas da onda do áudio de voz (0 a 100), se o robô guardou (o waveform do Baileys) */
  onda?: number[] }
/** O contato em edição; fixo = o número é o da conversa */
export interface ContatoEmEdicao extends robos.ContatoDoWhatsapp { fixo: boolean; busca: string; gravando: boolean; erro: string }

/** ligada = a janela do WhatsApp está à vista (as recentes só são lidas com ela) */
/**
 * O liga e desliga do WhatsApp no balão (14/12/2026: "coloca um liga e desliga pra esse modulo nas config de gustavo"): na Minha
 * página › Preferências, guardado na pessoa (vale em todo computador). Desde 19/12/2026 (o módulo virou a janela do canto),
 * desligado, some o botão do WhatsApp: sem a janela, sem o aviso no canto e sem os pedidos de atendimento.
 */
export const PREFERENCIA_ZAP_NO_BALAO = 'whatsappNoBalao';

/** A chave da Minha página: quem vê (quem usa o WhatsApp dos clientes), se está ligada e como mudar. */
export function useChaveDoWhatsapp() {
  const operador = useOperador().operador;
  const nome = operador?.nome;
  const emTeste = useNovidade('whatsapp');
  const pessoal = useRepoPessoal();
  const ligado = pessoal.preferencia(PREFERENCIA_ZAP_NO_BALAO) !== 'nao';
  return {
    ve: emTeste || robos.abreASona(operador),
    /** começa conversa por conta própria (28/12/2026): o Fiscal só atende o que chega a ele */
    podeIniciar: emTeste || robos.usaOWhatsapp(nome, operador?.nivel),
    ligado,
    mudar: () => { pessoal.guardarPreferencia(PREFERENCIA_ZAP_NO_BALAO, ligado ? 'nao' : 'sim').catch(() => { /* sem internet: fica como estava */ }); },
  };
}

/** o fim das frases do que ficou na fila (o robô não respondeu no prazo): ainda não aconteceu */
const NA_FILA_SEM_RESPOSTA = ' está na fila: o robô não respondeu.';
/** O que dizer depois de pedir uma ação ao robô: na fila, sempre; feito, a frase de quem tem uma ('' = nada). */
export const avisoDaAcao = (r: 'feito' | 'na-fila', oQue: string, deuCerto = ''): string => (r === 'na-fila' ? oQue + NA_FILA_SEM_RESPOSTA : deuCerto);
/** O que dizer depois de encaminhar: a que ficou na fila ainda pode sair (não é "não foi"; repetir mandaria em dobro). */
export const avisoDoEncaminhar = (empresa: string, foram: number, naFila: number): string => (!naFila ? 'Encaminhada para ' + empresa + '.'
  : !foram ? avisoDaAcao('na-fila', 'O encaminhamento para ' + empresa) : 'Para ' + empresa + ': ' + quantasForam(foram, naFila, foram + naFila) + '. O robô não respondeu.');
/** "2 de 3 foram, 1 está na fila" */
const quantasForam = (foram: number, naFila: number, total: number): string => foram + ' de ' + total + (foram === 1 ? ' foi' : ' foram') + (naFila ? ', ' + naFila + (naFila === 1 ? ' está' : ' estão') + ' na fila' : '');

/** `noBalao`: obedece ao liga e desliga da Minha página (a janela do canto passa true, 19/12/2026). */
export function useClientesNoWhatsapp(ligada: boolean, noBalao = false) {
  const repo = conversasDoWhatsapp();
  const empresas = useRepo().listarEmpresas();
  /** (19/12/2026) o cadastro da empresa no nads, pela lista que já está carregada; vazio se ela não está lá */
  const cadastroDe = (codigo: string) => { const x = empresas.find(y => y.codigo != null && String(y.codigo) === String(codigo)); return x ? caminhoDoCadastro(empresasDoCore.rotaDaEmpresa(x)) : ''; };
  const operador = useOperador().operador;
  const { modal, toast } = useRetorno();
  const avisarDaAcao = (oQue: string, deuCerto?: string) => (r: 'feito' | 'na-fila') => { const t = avisoDaAcao(r, oQue, deuCerto); if (t) toast(t); };
  // a equipe, para o protocolo (10/12/2026): quem cuida dele e para quem transferir
  const acesso = useAcesso();
  const equipe = acesso.equipe().lista.filter(u => u.ativo).map(u => ({ uid: u.uid, nome: u.nome, foto: u.fotoPerfil || '', setor: robos.ehSetor(u.departamento) ? u.departamento : u.papeis.find(robos.ehSetor) || '' }));
  // só no modo desenvolvedor, e fora dele só para quem já usa (o Gustavo.S, 10/12/2026, e quem é Diretor, 18/12/2026): para os outros, nada é lido
  const emTeste = useNovidade('whatsapp');
  const desligadoNoBalao = useRepoPessoal().preferencia(PREFERENCIA_ZAP_NO_BALAO) === 'nao';
  const podeIniciar = emTeste || robos.usaOWhatsapp(operador?.nome, operador?.nivel);
  const disponivel = (podeIniciar || robos.abreASona(operador)) && !(noBalao && desligadoNoBalao);
  const nome = disponivel ? operador?.nome || '' : '';
  const deTodos = robos.respondeTodos(nome);
  // o setor de quem escreve, para a assinatura no WhatsApp do cliente (21/12/2026)
  const abrem = new Set(acesso.equipe().lista.filter(u => robos.abreASona(u)).map(u => u.uid));
  const meuSetor = equipe.find(u => u.nome === nome)?.setor || '';
  // cada pessoa só vê os próprios protocolos e mensagens (10/12/2026), o admin também; todas, só quem responde todos
  const so = deTodos ? null : nome;
  const [esperandoTodas, setEsperando] = useState<robos.ConversaNaTela[]>([]);
  const [recentesTodas, setRecentes] = useState<robos.ConversaNaTela[] | null>(null);
  const [quantas, setQuantas] = useState(POR_VEZ);
  // a última mensagem que a pessoa já viu em cada conversa; guardado, para o módulo, o balão e a página recarregada concordarem
  const [vistos, setVistos] = useGuardado<string[]>('zap-vistos', []);
  // o aviso fechado no X: some, mas a conversa continua como não vista
  const [fechados, setFechados] = useGuardado<string[]>('zap-avisos-fechados', []);
  const [idAberta, setIdAberta] = useState('');
  // a conversa que ainda não existe (o "Nova conversa" do módulo): some quando a de verdade chega do banco
  const [nova, setNova] = useState<robos.ConversaNaTela | null>(null);
  // o texto do campo fica fora do estado daqui (22/12/2026): digitar não refaz a lista nem as mensagens
  const [campo] = useState(criarTextoDoCampo);
  const setTexto = campo.por;
  const [anexos, setAnexos] = useState<readonly File[]>([]);
  const [citada, setCitada] = useState('');
  const [editando, setEditando] = useState('');
  const [encaminhando, setEncaminhando] = useState<readonly string[]>([]);
  const [buscaNaConversa, setBuscaNaConversa] = useState('');
  const [contato, setContato] = useState<ContatoEmEdicao | null>(null);
  const [filtro, setFiltro] = useState<FiltroDasConversas>('todas');
  const [fixadas, setFixadas] = useGuardado<string[]>('zap-fixadas', []);
  const [arquivadas, setArquivadas] = useGuardado<string[]>('zap-arquivadas', []);
  const [favoritas, setFavoritas] = useGuardado<string[]>('zap-favoritas', []);
  const [silenciadas, setSilenciadas] = useGuardado<string[]>('zap-silenciadas', []);
  /** marcadas como não lidas à mão, até abrir */
  const [marcadas, setMarcadas] = useGuardado<string[]>('zap-marcadas', []);
  const [guardadas, setPrefs] = useGuardado<Partial<PrefsDoZap>>('zap-prefs', {});
  const prefs: PrefsDoZap = { ...PREFS, ...guardadas };
  /** as conversas escolhidas no Selecionar conversas (null = não está escolhendo) */
  const [selConversas, setSelConversas] = useState<readonly string[] | null>(null);
  const [listas, setListas] = useGuardado<ListaDeConversas[]>('zap-listas', []);
  const [pix, setPix] = useGuardado<robos.PixDaConversa | null>('zap-pix', null);
  // as respostas rápidas da pessoa (18/12/2026): o atalho e o texto, guardados como as listas e o Pix
  const [rapidasGuardadas, setRapidas] = useGuardado<RespostaRapida[]>('zap-rapidas', []);
  const rapidas = lerRespostas(rapidasGuardadas);
  const [estrelas, setEstrelas] = useGuardado<string[]>('zap-estrelas', []);
  const [painel, setPainel] = useState<PainelDaConversa>('');
  /** a foto aberta em tela cheia (a âncora da mensagem; '' = fechado) */
  const [visor, setVisor] = useState('');
  /** a mensagem dos Dados da mensagem (a âncora) */
  const [daMensagem, setDaMensagem] = useState('');
  const [destaque, setDestaque] = useState('');
  const limparDestaque = useCallback(() => setDestaque(''), []);
  const [selecao, setSelecao] = useState<readonly string[] | null>(null);
  const [saindo, setSaindo] = useState<Saindo | null>(null);
  const [comAIa, setComAIa] = useState('');
  // os atendimentos com o Aceitar a caminho: o botão trava até o robô responder
  const aceitandoRef = useRef(new Set<string>());
  const [aceitando, setAceitando] = useState<readonly string[]>([]);
  const [arquivos, setArquivos] = useState<Readonly<Record<string, ArquivoBuscado>>>({});
  /** a conversa aberta que já estava vista antes de abrir (19/12/2026): sem a faixa "N mensagens não lidas" de novo */
  const [jaVista, setJaVista] = useState('');
  const [erro, setErro] = useState('');
  /** os pedidos de atendimento deixados para depois (conversa|protocolo → até quando, em ms) */
  const [adiados, setAdiados] = useGuardado<Record<string, number>>('zap-pedidos-adiados', {});
  // o que a pessoa já escreveu em cada conversa e não mandou (18/12/2026), só na memória; some ao enviar. As refs deixam o
  // ouvinte do Aceitar, que não se refaz a cada desenho, e o catch do envio verem a conversa e o texto de agora
  const rascunhos = useRef(new Map<string, string>());
  // o Baixar clicado enquanto o arquivo ainda vem (19/12/2026): salva quando chegar
  const baixarAoChegar = useRef(new Set<string>());
  const idRef = useRef(''), editandoRef = useRef('');
  idRef.current = idAberta; editandoRef.current = editando;
  // o Aceitar do cartão e o abrirWhatsapp: desde 19/12/2026 quem ouve o ABRIR_A_CONVERSA é a janela do WhatsApp (um só estado,
  // montado na casca), que chama o abrir daqui; 18/12/2026: abrir outra conversa guarda o rascunho desta e traz o da outra
  // trocou a pessoa (o "Imitar…" do modo teste): as conversas da outra saem da tela na hora
  useEffect(() => () => { setEsperando([]); setRecentes(null); setIdAberta(''); setNova(null); rascunhos.current.clear(); }, [nome]);
  useEffect(() => (nome ? repo.ouvirMinhas(so, setEsperando) : undefined), [repo, nome, so]);
  useEffect(() => (ligada && nome ? repo.ouvirRecentes(so, quantas, setRecentes, e => { setRecentes([]); setErro(e); }) : undefined), [repo, ligada, nome, so, quantas]);

  // só as conversas do chip conectado (21/12/2026, "as conversas do outro whatsapp não apareçam aqui"; core, whatsappChip.ts):
  // filtradas aqui, na entrada, a lista, os filtros, os contadores, os avisos, a busca e o encaminhar herdam. O chip vem do
  // estado do robô quando a tela já o ouve; senão, das próprias conversas (sem leitura nova); sem nenhum, vale só o corte
  // (21/12/2026: com a janela fechada a conversa de 11/12 que ainda espera não conta no botão). Nada sai do banco
  const chip = repo.situacao().chip || robos.chipDasConversas([...esperandoTodas, ...(recentesTodas || [])]);
  const esperando = robos.soDoChip(esperandoTodas, chip);
  const recentes = recentesTodas && robos.soDoChip(recentesTodas, chip);
  const meEsperam = new Set(esperando.map(c => c.id));
  const todas = [...esperando, ...(recentes || []).filter(c => !meEsperam.has(c.id))];
  const aberta = todas.find(c => c.id === idAberta) || (nova?.id === idAberta ? nova : null);
  /** os protocolos de uma conversa, com a mensagem de quando cada um abriu (o clique leva até ela) */
  const protocolosDa = (c: robos.ConversaNaTela) => robos.historicoDosProtocolos([...(c.atendimento ? [c.atendimento] : []), ...c.atendimentos], nomeDe).map(p => {
    const antes = c.mensagens.filter(m => m.em <= p.abertoEm);
    const m = antes[antes.length - 1] || c.mensagens.find(x => x.em > p.abertoEm);
    return { ...p, desde: dia(p.abertoEm) + ' ' + hora(p.abertoEm), ate: p.encerradoEm ? dia(p.encerradoEm) : '', ancora: m ? m.em + '|' + (m.wid || '') : '', notas: p.notas.map(n => ({ ...n, dia: dia(n.em) + ' ' + hora(n.em) })) };
  });
  const marca = (c: robos.ConversaNaTela) => c.id + '|' + (ultimaDoCliente(c)?.em || '');
  const visto = (c: robos.ConversaNaTela) => vistos.includes(marca(c));
  const porVer = esperando.filter(c => !visto(c) && !silenciadas.includes(c.id));
  const meuUid = equipe.find(p => p.nome === nome)?.uid || '';
  // as que avisam: as desta pessoa, e só depois que a IA teve a vez dela (22/12/2026)
  // quem saiu, foi desativado ou não abre mais o Nadszap não recebe: a conversa dele avisa quem vê todas (30/12/2026). Sem a lista da
  // equipe (ainda carregando), ninguém é dado como fora
  const daEquipe = acesso.equipe().lista;
  const recebe = (uid: string) => !daEquipe.length || daEquipe.some(u => u.uid === uid && u.ativo && (robos.NADSZAP_PARA_A_EQUIPE || abrem.has(uid)));
  const avisam = porVer.filter(c => eComEsta(c.atendimento, meuUid, recebe) && !estaComOutro(c, meuUid, recebe));
  const novo = avisam.find(c => !fechados.includes(marca(c)) && robos.esperaAIaAte(c) <= Date.now());
  const ver = (lista: robos.ConversaNaTela[]) => setVistos(v => [...new Set([...v, ...lista.map(marca)])].slice(-500));
  // com a conversa na tela, a mensagem que chega já foi vista; 22/12/2026: só com a pessoa olhando (com o nads minimizado, a
  // mensagem virava vista sem ninguém ver, e o cliente recebia os tiques azuis)
  const olhando = useOlhandoONads();
  const vendo = ligada && olhando && aberta && !visto(aberta) ? marca(aberta) : '';
  useEffect(() => { if (vendo) setVistos(v => [...v, vendo].slice(-500)); }, [vendo, setVistos]);
  const limpar = () => { setTexto(''); setAnexos([]); setCitada(''); setEditando(''); setEncaminhando([]); setBuscaNaConversa(''); setSelecao(null); setVisor(''); setErro(''); };
  /** vai para outra conversa: o texto de agora fica guardado nela, o campo é limpo e volta o rascunho da outra */
  function trocarPara(id: string) {
    const de = idRef.current;
    if (id !== de) {
      const t = campo.ler();
      idRef.current = id; // o campo já troca de texto aqui: outra troca antes do próximo desenho não guarda o rascunho na conversa errada
      if (de && t.trim() && !editandoRef.current) rascunhos.current.set(de, t); else if (de) rascunhos.current.delete(de);
      limpar();
      const volta = rascunhos.current.get(id);
      if (volta) { rascunhos.current.delete(id); setTexto(volta); }
      // 19/12/2026: o "Editar contato" e os "Dados da mensagem" eram da conversa de antes; salvar gravava nos dados da outra
      setContato(null);
      if (painel === 'mensagem') { setPainel(''); setDaMensagem(''); }
    }
    // 19/12/2026: qualquer conversa aberta (pela lista, pelo Aceitar do cartão) deixa de contar como não lida à mão
    if (id) setMarcadas(x => (x.includes(id) ? x.filter(y => y !== id) : x));
    const c = todas.find(x => x.id === id);
    setJaVista(c && visto(c) ? id : '');
    setIdAberta(id);
  }
  const naoConsegui = (oque: string) => (e: unknown) => setErro('Não consegui ' + oque + ': ' + mensagemDe(e));
  // a conversa aberta com mensagem nova: marca como lida (os tiques azuis do cliente), como no WhatsApp; a de outra pessoa, não
  const paraLer = ligada && olhando && aberta?.naoLidas && robos.marcaComoLida(aberta, meuUid) ? aberta.id : '';
  const quantasNovas = aberta?.naoLidas || 0;
  useEffect(() => { if (paraLer) repo.agir(paraLer, { acao: 'lidas' }, nome).catch(() => { /* a conta das não lidas fica */ }); }, [repo, paraLer, quantasNovas, nome]);

  function anexar(novos: readonly File[]) {
    if (!novos.length) return;
    // 19/12/2026: o Enviar da edição só edita o texto; o arquivo anexado nela ia embora sem aviso
    if (editando) { setErro('Termine a edição antes de anexar.'); return; }
    const ruim = novos.find(f => !robos.tipoDoArquivoDaConversa(f.name)), grande = novos.find(f => f.size > MAX_BYTES);
    if (ruim) { setErro(ruim.name + ': esse tipo não vai. Envie PDF, foto, vídeo, áudio, Word ou Excel.'); return; }
    if (grande) { setErro(grande.name + ' passa de 5 MB.'); return; }
    if (anexos.length + novos.length > MAX_ARQUIVOS) { setErro('No máximo ' + MAX_ARQUIVOS + ' arquivos de cada vez.'); return; }
    setErro('');
    setAnexos(a => [...a, ...novos]);
  }
  async function mandar(c: robos.ConversaNaTela, t: string, lista: readonly File[], citar: string) {
    setSaindo({ conversa: c.id, texto: [...lista.map(f => '📎 ' + f.name), t.trim()].filter(Boolean).join('\n') });
    rascunhos.current.delete(c.id);
    limpar();
    let feitos = 0;
    try {
      for (const f of lista.length ? lista : [null]) {
        // o texto vai de legenda do primeiro arquivo
        const r = await repo.responder(c, feitos ? '' : t, nome, f ? { nome: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } : undefined, { ...(citar && !feitos ? { citar } : {}), setor: meuSetor });
        if (r === 'na-fila') setErro('Está na fila: o robô ainda não enviou.');
        feitos++;
      }
    } catch (e) {
      // o que não foi volta para o campo, para tentar de novo (se a pessoa não começou outra); 18/12/2026: só se a conversa de
      // origem ainda é a aberta, senão o texto e o arquivo de um cliente apareciam no campo de outro
      if (idRef.current === c.id) {
        if (!feitos) { setTexto(x => x || t); setCitada(x => x || citar); }
        setAnexos(a => (a.length ? a : lista.slice(feitos)));
        setErro('Não foi: ' + mensagemDe(e));
      } else {
        if (!feitos && t.trim() && !rascunhos.current.has(c.id)) rascunhos.current.set(c.id, t);
        setErro('Não foi para ' + c.empresa + ': ' + mensagemDe(e));
      }
    } finally { setSaindo(null); }
  }
  /** a enquete, o evento ou o contato; false = falta alguma coisa (o motivo aparece) */
  function mandarEspecial(d: robos.EspecialDaConversa): boolean {
    if (!aberta || saindo) return false;
    let e: robos.EspecialDaConversa;
    try { e = robos.lerEspecial(d); } catch (x) { toast(mensagemDe(x)); return false; }
    const t = robos.textoDoEspecial(e);
    setErro('');
    setSaindo({ conversa: aberta.id, texto: t });
    repo.responder(aberta, t, nome, undefined, { especial: e, setor: meuSetor }).then(r => { if (r === 'na-fila') setErro('Está na fila: o robô ainda não enviou.'); }, x => setErro('Não foi: ' + mensagemDe(x))).finally(() => setSaindo(null));
    return true;
  }
  async function enviar() {
    const texto = campo.ler();
    if (!aberta || saindo || (!texto.trim() && !anexos.length)) return;
    if (!editando) { await mandar(aberta, texto, anexos, citada); return; }
    const alvo = editando, t = texto;
    // 19/12/2026: limpa só depois de editar; se falhar, o texto novo fica no campo, ainda editando
    try { avisarDaAcao('A edição')(await repo.agir(aberta.id, { acao: 'editar', mensagem: alvo, texto: t }, nome)); } catch (e) { naoConsegui('editar')(e); return; }
    if (idRef.current === aberta.id && editandoRef.current === alvo) limpar();
  }
  async function encaminharPara(id: string) {
    const para = todas.find(c => c.id === id), mensagens = encaminhando;
    if (!aberta || !para || !mensagens.length || saindo) return;
    setEncaminhando([]);
    setSelecao(null);
    setSaindo({ conversa: para.id, texto: 'Encaminhando…' });
    let foram = 0, naFila = 0;
    try {
      for (const mensagem of mensagens) {
        if (await repo.responder(para, 'Encaminhada', nome, undefined, { encaminhar: { conversa: aberta.id, mensagem }, setor: meuSetor }) === 'na-fila') naFila++; else foram++;
      }
      toast(avisoDoEncaminhar(para.empresa, foram, naFila));
    } catch (e) { naoConsegui(foram + naFila ? 'encaminhar todas (' + quantasForam(foram, naFila, mensagens.length) + ')' : 'encaminhar')(e); } finally { setSaindo(null); }
  }
  /** busca o arquivo no WhatsApp (uma vez a cada 25 min) e, no Baixar, salva no computador */
  async function buscarArquivo(midia: { id: string; nome: string }, baixar: boolean) {
    const ja = arquivos[midia.id];
    if (!aberta) return;
    if (ja?.buscando) { if (baixar) baixarAoChegar.current.add(midia.id); return; }
    if (ja?.url && Date.now() - ja.em < LINK_VALE_MS) { if (baixar) salvarLink(ja.url, midia.nome); return; }
    const por = (a: Omit<ArquivoBuscado, 'em'>) => setArquivos(x => ({ ...x, [midia.id]: { ...a, em: Date.now() } }));
    por({ buscando: true });
    try { const url = await repo.baixarArquivo(aberta.id, midia.id, nome); por({ url }); if (baixarAoChegar.current.delete(midia.id) || baixar) salvarLink(url, midia.nome); }
    catch (e) { baixarAoChegar.current.delete(midia.id); por({ erro: 'Não baixou: ' + mensagemDe(e) }); }
  }
  const confirmar = (titulo: string, oque: string, botao: string) => modal({
    icone: 'lixeira', titulo, texto: oque, botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: botao, valor: true, variante: 'btn-danger' }],
  });
  async function excluir(id = idAberta) {
    const c = todas.find(x => x.id === id);
    if (!c || !await confirmar('Excluir esta conversa?', 'A conversa com ' + c.empresa + ' some do nads para todo mundo, e não dá para desfazer. No celular ela continua.', 'Excluir')) return;
    try { await repo.excluirConversa(c.id); fecharSe(c.id); rascunhos.current.delete(c.id); toast('Conversa excluída.'); } catch (e) { naoConsegui('excluir')(e); }
  }
  // o Reiniciar do teste do Vitor (22/12/2026): um clique apaga a conversa do celular dele e o próximo "oi" é o primeiro; sem
  // perguntar, como ele pediu. Fica no contato dele, que chega sempre para ele (robo/whatsapp.js, quemCuida)
  const [reiniciando, setReiniciando] = useState(false);
  // 23/12/2026: também os números de teste das chaves (config/whatsapp, uma leitura), para quem tem robô de PC; o robô confere de novo
  const meuPc = roboDePcDoUsuario()?.maquina || '';
  const [numerosDeTeste, setNumerosDeTeste] = useState<string[]>([]);
  useEffect(() => {
    if (!meuPc || !disponivel) return;
    let vivo = true;
    repo.chaves().then(c => { if (vivo) setNumerosDeTeste(c.numerosDeTeste); }, () => { /* sem as chaves, só o botão não aparece */ });
    return () => { vivo = false; };
  }, [repo, meuPc, disponivel]);
  const reiniciaEsta = !!aberta && !!meuPc && (robos.mesmoNumero(aberta.numero, robos.NUMERO_QUE_REINICIA) ? meuPc === robos.MAQUINA_DO_TESTE : numerosDeTeste.some(n => robos.idDaConversa(n) === aberta.id));
  async function reiniciarTeste() {
    if (reiniciando) return;
    const id = aberta?.id;
    if (!id) return;
    setReiniciando(true);
    try {
      const r = await repo.agir(id, { acao: 'zerar' }, nome);
      fecharSe(id); rascunhos.current.delete(id);
      toast(r === 'na-fila' ? 'O reinício do teste' + NA_FILA_SEM_RESPOSTA : 'Teste reiniciado: o próximo “oi” é como o primeiro.');
    } catch (e) { naoConsegui('reiniciar')(e); } finally { setReiniciando(false); }
  }
  const fecharSe = (id: string) => { if (id === idAberta) trocarPara(''); };
  async function apagar(mensagem: string) {
    if (!aberta || !await confirmar('Excluir para todos?', 'A mensagem some também do celular de quem recebeu.', 'Excluir')) return;
    await repo.agir(aberta.id, { acao: 'apagar', mensagem }, nome).then(avisarDaAcao('A exclusão da mensagem'), naoConsegui('excluir'));
  }
  async function passarParaAIa() {
    if (!aberta || comAIa) return;
    if (robos.aIaJaRespondeu(aberta.mensagens)) { setErro('A IA já respondeu a última mensagem do cliente: agora é com a equipe.'); return; }
    setComAIa(aberta.id);
    setErro('');
    try { if (await repo.passarParaAIa(aberta.id, nome) === 'na-fila') setErro('A IA ainda está escrevendo: a resposta aparece aqui quando sair.'); }
    catch (e) { setErro('A IA não respondeu: ' + mensagemDe(e)); } finally { setComAIa(''); }
  }
  function exportar() {
    if (!aberta) return;
    // 19/12/2026: a equipe sem nome sai como "Equipe" (não "Robô"), e o texto sem o prefixo do arquivo, como na tela
    const linhas = aberta.mensagens.map(m => (valida(m.em) ? new Date(m.em).toLocaleString('pt-BR') : '') + ' - ' + (m.de === 'cliente' ? m.por || aberta.empresa : m.de === 'equipe' ? m.por || 'Equipe' : 'Sona') + ': ' + textoVisto(m));
    salvarTexto(linhas.join('\r\n'), 'Conversa do WhatsApp com ' + aberta.empresa.replace(/[\\/:*?"<>|]/g, '') + '.txt');
  }
  function conversarCom(d: { numero: string; empresa: string; codigo: string; nome?: string }) {
    const c = robos.conversaNova(d);
    setNova(c);
    trocarPara(c.id);
  }
  async function salvarContato() {
    if (!contato || contato.gravando) return;
    const { numero, nome: quem, empresas: dele } = contato;
    setContato({ ...contato, gravando: true, erro: '' });
    try {
      await repo.salvarContato({ numero, nome: quem, empresas: dele }, contato.fixo && aberta?.mensagens.length ? aberta.id : '', nome);
      setContato(null);
      toast('Contato salvo.');
      if (!contato.fixo) conversarCom({ numero: robos.numeroDoWhatsapp(numero), empresa: dele[0]?.nome || '', codigo: dele[0]?.codigo || '', nome: quem });
    } catch (e) { setContato({ ...contato, gravando: false, erro: mensagemDe(e) }); }
  }

  /** tem mensagem que a pessoa ainda não viu (ou ela marcou como não lida) */
  const naoVista = (c: robos.ConversaNaTela) => marcadas.includes(c.id) || (!visto(c) && (c.naoLidas > 0 || meEsperam.has(c.id)));
  // os protocolos abertos com esta pessoa (para quem responde todos, todos), 10/12/2026
  const meuAtendimento = (c: robos.ConversaNaTela) => c.atendimento?.status === 'aberto' && (deTodos || c.atendimento.responsaveis.includes(meuUid));
  const nomeDe = (uid: string) => equipe.find(p => p.uid === uid)?.nome || '';
  // as transferências da conversa aberta (21/12/2026): linhas de aviso no meio das mensagens, pelos passos já guardados
  const avisosDaAberta = aberta ? robos.avisosDoProtocolo([...aberta.atendimentos, ...(aberta.atendimento ? [aberta.atendimento] : [])], nomeDe) : [];
  /** os avisos entre a mensagem anterior e esta (a primeira mostrada só leva os da última hora antes dela) */
  const avisosAntes = (em: string, antes: string | undefined) => avisosDaAberta.filter(a => a.em <= em && a.em > (antes ?? new Date(Date.parse(em) - 3600000).toISOString())).map(a => a.texto);
  const autorDa = (m: robos.ConversaNaTela['mensagens'][number]) => {
    if (m.de === 'robo') return { foto: '', inicial: 'R' };
    if (m.de === 'equipe') { const p = equipe.find(x => (m.uid && x.uid === m.uid) || x.nome === m.por); return { foto: p?.foto || '', inicial: inicial(p?.nome || m.por || 'Equipe') }; }
    return aberta?.grupo ? { foto: '', inicial: inicial(quemNoGrupo(m.por)) } : { foto: aberta?.foto || '', inicial: aberta ? inicial(tituloDaConversa(aberta)) : '?' };
  };
  // o pedido na tela (10/12/2026: "quero que encaminhe para a pessoa com um pedido na tela dela"): os atendimentos que esperam o
  // Aceitar desta pessoa
  const paraMim = (c: robos.ConversaNaTela) => robos.pedidoNaTela(c.atendimento, meuUid);
  // 19/12/2026: o relógio da espera ("há 25 min") anda a cada minuto, só na tela (nada de banco)
  const [relogio, setRelogio] = useState(0);
  useEffect(() => { if (!disponivel) return; const t = setInterval(() => setRelogio(x => x + 1), 60000); return () => clearInterval(t); }, [disponivel]);
  void relogio;
  const agoraMs = Date.now();
  const semResposta = (c: robos.ConversaNaTela) => !!robos.esperaDe(c, agoraMs);
  const doSetor = (c: robos.ConversaNaTela, setor: string) => c.atendimento?.status === 'aberto' && c.atendimento.setor === setor;
  // com a janela fechada só a espera está ao vivo: as recentes são cópia velha, e o pedido aceito por um colega ficava na tela
  // no almoço o pedido não aparece na tela: na volta (ou clicando em Disponível), sim (23/12/2026)
  const pedidos = usuarios.noAlmoco(acesso.status()[meuUid], agoraMs) ? [] : (ligada ? todas : esperando).filter(c => paraMim(c) && !robos.pedidoAdiado(c.atendimento, adiados[c.id + '|' + c.atendimento?.protocolo] || 0, agoraMs));
  const naLista = (c: robos.ConversaNaTela) => ({
    /** o setor e quem cuida do protocolo aberto ("Contábil · Felipe"), para o selo na lista */
    setor: c.atendimento?.status === 'aberto' ? robos.nomeDoAtendimento(c.atendimento, nomeDe) : '',
    /** o atendimento frequente, sem protocolo (21/12/2026): o selo "Frequente" */
    frequente: !!c.frequente,
    id: c.id, empresa: nomeNaLista(c), inicial: inicial(tituloDaConversa(c)), foto: c.foto, espera: meEsperam.has(c.id), esperaHa: robos.esperaDe(c, agoraMs)?.texto || '', naoLidas: visto(c) ? 0 : c.naoLidas, nova: naoVista(c), fixada: fixadas.includes(c.id), favorita: favoritas.includes(c.id), silenciada: silenciadas.includes(c.id), arquivada: arquivadas.includes(c.id), marcada: marcadas.includes(c.id), grupo: c.grupo,
    /** a última é nossa: os tiques antes do texto */
    nossa: c.ultimaDe !== 'cliente' && !meEsperam.has(c.id), tique: c.mensagens[c.mensagens.length - 1]?.tique || '',
    /** o que a busca da lista olha */
    procura: [c.empresa, c.nome, c.razao, ...c.outras.map(e => e.codigo + ' ' + e.nome), c.codigo, c.numeroFormatado].join(' ').toLowerCase(),
    texto: (meEsperam.has(c.id) && ultimaDoCliente(c)?.texto) || c.ultimaTexto, quando: dia(c.ultimaEm) === 'Hoje' ? hora(c.ultimaEm) : dia(c.ultimaEm),
  });
  /** fora das arquivadas, ou arquivada mas esperando esta pessoa: a lista e os contadores usam a mesma conta (19/12/2026) */
  const visivel = (c: robos.ConversaNaTela) => !arquivadas.includes(c.id) || meEsperam.has(c.id);
  /** o atendimento aberto de uma consultoria que o cliente confirmou por escrito com a Sona (23/12/2026, novidade consultoria-pelo-chat) */
  const comConsultoriaMarcada = (c: robos.ConversaNaTela) => c.atendimento?.status === 'aberto' && consultoriaMarcada(c.atendimento.pedido);
  const noFiltro = (c: robos.ConversaNaTela) => (filtro === 'arquivadas' ? arquivadas.includes(c.id) : visivel(c)
    && (filtro === 'todas' || (filtro === 'atendimentos' ? meuAtendimento(c) : filtro === 'grupos' ? c.grupo : filtro === 'sem-resposta' ? semResposta(c) : filtro === 'sem-aceite' ? deTodos && robos.semAceite(c.atendimento) : filtro === 'consultorias' ? comConsultoriaMarcada(c) : filtro.startsWith('setor:') ? deTodos && doSetor(c, filtro.slice(6)) : filtro === 'favoritas' ? favoritas.includes(c.id) : filtro.startsWith('lista:') ? !!listas.find(l => 'lista:' + l.id === filtro)?.conversas.includes(c.id) : naoVista(c))));
  // o link da foto vale 25 min (18/12/2026): vencido, a tela o trata como não buscado, e a conversa e o visor pedem outro
  const arq = (id: string): ArquivoBuscado | undefined => {
    const a = arquivos[id];
    return !a?.url || Date.now() - a.em < LINK_VALE_MS ? a : { em: a.em };
  };
  /** o arquivo de antes do Baixar: o robô pede ao celular quando a pessoa clica */
  const antigo = (m: robos.MensagemDaConversa) => {
    const a = robos.arquivoAntigo(m);
    return a && { ...a, detalhe: (/\.([a-z0-9]+)$/i.exec(a.nome)?.[1] || '').toUpperCase(), ...(arq(a.id) || {}) };
  };
  /** esquece o erro ao buscar o arquivo da mensagem (a âncora), para o visor pedir de novo */
  const tirarErro = (ancora: string, conversa = aberta?.id) => {
    const id = todas.find(c => c.id === conversa)?.mensagens.find(m => m.em + '|' + (m.wid || '') === ancora)?.midia?.id;
    if (id && arquivos[id]?.erro) setArquivos(x => Object.fromEntries(Object.entries(x).filter(([k]) => k !== id)));
  };
  const qc = buscaNaConversa.trim().toLowerCase();
  /** o texto como a tela mostra, sem o prefixo técnico do arquivo (no vazio, o nome do arquivo), para pesquisar, copiar e exportar (19/12/2026) */
  const textoVisto = (m: robos.MensagemDaConversa) => (m.midia || robos.arquivoAntigo(m) ? semPrefixoDeArquivo(m.texto) || m.midia?.nome || robos.arquivoAntigo(m)?.nome || '' : m.texto);
  const daCitada = aberta?.mensagens.find(m => m.wid === (citada || editando));
  const qe = contato?.busca.trim().toLowerCase() || '';
  return {
    disponivel,
    /** Nova conversa e Novo contato: só o Diretor, o Dono e quem já usava; o Fiscal abre só as conversas em que está (28/12/2026) */
    podeIniciar,
    quantos: disponivel ? porVer.length : 0,
    carregando: recentes === null && !esperando.length,
    filtro, setFiltro, quantasNaoLidas: todas.filter(c => visivel(c) && naoVista(c)).length, quantosAtendimentos: todas.filter(meuAtendimento).length,
    /** os contadores dos filtros de espera (19/12/2026); por setor e sem aceite, só para quem vê tudo */
    deTodos, quantosSemResposta: todas.filter(c => visivel(c) && semResposta(c)).length, quantosSemAceite: todas.filter(c => visivel(c) && robos.semAceite(c.atendimento)).length,
    quantasConsultorias: todas.filter(c => visivel(c) && comConsultoriaMarcada(c)).length,
    quantosDoSetor: (setor: string) => todas.filter(c => visivel(c) && doSetor(c, setor)).length, quantasArquivadas: todas.filter(c => arquivadas.includes(c.id)).length,
    lista: todas.filter(noFiltro).map(naLista).sort((a, b) => Number(b.fixada) - Number(a.fixada)),
    /** para quem encaminhar (19/12/2026): todas as conversas, sem o filtro da lista (com as arquivadas) */
    paraEncaminhar: todas.map(naLista).sort((a, b) => Number(b.fixada) - Number(a.fixada)),
    /** pode haver conversa mais antiga no banco */
    temMais: !!recentesTodas && quantas < 1000 && deTodos && recentesTodas.length >= quantas, verMais: () => setQuantas(q => q + POR_VEZ),
    /** a mensagem nova, no aviso em cima do botão (null = nenhuma, ou já vista) */
    aviso: novo && disponivel && prefs.avisos ? { id: novo.id, chave: marca(novo), empresa: nomeNaLista(novo), texto: prefs.previa ? ultimaDoCliente(novo)?.texto || novo.ultimaTexto : 'Mensagem nova' } : null,
    /** o que toca e vira notificação do Windows (22/12/2026; avisoDoComputador.ts): as mensagens que esperam a pessoa e os pedidos */
    eventos: {
      mensagens: disponivel && prefs.avisos ? avisam.map((c): EventoDoZap => ({ chave: marca(c), conversa: c.id, titulo: tituloDaConversa(c), texto: textoDoAviso(c, prefs.previa), partes: { ...partesDoAviso(c, prefs.previa), rapidas: rapidas.length ? rapidas.slice(0, 2).map(r => preencherMarcadores(r.texto, { nome: contatoDaConversa(c), empresa: empresaDaConversa(c) })) : DE_UM_CLIQUE }, foto: c.foto, inicial: inicial(tituloDaConversa(c)), em: Date.parse(ultimaDoCliente(c)?.em || c.ultimaEm) || 0, aguardaAte: robos.esperaAIaAte(c) })) : [],
      // o "Agora não" volta em 15 min: conta como novo de quando voltou
      pedidos: disponivel ? pedidos.map((c): EventoDoZap => {
        const a = c.atendimento as robos.AtendimentoComProtocolo, chave = c.id + '|' + a.protocolo;
        const em = Math.max((adiados[chave] || 0) > agoraMs ? 0 : adiados[chave] || 0, Date.parse(a.passos[a.passos.length - 1]?.em || a.abertoEm) || 0);
        return { chave: 'pedido|' + chave + '|' + em, conversa: c.id, pedido: true, titulo: 'Novo atendimento: ' + tituloDaConversa(c), texto: textoDoAviso(c, prefs.previa, a.pedido), partes: partesDoAviso(c, prefs.previa, a.pedido), foto: c.foto, inicial: inicial(tituloDaConversa(c)), em };
      }) : [],
    },
    olhando, lendo: ligada && olhando ? idAberta : '',
    /** o "Deixar com a IA" do cartão do aplicativo (22/12/2026) */
    deixarComAIa: async (id: string): Promise<string> => { try { return await repo.passarParaAIa(id, nome) === 'na-fila' ? 'Está na fila: o robô ainda não respondeu.' : ''; } catch (e) { return mensagemDe(e); } },
    /** a resposta escrita na notificação do Windows (22/12/2026), pelo mesmo caminho do campo; devolve o motivo se não foi */
    responderPeloAviso: async (id: string, t: string): Promise<string> => {
      const c = todas.find(x => x.id === id);
      if (!c) return 'Não achei a conversa: responda pelo Nadszap.';
      try { if (await repo.responder(c, t, nome, undefined, { setor: meuSetor }) === 'na-fila') return 'Está na fila: o robô ainda não mandou. Confira no Nadszap antes de mandar de novo.'; ver([c]); return ''; }
      catch (e) { return mensagemDe(e); }
    },
    /** o Selecionar conversas do ⋮: marcar várias e fazer de uma vez */
    selConversas, selecionarConversas: () => setSelConversas([]), largarConversas: () => setSelConversas(null),
    marcarConversa: (id: string) => setSelConversas(x => (x ? com(x, id) : x)),
    emTodas: (acao: 'lidas' | 'arquivar' | 'fixar' | 'favoritar' | 'silenciar') => {
      const ids = selConversas || [];
      const junto = (x: readonly string[]) => [...new Set([...x, ...ids])];
      if (acao === 'lidas') { ver(todas.filter(c => ids.includes(c.id))); setMarcadas(x => x.filter(y => !ids.includes(y))); }
      else if (acao === 'arquivar') { setArquivadas(junto); if (ids.includes(idAberta)) trocarPara(''); }
      else if (acao === 'fixar') setFixadas(junto);
      else if (acao === 'favoritar') setFavoritas(junto);
      else setSilenciadas(junto);
      setSelConversas(null);
    },
    /** as Mensagens favoritas de todas as conversas carregadas, da mais nova para a mais velha */
    favoritasGerais: () => estrelas.flatMap(e => {
      const [cid, wid] = e.split('|'), c = todas.find(x => x.id === cid), m = c?.mensagens.find(x => x.wid === wid);
      return c && m ? [{ chave: e, conversa: c.id, empresa: nomeNaLista(c), foto: c.foto, ancora: m.em + '|' + wid, em: m.em, dia: dia(m.em), texto: textoVisto(m) }] : []; // 19/12/2026: sem o prefixo do arquivo, como a tela
    }).sort((x, y) => y.em.localeCompare(x.em)),
    /** muda quando chega mensagem ou o filtro muda: a lista só refaz a busca de mensagens por ela */
    chaveDaBusca: filtro + '|' + arquivadas.length + '|' + todas.reduce((n, c) => n + c.mensagens.length, 0),
    /** as respostas rápidas (o "/" no campo): guardar devolve '' ou o motivo de não ter guardado; indice -1 = nova */
    rapidas,
    guardarRapida: (r: RespostaRapida, indice: number): string => {
      const feito = guardarResposta(rapidas, r, indice);
      if ('erro' in feito) return feito.erro;
      setRapidas(feito.lista);
      return '';
    },
    // pelo atalho, e não pelo índice: a lista pode mudar com a pergunta aberta
    apagarRapida: (indice: number) => {
      const r = rapidas[indice];
      if (!r) return;
      void confirmar('Excluir a resposta /' + r.atalho + '?', 'Ela sai das suas respostas rápidas.', 'Excluir').then(ok => { if (ok) setRapidas(x => lerRespostas(x).filter(y => y.atalho !== r.atalho)); });
    },
    /** para o {nome} e o {empresa}: o contato da conversa aberta (sem nome de pessoa, o nome fica vazio) e a empresa dele */
    contextoDaResposta: { nome: aberta && !aberta.grupo ? nomeDoContato(aberta.nome, aberta.razao || aberta.empresa, aberta.numeroFormatado) : '', empresa: aberta ? nomeNormal(aberta.razao || aberta.empresa) : '' }, // 19/12/2026: como a tela, não o nome cru do cadastro
    /**
     * A busca nas mensagens já carregadas das conversas do filtro da lista (18/12/2026, sem ler o banco): as com o termo, das mais
     * novas para as mais velhas. As apagadas nunca entram.
     */
    buscarMensagens: (busca: string) => (!termoDaBusca(busca) ? [] : buscarEmTodas(
      todas.filter(noFiltro)
        .map(c => ({ id: c.id, empresa: nomeNaLista(c), foto: c.foto, mensagens: c.mensagens.map(m => ({ em: m.em, wid: m.wid, apagada: m.apagada, texto: textoVisto(m) })) })),
      busca,
    ).map(a => ({ ...a, dia: dia(a.em) }))),
    /** as listas de conversas; salvar: false = falta o nome (o motivo aparece) */
    listas,
    salvarLista: (l: ListaDeConversas): boolean => {
      const nomeDela = l.nome.trim().slice(0, 30);
      if (!nomeDela) { toast('Dê um nome à lista.'); return false; }
      const id = l.id || Date.now().toString(36);
      setListas(x => [...x.filter(y => y.id !== id), { id, nome: nomeDela, conversas: [...l.conversas] }]);
      return true;
    },
    apagarLista: async (id: string): Promise<boolean> => {
      const l = listas.find(x => x.id === id);
      if (!l || !await confirmar('Excluir a lista ' + l.nome + '?', 'As conversas dela continuam no WhatsApp.', 'Excluir')) return false;
      setListas(x => x.filter(y => y.id !== id));
      setFiltro(f => (f === 'lista:' + id ? 'todas' : f));
      return true;
    },
    naLista: (lista: string, conversa: string) => setListas(x => x.map(l => (l.id === lista ? { ...l, conversas: com(l.conversas, conversa) } : l))),
    /** fixar no alto da conversa (para os dois lados) */
    /** quem pode receber a transferência: a equipe ativa, com o setor; só quem abre a Sona: os Diretores (23/12/2026) e o Fiscal (28/12/2026) */
    equipe: robos.NADSZAP_PARA_A_EQUIPE ? equipe : equipe.filter(p => abrem.has(p.uid)),
    /** 21/12/2026: com a nota de passagem (obrigatória, só a equipe vê); sem a pessoa, a fila do setor */
    transferirAtendimento: (setor: robos.SetorQueResponde, pessoa: string, nota: string) => { if (aberta) void repo.agir(aberta.id, { acao: 'transferir', setor, nota: nota.trim(), ...(pessoa ? { pessoa } : {}) }, nome).then(avisarDaAcao('A transferência', 'Transferindo o atendimento para ' + (pessoa ? robos.nomeCurto(nomeDe(pessoa)) || 'a pessoa' : 'todos do ' + robos.NOME_DO_SETOR[setor]) + '…')).catch(naoConsegui('transferir')); },
    /** 22/12/2026: redirecionar sem protocolo, para a pessoa ou para o setor inteiro; nada vai ao cliente */
    redirecionar: (setor: robos.SetorQueResponde, pessoa: string, nota: string) => { if (aberta) void repo.agir(aberta.id, { acao: 'redirecionar', setor, ...(pessoa ? { pessoa } : {}), ...(nota.trim() ? { nota: nota.trim() } : {}) }, nome).then(avisarDaAcao('A passagem da conversa', 'Passando a conversa para ' + (pessoa ? robos.nomeCurto(nomeDe(pessoa)) || 'a pessoa' : 'o ' + robos.NOME_DO_SETOR[setor]) + '…')).catch(naoConsegui('redirecionar')); },
    /** os pedidos de atendimento na tela desta pessoa (o cartão com Aceitar), do mais novo ao mais velho */
    pedidos: pedidos.map(c => {
      const a = c.atendimento as robos.AtendimentoComProtocolo;
      return { id: c.id, chave: c.id + '|' + a.protocolo, protocolo: a.protocolo, nomeDoSetor: robos.NOME_DO_SETOR[a.setor], empresa: nomeNaLista(c), foto: c.foto, inicial: inicial(tituloDaConversa(c)), texto: ultimaDoCliente(c)?.texto || c.ultimaTexto, pedido: a.pedido || [], disse: robos.oQueOPedidoNaoDiz(robos.oQueOClienteDisse(a, c.mensagens), a.pedido || [], Date.parse(a.abertoEm)), quando: hora(a.passos[a.passos.length - 1]?.em || a.abertoEm) };
    }).sort((x, y) => y.protocolo.localeCompare(x.protocolo)),
    aceitarAtendimento: (id: string) => {
      const c = todas.find(x => x.id === id);
      if (aceitandoRef.current.has(id)) return;
      aceitandoRef.current.add(id); setAceitando([...aceitandoRef.current]);
      void repo.agir(id, { acao: 'aceitar' }, nome).then(r => toast(r === 'na-fila' ? 'O aceite do atendimento ' + (c?.atendimento?.protocolo || '') + NA_FILA_SEM_RESPOSTA : 'Atendimento ' + (c?.atendimento?.protocolo || '') + ' aceito: o cliente foi avisado.'), naoConsegui('aceitar'))
        .finally(() => { aceitandoRef.current.delete(id); setAceitando([...aceitandoRef.current]); });
    },
    aceitando: (id: string) => aceitando.includes(id),
    /** o Ciente da nota de passagem (21/12/2026): quem já é o dono leu; nada vai ao cliente */
    cienteDaNota: () => { if (aberta) void repo.agir(aberta.id, { acao: 'aceitar' }, nome).then(r => toast(r === 'na-fila' ? 'A leitura da nota' + NA_FILA_SEM_RESPOSTA : 'Nota de passagem lida.'), naoConsegui('marcar a nota como lida')); },
    /** o Agora não: o cartão some por 15 min e volta, até alguém aceitar */
    adiarAtendimento: (id: string) => {
      const c = todas.find(x => x.id === id), agora = Date.now();
      if (!c?.atendimento) return;
      setAdiados(x => Object.fromEntries([...Object.entries(x).filter(([, ate]) => ate > agora), [c.id + '|' + c.atendimento?.protocolo, agora + robos.ADIA_O_PEDIDO_MS]]));
    },
    /** `semConcluir` (21/12/2026): o "não deu para concluir", com o motivo escolhido e a explicação, que o cliente recebe; sem ele, concluído */
    /** o Devolver (21/12/2026): volta para quem transferiu, com o motivo */
    devolverAtendimento: (motivo: string) => { if (aberta) void repo.agir(aberta.id, { acao: 'devolver', motivo: motivo.trim() }, nome).then(avisarDaAcao('A devolução do atendimento', 'Devolvendo o atendimento…')).catch(naoConsegui('devolver')); },
    encerrarAtendimento: (semConcluir?: { porQue: robos.PorQueSemConcluir; explicacao: string }) => { if (aberta) void repo.agir(aberta.id, semConcluir ? { acao: 'encerrar', resultado: 'nao-concluido', porQue: semConcluir.porQue, ...(semConcluir.explicacao.trim() ? { explicacao: semConcluir.explicacao.trim().slice(0, robos.MAX_EXPLICACAO_AO_CLIENTE) } : {}) } : { acao: 'encerrar' }, nome).then(avisarDaAcao('O encerramento do atendimento', semConcluir ? 'Encerrando sem concluir…' : 'Encerrando o atendimento…')).catch(naoConsegui('encerrar')); },
    /** liga (com o setor e, se quiser, a pessoa) ou desliga o atendimento frequente (21/12/2026) */
    mudarFrequente: (ligar: boolean, setor?: robos.SetorQueResponde, pessoa = '') => { if (aberta) void repo.agir(aberta.id, ligar && setor ? { acao: 'frequente', ligar: true, setor, ...(pessoa ? { pessoa } : {}) } : { acao: 'frequente', ligar: false }, nome).then(r => toast(r === 'na-fila' ? 'A mudança no atendimento frequente' + NA_FILA_SEM_RESPOSTA : ligar ? 'Atendimento frequente ligado.' : 'Atendimento frequente desligado.')).catch(naoConsegui(ligar ? 'ligar o atendimento frequente' : 'desligar o atendimento frequente')); },
    fixarMensagem: (wid: string, fixa: boolean) => { if (aberta) void repo.agir(aberta.id, { acao: fixa ? 'fixar' : 'desafixar', mensagem: wid }, nome).then(avisarDaAcao(fixa ? 'A fixação da mensagem' : 'A desafixação da mensagem')).catch(naoConsegui(fixa ? 'fixar' : 'desafixar')); },
    /** a minha última mensagem que ainda dá para editar (Ctrl+↑; 19/12/2026: não a de arquivo antigo, como o menu) */
    editarUltima: () => { const m = aberta && [...aberta.mensagens].reverse().find(x => x.de === 'equipe' && x.wid && !x.midia && !robos.arquivoAntigo(x) && !x.apagada && !x.especial && Date.now() - Date.parse(x.em) < robos.EDITAR_ATE_MS); if (m?.wid) { setCitada(''); setAnexos([]); setEditando(m.wid); setTexto(m.texto); } },
    /** a última mensagem do cliente (Alt+R responde; Alt+8 favorita; Ctrl+Alt+D encaminha) */
    ultimaDoCliente: () => (aberta ? [...aberta.mensagens].reverse().find(x => x.de === 'cliente' && x.wid && !x.apagada)?.wid || '' : ''),
    nome,
    /** 21/12/2026 ("foto de perfil da pessoa"): a foto do perfil de quem está usando (a do canto do nads), nas Configurações */
    minhaFoto: acesso.minhaFoto() || '',
    prefs, mudarPrefs: (p: Partial<PrefsDoZap>) => setPrefs(x => ({ ...x, ...p })),
    fecharAviso: () => setFechados(v => [...v, ...porVer.map(marca)].slice(-200)),
    abrir: (id: string) => { ver(esperando.filter(c => c.id === id)); trocarPara(id); },
    voltar: () => { if (aberta) ver([aberta]); trocarPara(''); },
    aberta: aberta && {
      ...naLista(aberta), empresa: tituloDaConversa(aberta), nova: !aberta.mensagens.length, registrada: !!aberta.codigo,
      /** 19/12/2026: as não lidas como chegaram (a lista já zera pelo "visto"), para a faixa "N mensagens não lidas"; a que já
       *  estava vista antes de abrir (quem espia não marca como lida no banco) não traz a faixa de novo */
      naoLidasAoChegar: jaVista === aberta.id ? 0 : aberta.naoLidas,
      /** o protocolo aberto (10/12/2026): o número, o setor, quem cuida e desde quando */
      atendimento: aberta.atendimento?.status === 'aberto' ? {
        protocolo: aberta.atendimento.protocolo, setor: aberta.atendimento.setor, nomeDoSetor: robos.NOME_DO_SETOR[aberta.atendimento.setor],
        /** "Contábil · Felipe" */
        nome: robos.nomeDoAtendimento(aberta.atendimento, nomeDe),
        quem: aberta.atendimento.responsaveis.map(nomeDe).filter(Boolean), desde: dia(aberta.atendimento.abertoEm),
        /** quem aceitou ('' = ninguém ainda) e se o Aceitar é desta pessoa */
        aceitoPor: aberta.atendimento.aceitoPor?.nome || '', paraMim: paraMim(aberta),
        /** 23/12/2026: quem cuida sozinho não aparece no repassar do próprio setor */
        cuidaSozinho: robos.quemCuidaSozinho(aberta.atendimento),
        /** 21/12/2026: o que o cliente quer (a lista da IA ou o motivo do robô), para quem vai assumir */
        pedido: aberta.atendimento.pedido || [],
        /** as palavras do cliente que abriram (21/12/2026, "mais específico") */
        disse: robos.oQueOPedidoNaoDiz(robos.oQueOClienteDisse(aberta.atendimento, aberta.mensagens), aberta.atendimento.pedido || [], Date.parse(aberta.atendimento.abertoEm)),
        /** 21/12/2026: a nota de passagem presa no alto, para quem recebeu (até aceitar, ou o Ciente de quem já é o dono) */
        passagem: aberta.atendimento.passagem && (deTodos || aberta.atendimento.responsaveis.includes(meuUid)) ? { nota: aberta.atendimento.passagem.nota, por: robos.nomeCurto(aberta.atendimento.passagem.por) || 'Sona', devolvido: !!aberta.atendimento.passagem.devolvido } : null,
        souDono: !!meuUid && aberta.atendimento.aceitoPor?.uid === meuUid,
        /** o Devolver: para quem ("Nilma · Fiscal"), se quem recebeu (ou alguém do setor) pode; '' = não há o que devolver */
        devolverPara: (() => { const v = robos.paraOndeDevolve(aberta.atendimento); const a = aberta.atendimento; return v && (deTodos || a.responsaveis.includes(meuUid) || meuSetor === a.setor) ? (v.dono ? robos.nomeCurto(v.dono.nome) + ' · ' : '') + robos.NOME_DO_SETOR[v.setor] : ''; })(),
      } : null,
      /** redirecionada sem protocolo (22/12/2026): o aviso no alto para quem recebeu, até alguém da equipe responder */
      redirecionada: (() => { const m = robos.redirecionadaNaTela(aberta.redirecionada, aberta.mensagens, meuUid, deTodos); return m ? { por: robos.nomeCurto(m.por) || 'Equipe', nota: m.nota } : null; })(),
      /** o atendimento frequente (21/12/2026): o setor e quem cuida; null = desligado */
      frequente: aberta.frequente ? { setor: aberta.frequente.setor, nomeDoSetor: robos.NOME_DO_SETOR[aberta.frequente.setor], pessoa: aberta.frequente.pessoa ? nomeDe(aberta.frequente.pessoa) : '' } : null,
      /**
       * os protocolos e as notas de passagem num lugar só (21/12/2026, o dono: "não tem onde ficar salvo as notas nem os
       * protocolos de fácil acesso"): o aberto primeiro; `ancora`, a mensagem de quando abriu (o clique leva até ela)
       */
      protocolos: protocolosDa(aberta),
      // (18/12/2026) no título vai o contato; aqui o número e a empresa (ou as empresas do número), no formato normal
      detalhe: [aberta.numeroFormatado, aberta.outras.length ? [aberta.razao, ...aberta.outras.map(e => e.nome)].map(nomeNormal).join(', ') : contatoDaConversa(aberta) && empresaDaConversa(aberta)].filter(Boolean).join(' · '),
      /** as que têm o texto da pesquisa, da mais nova para a mais velha */
      // 19/12/2026: sem as apagadas e sem o prefixo do arquivo, como a busca da lista
      achadas: qc ? aberta.mensagens.filter(m => !m.apagada && textoVisto(m).toLowerCase().includes(qc)).map(m => ({ id: m.em + '|' + (m.wid || ''), dia: dia(m.em), texto: textoVisto(m), minha: m.de !== 'cliente', tique: m.tique || '' })).reverse() : [],
      midias: aberta.mensagens.flatMap(m => (m.midia ? [{ id: m.midia.id, nome: m.midia.nome, tipo: m.midia.tipo, dia: dia(m.em), ...(arq(m.midia.id) || {}) }] : [])).reverse(),
      links: [...new Set(aberta.mensagens.flatMap(m => linksDoTexto(m.texto)))].reverse(),
      estrelas: aberta.mensagens.filter(m => m.wid && estrelas.includes(aberta.id + '|' + m.wid)).map(m => ({ id: m.em + '|' + m.wid, texto: textoVisto(m), dia: dia(m.em) })).reverse(),
      empresas: aberta.codigo ? [{ codigo: aberta.codigo, nome: aberta.razao || aberta.empresa }, ...aberta.outras].map(e => ({ ...e, nome: nomeNormal(e.nome), cadastro: cadastroDe(e.codigo) })) : [],
      numero: aberta.numeroFormatado,
      mensagens: aberta.mensagens.map((m, i, l) => ({
        id: m.em + '-' + i, ancora: m.em + '|' + (m.wid || ''), primeira: !i || (l[i - 1].de === 'cliente') !== (m.de === 'cliente') || dia(l[i - 1].em) !== dia(m.em), estrela: !!m.wid && estrelas.includes(aberta.id + '|' + m.wid), wid: m.wid || '', minha: m.de !== 'cliente', quem: !i || l[i - 1].de !== m.de || l[i - 1].por !== m.por || dia(l[i - 1].em) !== dia(m.em) ? m.de === 'cliente' ? (aberta.grupo ? quemNoGrupo(m.por) : '') : m.de === 'equipe' ? m.por || 'Equipe' : 'Sona' : '',
        texto: m.midia || robos.arquivoAntigo(m) ? semPrefixoDeArquivo(m.texto) : m.texto, hora: hora(m.em), tique: m.tique || '', apagada: !!m.apagada, editada: !!m.editada, cita: m.cita || null, reacoes: Object.values(m.reacoes || {}).join(' '),
        fixada: !!m.fixadaAte && Date.parse(m.fixadaAte) > Date.now(), especial: m.especial || null, encaminhada: !!m.encaminhada, link: m.link || null, entregueEm: quando(m.entregueEm), lidaEm: quando(m.lidaEm),
        podeEditar: m.de === 'equipe' && !m.midia && !m.especial && !robos.arquivoAntigo(m) && !m.apagada && Date.now() - Date.parse(m.em) < robos.EDITAR_ATE_MS,
        arquivo: (m.midia ? { id: m.midia.id, nome: m.midia.nome, tipo: m.midia.tipo, miniatura: m.midia.miniatura || '', segundos: m.midia.segundos, voz: m.midia.voz, onda: (m.midia as { onda?: number[] }).onda, detalhe: [(/\.([a-z0-9]+)$/i.exec(m.midia.nome)?.[1] || 'arquivo').toUpperCase(), m.midia.tamanho && (m.midia.tamanho > 1048576 ? Math.round(m.midia.tamanho / 1048576) + ' MB' : Math.max(1, Math.round(m.midia.tamanho / 1024)) + ' KB')].filter(Boolean).join(' • '), ...(arq(m.midia.id) || {}) } : antigo(m)) as ArquivoNaTela | null,
        dia: !i || dia(l[i - 1].em) !== dia(m.em) ? dia(m.em) : '', diaInteiro: dia(m.em),
        /** 21/12/2026: a foto (ou a inicial) de quem mandou, para o áudio de voz; a da equipe vem do cadastro, sem ler nada a mais */
        autor: autorDa(m),
        /** 21/12/2026: as linhas "↪ Fulano transferiu…" antes desta mensagem */
        avisos: avisosAntes(m.em, i ? l[i - 1].em : undefined),
      })),
      /** as transferências depois da última mensagem (o cliente não foi avisado: grupo, trava ou sem conexão) */
      avisosNoFim: aberta.mensagens.length ? avisosDaAberta.filter(a => a.em > aberta.mensagens[aberta.mensagens.length - 1].em).map(a => a.texto) : [],
      saindo: saindo?.conversa === aberta.id ? saindo.texto : '',
    },
    /** começa (ou abre, se já existe) a conversa com o cliente */
    conversarCom,
    /** sem o id, na conversa aberta; com ele, na do botão direito da lista */
    fixar: (id = idAberta) => setFixadas(x => com(x, id)),
    marcarNaoLida: (id: string) => { setMarcadas(x => com(x, id)); fecharSe(id); },
    arquivar: (id = idAberta) => { setArquivadas(x => com(x, id)); fecharSe(id); },
    favoritar: (id = idAberta) => setFavoritas(x => com(x, id)),
    silenciar: (id = idAberta) => setSilenciadas(x => com(x, id)),
    estrelar: (wid: string) => { if (aberta) setEstrelas(x => com(x, aberta.id + '|' + wid).slice(-500)); },
    exportar,
    // abrir a foto que deu erro ao buscar tenta de novo (19/12/2026): só ela, e só no clique, sem pedir ao robô sozinho
    visor, abrirVisor: (ancora: string) => { tirarErro(ancora); setVisor(ancora); }, fecharVisor: () => setVisor(''),
    /** os Dados da mensagem, no painel da direita */
    daMensagem, verDados: (ancora: string) => { setContato(null); setDaMensagem(ancora); setPainel('mensagem'); },
    /** abre a conversa e vai à mensagem (a foto, em tela cheia) */
    irPara: (id: string, ancora: string, foto: boolean) => { trocarPara(id); if (foto) { tirarErro(ancora, id); setVisor(ancora); } else setDestaque(ancora); },
    /** a mensagem para a conversa rolar até ela e piscar (a View faz e limpa) */
    destaque, limparDestaque,
    /** a Mídia de todas as conversas carregadas (calculada só quando a tela abre) */
    midiaGeral: () => todas.flatMap(c => c.mensagens.flatMap(m => {
      const base = { conversa: c.id, empresa: nomeNaLista(c), ancora: m.em + '|' + (m.wid || ''), em: m.em, dia: dia(m.em), texto: m.texto };
      const a = m.midia ? { ...m.midia, ...(arq(m.midia.id) || {}) } : null;
      const links = [...new Set([m.link?.url, ...linksDoTexto(m.texto)].filter((x): x is string => !!x))];
      return [
        ...(a && !m.apagada ? [{ ...base, miniatura: a.miniatura || '', chave: c.id + a.id, aba: a.tipo === 'document' || a.tipo === 'audio' ? 'documentos' as const : 'midias' as const, nome: a.nome, tipo: a.tipo, url: a.url || '' }] : []),
        ...links.map(u => ({ ...base, miniatura: '', chave: c.id + base.ancora + u, aba: 'links' as const, nome: m.link?.url === u ? m.link.titulo : u, tipo: 'link', url: u })),
      ];
    })).sort((x, y) => y.em.localeCompare(x.em)),
    painel, setPainel: (p: PainelDaConversa) => { setContato(null); setBuscaNaConversa(''); setPainel(p); },
    /** escolher várias mensagens (null = não está escolhendo) */
    selecao, selecionar: () => setSelecao([]), largarSelecao: () => setSelecao(null), marcar: (wid: string) => setSelecao(x => (x ? com(x, wid) : x)),
    // 19/12/2026: cada linha sai como "[hora, data] Quem: texto", com "Você" para as nossas (como o visor da foto)
    copiarSelecao: () => { if (aberta && selecao) { void copiarTexto(aberta.mensagens.filter(m => m.wid && selecao.includes(m.wid)).map(m => '[' + hora(m.em) + ', ' + dataCurta(m.em) + '] ' + (m.de === 'cliente' ? (aberta.grupo ? quemNoGrupo(m.por) : m.por || aberta.empresa) : m.de === 'robo' ? 'Sona' : 'Você' + (m.por ? ' (' + m.por + ')' : '')) + ': ' + textoVisto(m)).join('\n')).then(ok => toast(ok ? 'Copiado.' : 'Não consegui copiar.')); setSelecao(null); } },
    // favoritar as escolhidas de uma vez (19/12/2026): as que já são favoritas ficam como estão
    estrelarSelecao: () => {
      if (!aberta || !selecao?.length) return;
      const chaves = selecao.map(w => aberta.id + '|' + w);
      setEstrelas(x => { const novas = chaves.filter(k => !x.includes(k)); return novas.length ? [...x, ...novas].slice(-500) : x; });
      toast('Favoritadas.'); setSelecao(null);
    },
    encaminharSelecao: () => { if (selecao?.length) setEncaminhando(selecao); },
    buscaNaConversa, setBuscaNaConversa,
    // as ações de uma mensagem
    // 19/12/2026: responder no meio da edição limpa o texto editado, como o largar
    citar: (wid: string) => { if (editando) setTexto(''); setEditando(''); setCitada(wid); },
    editar: (wid: string, t: string) => { setCitada(''); setAnexos([]); setEditando(wid); setTexto(t); },
    /** a faixa em cima do campo: a mensagem citada ou a que está sendo editada */
    sobre: daCitada ? { titulo: editando ? 'Editando a mensagem' : 'Respondendo a ' + (daCitada.de === 'cliente' ? daCitada.por || aberta?.empresa : daCitada.por || 'Sona'), texto: textoVisto(daCitada) } : null,
    largar: () => { if (editando) setTexto(''); setCitada(''); setEditando(''); },
    reagir: (wid: string, emoji: string) => { if (aberta) void repo.agir(aberta.id, { acao: 'reagir', mensagem: wid, emoji }, nome).then(avisarDaAcao('A reação')).catch(naoConsegui('reagir')); },
    apagar: (wid: string) => { void apagar(wid); },
    copiar: (t: string) => { void copiarTexto(t).then(ok => toast(ok ? 'Copiado.' : 'Não consegui copiar.')); },
    encaminhar: (wid: string) => setEncaminhando(wid ? [wid] : []), encaminhando: encaminhando.length > 0, encaminharPara: (id: string) => { void encaminharPara(id); },
    baixar: (a: { id: string; nome: string }) => { void buscarArquivo(a, true); },
    /** abre a foto, o áudio ou o vídeo na própria conversa */
    ver: (a: { id: string; nome: string }) => { void buscarArquivo(a, false); },
    /** a IA do escritório responde as últimas mensagens do cliente, e a conversa volta para o robô */
    passarParaAIa: () => { void passarParaAIa(); }, iaEscrevendo: !!aberta && comAIa === aberta.id, iaOcupada: !!comAIa,
    /** só o admin apaga a conversa */
    podeExcluir: !!operador?.admin, excluir: (id = idAberta) => { void excluir(id); },
    /** só na conversa do celular de teste, e só para o dono dele (o Vitor) */
    reiniciarTeste: reiniciaEsta ? () => { void reiniciarTeste(); } : undefined, reiniciando,
    /** tira a espera sem responder */
    dispensar: () => { if (aberta) repo.dispensar(aberta.id).catch(naoConsegui('tirar')); },
    // o contato
    contato: contato && {
      ...contato, formatado: robos.numeroFormatado(contato.numero),
      achadas: !qe ? [] : empresas.filter(e => e.codigo != null && !contato.empresas.some(x => x.codigo === String(e.codigo)) && (e.codigo + ' ' + e.nome).toLowerCase().includes(qe)).slice(0, 6).map(e => ({ codigo: String(e.codigo), nome: e.nome })),
    },
    abrirContato: () => { if (aberta && !aberta.grupo) setContato({ numero: aberta.numero, nome: aberta.nome, empresas: aberta.codigo ? [{ codigo: aberta.codigo, nome: aberta.razao || aberta.empresa }, ...aberta.outras] : [], fixo: true, busca: '', gravando: false, erro: '' }); },
    novoContato: () => setContato({ numero: '', nome: '', empresas: [], fixo: false, busca: '', gravando: false, erro: '' }),
    mudarContato: (m: Partial<Pick<ContatoEmEdicao, 'numero' | 'nome' | 'empresas' | 'busca'>>) => setContato(c => c && { ...c, ...m, erro: '' }),
    salvarContato: () => { void salvarContato(); }, fecharContato: () => setContato(null),
    // o campo de escrever: o texto sai do `campo` (useTextoDoCampo), só em quem o mostra
    campo, setTexto, anexos, anexar, largarAnexos: () => { setAnexos([]); setErro(''); },
    mandarEspecial,
    /** a chave Pix guardada; false = não confere (o motivo aparece) */
    pix, guardarPix: (d: robos.PixDaConversa): boolean => { try { setPix(robos.lerEspecial(d) as robos.PixDaConversa); return true; } catch (x) { toast(mensagemDe(x)); return false; } },
    largarPix: () => setPix(null),
    /** quem dá para mandar como contato */
    pessoas: todas.filter(c => !c.grupo && c.numero).map(c => ({ id: c.id, nome: nomeNaLista(c), numero: c.numero, formatado: c.numeroFormatado, foto: c.foto })),
    tirarAnexo: (i: number) => setAnexos(a => a.filter((_, k) => k !== i)),
    /** o áudio gravado: sem passar pela prévia */
    mandarDireto: (f: File) => {
      if (!aberta || saindo) return;
      // 19/12/2026: o áudio que passa de 5 MB não vai; fica salvo no computador para a gravação não se perder
      if (f.size > MAX_BYTES) { const url = URL.createObjectURL(f); salvarLink(url, f.name); setTimeout(() => URL.revokeObjectURL(url), 10000); setErro('O áudio passou de 5 MB e não vai pelo WhatsApp: ficou salvo no computador. Grave em partes menores.'); return; }
      void mandar(aberta, '', [f], citada);
    },
    aceita: robos.ARQUIVOS_DA_CONVERSA,
    erro, setErro, podeEnviar: (texto: string) => !saindo && (!!texto.trim() || !!anexos.length),
    enviar: () => { void enviar(); },
  };
}
export type VmDosClientes = ReturnType<typeof useClientesNoWhatsapp>;
