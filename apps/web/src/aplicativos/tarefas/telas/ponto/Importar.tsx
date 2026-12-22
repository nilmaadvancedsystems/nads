// Importar do relógio: solta o arquivo do pendrive, confere o que veio e grava.
import { ponto as p } from '@nads/core';
import { BotaoAcao, CampoEscolha, Esqueleto, Icone, SoltarArquivos, Stat } from '@nads/ui';
import { MenuDeFiltroVarios } from '../dp/MenuDeFiltro';
import { Campo, DuasDatas } from './partes';
import { useImportar } from './useImportar';

const MODOS: { valor: p.ModoDeImportar; rotulo: string }[] = [
  { valor: 'normal', rotulo: 'Juntar as batidas novas' }, { valor: 'remover', rotulo: 'Juntar e remover as alterações' }, { valor: 'apagar', rotulo: 'Excluir o período e importar de novo' },
];

export function Importar() {
  const vm = useImportar();
  if (!vm.carregado) return <Esqueleto linhas={4} />;
  const a = vm.arquivo;
  return (
    <>
      {!a && <>
        <SoltarArquivos aceitar=".txt,.json" titulo="Arraste o arquivo do relógio para cá" dica="O Logs Comparecimento (.txt) do pendrive, ou o histórico do Expert Ponto (.json)" onArquivos={fs => { if (fs[0]) void vm.abrir(fs[0]); }} />
        <p className="ponto-ultima fraco"><Icone nome="clock" width={16} height={16} />{vm.cadastro.importadoAte ? 'Relógio importado até ' + p.dataBr(vm.cadastro.importadoAte) + '.' : 'Nenhuma importação ainda.'}</p>
      </>}
      {a?.tipo === 'expert' && (
        <section className="card">
          <h3>Histórico do Expert Ponto</h3>
          <div className="stat-grid">
            <Stat rotulo="Funcionários" valor={a.dados.cadastro.funcionarios.length} />
            <Stat rotulo="Meses" valor={Object.keys(a.dados.meses).length} />
            <Stat rotulo="Dias com batida" valor={Object.values(a.dados.meses).reduce((s, m) => s + Object.values(m.batidas).reduce((t, f) => t + Object.keys(f).length, 0), 0)} />
            <Stat rotulo="Lançamentos no banco" valor={a.dados.banco.length} />
          </div>
          <div className="ponto-datas"><button type="button" className="btn btn-outline" onClick={vm.descartar}>Cancelar</button><BotaoAcao carregando={vm.ocupado} textoCarregando="Trazendo…" onClick={() => void vm.trazer()}>Trazer para o nads</BotaoAcao></div>
        </section>
      )}
      {a?.tipo === 'relogio' && (
        <section className="card">
          <h3>{a.nome}</h3>
          <div className="ponto-grade">
            <Campo rotulo="Período" inteiro><DuasDatas key={vm.periodo.inicio + vm.periodo.fim} inicio={vm.periodo.inicio} fim={vm.periodo.fim} botao="Mudar" onPronto={vm.mudarPeriodo} /></Campo>
            <Campo rotulo="Como importar"><CampoEscolha rotulo="Como importar" valor={vm.modo} opcoes={MODOS} onMudar={vm.setModo} /></Campo>
            <Campo rotulo="De quem"><MenuDeFiltroVarios rotulo="Funcionários" valores={vm.so} mudar={vm.setSo} todos="Toda a equipe" opcoes={vm.ativos.map(f => ({ valor: f.id, rotulo: f.nome }))} /></Campo>
          </div>
          <ul className="ponto-itens">{vm.pessoas.map(x => <li key={x.id}><span>{x.nome}</span><span className="tarefas-barra-espaco" /><b className="num">{x.batidas}</b><span className="fraco">batidas</span></li>)}</ul>
          {vm.desconhecidos.length > 0 && <p className="registro-dica"><Icone nome="alert" width={16} height={16} />Sem cadastro, ficam de fora: nº {vm.desconhecidos.join(', ')}. Cadastre em Funcionários e importe de novo.</p>}
          {a.leitura.linhasRuins > 0 && <p className="registro-dica"><Icone nome="alert" width={16} height={16} />{a.leitura.linhasRuins} {a.leitura.linhasRuins === 1 ? 'linha do arquivo não pôde ser lida.' : 'linhas do arquivo não puderam ser lidas.'}</p>}
          <div className="ponto-datas"><button type="button" className="btn btn-outline" onClick={vm.descartar}>Cancelar</button><BotaoAcao carregando={vm.ocupado} textoCarregando="Importando…" disabled={!vm.pessoas.length} onClick={() => void vm.importar()}>Importar</BotaoAcao></div>
        </section>
      )}
    </>
  );
}
