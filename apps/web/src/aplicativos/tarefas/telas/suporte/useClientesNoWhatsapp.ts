// ViewModel da aba WhatsApp do balão do canto e do módulo WhatsApp (08/12/2026: "o responsavel pela empresa vai responder ...
// direto pelo robo", "esse chatzinho", "deixa mais whatsapp" e "procura todas as funcoes que tem no whatsapp"): as conversas
// que esperam esta pessoa (sempre ao vivo, para o aviso), as recentes (só com a aba aberta) e a conversa aberta: o texto, os
// arquivos, o áudio, citar, reagir, editar, apagar, encaminhar, o contato e a busca. Tudo sai pelo chip do robô; quem responde é
// do core (robos/whatsappParaAPessoa.ts). Fixar e arquivar são de cada um, neste navegador.
import { robos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useGuardado } from '../../../../comum/guardado';
import { useNovidade } from '../../../../comum/novidades';
import { conversasDoWhatsapp } from '../../../robos/dados/repo';
import { useOperador } from '../../casca/operador';
import { useRepo } from '../../dados/repo';
import { copiarTexto } from '../dp/copiarTexto';
import { salvarLink } from './gravador';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ARQUIVOS = 10;
const POR_VEZ = 100;
const LINK_VALE_MS = 25 * 60 * 1000;
export const REACOES = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
export type FiltroDasConversas = 'todas' | 'nao-lidas' | 'grupos' | 'arquivadas';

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
const inicial = (nome: string) => (/[\p{L}\p{N}]/u.exec(nome)?.[0] || '?').toUpperCase();
const com = (lista: readonly string[], id: string) => (lista.includes(id) ? lista.filter(x => x !== id) : [...lista, id]);

/** uma mensagem que ainda está saindo */
interface Saindo { conversa: string; texto: string }
/** O arquivo de uma mensagem: buscando, o link (a foto, o áudio e o vídeo abrem na conversa) ou o erro. */
interface ArquivoBuscado { buscando?: boolean; url?: string; erro?: string; em: number }
/** O contato em edição; fixo = o número é o da conversa */
export interface ContatoEmEdicao extends robos.ContatoDoWhatsapp { fixo: boolean; busca: string; gravando: boolean; erro: string }

/** ligada = a aba WhatsApp está à vista (as recentes só são lidas com ela) */
export function useClientesNoWhatsapp(ligada: boolean) {
  const repo = conversasDoWhatsapp();
  const empresas = useRepo().listarEmpresas();
  const operador = useOperador().operador;
  const { modal, toast } = useRetorno();
  // só no modo desenvolvedor: fora dele, nada é lido
  const disponivel = useNovidade('whatsapp');
  const nome = disponivel ? operador?.nome || '' : '';
  const deTodos = robos.respondeTodos(nome);
  const admin = !!operador?.admin || deTodos;
  const [esperando, setEsperando] = useState<robos.ConversaNaTela[]>([]);
  const [recentes, setRecentes] = useState<robos.ConversaNaTela[] | null>(null);
  const [quantas, setQuantas] = useState(POR_VEZ);
  const [vistos, setVistos] = useState<readonly string[]>([]);
  const [idAberta, setIdAberta] = useState('');
  // a conversa que ainda não existe (o "Nova conversa" do módulo): some quando a de verdade chega do banco
  const [nova, setNova] = useState<robos.ConversaNaTela | null>(null);
  const [texto, setTexto] = useState('');
  const [anexos, setAnexos] = useState<readonly File[]>([]);
  const [citada, setCitada] = useState('');
  const [editando, setEditando] = useState('');
  const [encaminhando, setEncaminhando] = useState('');
  const [buscaNaConversa, setBuscaNaConversa] = useState<string | null>(null);
  const [contato, setContato] = useState<ContatoEmEdicao | null>(null);
  const [filtro, setFiltro] = useState<FiltroDasConversas>('todas');
  const [fixadas, setFixadas] = useGuardado<string[]>('zap-fixadas', []);
  const [arquivadas, setArquivadas] = useGuardado<string[]>('zap-arquivadas', []);
  const [saindo, setSaindo] = useState<Saindo | null>(null);
  const [comAIa, setComAIa] = useState('');
  const [arquivos, setArquivos] = useState<Readonly<Record<string, ArquivoBuscado>>>({});
  const [erro, setErro] = useState('');
  useEffect(() => (nome ? repo.ouvirMinhas(deTodos, setEsperando) : undefined), [repo, nome, deTodos]);
  useEffect(() => (ligada && nome ? repo.ouvirRecentes(admin, quantas, setRecentes, e => { setRecentes([]); setErro(e); }) : undefined), [repo, ligada, nome, admin, quantas]);

  const meEsperam = new Set(esperando.map(c => c.id));
  const todas = [...esperando, ...(recentes || []).filter(c => !meEsperam.has(c.id))];
  const aberta = todas.find(c => c.id === idAberta) || (nova?.id === idAberta ? nova : null);
  const marca = (c: robos.ConversaNaTela) => c.id + '|' + (ultimaDoCliente(c)?.em || '');
  const novo = esperando.find(c => !vistos.includes(marca(c)));
  const ver = (lista: robos.ConversaNaTela[]) => setVistos(v => [...v, ...lista.map(marca)].slice(-200));
  const limpar = () => { setTexto(''); setAnexos([]); setCitada(''); setEditando(''); setEncaminhando(''); setBuscaNaConversa(null); setErro(''); };
  const naoConsegui = (oque: string) => (e: unknown) => setErro('Não consegui ' + oque + ': ' + mensagemDe(e));
  // a conversa aberta com mensagem nova: marca como lida (os tiques azuis do cliente), como no WhatsApp
  const paraLer = ligada && aberta?.naoLidas ? aberta.id : '';
  const quantasNovas = aberta?.naoLidas || 0;
  useEffect(() => { if (paraLer) repo.agir(paraLer, { acao: 'lidas' }, nome).catch(() => { /* a conta das não lidas fica */ }); }, [repo, paraLer, quantasNovas, nome]);

  function anexar(novos: readonly File[]) {
    if (!novos.length) return;
    const ruim = novos.find(f => !robos.tipoDoArquivoDaConversa(f.name)), grande = novos.find(f => f.size > MAX_BYTES);
    if (ruim) { setErro(ruim.name + ': esse tipo não vai. Mande PDF, foto, áudio, Word ou Excel.'); return; }
    if (grande) { setErro(grande.name + ' passa de 5 MB.'); return; }
    if (anexos.length + novos.length > MAX_ARQUIVOS) { setErro('No máximo ' + MAX_ARQUIVOS + ' arquivos de cada vez.'); return; }
    setErro('');
    setAnexos(a => [...a, ...novos]);
  }
  async function mandar(c: robos.ConversaNaTela, t: string, lista: readonly File[], citar: string) {
    setSaindo({ conversa: c.id, texto: [...lista.map(f => '📎 ' + f.name), t.trim()].filter(Boolean).join('\n') });
    limpar();
    let feitos = 0;
    try {
      for (const f of lista.length ? lista : [null]) {
        // o texto vai de legenda do primeiro arquivo
        const r = await repo.responder(c, feitos ? '' : t, nome, f ? { nome: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } : undefined, citar && !feitos ? { citar } : undefined);
        if (r === 'na-fila') setErro('Está na fila: o robô ainda não mandou.');
        feitos++;
      }
    } catch (e) {
      // o que não foi volta para o campo, para tentar de novo (se a pessoa não começou outra)
      if (!feitos) { setTexto(x => x || t); setCitada(x => x || citar); }
      setAnexos(a => (a.length ? a : lista.slice(feitos)));
      setErro('Não foi: ' + mensagemDe(e));
    } finally { setSaindo(null); }
  }
  async function enviar() {
    if (!aberta || saindo || (!texto.trim() && !anexos.length)) return;
    if (!editando) { await mandar(aberta, texto, anexos, citada); return; }
    const alvo = editando, t = texto;
    limpar();
    await repo.agir(aberta.id, { acao: 'editar', mensagem: alvo, texto: t }, nome).catch(naoConsegui('editar'));
  }
  async function encaminharPara(id: string) {
    const para = todas.find(c => c.id === id), mensagem = encaminhando;
    if (!aberta || !para || !mensagem || saindo) return;
    setEncaminhando('');
    setSaindo({ conversa: para.id, texto: 'Encaminhando…' });
    try { await repo.responder(para, 'Encaminhada', nome, undefined, { encaminhar: { conversa: aberta.id, mensagem } }); toast('Encaminhada para ' + para.empresa + '.'); }
    catch (e) { naoConsegui('encaminhar')(e); } finally { setSaindo(null); }
  }
  /** busca o arquivo no WhatsApp (uma vez a cada 25 min) e, no Baixar, salva no computador */
  async function buscarArquivo(midia: { id: string; nome: string }, baixar: boolean) {
    const ja = arquivos[midia.id];
    if (!aberta || ja?.buscando) return;
    if (ja?.url && Date.now() - ja.em < LINK_VALE_MS) { if (baixar) salvarLink(ja.url, midia.nome); return; }
    const por = (a: Omit<ArquivoBuscado, 'em'>) => setArquivos(x => ({ ...x, [midia.id]: { ...a, em: Date.now() } }));
    por({ buscando: true });
    try { const url = await repo.baixarArquivo(aberta.id, midia.id, nome); por({ url }); if (baixar) salvarLink(url, midia.nome); }
    catch (e) { por({ erro: 'Não baixou: ' + mensagemDe(e) }); }
  }
  const confirmar = (titulo: string, oque: string, botao: string) => modal({
    icone: 'lixeira', titulo, texto: oque, botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: botao, valor: true, variante: 'btn-danger' }],
  });
  async function excluir() {
    if (!aberta || !await confirmar('Excluir esta conversa?', 'A conversa com ' + aberta.empresa + ' some do nads para todo mundo, e não dá para desfazer. No celular ela continua.', 'Excluir')) return;
    try { await repo.excluirConversa(aberta.id); limpar(); setIdAberta(''); toast('Conversa excluída.'); } catch (e) { naoConsegui('excluir')(e); }
  }
  async function apagar(mensagem: string) {
    if (!aberta || !await confirmar('Apagar para todos?', 'A mensagem some também do celular de quem recebeu.', 'Apagar')) return;
    await repo.agir(aberta.id, { acao: 'apagar', mensagem }, nome).catch(naoConsegui('apagar'));
  }
  async function passarParaAIa() {
    if (!aberta || comAIa) return;
    setComAIa(aberta.id);
    setErro('');
    try { if (await repo.passarParaAIa(aberta.id, nome) === 'na-fila') setErro('A IA ainda está escrevendo: a resposta aparece aqui quando sair.'); }
    catch (e) { setErro('A IA não respondeu: ' + mensagemDe(e)); } finally { setComAIa(''); }
  }
  function conversarCom(d: { numero: string; empresa: string; codigo: string; nome?: string }) {
    const c = robos.conversaNova(d);
    if (c.id !== idAberta) limpar();
    setNova(c);
    setIdAberta(c.id);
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

  const naLista = (c: robos.ConversaNaTela) => ({
    id: c.id, empresa: c.empresa, inicial: inicial(c.empresa), foto: c.foto, espera: meEsperam.has(c.id), naoLidas: c.naoLidas, fixada: fixadas.includes(c.id), grupo: c.grupo,
    /** o que a busca da lista olha */
    procura: [c.empresa, c.nome, c.razao, ...c.outras.map(e => e.codigo + ' ' + e.nome), c.codigo, c.numeroFormatado].join(' ').toLowerCase(),
    texto: (meEsperam.has(c.id) && ultimaDoCliente(c)?.texto) || c.ultimaTexto, quando: dia(c.ultimaEm) === 'Hoje' ? hora(c.ultimaEm) : dia(c.ultimaEm),
  });
  const noFiltro = (c: robos.ConversaNaTela) => (filtro === 'arquivadas' ? arquivadas.includes(c.id) : (!arquivadas.includes(c.id) || meEsperam.has(c.id))
    && (filtro === 'todas' || (filtro === 'grupos' ? c.grupo : c.naoLidas > 0 || meEsperam.has(c.id))));
  const qc = (buscaNaConversa || '').trim().toLowerCase();
  const daCitada = aberta?.mensagens.find(m => m.wid === (citada || editando));
  const qe = contato?.busca.trim().toLowerCase() || '';
  return {
    disponivel,
    quantos: disponivel ? esperando.length : 0,
    carregando: recentes === null && !esperando.length,
    filtro, setFiltro,
    lista: todas.filter(noFiltro).map(naLista).sort((a, b) => Number(b.fixada) - Number(a.fixada)),
    /** pode haver conversa mais antiga no banco */
    temMais: !!recentes && quantas < 1000 && recentes.length >= (admin ? quantas : 1), verMais: () => setQuantas(q => q + POR_VEZ),
    /** a mensagem nova, no aviso em cima do botão (null = nenhuma, ou já vista) */
    aviso: novo && disponivel ? { id: novo.id, empresa: novo.empresa, texto: ultimaDoCliente(novo)?.texto || novo.ultimaTexto } : null,
    fecharAviso: () => ver(esperando),
    abrir: (id: string) => { ver(esperando.filter(c => c.id === id)); if (id !== idAberta) limpar(); setIdAberta(id); },
    voltar: () => { if (aberta) ver([aberta]); limpar(); setIdAberta(''); },
    aberta: aberta && {
      ...naLista(aberta), nova: !aberta.mensagens.length, registrada: !!aberta.codigo, arquivada: arquivadas.includes(aberta.id),
      detalhe: [aberta.numeroFormatado, aberta.outras.length ? [aberta.razao, ...aberta.outras.map(e => e.nome)].join(', ') : aberta.nome !== aberta.empresa && aberta.nome].filter(Boolean).join(' · '),
      mensagens: aberta.mensagens.filter(m => !qc || m.texto.toLowerCase().includes(qc)).map((m, i, l) => ({
        id: m.em + '-' + i, wid: m.wid || '', minha: m.de !== 'cliente', quem: m.de === 'cliente' ? (aberta.grupo ? m.por || '' : '') : m.de === 'equipe' ? m.por || 'Equipe' : 'Robô',
        texto: m.texto, hora: hora(m.em), tique: m.tique || '', apagada: !!m.apagada, editada: !!m.editada, cita: m.cita || null, reacoes: Object.values(m.reacoes || {}).join(' '),
        podeEditar: m.de === 'equipe' && !m.midia && !m.apagada && Date.now() - Date.parse(m.em) < robos.EDITAR_ATE_MS,
        arquivo: m.midia ? { id: m.midia.id, nome: m.midia.nome, tipo: m.midia.tipo, ...(arquivos[m.midia.id] || {}) } : null,
        dia: !i || dia(l[i - 1].em) !== dia(m.em) ? dia(m.em) : '',
      })),
      saindo: saindo?.conversa === aberta.id ? saindo.texto : '',
    },
    /** começa (ou abre, se já existe) a conversa com o cliente */
    conversarCom,
    fixar: () => { if (aberta) setFixadas(x => com(x, aberta.id)); },
    arquivar: () => { if (aberta) { setArquivadas(x => com(x, aberta.id)); limpar(); setIdAberta(''); } },
    buscaNaConversa, setBuscaNaConversa,
    // as ações de uma mensagem
    citar: (wid: string) => { setEditando(''); setCitada(wid); },
    editar: (wid: string, t: string) => { setCitada(''); setAnexos([]); setEditando(wid); setTexto(t); },
    /** a faixa em cima do campo: a mensagem citada ou a que está sendo editada */
    sobre: daCitada ? { titulo: editando ? 'Editando a mensagem' : 'Respondendo a ' + (daCitada.de === 'cliente' ? daCitada.por || aberta?.empresa : daCitada.por || 'Robô'), texto: daCitada.texto } : null,
    largar: () => { if (editando) setTexto(''); setCitada(''); setEditando(''); },
    reagir: (wid: string, emoji: string) => { if (aberta) void repo.agir(aberta.id, { acao: 'reagir', mensagem: wid, emoji }, nome).catch(naoConsegui('reagir')); },
    apagar: (wid: string) => { void apagar(wid); },
    copiar: (t: string) => { void copiarTexto(t).then(ok => toast(ok ? 'Copiado.' : 'Não consegui copiar.')); },
    encaminhar: setEncaminhando, encaminhando: !!encaminhando, encaminharPara: (id: string) => { void encaminharPara(id); },
    baixar: (a: { id: string; nome: string }) => { void buscarArquivo(a, true); },
    /** abre a foto, o áudio ou o vídeo na própria conversa */
    ver: (a: { id: string; nome: string }) => { void buscarArquivo(a, false); },
    /** a IA do escritório responde as últimas mensagens do cliente, e a conversa volta para o robô */
    passarParaAIa: () => { void passarParaAIa(); }, iaEscrevendo: !!aberta && comAIa === aberta.id, iaOcupada: !!comAIa,
    /** só o admin apaga a conversa */
    podeExcluir: !!operador?.admin, excluir: () => { void excluir(); },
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
    // o campo de escrever
    texto, setTexto, anexos: anexos.map(f => f.name), anexar, tirarAnexo: (i: number) => setAnexos(a => a.filter((_, k) => k !== i)),
    mandarAudio: (f: File) => { if (aberta && !saindo) void mandar(aberta, '', [f], citada); },
    aceita: robos.ARQUIVOS_DA_CONVERSA,
    erro, setErro, podeEnviar: !saindo && (!!texto.trim() || !!anexos.length),
    enviar: () => { void enviar(); },
  };
}
export type VmDosClientes = ReturnType<typeof useClientesNoWhatsapp>;
