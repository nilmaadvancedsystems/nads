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

export interface EnvioNaTela { id: number; nome: string; texto: string; erro?: string }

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

  const clientes = e.buscarClientes(repo.mapa().clientes, '');
  const mesDaFila = e.competenciaDe(new Date());
  const escolhidos = clientesIds.flatMap(id => clientes.filter(c => c.id === id));
  const daAjuda: e.ClienteDaAjuda[] = escolhidos.map(c => ({ nome: c.nome, cliente: c.nomePasta || c.nome, codigo: c.codigo || '' }));
  const mesesDaAjuda = meses;
  const lista = arquivos.map(f => ({ nome: f.name, tamanho: e.tamanhoLegivel(f.size), problema: problema(f) }));
  const bons = arquivos.filter(f => !problema(f));

  function mudar(id: number, a: Partial<EnvioNaTela>) { setEnvios(l => l.map(x => (x.id === id ? { ...x, ...a } : x))); }
  const tirar = (id: number) => setEnvios(l => l.filter(x => x.id !== id));

  /** Manda um arquivo; resolve quando terminou de subir (o robô grava depois, e o aviso vem sozinho). */
  async function mandar(f: File, destino: Promise<e.DestinoDoEnvio>): Promise<void> {
    const id = Date.now() + Math.random();
    setEnvios(l => [...l, { id, nome: f.name, texto: f.name + ': preparando…' }]);
    const para = await destino;
    await new Promise<void>(subiu => {
      let parar = () => {};
      const acabar = () => { parar(); paradas.current.delete(parar); };
      parar = repo.enviarArquivo(f, para, a => {
        if (a.status === 'enviando') {
          mudar(id, { texto: f.name + ': subindo' + (a.porcento != null ? ' ' + a.porcento + '%' : a.partes && a.partes > 1 ? ' (' + (a.enviadas || 0) + ' de ' + a.partes + ' partes)' : '') + '…' });
          return;
        }
        subiu();
        // a tela saiu enquanto subia: o arquivo está na fila do robô, ninguém mais acompanha (a fila segue para o próximo)
        if (saiu.current) { acabar(); return; }
        paradas.current.add(parar);
        if (a.status === 'pronto') {
          acabar();
          tirar(id);
          toast('"' + (a.nomeFinal || f.name) + '" está em Claudio Secretario › ' + (a.pasta || '').split('/').join(' › ') + '.');
        } else if (a.status === 'erro') {
          acabar();
          mudar(id, { texto: f.name + ': ' + (a.erro || 'erro'), erro: a.erro || 'erro' });
        } else mudar(id, { texto: f.name + ': ' + TEXTO[a.status] + '…' });
      });
    });
  }

  // um arquivo de cada vez: o que chega enquanto outro sobe espera a vez
  const filaDeEnvio = useRef<Promise<void>>(Promise.resolve());
  const naFila = useRef(0);
  async function mandarTodos(fs: File[], destinoDe: (f: File) => Promise<e.DestinoDoEnvio>) {
    naFila.current++;
    setSubindo(true);
    const vez = ocupadoAte('Espere terminar de enviar ao Drive.', filaDeEnvio.current.then(async () => { for (const f of fs) await mandar(f, destinoDe(f)); }));
    filaDeEnvio.current = vez.catch(() => undefined);
    try { await vez; } finally { if (!--naFila.current) setSubindo(false); }
  }

  return {
    // Meus envios: o que a pessoa mandou nos últimos 30 dias e onde cada arquivo foi parar
    vendoMeus,
    verMeus: () => setVendoMeus(true),
    fecharMeus: () => setVendoMeus(false),
    meusCarregados: meus.carregados,
    meus: meus.lista.map(x => ({ ...x, situacao: e.situacaoDoEnvioFeito(x), quando: x.criadoEm ? new Date(x.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '' })),
    exemplos: repo.exemplos,
    aberto,
    /** abre a janela (com os arquivos arrastados, se vieram) já no cliente aberto no Explorador */
    abrir(fs: File[] = []) {
      setArquivos(fs.slice(0, e.MAX_ARQUIVOS_POR_ENVIO));
      setClientesIds(clienteAberto ? [clienteAberto.id] : []);
      setMeses([]);
      setAberto(true);
    },
    fechar: () => setAberto(false),
    arquivos: lista,
    adicionar: (fs: File[]) => setArquivos(a => [...a, ...fs].slice(0, e.MAX_ARQUIVOS_POR_ENVIO)),
    tirarArquivo: (i: number) => setArquivos(a => a.filter((_, k) => k !== i)),
    maxArquivos: e.MAX_ARQUIVOS_POR_ENVIO,
    /** a busca do cliente (pelo código ou pelo nome), sem os já escolhidos */
    achadasPara: (q: string) => e.buscarClientes(repo.mapa().clientes, q).filter(c => !clientesIds.includes(c.id)).slice(0, 50)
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
      await mandarTodos(fila, destinoDe);
    },
    /** o "Solte o arquivo aqui" (30/12/2026): vai direto, sem janela; o Claudio Secretário descobre o cliente e o mês */
    async enviarDireto(fs: File[]) {
      const semProblema = fs.filter(f => !problema(f));
      const vao = semProblema.slice(0, e.MAX_ARQUIVOS_POR_ENVIO);
      const ruim = fs.find(f => !semProblema.includes(f));
      if (ruim) toast('"' + ruim.name + '" não foi: ' + problema(ruim) + (fs.length - semProblema.length > 1 ? ' (e mais ' + (fs.length - semProblema.length - 1) + ')' : ''));
      if (semProblema.length > vao.length) toast('São até ' + e.MAX_ARQUIVOS_POR_ENVIO + ' arquivos por vez: ' + (semProblema.length - vao.length) + ' ficaram de fora. Solte o resto depois.');
      if (vao.length) await mandarTodos(vao, async () => e.destinoDaAjuda('', [], [], mesDaFila));
    },
    envios,
    /** fecha o aviso do arquivo que falhou */
    fecharAviso: tirar,
  };
}

export type VmEnvio = ReturnType<typeof useEnvioAoSecretario>;
