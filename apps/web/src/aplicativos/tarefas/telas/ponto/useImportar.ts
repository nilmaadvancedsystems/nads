// Importar: o arquivo do relógio (.txt) ou o histórico do Expert Ponto (.json, feito pelo scripts/ponto-do-expert.mjs).
import { ponto as p } from '@nads/core';
import { useState } from 'react';
import { usePonto } from './usePonto';

type Arquivo = { tipo: 'relogio'; nome: string; leitura: p.LeituraDoRelogio } | { tipo: 'expert'; nome: string; dados: p.DadosDoPonto };

function lerExpert(texto: string): p.DadosDoPonto {
  const j = JSON.parse(texto) as { origem?: unknown; tabelas?: p.TabelasDoExpert };
  if (j.origem !== 'expert-ponto' || !j.tabelas) throw new Error('Este arquivo não é o histórico do Expert Ponto.');
  return p.dadosDoExpert(j.tabelas);
}

export function useImportar() {
  const vm = usePonto();
  const { cadastro: c, repo } = vm;
  const [arquivo, setArquivo] = useState<Arquivo | null>(null);
  const [modo, setModo] = useState<p.ModoDeImportar>('normal');
  const [periodo, setPeriodo] = useState<p.PeriodoDoPonto>({ inicio: '', fim: '' });
  const [so, setSo] = useState<string[]>([]);
  const leitura = arquivo?.tipo === 'relogio' ? arquivo.leitura : null;
  const noPeriodo = leitura?.batidas.filter(b => p.noPeriodo(b.data, periodo)) ?? [];
  const porPessoa = new Map<string, number>();
  for (const b of noPeriodo) porPessoa.set(b.funcionario, (porPessoa.get(b.funcionario) ?? 0) + 1);
  const conhecido = (id: string) => c.funcionarios.some(f => f.id === id);
  const ativos = c.funcionarios.filter(f => !f.rescisao || f.rescisao >= periodo.inicio);
  return {
    ...vm, arquivo, modo, setModo, periodo, so, setSo, ativos,
    mudarPeriodo: (inicio: string, fim: string) => setPeriodo({ inicio, fim }),
    pessoas: [...porPessoa].filter(([id]) => conhecido(id)).map(([id, batidas]) => ({ id, nome: vm.nomeDe(id), batidas })).sort((a, b) => a.nome.localeCompare(b.nome)),
    desconhecidos: [...porPessoa.keys()].filter(id => !conhecido(id)),
    descartar: () => setArquivo(null),
    async abrir(arq: File) {
      try {
        const texto = await arq.text();
        if (/\.json$/i.test(arq.name)) { setArquivo({ tipo: 'expert', nome: arq.name, dados: lerExpert(texto) }); return; }
        const lida = p.lerRelogio(texto);
        if (!lida.batidas.length) throw new Error('Não achei nenhuma batida neste arquivo. É o "Logs Comparecimento" do pendrive?');
        setArquivo({ tipo: 'relogio', nome: arq.name, leitura: lida });
        setPeriodo({ inicio: lida.inicio, fim: lida.fim });
        setModo('normal');
        setSo([]);
      } catch (e) { vm.falhou(e); }
    },
    async importar() {
      if (!leitura) return;
      const funcionarios = so.length ? so : ativos.map(f => f.id);
      const frase = p.dataBr(periodo.inicio) + ' a ' + p.dataBr(periodo.fim);
      if (modo !== 'normal' && !await vm.confirmar(modo === 'apagar' ? 'Excluir o período e importar de novo?' : 'Remover as alterações do período?',
        (modo === 'apagar' ? 'As batidas e os ajustes de ' : 'Os abonos, as edições e os outros ajustes de ') + frase + ' serão excluídos.', 'Excluir e importar')) return;
      let novas = 0;
      const ok = await vm.fazer(async () => {
        const r = p.importarBatidas(await repo.lerMeses(p.mesesDaImportacao(periodo)), c, leitura, { ...periodo, modo, funcionarios });
        novas = r.novas;
        // só parte da equipe: os outros ainda não têm o relógio desses dias
        const parte = !so.length && periodo.fim > c.importadoAte ? { importadoAte: periodo.fim } : {};
        await repo.salvarMeses(r.meses, parte, 'Importou o relógio de ' + frase + ' (' + r.novas + ' batidas novas' + (modo === 'normal' ? '' : modo === 'apagar' ? ', excluindo o período' : ', removendo as alterações') + ')');
      }, 'Relógio importado.');
      if (ok) { setArquivo(null); vm.avisar('Relógio importado', novas + (novas === 1 ? ' batida nova.' : ' batidas novas.')); }
    },
    async trazer() {
      if (arquivo?.tipo !== 'expert') return;
      if (c.funcionarios.length && !await vm.confirmar('Trocar tudo pelo histórico do Expert?', 'O cadastro, o banco de horas e os meses que estão no arquivo ficam como no Expert Ponto. O que foi mudado aqui se perde.', 'Trocar tudo')) return;
      const { dados } = arquivo;
      // a empresa não vem no arquivo com o nome: mantém o que já estava preenchido aqui
      const empresa = c.empresa.nome ? c.empresa : dados.cadastro.empresa;
      if (await vm.fazer(() => repo.trazerDoExpert({ ...dados, cadastro: { ...dados.cadastro, empresa } }, 'Trouxe o histórico do Expert Ponto (' + Object.keys(dados.meses).length + ' meses)'), 'Histórico do Expert no nads.')) setArquivo(null);
    },
  };
}
