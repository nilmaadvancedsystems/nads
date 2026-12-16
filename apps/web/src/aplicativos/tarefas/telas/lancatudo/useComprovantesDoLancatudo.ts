// ViewModel dos comprovantes do Lançatudo (18/11/2026: "quero a opção de adicionar comprovantes, não só extratos"; "com os
// comprovantes tem como saber o cliente e afins, de maneira mais fácil; ele também precisa puxar os comprovantes do drive").
// Do computador (PDF ou imagem) ou da pasta COMPROVANTES do mês no Drive (a mesma do Extrator: EXTRATOS/<ano>/<mês>/
// COMPROVANTES/<BANCO>): cada arquivo é lido aqui (o texto do PDF; o escaneado e a imagem, pelo OCR) e só a data, o valor, o
// favorecido e o CPF/CNPJ vão para o banco. O do Drive abre de novo pelo link do robô; o do computador, só nesta aba.
import { creditor as cr, extrator as x, lancatudo as lt } from '@nads/core';
import workerDoPdf from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ocrQueAvisa } from '../../../../comum/ocr';
import { driveDoExtrator } from '../../etapas/extrator/dados/fonte';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';

x.definirWorkerDoPdf(workerDoPdf);

type Vm = ReturnType<typeof useRegistroDoLancatudo>;

const ACEITAR = ['.pdf', '.png', '.jpg', '.jpeg'];
const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));
const letras = (ps: x.ItemDeTexto[][]) => ps.reduce((s, p) => s + p.reduce((t, i) => t + i.texto.length, 0), 0);
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** O texto do comprovante: o do PDF; o PDF escaneado e a imagem, pelo OCR. */
async function textoDoArquivo(nome: string, bytes: Uint8Array): Promise<string> {
  if (/\.(png|jpe?g)$/i.test(nome)) return lt.textoEmLinhas(await ocrQueAvisa(bytes, 'imagem'));
  const paginas = await x.itensDoPdf(bytes);
  if (letras(paginas) >= 30) return lt.textoEmLinhas(paginas);
  return lt.textoEmLinhas(await ocrQueAvisa(bytes, 'pdf'));
}

export interface ResumoDaLeitura { lidos: number; jaEstavam: number; erros: { nome: string; erro: string }[] }

/** os comprovantes achados no Drive para a pessoa escolher */
export interface ArquivosNoDrive { competencia: string; procurando: boolean; erro: string; arquivos: { id: string; nome: string; doBanco: boolean; ja: boolean }[] }

export function useComprovantesDoLancatudo(vm: Vm) {
  const drive = driveDoExtrator();
  useSyncExternalStore(drive.assinar, drive.versao, drive.versao);
  const [lendo, setLendo] = useState('');
  const [resumo, setResumo] = useState<ResumoDaLeitura | null>(null);
  // os arquivos do computador desta aba (para ver de novo); o do Drive abre pelo link do robô
  const locais = useRef(new Map<string, string>());
  useEffect(() => () => { for (const u of locais.current.values()) URL.revokeObjectURL(u); }, []);

  /**
   * O arquivo lido: um comprovante, ou um por página quando o PDF junta vários (16/12/2026: "esse comprovante tem várias páginas
   * com vários comprovantes de pagamento"). Com duas ou mais páginas que têm valor, cada página vira um comprovante.
   */
  async function ler(nome: string, bytes: Uint8Array, driveId?: string): Promise<lt.ComprovanteDoLancatudo[]> {
    const base = { ...(driveId ? { driveId } : {}), em: new Date().toISOString(), por: vm.quem };
    if (/\.pdf$/i.test(nome)) {
      const paginas = await x.itensDoPdf(bytes);
      if (paginas.length > 1 && letras(paginas) >= 30) {
        const porPagina = paginas.map((p, i) => ({ i, lido: lt.lerComprovante(lt.textoEmLinhas([p])) })).filter(p => p.lido);
        if (porPagina.length > 1) return porPagina.map(p => ({ id: novoId(), nome, pagina: p.i + 1, ...p.lido!, ...base }));
      }
    }
    const lido = lt.lerComprovante(await textoDoArquivo(nome, bytes));
    if (!lido) throw new Error('Não achei o valor neste arquivo (é um comprovante?).');
    return [{ id: novoId(), nome, ...lido, ...base }];
  }

  async function doComputador(arquivos: readonly File[]) {
    const r: ResumoDaLeitura = { lidos: 0, jaEstavam: 0, erros: [] };
    const novos: lt.ComprovanteDoLancatudo[] = [];
    for (const [i, f] of arquivos.entries()) {
      if (!ACEITAR.some(e => f.name.toLowerCase().endsWith(e))) { r.erros.push({ nome: f.name, erro: 'Só PDF ou imagem (PNG, JPG).' }); continue; }
      setLendo('Lendo ' + (i + 1) + ' de ' + arquivos.length + ': ' + f.name);
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const cs = await ler(f.name, bytes);
        const url = URL.createObjectURL(new Blob([bytes.slice()], { type: /\.pdf$/i.test(f.name) ? 'application/pdf' : 'image/' + (/png$/i.test(f.name) ? 'png' : 'jpeg') }));
        for (const c of cs) { locais.current.set(c.id, url); novos.push(c); }
      } catch (e) { r.erros.push({ nome: f.name, erro: mensagem(e) }); }
    }
    const entraram = vm.guardarComprovantes(novos);
    r.lidos = entraram;
    r.jaEstavam = novos.length - entraram;
    setLendo('');
    setResumo(r);
  }

  const acesso = drive.acesso();
  const precisaEntrar = !drive.exemplos && acesso.pronto && !acesso.entrou;

  /**
   * O Drive com opções (16/12/2026: "o importar extratos do Drive deveria ter opções"): primeiro lista os comprovantes da pasta
   * EXTRATOS/aaaa/mm/COMPROVANTES (o mês escolhido), marcando os deste banco e os que já estão aqui; quem escolhe é a pessoa.
   */
  const [noDrive, setNoDrive] = useState<ArquivosNoDrive | null>(null);
  async function procurarNoDrive(competencia: string) {
    setResumo(null);
    setNoDrive({ competencia, arquivos: [], procurando: true, erro: '' });
    try {
      const pasta = await drive.pastaDoCliente(vm.empresa.codigo);
      if (!pasta) throw new Error('A empresa não tem pasta no Drive (pelo código ' + vm.empresa.codigo + ').');
      const doMes = x.comprovantesNoDrive(pasta.itens, pasta.raiz, [competencia])[competencia] || [];
      const doBanco = new Set(x.comprovantesDoBanco(doMes, cr.bancoDaLinha(vm.banco.nome, vm.banco.id), vm.bancos.length === 1).map(c => c.id));
      const ja = new Set(vm.comprovantes.map(c => c.driveId).filter(Boolean));
      setNoDrive({ competencia, procurando: false, erro: '', arquivos: doMes.map(c => ({ id: c.id, nome: c.nome, doBanco: doBanco.has(c.id), ja: ja.has(c.id) })) });
    } catch (e) { setNoDrive({ competencia, arquivos: [], procurando: false, erro: mensagem(e) }); }
  }

  async function importarDoDrive(escolhidos: readonly { id: string; nome: string }[]) {
    setNoDrive(null);
    const r: ResumoDaLeitura = { lidos: 0, jaEstavam: 0, erros: [] };
    const novos: lt.ComprovanteDoLancatudo[] = [];
    for (const [i, c] of escolhidos.entries()) {
      setLendo('Baixando do Drive ' + (i + 1) + ' de ' + escolhidos.length + ': ' + c.nome);
      try {
        const bytes = new Uint8Array(await drive.baixar(c.id, c.nome, t => setLendo(t + ' (' + (i + 1) + ' de ' + escolhidos.length + ')')));
        setLendo('Lendo ' + (i + 1) + ' de ' + escolhidos.length + ': ' + c.nome);
        novos.push(...await ler(c.nome, bytes, c.id));
      } catch (e) { r.erros.push({ nome: c.nome, erro: mensagem(e) }); }
    }
    r.lidos = vm.guardarComprovantes(novos);
    r.jaEstavam += novos.length - r.lidos;
    setLendo('');
    setResumo(r);
  }

  /** abre a janela já (senão o navegador bloqueia) e põe o link do robô quando ele responder */
  /**
   * Ver o comprovante numa janela do nads, por cima da tela (16/12/2026: "a pré-visualização deveria ocorrer numa janela flutuante
   * no nads, não abrir outra tela"): o arquivo da aba ou o baixado do Drive, aberto na página do comprovante.
   */
  const [vendo, setVendo] = useState<{ nome: string; url: string; tipo: string; pagina?: number; carregando: string; erro: string } | null>(null);
  const baixados = useRef(new Map<string, string>());
  useEffect(() => () => { for (const u of baixados.current.values()) URL.revokeObjectURL(u); }, []);
  const tipoDe = (nome: string) => (/\.pdf$/i.test(nome) ? 'application/pdf' : 'image/' + (/png$/i.test(nome) ? 'png' : 'jpeg'));
  async function ver(c: Pick<lt.ComprovanteDoLancatudo, 'id' | 'nome' | 'driveId' | 'pagina'>) {
    const local = locais.current.get(c.id) || (c.driveId ? baixados.current.get(c.driveId) : undefined);
    if (local) { setVendo({ nome: c.nome, url: local, tipo: tipoDe(c.nome), pagina: c.pagina, carregando: '', erro: '' }); return; }
    if (!c.driveId) { setResumo({ lidos: 0, jaEstavam: 0, erros: [{ nome: c.nome, erro: 'Veio do computador de quem enviou: o arquivo não ficou guardado no nads.' }] }); return; }
    setVendo({ nome: c.nome, url: '', tipo: tipoDe(c.nome), pagina: c.pagina, carregando: 'Buscando no Drive…', erro: '' });
    try {
      const bytes = new Uint8Array(await drive.baixar(c.driveId, c.nome, t => setVendo(v => (v ? { ...v, carregando: t } : v))));
      const url = URL.createObjectURL(new Blob([bytes.slice()], { type: tipoDe(c.nome) }));
      baixados.current.set(c.driveId, url);
      setVendo(v => (v && v.nome === c.nome ? { ...v, url, carregando: '' } : v));
    } catch (e) { setVendo(v => (v ? { ...v, carregando: '', erro: mensagem(e) } : v)); }
  }

  return {
    lendo, resumo, fecharResumo: () => setResumo(null), aceitar: ACEITAR.join(','),
    doComputador: (fs: readonly File[]) => { void doComputador(fs); },
    /** a escolha do Drive: o mês, os arquivos achados (deste banco? já aqui?) e o importar dos marcados */
    noDrive, procurarNoDrive: (competencia: string) => { void procurarNoDrive(competencia); }, fecharDrive: () => setNoDrive(null),
    importarDoDrive: (xs: readonly { id: string; nome: string }[]) => { void importarDoDrive(xs); },
    precisaEntrar, entrarNoDrive: () => { drive.entrarComGoogle().catch(e => setResumo({ lidos: 0, jaEstavam: 0, erros: [{ nome: 'Drive', erro: mensagem(e) }] })); },
    ver: (c: Pick<lt.ComprovanteDoLancatudo, 'id' | 'nome' | 'driveId' | 'pagina'>) => { void ver(c); }, vendo, fecharVer: () => setVendo(null), podeVer: (c: Pick<lt.ComprovanteDoLancatudo, 'id' | 'driveId'>) => !!c.driveId || locais.current.has(c.id),
  };
}
