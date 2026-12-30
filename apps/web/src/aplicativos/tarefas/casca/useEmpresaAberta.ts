// ViewModel da empresa aberta (27/10/2026: "ao fazer isso vai ser escolhido uma empresa e entrar no setor vai confirmar vai
// abrir ela, variando de cada setor (tirando dp), vai abrir a parte de tarefas, visão geral, dentre outras informações na
// barra lateral como a pagina do drive dela"): a empresa pela rota, as páginas do setor na barra lateral e, ao entrar no
// Drive e nas ferramentas do Fiscal, a empresa já escolhida nelas (a pasta dela, ?c=; a empresa da ferramenta, ?empresa=).
// O setor vem no endereço (?dep=) como no executor; trocar de página mantém o endereço (o setor e a competência).
import { empresas, entregas } from '@nads/core';
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { useDriveDoEntregas, useRepo } from '../dados/repo';
import { useDepartamentoDaTela } from './departamento';
import { caminhoDaPaginaDaEmpresa, paginasDaEmpresa } from './navegacao';
import { useEmpresasPermitidas } from '../telas/empresas/andamento';

/** as páginas que trabalham com uma empresa só e a recebem pelo endereço (?empresa=código) */
const FERRAMENTAS = new Set(['sieg', 'rateio-frete', 'simples', 'fator-r', 'antecipacao-es']);

export function useEmpresaAberta(rota: string, pagina: string) {
  const repo = useRepo();
  const drive = useDriveDoEntregas();
  const navegar = useNavigate();
  const { search } = useLocation();
  const [params, setParams] = useSearchParams();
  const { dep } = useDepartamentoDaTela();
  // a empresa de outra pessoa não abre nem pelo endereço (29/10/2026: "se não é encarregado não deve nem ver"); até o
  // Cadastro chegar (de onde vem o responsável), nenhuma: a tela espera, sem mostrar
  const permitidas = useEmpresasPermitidas();
  const achada = empresas.empresaPelaRota(repo.listarEmpresas(), rota);
  const empresa = achada && permitidas.carregada && permitidas.pode(achada, params.get('competencia') ? [params.get('competencia') as string] : []) ? achada : null;
  const paginas = paginasDaEmpresa(dep);
  const valida = paginas.some(p => p.id === pagina);
  // a empresa que só tem pasta no outro ano (a nova, em janeiro) abre nele: ?a= (30/12/2026)
  const { pasta: pastaDoCliente, ano: anoDaPasta, carregado: mapaCarregado } = entregas.pastaDaEmpresaNosAnos(drive.mapa, pagina === 'drive' ? empresa?.codigo : null);

  // ao entrar na página (uma vez por página e empresa): a empresa já escolhida. Depois, se a pessoa trocar lá dentro, vale
  // a troca dela.
  const posta = useRef('');
  useEffect(() => {
    if (!empresa) return;
    const chave = rota + '/' + pagina;
    if (posta.current === chave) return;
    if (FERRAMENTAS.has(pagina) && empresa.codigo != null) {
      posta.current = chave;
      if (params.get('empresa') !== String(empresa.codigo)) setParams(p => { const n = new URLSearchParams(p); n.set('empresa', String(empresa.codigo)); return n; }, { replace: true });
    } else if (pagina === 'drive') {
      // o mapa do Drive chega depois: espera ele para achar a pasta (sem pasta, fica a lista de clientes)
      if (!mapaCarregado) return;
      posta.current = chave;
      if (pastaDoCliente && !params.get('c')) setParams(p => { const n = new URLSearchParams(p); n.set('c', pastaDoCliente.id); if (anoDaPasta) n.set('a', anoDaPasta); return n; }, { replace: true });
    } else posta.current = chave;
  }, [empresa, rota, pagina, mapaCarregado, pastaDoCliente, anoDaPasta, params, setParams]);

  // trocando de página: só o setor e a competência seguem (a pasta do Drive é de cada página); a ferramenta já recebe a
  // empresa no endereço, porque ela lê só ao abrir
  const seguir = (id = '') => {
    const n = new URLSearchParams();
    for (const k of ['dep', 'competencia']) { const v = new URLSearchParams(search).get(k); if (v) n.set(k, v); }
    if (FERRAMENTAS.has(id) && empresa?.codigo != null) n.set('empresa', String(empresa.codigo));
    const q = n.toString();
    return q ? '?' + q : '';
  };

  return {
    /** o Cadastro ainda não chegou: não dá para saber se a empresa é da pessoa */
    esperando: !permitidas.carregada,
    empresa,
    valida,
    /** a primeira página (a Visão geral), mantendo o endereço, quando a pedida não existe no setor */
    paginaInicial: caminhoDaPaginaDaEmpresa(rota, 'visao') + seguir(),
    casca: empresa ? {
      codigo: empresa.codigo, nome: empresa.nome, rota,
      paginas, pagina,
      onPagina: (id: string) => navegar(caminhoDaPaginaDaEmpresa(rota, id) + seguir(id)),
    } : null,
  };
}
