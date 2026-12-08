// ViewModel da aba WhatsApp do balão do canto e do módulo WhatsApp (08/12/2026: "o responsavel pela empresa vai responder ... direto pelo robo",
// "esse chatzinho" e "deixa mais whatsapp"): as conversas que esperam esta pessoa (sempre ao vivo, para o aviso), as recentes
// (só com a aba aberta) e a conversa aberta, com o texto e o arquivo. A resposta sai pelo chip do robô; quem responde é do
// core (robos/whatsappParaAPessoa.ts).
import { robos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { conversasDoWhatsapp } from '../../../robos/dados/repo';
import { useOperador } from '../../casca/operador';

const MAX_BYTES = 5 * 1024 * 1024;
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

/** uma mensagem que ainda está saindo */
interface Saindo { conversa: string; texto: string; arquivo: string }

/** ligada = a aba WhatsApp está à vista (as recentes só são lidas com ela) */
export function useClientesNoWhatsapp(ligada: boolean) {
  const repo = conversasDoWhatsapp();
  const operador = useOperador().operador;
  const { modal, toast } = useRetorno();
  const nome = operador?.nome || '';
  const deTodos = robos.respondeTodos(nome);
  const admin = !!operador?.admin || deTodos;
  const [esperando, setEsperando] = useState<robos.ConversaNaTela[]>([]);
  const [recentes, setRecentes] = useState<robos.ConversaNaTela[] | null>(null);
  const [vistos, setVistos] = useState<readonly string[]>([]);
  const [idAberta, setIdAberta] = useState('');
  // a conversa que ainda não existe (o "Nova conversa" do módulo): some quando a de verdade chega do banco
  const [nova, setNova] = useState<robos.ConversaNaTela | null>(null);
  const [texto, setTexto] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [saindo, setSaindo] = useState<Saindo | null>(null);
  const [comAIa, setComAIa] = useState('');
  const [erro, setErro] = useState('');
  useEffect(() => (nome ? repo.ouvirMinhas(deTodos, setEsperando) : undefined), [repo, nome, deTodos]);
  useEffect(() => (ligada && nome ? repo.ouvirRecentes(admin, setRecentes, e => { setRecentes([]); setErro(e); }) : undefined), [repo, ligada, nome, admin]);

  const meEsperam = new Set(esperando.map(c => c.id));
  const todas = [...esperando, ...(recentes || []).filter(c => !meEsperam.has(c.id))];
  const aberta = todas.find(c => c.id === idAberta) || (nova?.id === idAberta ? nova : null);
  const marca = (c: robos.ConversaNaTela) => c.id + '|' + (ultimaDoCliente(c)?.em || '');
  const novo = esperando.find(c => !vistos.includes(marca(c)));
  const ver = (lista: robos.ConversaNaTela[]) => setVistos(v => [...v, ...lista.map(marca)].slice(-200));
  const limpar = () => { setTexto(''); setArquivo(null); setErro(''); };

  function anexar(f: File | undefined) {
    if (!f) return;
    if (!robos.tipoDoArquivoDaConversa(f.name)) { setErro('Esse tipo de arquivo não vai. Mande PDF, foto, Word ou Excel.'); return; }
    if (f.size > MAX_BYTES) { setErro('O arquivo passa de 5 MB.'); return; }
    setErro('');
    setArquivo(f);
  }
  async function enviar() {
    if (!aberta || saindo || (!texto.trim() && !arquivo)) return;
    const meu = { texto, arquivo };
    setSaindo({ conversa: aberta.id, texto: texto.trim(), arquivo: arquivo?.name || '' });
    limpar();
    try {
      const r = await repo.responder(aberta, meu.texto, nome, meu.arquivo ? { nome: meu.arquivo.name, bytes: new Uint8Array(await meu.arquivo.arrayBuffer()) } : undefined);
      if (r === 'na-fila') setErro('Está na fila: o robô ainda não mandou.');
    } catch (e) {
      // volta para o campo, para tentar de novo (se a pessoa não começou outra)
      setTexto(t => t || meu.texto);
      setArquivo(a => a || meu.arquivo);
      setErro('Não foi: ' + mensagemDe(e));
    } finally { setSaindo(null); }
  }

  async function excluir() {
    if (!aberta) return;
    const ok = await modal({
      icone: 'lixeira', titulo: 'Excluir esta conversa?',
      texto: 'A conversa com ' + aberta.empresa + ' some do nads para todo mundo, e não dá para desfazer. No celular ela continua.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }],
    });
    if (!ok) return;
    try { await repo.excluirConversa(aberta.id); limpar(); setIdAberta(''); toast('Conversa excluída.'); }
    catch (e) { setErro('Não consegui excluir: ' + mensagemDe(e)); }
  }
  async function passarParaAIa() {
    if (!aberta || comAIa) return;
    setComAIa(aberta.id);
    setErro('');
    try { if (await repo.passarParaAIa(aberta.id, nome) === 'na-fila') setErro('A IA ainda está escrevendo: a resposta aparece aqui quando sair.'); }
    catch (e) { setErro('A IA não respondeu: ' + mensagemDe(e)); } finally { setComAIa(''); }
  }

  return {
    quantos: esperando.length,
    carregando: recentes === null && !esperando.length,
    lista: todas.map(c => ({
      id: c.id, empresa: c.empresa, inicial: inicial(c.empresa), espera: meEsperam.has(c.id),
      texto: (meEsperam.has(c.id) && ultimaDoCliente(c)?.texto) || c.ultimaTexto, quando: dia(c.ultimaEm) === 'Hoje' ? hora(c.ultimaEm) : dia(c.ultimaEm),
    })),
    /** a mensagem nova, no aviso em cima do botão (null = nenhuma, ou já vista) */
    aviso: novo ? { id: novo.id, empresa: novo.empresa, texto: ultimaDoCliente(novo)?.texto || novo.ultimaTexto } : null,
    fecharAviso: () => ver(esperando),
    abrir: (id: string) => { ver(esperando.filter(c => c.id === id)); if (id !== idAberta) limpar(); setIdAberta(id); },
    voltar: () => { if (aberta) ver([aberta]); limpar(); setIdAberta(''); },
    aberta: aberta && {
      id: aberta.id, empresa: aberta.empresa, inicial: inicial(aberta.empresa), nova: !aberta.mensagens.length, numero: aberta.numeroFormatado, espera: meEsperam.has(aberta.id),
      mensagens: aberta.mensagens.map((m, i, l) => ({
        id: m.em + '-' + i, minha: m.de !== 'cliente', quem: m.de === 'cliente' ? '' : m.de === 'equipe' ? m.por || 'Equipe' : 'Robô', texto: m.texto, hora: hora(m.em),
        dia: !i || dia(l[i - 1].em) !== dia(m.em) ? dia(m.em) : '',
      })),
      saindo: saindo?.conversa === aberta.id ? (saindo.arquivo ? '📎 ' + saindo.arquivo + (saindo.texto ? '\n' : '') : '') + saindo.texto : '',
    },
    /** começa (ou abre, se já existe) a conversa com o cliente */
    conversarCom: (d: { numero: string; empresa: string; codigo: string }) => { const c = robos.conversaNova(d); if (c.id !== idAberta) limpar(); setNova(c); setIdAberta(c.id); },
    /** a IA do escritório responde as últimas mensagens do cliente, e a conversa volta para o robô */
    passarParaAIa: () => { void passarParaAIa(); }, iaEscrevendo: !!aberta && comAIa === aberta.id, iaOcupada: !!comAIa,
    /** só o admin apaga */
    podeExcluir: !!operador?.admin, excluir: () => { void excluir(); },
    /** tira a espera sem responder */
    dispensar: () => { if (aberta) repo.dispensar(aberta.id).catch(e => setErro('Não consegui tirar: ' + mensagemDe(e))); },
    texto, setTexto, arquivo: arquivo?.name || '', anexar, tirarArquivo: () => setArquivo(null),
    aceita: robos.ARQUIVOS_DA_CONVERSA,
    erro, podeEnviar: !saindo && (!!texto.trim() || !!arquivo),
    enviar: () => { void enviar(); },
  };
}
export type VmDosClientes = ReturnType<typeof useClientesNoWhatsapp>;
