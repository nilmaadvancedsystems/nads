// ViewModel de Configurações › Desenvolvedor › Gestão de documentos (30/12/2026: "coloca aqui as configs das empresas da gestao de
// documentos no design do nads, para que o desenvolvedor configure"): por empresa, o que o cliente manda todo mês. Grava no
// cadastro da empresa, o mesmo de Cadastro › Área do Cliente, com o registro no histórico.
import { areaCliente as ac, demo, empresas as em, formatos } from '@nads/core';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { caminhoDoCadastro } from '../../../casca/navegacao';
import { useOperador } from '../../../casca/operador';
import { useBancosDoEntregas, useGravarCadastro, useTodosOsCadastros } from '../../../dados/repo';
import { competenciaDeHoje } from '../../cadastro/useCadastroAberto';
import { useEmpresasPorResponsavel } from '../../cadastro/responsaveis/useEmpresasPorResponsavel';

const cad = em.cadastro;
export type SituacaoDoChecklist = '' | 'ligado' | 'desligado' | 'sem-banco' | 'sem-segmento';

export function useGestaoDeDocumentos() {
  const cadastros = useTodosOsCadastros();
  const doEntregas = useBancosDoEntregas();
  const responsaveis = useEmpresasPorResponsavel();
  const gravar = useGravarCadastro();
  const navegar = useNavigate();
  const por = useOperador().operador?.nome || '';
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState<SituacaoDoChecklist>('');
  const [responsavel, setResponsavel] = useState('');
  const [aberta, setAberta] = useState('');
  const hoje = competenciaDeHoje();

  const linhas = useMemo(() => {
    const todas = [...demo.comEmpresaDemo(em.EMPRESAS, demo.EMPRESA_DEMO), ...cad.empresasCadastradasNoNads(cadastros.porId.values()).filter(n => !em.EMPRESAS.some(e => e.nome === n.nome))];
    return todas.flatMap(x => {
      const c = cadastros.porId.get(formatos.slug(x.nome));
      // sem o código a empresa não tem a Área do Cliente
      if (x.codigo == null || cad.empresaInativa(c ?? null)) return [];
      // a matriz e a filial com o mesmo nome têm um cadastro só: uma linha, com o código que está nele (senão gravar pela filial
      // trocaria o código da matriz)
      const irmas = todas.filter(y => y.nome === x.nome);
      if (irmas.length > 1 && x !== (irmas.find(y => y.codigo === c?.codigo) ?? irmas[0])) return [];
      const codigo = x.codigo;
      const bancos = c?.bancos ?? cad.juntarComEntregas(cad.pontoDePartida(codigo, []), doEntregas.porCodigo.get(codigo) ?? null);
      const segmentos = em.parametrosFiscaisQueValem(codigo, c?.fiscal).valores.segmentos || [];
      const opcoes = ac.opcoesDaRelacao({ segmentos, prestaServico: c?.prestaServico === true, bancos, extras: c?.relacaoExtras }, c?.relacaoDesmarcados || [], hoje);
      const quantos = opcoes.filter(o => o.marcado).length;
      // o banco sem cadastro vem num bloco só ('banco'), sem logo
      const blocos = [...new Map(opcoes.map(o => [o.grupo?.id ?? o.id, { id: o.grupo?.id ?? o.id, nome: o.grupo?.nome ?? o.rotulo, marca: o.grupo?.marca }])).values()]
        .map(b => ({ ...b, opcoes: opcoes.filter(o => (o.grupo?.id ?? o.id) === b.id) }));
      return [{
        codigo, nome: x.nome, regime: x.regime, nomeNaTela: em.nomeParaMostrar(x), rota: em.rotaDaEmpresa(x), ligado: c?.relacaoNaArea === true, bancos, segmentos, blocos,
        semBanco: !blocos.some(b => b.id.startsWith('banco-')),
        resumo: quantos + (quantos === 1 ? ' documento' : ' documentos'),
      }];
    });
  }, [cadastros.porId, doEntregas.porCodigo, hoje]);
  type Linha = (typeof linhas)[number];

  const dela = responsavel ? new Set(responsaveis.empresasDe(responsavel).filter(x => x.dep === 'fiscal').map(x => x.linha.nome)) : null;
  const q = busca.trim();
  const achadas = (q ? em.buscarEmpresas(linhas, q) : linhas).filter(l => (!dela || dela.has(l.nome))
    && (!situacao || (situacao === 'ligado' && l.ligado) || (situacao === 'desligado' && !l.ligado) || (situacao === 'sem-banco' && l.semBanco) || (situacao === 'sem-segmento' && !l.segmentos.length)));

  const mudar = (l: Linha, f: (c: em.cadastro.CadastroDaEmpresa) => em.cadastro.CadastroDaEmpresa) => void gravar(l.nome, l.codigo, f);

  return {
    carregando: !cadastros.carregada || !doEntregas.carregado,
    linhas: achadas, total: linhas.length, ligadas: linhas.filter(l => l.ligado).length,
    busca, setBusca, situacao, setSituacao, responsavel, setResponsavel,
    responsaveis: responsaveis.pessoas.filter(p => p.fiscal > 0).map(p => p.nome),
    segmentos: cad.SEGMENTOS_FISCAIS,
    limpar: () => { setBusca(''); setSituacao(''); setResponsavel(''); },
    aberta,
    abrir: (l: Linha) => setAberta(a => (a === l.nome ? '' : l.nome)),
    ligar: (l: Linha) => mudar(l, c => cad.ligarRelacaoNaArea(c, !l.ligado, l.bancos, por, new Date())),
    marcar: (l: Linha, o: { id: string; rotulo: string; marcado: boolean }) =>
      mudar(l, c => (ac.ehExtraDaRelacao(o.id) ? cad.marcarExtraNaRelacao : cad.marcarNaRelacao)(c, o, !o.marcado, por, new Date())),
    /** o segmento é o mesmo dos Parâmetros do Fiscal; igual ao da planilha, volta a seguir a planilha */
    alternarSegmento(l: Linha, s: em.cadastro.SegmentoFiscal) {
      const novos = cad.SEGMENTOS_FISCAIS.map(x => x.id).filter(x => l.segmentos.includes(x) !== (x === s));
      const daPlanilha = em.parametrosFiscaisDaPlanilha(l.codigo)?.segmentos || [];
      mudar(l, c => cad.definirParametrosFiscais(c, { segmentos: novos.length && novos.join() === daPlanilha.join() ? null : novos }, por, new Date()));
    },
    abrirCadastro: (l: Linha) => navegar(caminhoDoCadastro(l.rota, 'bancos')),
  };
}
