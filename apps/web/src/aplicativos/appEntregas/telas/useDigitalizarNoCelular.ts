// ViewModel do Digitalizar do app (23/12/2026, o dono: "preciso montar um digitalizador rapido no modulo do entregas"; as guias
// para entregar, pela câmera do celular, para a pasta do cliente no Drive). Cada foto é uma folha: o app diminui a foto, lê o
// texto (o OCR do navegador) e acha o cliente, o documento, o mês e o valor (core: entregas.lerFolha); a pessoa confere e
// corrige. "Enviar" junta as folhas de cada cliente e mês num PDF, manda para a pasta do cliente (pelo Claudio Secretario, como
// todo envio do nads: o robô grava e o arquivamento guarda) e, com "Pôr na rota" ligado, cria a parada pendente de cada cliente
// (sem repetir o documento que já está na rota). O que falha fica na tela para tentar de novo.
import { entregas, ferramentas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useDriveDoEntregas, useEntregasDeDocumentos } from '../../tarefas/dados/repo';
import { textoDoErro } from '../../tarefas/telas/entregas/useJanelaDaParada';
import { vibrar } from '../dados/aparelho';
import { prepararFoto, textoDaFoto } from '../dados/folhaFotografada';

interface Folha {
  id: string;
  jpeg: Uint8Array;
  url: string;
  lendo: boolean;
  dados: entregas.FolhaDigitalizada;
  /** o valor como a pessoa digita */
  valorTexto: string;
}

const MAX_FOLHAS = 60;
const mesAnterior = () => { const d = new Date(); return entregas.competenciaAtual(new Date(d.getFullYear(), d.getMonth() - 1, 1)); };
const valorParaTexto = (v: number | null) => (v == null ? '' : v.toFixed(2).replace('.', ','));

export function useDigitalizarNoCelular() {
  const repo = useEntregasDeDocumentos();
  const drive = useDriveDoEntregas();
  const { toast, aviso } = useRetorno();
  const [folhas, setFolhas] = useState<Folha[]>([]);
  const [porNaRota, setPorNaRota] = useState(true);
  const [enviando, setEnviando] = useState('');
  /** a folha cujo cliente está sendo escolhido, e a busca */
  const [escolhendo, setEscolhendo] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const seq = useRef(0);
  const vivo = useRef(true);
  const urls = useRef(new Set<string>());
  // as guias do mês que passou são as que se entregam agora; a folha com o mês escrito fica com o dela
  const mesPadrao = useRef(mesAnterior());

  const clientes = repo.clientes().lista;
  const clientesAgora = useRef(clientes);
  clientesAgora.current = clientes;
  const porId = new Map(clientes.map(c => [c.id, c]));

  useEffect(() => {
    vivo.current = true;
    // a base inteira: a guia pode ser de um cliente que ainda não teve entrega
    void repo.garantirTodosOsClientes().catch(() => undefined);
    const guardadas = urls.current;
    return () => { vivo.current = false; for (const u of guardadas) URL.revokeObjectURL(u); guardadas.clear(); };
  }, [repo]);

  const mudar = (id: string, f: (x: Folha) => Folha) => setFolhas(l => l.map(x => (x.id === id ? f(x) : x)));
  const mudarDados = (id: string, d: Partial<entregas.FolhaDigitalizada>) => mudar(id, x => ({ ...x, dados: { ...x.dados, ...d } }));

  async function ler(id: string, jpeg: Uint8Array) {
    let leitura: entregas.LeituraDaFolha | null = null;
    try {
      const texto = await textoDaFoto(jpeg);
      await repo.garantirTodosOsClientes().catch(() => undefined);
      leitura = entregas.lerFolha(texto, clientesAgora.current);
    } catch { /* o OCR não rodou (aparelho sem memória, sem rede na primeira vez): a pessoa preenche */ }
    if (!vivo.current) return;
    mudar(id, x => {
      if (!leitura) return { ...x, lendo: false };
      // o que a pessoa já preencheu enquanto lia fica
      const lida = entregas.folhaDaLeitura(id, leitura, x.dados.competencia);
      const dados = { ...lida, clienteId: x.dados.clienteId || lida.clienteId, tipo: x.dados.tipo || lida.tipo, valor: x.valorTexto ? x.dados.valor : lida.valor };
      return { ...x, lendo: false, dados, valorTexto: x.valorTexto || valorParaTexto(dados.valor) };
    });
  }

  async function fotografar(arquivos: File[]) {
    const cabem = arquivos.slice(0, Math.max(0, MAX_FOLHAS - folhas.length));
    if (cabem.length < arquivos.length) toast('Até ' + MAX_FOLHAS + ' folhas de cada vez. Envie estas e continue.');
    for (const a of cabem) {
      try {
        const foto = await prepararFoto(a);
        if (!vivo.current) { URL.revokeObjectURL(foto.url); return; }
        urls.current.add(foto.url);
        const id = 'f' + Date.now() + '-' + (seq.current++);
        const dados = entregas.folhaDaLeitura(id, { clienteId: null, tipo: null, competencia: null, vencimento: null, codigo: null, valor: null }, mesPadrao.current);
        setFolhas(l => [...l, { id, jpeg: foto.jpeg, url: foto.url, lendo: true, dados, valorTexto: '' }]);
        vibrar('leve');
        void ler(id, foto.jpeg);
      } catch (e) {
        aviso({ titulo: 'Não consegui usar a foto', texto: textoDoErro(e, 'Tire a foto de novo.'), tom: 'erro' });
      }
    }
  }

  function tirar(id: string) {
    setFolhas(l => {
      const f = l.find(x => x.id === id);
      if (f) { URL.revokeObjectURL(f.url); urls.current.delete(f.url); }
      return l.filter(x => x.id !== id);
    });
  }

  /** Sobe o PDF do grupo; resolve quando terminou de subir (o robô grava depois) e rejeita no erro. */
  function subir(nome: string, bytes: Uint8Array, destino: entregas.DestinoDoEnvio): Promise<void> {
    return new Promise((ok, erro) => {
      let parar = () => {};
      let acabou = false;
      const fim = (f: () => void) => { if (acabou) return; acabou = true; setTimeout(() => parar(), 0); f(); };
      parar = drive.enviar({ nome, bytes }, destino, a => {
        if (a.status === 'enviando') return;
        if (a.status === 'erro') fim(() => erro(new Error(a.erro || 'o envio falhou')));
        else fim(ok);
      });
    });
  }

  async function enviar() {
    if (enviando || !folhas.length || folhas.some(f => f.lendo)) return;
    const grupos = entregas.gruposDasFolhas(folhas.map(f => f.dados));
    const pastas = drive.mapa().clientes;
    const enviadas = new Set<string>();
    const paradas: entregas.EntregaNova[] = [];
    const jaNaRota: string[] = [];
    let falha = '';
    for (const [i, g] of grupos.entries()) {
      const cliente = g.clienteId ? porId.get(g.clienteId) || null : null;
      setEnviando('Enviando ' + (i + 1) + ' de ' + grupos.length + '…');
      try {
        const imagens = g.folhas.flatMap(d => folhas.filter(f => f.id === d.id)).map(f => ({ bytes: f.jpeg }));
        const pdf = await ferramentas.pdf.pdfDeImagens(imagens);
        await subir(entregas.nomeDoPdfDigitalizado(g), pdf, entregas.destinoDoGrupo(g, cliente, pastas));
        for (const d of g.folhas) enviadas.add(d.id);
        const parada = porNaRota ? entregas.entregaDoGrupo(g, cliente) : null;
        if (parada && cliente) {
          const repetidos = entregas.jaNaRota({ clienteId: cliente.id, competencia: g.competencia, itens: parada.itens }, repo.naRota().lista);
          const itens = parada.itens.filter(x => !repetidos.includes(x.tipo));
          if (repetidos.length) jaNaRota.push(cliente.nome);
          if (itens.length) paradas.push({ ...parada, itens });
        }
      } catch (e) {
        falha = textoDoErro(e, 'O envio falhou.');
        break;
      }
    }
    let naRota = 0;
    if (paradas.length) {
      setEnviando('Pondo na rota…');
      try { naRota = (await repo.registrarVarias(paradas)).ids.length; } catch (e) { falha = falha || 'As folhas subiram, mas a rota não gravou: ' + textoDoErro(e, 'tente de novo.'); }
    }
    if (!vivo.current) return;
    setEnviando('');
    // o que subiu sai da tela; o que não subiu fica para tentar de novo
    setFolhas(l => {
      for (const f of l) if (enviadas.has(f.id)) { URL.revokeObjectURL(f.url); urls.current.delete(f.url); }
      return l.filter(f => !enviadas.has(f.id));
    });
    const pdfs = grupos.filter(g => g.folhas.every(d => enviadas.has(d.id))).length;
    if (pdfs) {
      vibrar('leve');
      aviso({
        titulo: pdfs === 1 ? 'Enviado para a pasta do cliente' : pdfs + ' PDFs enviados para as pastas',
        texto: [naRota ? naRota + (naRota === 1 ? ' parada nova na rota.' : ' paradas novas na rota.') : '', jaNaRota.length ? 'Já estava na rota: ' + [...new Set(jaNaRota)].join(', ') + '.' : '',
          'O robô grava no Drive em instantes.'].filter(Boolean).join(' '),
        tom: 'ok',
      });
    }
    if (falha) aviso({ titulo: 'Parou no meio', texto: falha + ' O que não subiu continua na tela.', tom: 'erro' });
  }

  const grupos = entregas.gruposDasFolhas(folhas.map(f => f.dados));
  const lendo = folhas.filter(f => f.lendo).length;
  const semCliente = folhas.filter(f => !f.lendo && !f.dados.clienteId).length;
  const q = entregas.textoNormalizado(busca.trim());
  const digitos = busca.replace(/\D/g, '');

  return {
    exemplos: repo.exemplos,
    vazio: !folhas.length,
    quantas: folhas.length,
    cheio: folhas.length >= MAX_FOLHAS,
    lendo,
    semCliente,
    folhas: folhas.map((f, i) => {
      const c = f.dados.clienteId ? porId.get(f.dados.clienteId) : null;
      const tipo = f.dados.tipo ? entregas.tipoPelaChave(f.dados.tipo) : null;
      return {
        id: f.id, numero: i + 1, url: f.url, lendo: f.lendo,
        cliente: c ? (c.codigoOrigem ? c.codigoOrigem + ' - ' : '') + c.nome : '',
        tipo: f.dados.tipo || '',
        pedeValor: !!tipo && !tipo.semValor,
        valor: f.valorTexto,
        competencia: f.dados.competencia,
      };
    }),
    tipos: entregas.TIPOS_DE_DOCUMENTO,
    fotografar: (l: File[]) => { void fotografar(l); },
    tirar: (id: string) => { vibrar('leve'); tirar(id); },
    mudarTipo: (id: string, tipo: string) => mudarDados(id, { tipo: tipo || null }),
    mudarValor: (id: string, texto: string) => mudar(id, x => ({ ...x, valorTexto: texto, dados: { ...x.dados, valor: entregas.valorDaFolha(texto) } })),
    mudarCompetencia: (id: string, c: string) => { if (entregas.competenciaValida(c)) { mesPadrao.current = c; mudarDados(id, { competencia: c }); } },

    // ---- a escolha do cliente de uma folha ----
    escolhendo,
    busca,
    setBusca,
    abrirClientes: (id: string) => { setBusca(''); setEscolhendo(id); },
    fecharClientes: () => setEscolhendo(null),
    achados: escolhendo
      ? clientes.filter(c => c.ativo && (!q || entregas.textoNormalizado(c.nome).includes(q) || c.codigoOrigem === busca.trim() || (digitos.length >= 3 && (c.documento || '').replace(/\D/g, '').includes(digitos))))
        .sort((a, b) => Number(b.codigoOrigem === busca.trim()) - Number(a.codigoOrigem === busca.trim()) || a.nome.localeCompare(b.nome)).slice(0, 40)
      : [],
    escolherCliente: (clienteId: string | null) => { if (escolhendo) mudarDados(escolhendo, { clienteId }); setEscolhendo(null); },

    // ---- o envio ----
    resumo: grupos.map(g => ({
      chave: g.chave,
      cliente: g.clienteId ? porId.get(g.clienteId)?.nome || 'Cliente' : 'Sem cliente',
      semCliente: !g.clienteId,
      texto: entregas.rotuloDaCompetencia(g.competencia) + ' · ' + entregas.resumoDoGrupo(g),
      folhas: g.folhas.length,
    })),
    porNaRota,
    alternarRota: () => setPorNaRota(v => !v),
    paradas: grupos.filter(g => entregas.entregaDoGrupo(g, g.clienteId ? porId.get(g.clienteId) || null : null)).length,
    enviando,
    podeEnviar: folhas.length > 0 && !lendo && !enviando,
    rotuloDoBotao: enviando || (lendo ? 'Lendo ' + lendo + (lendo === 1 ? ' folha…' : ' folhas…') : 'Enviar ' + folhas.length + (folhas.length === 1 ? ' folha' : ' folhas')),
    enviar: () => { void enviar(); },
  };
}
