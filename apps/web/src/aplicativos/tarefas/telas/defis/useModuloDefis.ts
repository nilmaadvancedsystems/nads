// ViewModel do módulo DEFIS (07/12/2026: "coloca como modulo"; "a pessoa vai pesquisar a empresa e vai ter la a planilha no
// formato nads e vai poder baixar em excel"; só no modo desenvolvedor): a empresa (a busca da barra) e o ano; os balancetes
// e o razão que o robô guardou do backup do Alterdata viram a planilha na tela e, no botão, o Excel. Nada é gravado.
import { defis } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useState } from 'react';
import { tipoDoArquivo } from '../../dados/alterdata';
import { useAlterdata, useRepo } from '../../dados/repo';
import { useModuloAlterdata } from '../contabil/alterdata/useModuloAlterdata';

export const MESES_DA_DEFIS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
export type AbaDaDefis = 'resumo' | 'meses' | 'lucros' | 'conferir';

export function useModuloDefis() {
  const base = useModuloAlterdata();
  const repo = useRepo();
  const alterdata = useAlterdata();
  const { toast } = useRetorno();
  const [gerando, setGerando] = useState(false);
  const [aba, setAba] = useState<AbaDaDefis>('resumo');
  const esteAno = new Date().getFullYear();
  const [ano, setAno] = useState(() => Number(base.competencia.slice(0, 4)));

  const lidos = base.codigo == null ? [] : MESES_DA_DEFIS.map((_, i) => alterdata.balancete(base.codigo!, ano + '-' + String(i + 1).padStart(2, '0')));
  const carregando = lidos.some(l => !l.carregado);
  const dados = lidos.flatMap(l => (l.dados ? [l.dados] : []));
  const apuracao = !carregando && dados.length ? defis.apurarDefis(ano, dados) : null;
  const cadastro = base.codigo == null ? null : repo.listarEmpresas().find(e => Number(e.codigo) === base.codigo) ?? null;

  return {
    ...base,
    carregando: base.carregando || carregando,
    erro: lidos.find(l => l.erro)?.erro || '',
    ano,
    anos: [esteAno, esteAno - 1].map(String),
    setAno: (a: string) => setAno(Number(a)),
    aba,
    setAba,
    apuracao,
    quadro: apuracao ? defis.quadroDaDefis(apuracao) : null,
    semColuna: apuracao ? apuracao.contas.filter(c => !c.destino && c.total) : [],
    gerando,
    async baixar() {
      if (!apuracao || !cadastro) return;
      setGerando(true);
      try {
        const modelo = await defis.modeloDaDefis(ano);
        const bytes = await defis.preencherPlanilhaDaDefis(modelo, apuracao, { empresa: cadastro.nome, manterSocios: false });
        const nome = 'DEFIS ' + ano + ' - ' + base.codigo + '.xlsx';
        baixarBytes(bytes, nome, tipoDoArquivo(nome));
      } catch (e) { toast('Não consegui gerar o Excel: ' + (e instanceof Error ? e.message : String(e))); }
      finally { setGerando(false); }
    },
  };
}
