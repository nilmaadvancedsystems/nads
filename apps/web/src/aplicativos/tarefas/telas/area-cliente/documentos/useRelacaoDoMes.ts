// Área do Cliente › Documentos › Relação do mês (29/12/2026: "vai ter uma tela pra quem for colaborador da contabilidade para
// checar esses itens no nads"): por empresa, o que a relação pede no mês, o que o cliente já mandou e o que a equipe conferiu.
// O visto fica no cadastro da empresa (relacaoConferidos); aprovar o arquivo também confere.
import { areaCliente as ac, demo, empresas as em, formatos } from '@nads/core';
import { useEffect, useState } from 'react';
import { ponteDaAreaDeExemplo, type RelacaoDeExemplo } from '../../../../../comum/ponteDaAreaDeExemplo';
import { useOperador } from '../../../casca/operador';
import { useAreaCliente, useBancosDoEntregas, useGravarCadastro, useTodosOsCadastros } from '../../../dados/repo';
import type { RecebidoDoCliente } from '../../../dados/areaCliente';
import { bate } from '../base/comum';
import type { EmpresaParaEnviar } from '../base/useEnviarAoCliente';

/** o mês que fechou: é o que a equipe está juntando */
function mesAnterior(agora: Date): string {
  const d = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

export function useRelacaoDoMes(recebidos: readonly RecebidoDoCliente[], empresas: readonly EmpresaParaEnviar[], busca: string, mesInicial = '') {
  // o Hoje abre a relação já no mês do lote que chegou; sem isso, o mês que fechou
  const [competencia, setCompetencia] = useState(() => mesInicial || mesAnterior(new Date()));
  const cadastros = useTodosOsCadastros();
  const doEntregas = useBancosDoEntregas();
  const gravar = useGravarCadastro();
  const por = useOperador().operador?.nome || '';
  const exemplos = useAreaCliente().exemplos;
  /** nos exemplos, a relação da empresa de teste como o cadastro diz: vai para a tela do cliente de exemplo (o papel do robô) */
  let daDemo: RelacaoDeExemplo | null = null;

  const grupos = empresas.filter(e => bate(busca, e.codigo, e.nome)).map(e => {
    const c = cadastros.porId.get(formatos.slug(e.nome));
    const fiscal = em.parametrosFiscaisQueValem(e.codigo, c?.fiscal).valores;
    const bancos = c?.bancos ?? em.cadastro.juntarComEntregas(em.cadastro.pontoDePartida(e.codigo, []), doEntregas.porCodigo.get(e.codigo) ?? null);
    if (exemplos && e.codigo === demo.EMPRESA_DEMO.codigo) {
      daDemo = { segmentos: [...(fiscal.segmentos || [])], prestaServico: c?.prestaServico === true, bancos: bancos.map(b => ({ id: b.id, marca: b.marca, nome: b.nome })),
        desmarcados: [...(c?.relacaoDesmarcados || [])], conferidos: [...(c?.relacaoConferidos || [])] };
    }
    const itens = ac.relacaoDaEmpresa({ segmentos: fiscal.segmentos || [], prestaServico: c?.prestaServico === true, bancos }, c?.relacaoDesmarcados || [], competencia);
    const envios = recebidos.filter(r => r.codigo === e.codigo);
    const marcados = c?.relacaoConferidos || [];
    const linhas: { item: { id: string; rotulo: string }; situacao: ac.SituacaoNaRelacao; arquivos: { r: RecebidoDoCliente; nome: string }[]; peloArquivo: boolean }[] = itens.map(item => {
      const marcado = marcados.includes(competencia + ':' + item.id);
      const arquivos = ac.enviosDoItem(envios, item.id, competencia) as RecebidoDoCliente[];
      const situacao = ac.situacaoDoItem(envios, item.id, competencia, marcado);
      return {
        item, situacao, arquivos: arquivos.map(r => ({ r, nome: ac.nomeNaListaDaRelacao(r.nome) })),
        /** o arquivo aprovado já confere: o visto não sai por aqui */
        peloArquivo: !marcado && situacao === 'conferido',
      };
    });
    // as situações especiais (29/12/2026: veículo, empréstimo, sócio…; opcionais): só as que o cliente mandou no mês, com o
    // mesmo visto; quem não mandou não aparece nem conta como pendente
    for (const f of ac.especiaisDoMes(envios, competencia)) {
      const marcado = marcados.includes(competencia + ':' + f.item.id);
      const situacao = ac.situacaoDoItem(envios, f.item.id, competencia, marcado);
      linhas.push({ item: f.item, situacao, arquivos: f.arquivos.map(r => ({ r, nome: ac.nomeSemPrefixoDaRelacao(r.nome) })), peloArquivo: !marcado && situacao === 'conferido' });
    }
    // o que chegou e a relação não pede mais (o banco saiu do cadastro, o item foi desmarcado) não some: uma linha a mais
    for (const f of ac.foraDaRelacaoDoMes(envios, itens, competencia)) {
      const marcado = marcados.includes(competencia + ':' + f.item.id);
      const situacao = ac.situacaoDoItem(envios, f.item.id, competencia, marcado);
      linhas.push({ item: f.item, situacao, arquivos: f.arquivos.map(r => ({ r, nome: ac.nomeNaListaDaRelacao(r.nome) })), peloArquivo: !marcado && situacao === 'conferido' });
    }
    const conta = (s: ac.SituacaoNaRelacao) => linhas.filter(l => l.situacao === s).length;
    const conferidos = conta('conferido');
    const aConferir = conta('enviado');
    // o que ainda não chegou (o recusado volta a faltar): a equipe vê na linha da empresa, sem abrir
    const faltam = conta('falta') + conta('recusado');
    return {
      codigo: String(e.codigo), nome: e.nome, itens: linhas, aConferir,
      completa: linhas.length > 0 && conferidos === linhas.length,
      resumo: conferidos + ' de ' + linhas.length + ' conferidos',
      quando: [aConferir ? aConferir + ' para conferir' : '', faltam ? (faltam === 1 ? 'falta 1' : 'faltam ' + faltam) : ''].filter(Boolean).join(' · ') || (conferidos === linhas.length ? 'Tudo certo' : ''),
    };
  }).sort((a, b) => b.aConferir - a.aConferir || Number(a.completa) - Number(b.completa) || Number(a.codigo) - Number(b.codigo));

  const paraOExemplo = daDemo ? JSON.stringify(daDemo) : '';
  useEffect(() => {
    if (paraOExemplo) ponteDaAreaDeExemplo.mudar(p => ({ ...p, relacao: JSON.parse(paraOExemplo) as RelacaoDeExemplo }));
  }, [paraOExemplo]);

  return {
    competencia, setCompetencia,
    carregando: !doEntregas.carregado,
    grupos,
    conferir(g: { codigo: string; nome: string }, item: { id: string; rotulo: string }, conferido: boolean) {
      void gravar(g.nome, Number(g.codigo), c => em.cadastro.conferirNaRelacao(c, competencia, item, conferido, por, new Date()));
    },
  };
}
