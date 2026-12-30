// Enviar ao cliente, na Área do Cliente por setor (30/12/2026: "subir guias e documentos para o cliente"). Como na tela de
// antes: vários arquivos de uma vez, e a empresa e a área saem do próprio arquivo quando dá (26/11/2026, o dono: "ele tem que
// detectar isso automatico, cliente e setor"), pelo nome ou pelo CNPJ escrito no PDF. A área começa na do setor de quem envia.
// O arquivo vai para Drive › ÁREA DO CLIENTE › DO ESCRITÓRIO › <ÁREA>, e o cliente vê em até 30 minutos; a guia que o robô
// reconhece entra em Minhas guias. Os impostos (30/12/2026: "coloca aqui a funcao de upar os impostos tbm... que ja vao para ser
// amazenados no drive") sobem à parte: cada PDF na empresa dele, para Minhas guias e para a pasta do imposto no Drive.
import { areaCliente as ac, extrator, tarefas as t } from '@nads/core';
import workerDoPdf from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState } from 'react';
import { useGmailDoEntregas } from '../../../dados/repo';
import { areaPeloNome, cnpjsDoTexto, empresaDoArquivo } from '../../../dados/documentosDaArea';
import type { EmpresaParaEnviar, EnvioGravado } from '../base/useEnviarAoCliente';
import { mensagemDoErro } from '../base/comum';
import type { FonteDoSetor } from './fonte';
import type { Setor } from './regras';

// o pdf.js lê o CNPJ do PDF para achar a empresa
extrator.definirWorkerDoPdf(workerDoPdf);

/** "DAS · vence 20/01/2027 · R$ 1.234,56" */
function guiaEmPalavras(guia: string, vencimento?: string, valor?: string | number): string {
  const v = typeof valor === 'number' ? valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : valor;
  return [guia, vencimento && 'vence ' + vencimento, v && 'R$ ' + v].filter(Boolean).join(' · ');
}

/** Os impostos sobem vários de uma vez, de empresas diferentes: cada arquivo tem a sua, pelo CNPJ do PDF. */
interface ImpostoNaLista {
  arquivo: File;
  lendo: boolean;
  /** pelo CNPJ (ou o nome do arquivo); null = não deu para saber */
  achada: EmpresaParaEnviar | null;
  /** a que a pessoa escolheu; undefined = não mexeu; null = tirou para trocar */
  escolhida?: EmpresaParaEnviar | null;
  guia: ac.LeituraDaGuia | null;
  resultado?: EnvioGravado;
  erro?: string;
}

export function useEnviarDoSetor(fonte: FonteDoSetor, setor: Setor, aoEnviar: () => void) {
  const gmail = useGmailDoEntregas();
  // o CNPJ de cada empresa (o cadastro do Entregas): pedido já ao abrir a tela, para estar pronto quando o arquivo chegar
  const cnpjDoCodigo = gmail.documentos();
  const [aberta, setAberta] = useState(false);
  const [arquivos, setArquivos] = useState<File[]>([]);
  // a empresa escolhida à mão fica; a adivinhada pelo arquivo é refeita a cada mudança da lista (28/12/2026: ela ficava no
  // arquivo seguinte, que ia para o cliente errado)
  const [escolhida, setEscolhida] = useState<EmpresaParaEnviar | null>(null);
  const [palpite, setPalpite] = useState<EmpresaParaEnviar | null>(null);
  const [adivinhado, setAdivinhado] = useState('');
  const areaDoSetor: ac.AreaDoEscritorio = setor;
  const [area, setArea] = useState<ac.AreaDoEscritorio>(areaDoSetor);
  const [vez, setVez] = useState<{ atual: number; total: number } | null>(null);
  const [enviadosAgora, setEnviadosAgora] = useState<string[]>([]);
  const empresa = escolhida ?? palpite;
  // o que se manda: impostos (o começo do Fiscal) ou outro documento (o do DP e o do Contábil)
  const [oQue, setOQue] = useState<'impostos' | 'documento'>(setor === 'fiscal' ? 'impostos' : 'documento');
  const [impostos, setImpostos] = useState<ImpostoNaLista[]>([]);
  const [subindo, setSubindo] = useState<File | null>(null);
  const empresas = fonte.empresas;
  // a leitura que ainda corre de uma lista antiga não vale
  const leitura = useRef(0);
  const esquecerPalpite = () => { leitura.current++; setPalpite(null); setAdivinhado(''); };
  // o texto de cada PDF já lido, para não ler duas vezes
  const textos = useRef(new Map<File, string>());
  async function textoDe(f: File): Promise<string> {
    if (textos.current.has(f)) return textos.current.get(f)!;
    let texto = '';
    if (/\.pdf$/i.test(f.name) && f.size <= ac.MAIOR_ENVIO_AO_CLIENTE) {
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (extrator.ehPdf(bytes)) texto = t.linhasDasPaginas(await extrator.itensDoPdf(bytes)).map(l => l.join(' ')).join(' ');
      } catch { /* sem leitura: fica o nome do arquivo */ }
    }
    textos.current.set(f, texto);
    return texto;
  }
  async function adivinhar(fs: readonly File[], cnpjs: ReadonlyMap<number, string>) {
    const vezDaLeitura = ++leitura.current;
    let a: ac.AreaDoEscritorio | null = fs.map(f => areaPeloNome(f.name)).find(Boolean) ?? null;
    let e: EmpresaParaEnviar | null = null;
    for (const f of fs) {
      const texto = await textoDe(f);
      if (!a && texto) a = areaPeloNome(texto);
      e = e ?? empresaDoArquivo(empresas, f.name, [...cnpjsDoTexto(f.name), ...cnpjsDoTexto(texto)], cnpjs);
      if (e && a) break;
    }
    if (vezDaLeitura !== leitura.current) return;
    if (a) setArea(a);
    setPalpite(e ? { codigo: e.codigo, nome: e.nome } : null);
    setAdivinhado([e ? 'a empresa' : '', a ? 'a área' : ''].filter(Boolean).join(' e '));
  }
  // ---------- os impostos ----------
  const noImposto = (f: File, m: Partial<ImpostoNaLista>) => setImpostos(l => l.map(x => (x.arquivo === f ? { ...x, ...m } : x)));
  const donoDoImposto = (x: ImpostoNaLista) => (x.escolhida !== undefined ? x.escolhida : x.achada ?? escolhida);
  async function lerImpostos(fs: readonly File[], cnpjs: ReadonlyMap<number, string>) {
    for (const f of fs) {
      const texto = await textoDe(f);
      const e = empresaDoArquivo(fonte.empresasDosImpostos, f.name, [...cnpjsDoTexto(f.name), ...cnpjsDoTexto(texto)], cnpjs);
      noImposto(f, { lendo: false, achada: e ? { codigo: e.codigo, nome: e.nome } : null, guia: texto ? ac.lerGuia(texto) : null });
    }
  }
  const erroDoImposto = (f: File) => (/\.pdf$/i.test(f.name) ? erroDe(f) : 'A guia precisa ser em PDF.');
  const faltamEnviar = impostos.filter(x => !x.resultado);
  async function enviarImpostos() {
    for (const x of faltamEnviar) {
      const dono = donoDoImposto(x);
      if (!dono) continue;
      setSubindo(x.arquivo); noImposto(x.arquivo, { erro: '' });
      // um que falha não segura os outros
      try { noImposto(x.arquivo, { resultado: await fonte.enviarArquivo(x.arquivo, dono, 'impostos'), escolhida: dono }); }
      catch (err) { noImposto(x.arquivo, { erro: mensagemDoErro(err, 'Não foi. Tente de novo.') }); }
    }
    setSubindo(null); fonte.limparEnvio();
  }

  // a lista dos CNPJs chegou depois do arquivo: procura a empresa de novo
  useEffect(() => {
    if (impostos.length && cnpjDoCodigo.size) void lerImpostos(impostos.filter(x => !x.resultado).map(x => x.arquivo), cnpjDoCodigo);
    if (arquivos.length && cnpjDoCodigo.size) void adivinhar(arquivos, cnpjDoCodigo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cnpjDoCodigo]);

  const erroDe = (f: File) => ac.erroDoEnvioAoCliente({ nome: f.name, tamanho: f.size });
  const ocupado = fonte.andamentoDoEnvio.fase === 'enviando' || !!vez || !!subindo;

  return {
    aberta,
    abrir(para?: EmpresaParaEnviar, naArea?: ac.AreaDoEscritorio) {
      setAberta(true); setEscolhida(para ?? null); esquecerPalpite(); setArquivos([]); setImpostos([]); setOQue(naArea || setor !== 'fiscal' ? 'documento' : 'impostos'); setArea(naArea ?? areaDoSetor); setVez(null); setEnviadosAgora([]); fonte.limparEnvio();
    },
    fechar() { if (!ocupado) { setAberta(false); fonte.limparEnvio(); } },
    oQue,
    setOQue(x: 'impostos' | 'documento') { if (!ocupado) { setOQue(x); fonte.limparEnvio(); } },
    impostos: {
      lista: impostos.map(x => ({
        // dois PDFs podem ter o mesmo nome (o "DAS.pdf" de cada empresa): quem diz qual é a linha é o próprio arquivo
        arquivo: x.arquivo, nome: x.arquivo.name, tamanho: ac.tamanhoLegivel(x.arquivo.size), problema: erroDoImposto(x.arquivo), lendo: x.lendo, subindo: subindo === x.arquivo,
        empresa: donoDoImposto(x) ?? null, erro: x.erro ?? '',
        // antes de enviar, o que a tela leu; depois, o que o robô leu
        guia: x.resultado ? guiaEmPalavras(x.resultado.comoGuia || '', x.resultado.vencimento, x.resultado.valor) : x.guia ? guiaEmPalavras(x.guia.guia, x.guia.vencimento, x.guia.valor) : '',
        enviado: !!x.resultado, aviso: x.resultado ? ac.porQueSoNoDrive(x.resultado.soNoDrive) : '',
        conferir: x.resultado?.avisoDaGuia ? 'Esta guia ' + x.resultado.avisoDaGuia + '.' : '',
      })),
      empresas: fonte.empresasDosImpostos,
      escolher(fs: readonly File[]) {
        const novos = fs.filter(f => !impostos.some(x => x.arquivo.name === f.name && x.arquivo.size === f.size));
        if (!novos.length) return;
        setImpostos(l => [...l, ...novos.map(arquivo => ({ arquivo, lendo: true, achada: null, guia: null }))]);
        void lerImpostos(novos, cnpjDoCodigo);
      },
      // o que já foi enviado não muda mais de empresa
      setEmpresa(arquivo: File, e: EmpresaParaEnviar | null) { setImpostos(l => l.map(x => (x.arquivo === arquivo && !x.resultado ? { ...x, escolhida: e } : x))); },
      tirar(arquivo: File) { setImpostos(l => l.filter(x => x.arquivo !== arquivo)); },
      faltam: faltamEnviar.length,
      pode: faltamEnviar.length > 0 && !ocupado && faltamEnviar.every(x => !x.lendo && !erroDoImposto(x.arquivo) && donoDoImposto(x)),
      enviar: enviarImpostos,
      outro() { setImpostos([]); },
    },
    empresas: empresas.map(e => ({ codigo: e.codigo, nome: e.nome })),
    empresa,
    setEmpresa(x: EmpresaParaEnviar | null) { setEscolhida(x); if (!x) esquecerPalpite(); },
    area, setArea, areas: ac.AREAS_DO_ESCRITORIO,
    arquivos: arquivos.map(f => ({ arquivo: f, nome: f.name, tamanho: ac.tamanhoLegivel(f.size), erro: erroDe(f) })),
    escolher(fs: readonly File[]) {
      if (!fs.length) return;
      if (!arquivos.length) esquecerPalpite();
      const juntos = [...arquivos, ...fs.filter(f => !arquivos.some(x => x.name === f.name && x.size === f.size))];
      setArquivos(juntos); fonte.limparEnvio(); setEnviadosAgora([]);
      void adivinhar(juntos, cnpjDoCodigo);
    },
    tirar(arquivo: File) {
      const ficam = arquivos.filter(f => f !== arquivo);
      setArquivos(ficam); esquecerPalpite();
      if (ficam.length) void adivinhar(ficam, cnpjDoCodigo);
    },
    adivinhado,
    andamento: fonte.andamentoDoEnvio,
    vez: vez && vez.total > 1 ? 'Arquivo ' + vez.atual + ' de ' + vez.total : '',
    enviadosAgora,
    ocupado,
    pode: !!empresa && arquivos.length > 0 && arquivos.every(f => !erroDe(f)) && !ocupado,
    teste: fonte.teste,
    async confirmar() {
      if (!empresa || !arquivos.length) return;
      const feitos: string[] = [];
      // o Drive pode mudar o nome ("Balancete (2).pdf"): o que sai da lista é o arquivo que foi, não o nome com que ficou
      const idos = new Set<File>();
      try {
        for (let i = 0; i < arquivos.length; i++) {
          setVez({ atual: i + 1, total: arquivos.length });
          feitos.push((await fonte.enviarArquivo(arquivos[i], empresa, area)).nomeFinal);
          idos.add(arquivos[i]);
        }
        setEnviadosAgora(feitos);
        aoEnviar();
      } catch { /* o andamento já diz o motivo; os que foram ficam em Enviados */ }
      finally { setVez(null); setArquivos(l => l.filter(f => !idos.has(f))); }
    },
    outro() { esquecerPalpite(); setArquivos([]); setEnviadosAgora([]); fonte.limparEnvio(); },
  };
}
