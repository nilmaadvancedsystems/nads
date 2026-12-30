// ViewModel do cartão da empresa aberta no cabeçalho (CartaoDaEmpresa) e da janela flutuante com os dados dela (27/10/2026:
// "quando eu clicar e para abrir uma janela flutuante dos dados da empresa não ir para o cadastro"; "era pra seguir o
// layout do cadastro"): a janela do Cadastro, por cima da tela, na aba aberta (começa em Dados da empresa). Quem não mexe
// no Cadastro vê só os dados (o regime, os responsáveis e o que o Entregas e a Receita têm dela), sem editar.
import { tarefas } from '@nads/core';
import { useState } from 'react';
import { useCadastro, useDadosDaEmpresaNoEntregas } from '../dados/repo';
import { useEmpresasDaPessoa } from '../telas/empresas/andamento';
import { podeAjustarAEmpresa, podeMexerNoCadastro } from './navegacao';
import { useOperador } from './operador';

export function useCartaoDaEmpresa(empresa: { codigo: number | null; nome: string; rota: string }) {
  const op = useOperador().operador;
  const c = useCadastro(empresa.nome, empresa.codigo);
  const doEntregas = useDadosDaEmpresaNoEntregas(empresa.codigo);
  /** a aba da janela aberta (null: fechada) */
  const [aba, setAba] = useState<string | null>(null);
  const d = doEntregas.dados;
  const r = d?.receita || null;
  const regime = (c.cadastro.regime as string | undefined) || tarefas.regimeDaEmpresa(empresa.codigo) || '';
  const resp = c.cadastro.responsaveis || {};
  // as datas da Receita vêm em aaaa-mm-dd: na tela, dd/mm/aaaa
  const data = (v: string) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(8, 10) + '/' + v.slice(5, 7) + '/' + v.slice(0, 4) : v);
  // as linhas da janela (o código e o CNPJ ficam no alto): só as que têm valor
  const linhas = [
    { rotulo: 'Razão social', valor: r?.razaoSocial && r.razaoSocial !== empresa.nome ? r.razaoSocial : '' },
    { rotulo: 'Nome fantasia', valor: d?.nomeFantasia || '' },
    { rotulo: 'Regime', valor: regime },
    { rotulo: 'Inscrição estadual', valor: d?.inscricaoEstadual || '' },
    { rotulo: 'Situação na Receita', valor: r?.situacao ? r.situacao + (r.situacaoDesde ? ' desde ' + data(r.situacaoDesde) : '') : '' },
    { rotulo: 'Atividade', valor: r?.cnaeDescricao ? (r.cnae ? r.cnae + ' · ' : '') + r.cnaeDescricao : '' },
    { rotulo: 'Abertura', valor: r?.abertura ? data(r.abertura) : '' },
    { rotulo: 'Endereço', valor: d?.endereco ? d.endereco + (d.cidade ? ' · ' + d.cidade : '') : r?.endereco || '' },
    { rotulo: 'Sócios', valor: (c.cadastro.socios || []).map(s => s.nome).join(', ') || (r?.socios || []).join(', ') },
    { rotulo: 'Responsável no Contábil', valor: resp.contabil || '' },
    { rotulo: 'Responsável no Fiscal', valor: resp.fiscal || '' },
  ].filter(l => l.valor);
  // o júnior abre a janela só nas empresas em que é o responsável (30/12/2026); nas outras, os dados sem editar
  const daPessoa = useEmpresasDaPessoa();
  const dele = (['contabil', 'fiscal'] as const).some(dep => op?.departamento === dep && daPessoa.minha(empresa, dep));
  const pode = podeMexerNoCadastro(op) || (podeAjustarAEmpresa(op) && daPessoa.carregada && dele);
  return {
    nome: empresa.nome,
    aba, abrir: () => setAba('empresa'), irPara: (id: string) => setAba(id), fechar: () => setAba(null),
    carregando: !c.carregada || !doEntregas.carregado,
    linhas,
    /** a janela do Cadastro, com as abas que a pessoa tem (abasDoCadastroDe): todas para quem mexe nele, as de ajuste para o júnior */
    podeEditar: pode,
  };
}
