// ViewModel do "Enviar para o Claudio Secretário" (Tarefas › Drive): a janela (os arquivos escolhidos ou
// arrastados, o cliente — começa no cliente aberto no Explorador — e o mês) e o andamento de cada envio. Os
// arquivos sobem um de cada vez, direto do navegador para o Drive (30/12/2026; se não der, pelo banco), em
// Claudio Secretario/<mês>/<cliente>, de onde a próxima rodada do arquivamento tira. Duas opções (Vitor, 10/11/2026): 100%
// automático ou "Ajudar o Claude", com os clientes e os meses dos arquivos (nenhum, um ou vários). Sem a faixa de escolher
// (Vitor, 30/11/2026: "Nao gostei essa aba superior de arquivar e ajudar o claude, faz de outra maneira"): sem cliente nem mês
// é o 100% automático, que já dava o mesmo destino; os meses se marcam vários de uma vez.
// 30/12/2026 (Vitor: "reformula essa tela aqui, para caber tbm uns 200mb, deixa bem ituitivo para uma crianca de 12 anos usar"):
// cada arquivo pode ter até 10 GB (vai do navegador direto ao Drive; até 200 MB há o caminho de reserva, pelo banco) e sobe lido aos pedaços, sem carregar inteiro na memória; a janela diz em palavras simples
// para onde vai, e a aba avisa antes de fechar enquanto algo sobe.
import { entregas as e } from '@nads/core';
import { ocupadoAte, useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useDriveDoEntregas } from '../../dados/repo';
import { textoDoPdf } from '../ferramentas/pdfParaArquivos';

export interface EnvioNaTela { id: number; nome: string; texto: string; /** "45%", enquanto sobe */ pct?: string; em: string; erro?: string }
/** uma linha do histórico "Seus envios": o arquivo e o status (Vitor, 30/12/2026: "Arquivando, Arquivado, Erro") */
export interface LinhaDoHistorico { id: string; nome: string; quando: string; status: e.StatusDoArquivo; rotulo: string; detalhe: string; codigo: string; subpasta: string }

const TEXTO: Record<e.AndamentoDoEnvio['status'], string> = {
  enviando: 'subindo', pendente: 'na fila do robô', gravando: 'o robô está gravando no Drive', pronto: 'pronto', erro: 'erro',
};

/** O nome e o texto do arquivo, para achar nele o cliente e o mês (PDF de foto e formato binário: só o nome). */
async function textoDoArquivo(f: File): Promise<string> {
  // o arquivo grande não é aberto para ler (não cabe na memória): vale o nome
  if (f.size > e.MAX_ENVIO) return f.name;
  try {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (/\.pdf$/i.test(f.name)) return f.name + '\n' + await textoDoPdf(bytes);
    if (/\.(xml|txt|csv|ofx|ofc)$/i.test(f.name)) return f.name + '\n' + new TextDecoder('latin1').decode(bytes);
  } catch { /* não deu para ler: fica o nome e o Claude decide */ }
  return f.name;
}

const rotuloDoMes = (m: string) => m.slice(5, 7) + '/' + m.slice(0, 4);
/** o que impede de mandar (até 10 GB por arquivo, só aqui no Drive) */
const problema = (f: File) => e.problemaDoArquivo({ nome: f.name, tamanho: f.size }, e.MAX_ENVIO_DIRETO);
const LIMITE = e.tamanhoDoLimite(e.MAX_ENVIO_DIRETO);

export function useEnvioAoSecretario(clienteAberto: e.PastaDeCliente | null) {
  const repo = useDriveDoEntregas();
  const { toast } = useRetorno();
  const [aberto, setAberto] = useState(false);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [clientesIds, setClientesIds] = useState<string[]>([]);
  /** a pasta aberta que não está na lista (a empresa que só tem pasta num ano antigo) */
  const [foraDaLista, setForaDaLista] = useState<e.PastaDeCliente | null>(null);
  const [meses, setMeses] = useState<string[]>([]);
  const [envios, setEnvios] = useState<EnvioNaTela[]>([]);
  const [subindo, setSubindo] = useState(false);
  const [vendoMeus, setVendoMeus] = useState(false);
  const meus = repo.meusEnvios();
  // parar de acompanhar ao sair da tela (o que já subiu, o robô grava do mesmo jeito). Só os que já subiram param: parar um
  // que ainda está subindo calava o aviso de "subiu", e os arquivos seguintes da fila nunca eram mandados
  const paradas = useRef(new Set<() => void>());
  const saiu = useRef(false);
  useEffect(() => {
    saiu.current = false;
    const lista = paradas.current;
    return () => { saiu.current = true; for (const p of lista) p(); lista.clear(); };
  }, []);

  const clientes = e.buscarClientes(e.clientesDosAnos(repo.mapa), '');
  const mesDaFila = e.competenciaDe(new Date());
  const escolhidos = clientesIds.flatMap(id => clientes.find(c => c.id === id) || (foraDaLista?.id === id ? foraDaLista : []));
  const daAjuda: e.ClienteDaAjuda[] = escolhidos.map(c => ({ nome: c.nome, cliente: c.nomePasta || c.nome, codigo: c.codigo || '' }));
  const mesesDaAjuda = meses;
  const lista = arquivos.map(f => ({ nome: f.name, tamanho: e.tamanhoLegivel(f.size), problema: problema(f) }));
  const bons = arquivos.filter(f => !problema(f));

  /** põe arquivos na janela, até o máximo por vez (e diz quando sobrou) */
  function juntar(fs: File[]) {
    const cabem = e.MAX_ARQUIVOS_POR_ENVIO - (aberto ? arquivos.length : 0);
    if (fs.length > cabem) toast('São até ' + e.MAX_ARQUIVOS_POR_ENVIO + ' arquivos por vez: ' + (fs.length - cabem) + ' ficaram de fora. Envie o resto depois.');
    setArquivos(a => [...a, ...fs].slice(0, e.MAX_ARQUIVOS_POR_ENVIO));
  }
  function mudar(id: number, a: Partial<EnvioNaTela>) { setEnvios(l => l.map(x => (x.id === id ? { ...x, ...a } : x))); }
  const tirar = (id: number) => setEnvios(l => l.filter(x => x.id !== id));

  /** Manda um arquivo; resolve quando terminou de subir (o robô grava depois, e o aviso vem sozinho). */
  async function mandar(f: File, destino: Promise<e.DestinoDoEnvio>): Promise<void> {
    const id = Date.now() + Math.random();
    setEnvios(l => [...l, { id, nome: f.name, texto: f.name + ': preparando…', em: new Date().toISOString() }]);
    const para = await destino;
    await new Promise<void>(subiu => {
      let parar = () => {};
      const acabar = () => { parar(); paradas.current.delete(parar); };
      parar = repo.enviarArquivo(f, para, a => {
        if (a.status === 'enviando') {
          const pct = a.porcento != null ? a.porcento + '%' : a.partes && a.partes > 1 ? e.porcentoDoEnvio(a.enviadas || 0, a.partes) : '';
          mudar(id, { pct, texto: f.name + ': subindo' + (pct && ' ' + pct) + '…' });
          return;
        }
        subiu();
        // a tela saiu enquanto subia: o arquivo está na fila do robô, ninguém mais acompanha (a fila segue para o próximo)
        if (saiu.current) { acabar(); return; }
        paradas.current.add(parar);
        if (a.status === 'pronto') {
          acabar();
          tirar(id);
        } else if (a.status === 'erro') {
          acabar();
          mudar(id, { texto: f.name + ': ' + (a.erro || 'erro'), erro: a.erro || 'erro' });
        } else mudar(id, { texto: f.name + ': ' + TEXTO[a.status] + '…' });
      });
    });
  }

  // o histórico: o que está subindo agora (com a porcentagem) e o que a pessoa mandou nos últimos 30 dias
  const quandoFoi = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
  const agora = new Date();
  const subindoAgora = new Map(envios.filter(x => !x.erro).map(x => [e.nomeParaEnviar(x.nome), x]));
  const noBanco = new Set<string>();
  const doBanco = meus.lista.map((x): LinhaDoHistorico => {
    const vivo = x.status === 'pronto' || x.status === 'erro' ? undefined : subindoAgora.get(x.nome);
    if (vivo) noBanco.add(x.nome);
    const s = vivo && x.status === 'enviando' ? { status: 'arquivando' as const, detalhe: 'Subindo ' + (vivo.pct || '') } : e.statusDoArquivo(x, agora);
    return { id: x.id, nome: x.nome, quando: quandoFoi(x.criadoEm), ...s, detalhe: s.detalhe.trim(), rotulo: e.ROTULO_DO_STATUS[s.status], codigo: x.arquivamento?.codigo || '', subpasta: x.arquivamento?.subpasta || '' };
  });
  const soNaTela = envios.filter(x => !noBanco.has(e.nomeParaEnviar(x.nome)) && !(x.erro && meus.lista.some(m => m.status === 'erro' && m.nome === e.nomeParaEnviar(x.nome) && m.criadoEm >= x.em))).map((x): LinhaDoHistorico => {
    const status = x.erro ? 'erro' : 'arquivando';
    return { id: 'tela-' + x.id, nome: x.nome, quando: quandoFoi(x.em), status, rotulo: e.ROTULO_DO_STATUS[status], detalhe: x.erro || ('Subindo ' + (x.pct || '')).trim(), codigo: '', subpasta: '' };
  }).reverse();
  const historico = [...soNaTela, ...doBanco];

  // o status mudou com a tela aberta: avisa na hora
  const antes = useRef<Map<string, e.StatusDoArquivo> | null>(null);
  const resumoDosStatus = doBanco.map(x => x.id + ':' + x.status).join(',');
  useEffect(() => {
    if (!meus.carregados) return;
    const velho = antes.current;
    antes.current = new Map(doBanco.map(x => [x.id, x.status]));
    if (!velho) return;
    for (const x of doBanco) {
      if (velho.get(x.id) !== 'arquivando' || x.status === 'arquivando') continue;
      toast(x.status === 'arquivado' ? '"' + x.nome + '" foi arquivado.' : 'Erro em "' + x.nome + '": ' + x.detalhe + '.');
    }
    // só quando algum status muda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumoDosStatus, meus.carregados]);

  // um arquivo de cada vez: o que chega enquanto outro sobe espera a vez
  const filaDeEnvio = useRef<Promise<void>>(Promise.resolve());
  const naFila = useRef(0);
  const [esperando, setEsperando] = useState(0);
  async function mandarTodos(fs: File[], destinoDe: (f: File) => Promise<e.DestinoDoEnvio>) {
    naFila.current++;
    setEsperando(n => n + fs.length);
    setSubindo(true);
    const vez = ocupadoAte('Espere terminar de enviar ao Drive.', filaDeEnvio.current.then(async () => { for (const f of fs) { setEsperando(n => n - 1); await mandar(f, destinoDe(f)); } }));
    filaDeEnvio.current = vez.catch(() => undefined);
    try { await vez; } finally { if (!--naFila.current) setSubindo(false); }
  }

  return {
    // Meus envios: o que a pessoa mandou nos últimos 30 dias e onde cada arquivo foi parar
    vendoMeus,
    verMeus: () => setVendoMeus(true),
    fecharMeus: () => setVendoMeus(false),
    meusCarregados: meus.carregados,
    historico,
    /** quantos arquivos escolhidos ainda não começaram a subir */
    esperando,
    exemplos: repo.exemplos,
    aberto,
    /** abre a janela (com os arquivos arrastados, se vieram) já no cliente aberto no Explorador */
    abrir(fs: File[] = []) {
      setArquivos([]);
      juntar(fs);
      // na virada, a mesma empresa tem uma pasta em cada ano, e a lista só traz a da raiz: vale a de mesmo código (30/12/2026)
      const daLista = clienteAberto && (clientes.find(c => c.id === clienteAberto.id) || clientes.find(c => c.codigo && c.codigo === clienteAberto.codigo));
      setForaDaLista(daLista ? null : clienteAberto);
      setClientesIds(clienteAberto ? [(daLista || clienteAberto).id] : []);
      setMeses([]);
      setAberto(true);
    },
    fechar: () => setAberto(false),
    arquivos: lista,
    adicionar: juntar,
    tirarArquivo: (i: number) => setArquivos(a => a.filter((_, k) => k !== i)),
    maxArquivos: e.MAX_ARQUIVOS_POR_ENVIO,
    /** a busca do cliente (pelo código ou pelo nome), sem os já escolhidos */
    achadasPara: (q: string) => e.buscarClientes(e.clientesDosAnos(repo.mapa), q).filter(c => !clientesIds.includes(c.id)).slice(0, 50)
      .map(c => ({ id: c.id, rotulo: c.nomePasta || c.nome })),
    clientesEscolhidos: escolhidos.map(c => ({ id: c.id, rotulo: c.nomePasta || c.nome })),
    adicionarCliente: (id: string) => { if (id) setClientesIds(l => (l.includes(id) ? l : [...l, id])); },
    tirarCliente: (id: string) => setClientesIds(l => l.filter(x => x !== id)),
    /** os meses marcados ("aaaa-mm") e o texto do botão: nenhum, o mês, ou quantos */
    meses,
    rotuloDosMeses: !meses.length ? 'Meses' : meses.length === 1 ? rotuloDoMes(meses[0]) : meses.length + ' meses',
    dicaDosMeses: meses.map(rotuloDoMes).join(', '),
    alternarMes: (m: string) => setMeses(l => (l.includes(m) ? l.filter(x => x !== m) : [...l, m].sort())),
    limparMeses: () => setMeses([]),
    /** sem cliente nem mês: o Claude descobre sozinho (o antigo "Arquivar 100% automático") */
    automatico: !escolhidos.length && !meses.length,
    onde: e.ondeVaiNaAjuda(daAjuda, mesesDaAjuda, mesDaFila),
    /** para onde vai, em palavras simples (a janela de 30/12/2026) */
    ondeEmPalavras: !escolhidos.length && !meses.length ? ''
      : 'Vai para ' + (escolhidos.length > 1 ? 'o cliente que aparecer em cada arquivo' : escolhidos.length ? escolhidos[0].nomePasta || escolhidos[0].nome : 'o cliente que o Claudio Secretário achar')
        + (meses.length > 1 ? ', no mês que aparecer em cada arquivo' : meses.length ? ', no mês ' + rotuloDoMes(meses[0]) : ''),
    /** "10 GB": até quanto cada arquivo pode ter */
    limite: LIMITE,
    /** "3 arquivos, 215 MB" (só os que vão) */
    resumo: bons.length ? (bons.length === 1 ? '1 arquivo' : bons.length + ' arquivos') + ', ' + e.tamanhoLegivel(bons.reduce((t, f) => t + f.size, 0)) : '',
    /** tem arquivo grande: a janela avisa que demora e pede para não fechar a aba */
    temGrande: bons.some(f => f.size > e.MAX_ENVIO),
    podeEnviar: bons.length > 0 && !subindo,
    quantos: bons.length,
    subindo,
    async enviar() {
      if (!bons.length || subindo) return;
      const c = daAjuda.slice(), ms = mesesDaAjuda.slice();
      // só abre o arquivo quando precisa escolher entre vários
      const destinoDe = async (f: File) => e.destinoDaAjuda(c.length > 1 || ms.length > 1 ? await textoDoArquivo(f) : '', c, ms, mesDaFila);
      const fila = bons.slice();
      setAberto(false);
      setArquivos([]);
      // na pasta de um cliente o histórico não está na tela: abre a janela dele
      if (clienteAberto) setVendoMeus(true);
      await mandarTodos(fila, destinoDe);
    },
    envios,
  };
}

export type VmEnvio = ReturnType<typeof useEnvioAoSecretario>;
