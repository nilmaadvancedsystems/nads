// Enviar ao cliente, na Área do Cliente por setor (30/12/2026: "subir guias e documentos para o cliente"). Como na tela de
// antes: vários arquivos de uma vez, e a empresa e a área saem do próprio arquivo quando dá (26/11/2026, o dono: "ele tem que
// detectar isso automatico, cliente e setor"), pelo nome ou pelo CNPJ escrito no PDF. A área começa na do setor de quem envia.
// O arquivo vai para Drive › ÁREA DO CLIENTE › DO ESCRITÓRIO › <ÁREA>, e o cliente vê em até 30 minutos; a guia que o robô
// reconhece entra em Minhas guias.
import { areaCliente as ac, extrator, tarefas as t } from '@nads/core';
import workerDoPdf from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState } from 'react';
import { useGmailDoEntregas } from '../../../dados/repo';
import { areaPeloNome, cnpjsDoTexto, empresaDoArquivo } from '../../../dados/documentosDaArea';
import type { EmpresaParaEnviar } from '../base/useEnviarAoCliente';
import type { FonteDoSetor } from './fonte';
import type { Setor } from './regras';

// o pdf.js lê o CNPJ do PDF para achar a empresa
extrator.definirWorkerDoPdf(workerDoPdf);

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
  const areaDoSetor: ac.AreaDoEscritorio = setor === 'dp' ? 'dp' : 'fiscal';
  const [area, setArea] = useState<ac.AreaDoEscritorio>(areaDoSetor);
  const [vez, setVez] = useState<{ atual: number; total: number } | null>(null);
  const [enviadosAgora, setEnviadosAgora] = useState<string[]>([]);
  const empresa = escolhida ?? palpite;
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
  // a lista dos CNPJs chegou depois do arquivo: procura a empresa de novo
  useEffect(() => {
    if (arquivos.length && cnpjDoCodigo.size) void adivinhar(arquivos, cnpjDoCodigo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cnpjDoCodigo]);

  const erroDe = (f: File) => ac.erroDoEnvioAoCliente({ nome: f.name, tamanho: f.size });
  const ocupado = fonte.andamentoDoEnvio.fase === 'enviando' || !!vez;

  return {
    aberta,
    abrir(para?: EmpresaParaEnviar, naArea?: ac.AreaDoEscritorio) {
      setAberta(true); setEscolhida(para ?? null); esquecerPalpite(); setArquivos([]); setArea(naArea ?? areaDoSetor); setVez(null); setEnviadosAgora([]); fonte.limparEnvio();
    },
    fechar() { if (!ocupado) { setAberta(false); fonte.limparEnvio(); } },
    empresas: empresas.map(e => ({ codigo: e.codigo, nome: e.nome })),
    empresa,
    setEmpresa(x: EmpresaParaEnviar | null) { setEscolhida(x); if (!x) esquecerPalpite(); },
    area, setArea, areas: ac.AREAS_DO_ESCRITORIO,
    arquivos: arquivos.map(f => ({ nome: f.name, tamanho: ac.tamanhoLegivel(f.size), erro: erroDe(f) })),
    escolher(fs: readonly File[]) {
      if (!fs.length) return;
      if (!arquivos.length) esquecerPalpite();
      const juntos = [...arquivos, ...fs.filter(f => !arquivos.some(x => x.name === f.name && x.size === f.size))];
      setArquivos(juntos); fonte.limparEnvio(); setEnviadosAgora([]);
      void adivinhar(juntos, cnpjDoCodigo);
    },
    tirar(nome: string) {
      const ficam = arquivos.filter(f => f.name !== nome);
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
      try {
        for (let i = 0; i < arquivos.length; i++) {
          setVez({ atual: i + 1, total: arquivos.length });
          feitos.push((await fonte.enviarArquivo(arquivos[i], empresa, area)).nomeFinal);
        }
        setEnviadosAgora(feitos);
        aoEnviar();
      } catch { /* o andamento já diz o motivo; os que foram ficam em Enviados */ }
      finally { setVez(null); setArquivos(l => l.filter(f => !feitos.includes(f.name))); }
    },
    outro() { esquecerPalpite(); setArquivos([]); setEnviadosAgora([]); fonte.limparEnvio(); },
  };
}
