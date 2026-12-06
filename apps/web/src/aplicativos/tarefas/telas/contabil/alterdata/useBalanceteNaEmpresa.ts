// ViewModel da página Alterdata da empresa aberta no modo desenvolvedor (03/12/2026: "substituir apenas no dev"): a
// empresa vem do endereço e o mês fica na barra; o balancete e o razão são os do módulo Alterdata. Fora do modo, a página
// continua a de pedir ao robô (AlterdataDaEmpresa).
import { empresas } from '@nads/core';
import { useState } from 'react';
import { useParams } from 'react-router';
import { useModoDesenvolvedor } from '../../../../../comum/modoDesenvolvedor';
import { competenciasDaTela } from '../../../casca/navegacao';
import { useRepo } from '../../../dados/repo';

export function useBalanceteNaEmpresa() {
  const [dev] = useModoDesenvolvedor();
  const repo = useRepo();
  const { empresa: rota = '' } = useParams();
  const empresa = empresas.empresaPelaRota(repo.listarEmpresas(), rota);
  const [competencia, setCompetencia] = useState(() => competenciasDaTela(1)[0]);
  // no modo desenvolvedor, os pedidos ao robô e os arquivos deles continuam à mão (03/12/2026: completa como substituta)
  const [vista, setVista] = useState<'balancete' | 'pedidos'>('balancete');
  return {
    dev,
    vista,
    setVista,
    codigo: empresa?.codigo != null ? Number(empresa.codigo) : null,
    competencia,
    setCompetencia: (c: string) => { if (c) setCompetencia(c); },
  };
}
