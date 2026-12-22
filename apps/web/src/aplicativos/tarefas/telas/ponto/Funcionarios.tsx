// Os Funcionários do ponto: a lista e a janela de cada um (dados, jornada, férias e afastamentos, anotações).
import { ponto as p } from '@nads/core';
import { BotaoIcone, CampoDataComCalendario, CampoEscolha, ConfigLinha, Esqueleto, Icone, Interruptor, Segmentado, Vazio } from '@nads/ui';
import { useState, type ReactNode } from 'react';
import { JanelaLateral } from '../janela/JanelaLateral';
import { Campo, DuasDatas, Pessoa, Texto } from './partes';
import { isoDe, proximoId, useEquipeDoPonto, usePonto, type VmDoPonto } from './usePonto';

export function Funcionarios() {
  const vm = usePonto();
  const [ver, setVer] = useState<'ativos' | 'demitidos'>('ativos');
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState<{ f: p.FuncionarioDoPonto; novo: boolean } | null>(null);
  if (!vm.carregado) return <Esqueleto linhas={6} />;
  const c = vm.cadastro;
  const lista = c.funcionarios.filter(f => !!f.rescisao === (ver === 'demitidos') && (f.id + ' ' + f.nome).toLowerCase().includes(busca.trim().toLowerCase())).sort((a, b) => a.nome.localeCompare(b.nome));
  return (
    <>
      <div className="tarefas-barra-topo dp-filtros-linha">
        <label className="busca-curta"><Icone nome="search" /><input type="text" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Nome ou número" aria-label="Buscar funcionário" /></label>
        <Segmentado valor={ver} onMudar={setVer} opcoes={[{ valor: 'ativos', rotulo: 'Ativos' }, { valor: 'demitidos', rotulo: 'Demitidos' }]} />
        <span className="tarefas-barra-espaco" />
        <button type="button" className="btn btn-primary" onClick={() => setAberto({ f: { ...p.novoFuncionario(proximoId(c.funcionarios)), definicao: c.definicoes[0]?.id ?? '', escala: c.escalas[0]?.id ?? '' }, novo: true })}><Icone nome="plus" width={16} height={16} />Novo funcionário</button>
      </div>
      <section className="card dp-lista">
        {lista.length ? (
          <div className="table-wrap ponto-rola"><table className="dp-tabela ponto-tabela">
            <thead><tr><th>Funcionário</th><th>Nº no relógio</th><th>Cargo</th><th>Escala</th><th>Admissão</th>{ver === 'demitidos' && <th>Saída</th>}</tr></thead>
            <tbody>{lista.map(f => (
              <tr key={f.id} className="linha-abre" tabIndex={0} onClick={() => setAberto({ f, novo: false })} onKeyDown={e => { if (e.key === 'Enter') setAberto({ f, novo: false }); }}>
                <td><Pessoa nome={f.nome} sub={vm.setorDe(f)} /></td><td>{f.id}</td><td>{c.cargos.find(x => x.id === f.cargo)?.nome || <span className="fraco">—</span>}</td>
                <td>{c.escalas.find(x => x.id === f.escala)?.nome || <span className="fraco">—</span>}</td><td>{p.dataBr(f.admissao)}</td>{ver === 'demitidos' && <td>{p.dataBr(f.rescisao)}</td>}
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Vazio compacto icone="equipe" texto={busca ? 'Ninguém com essa busca.' : 'Nenhum funcionário aqui.'} />}
      </section>
      {aberto && <JanelaDoFuncionario vm={vm} inicial={aberto.f} novo={aberto.novo} fechar={() => setAberto(null)} />}
    </>
  );
}

type Topico = 'dados' | 'jornada' | 'periodos' | 'anotacoes';

function JanelaDoFuncionario({ vm, inicial, novo, fechar }: { vm: VmDoPonto; inicial: p.FuncionarioDoPonto; novo: boolean; fechar: () => void }) {
  const c = vm.cadastro;
  const [f, setF] = useState(inicial);
  const [topico, setTopico] = useState<Topico>('dados');
  const [admissao, setAdmissao] = useState(p.dataBr(inicial.admissao));
  const [rescisao, setRescisao] = useState(p.dataBr(inicial.rescisao));
  const [erro, setErro] = useState('');
  const mudar = (parte: Partial<p.FuncionarioDoPonto>) => setF(x => ({ ...x, ...parte }));
  const nomes = (l: readonly { id: string; nome: string }[]) => l.map(x => ({ valor: x.id, rotulo: x.nome }));
  // quem bate o ponto pelo nads (17/12/2026, meio período sem relógio): o usuário do nads da pessoa
  const equipe = useEquipeDoPonto(inicial.usuario ?? '');
  const salvar = async () => {
    const pronto = { ...f, id: String(Number(f.id)), nome: f.nome.trim(), admissao: isoDe(admissao), rescisao: isoDe(rescisao) };
    if (!pronto.nome || !/^\d+$/.test(f.id) || Number(f.id) < 1) { setErro('Preencha o nome e o número no relógio.'); return; }
    if ((admissao && !pronto.admissao) || (rescisao && !pronto.rescisao)) { setErro('Confira as datas de admissão e saída.'); return; }
    if (novo && c.funcionarios.some(x => x.id === pronto.id)) { setErro('Esse número do relógio já é de ' + vm.nomeDe(pronto.id) + '.'); return; }
    const usuario = pronto.usuario ?? '', antes = novo ? '' : inicial.usuario ?? '';
    const outro = usuario && c.funcionarios.find(x => x.id !== pronto.id && x.usuario === usuario);
    if (outro) { setErro('Esse usuário do nads já bate o ponto como ' + outro.nome + '.'); return; }
    const funcionarios = novo ? [...c.funcionarios, pronto] : c.funcionarios.map(x => (x.id === pronto.id ? pronto : x));
    const nads = usuario || antes ? { funcionario: pronto.id, nome: pronto.nome, usuario, antes } : undefined;
    const texto = (novo ? 'Cadastrou ' : 'Alterou o cadastro de ') + pronto.nome
      + (usuario !== antes ? (usuario ? ' (bate o ponto pelo nads como ' + equipe.nomeDe(usuario) + ')' : ' (não bate mais pelo nads)') : '');
    if (await vm.salvarCadastro({ funcionarios }, texto, nads)) fechar();
  };
  return (
    <JanelaLateral<Topico> rotulo={novo ? 'Novo funcionário' : f.nome} fechar={fechar} topico={topico} mudar={setTopico}
      resumo={<div className="ponto-menu"><Pessoa nome={f.nome || 'Novo funcionário'} sub={'Nº ' + f.id} /></div>}
      topicos={[{ id: 'dados', rotulo: 'Dados', icone: 'usuario' }, { id: 'jornada', rotulo: 'Jornada', icone: 'clock' }, { id: 'periodos', rotulo: 'Férias e afastamentos', icone: 'calendar' }, { id: 'anotacoes', rotulo: 'Anotações', icone: 'lapis' }]}
      pe={<>{erro && <span className="ponto-menos">{erro}</span>}<span className="tarefas-barra-espaco" /><button type="button" className="btn btn-outline" onClick={fechar}>Cancelar</button><button type="button" className="btn btn-primary" disabled={vm.ocupado} onClick={() => void salvar()}>Salvar</button></>}>
      <div className="ponto">
        {topico === 'dados' && <div className="ponto-grade">
          <Campo rotulo="Nome" inteiro><Texto valor={f.nome} onMudar={nome => mudar({ nome })} rotulo="Nome" /></Campo>
          <Campo rotulo="Número no relógio">{novo ? <Texto valor={f.id} onMudar={id => mudar({ id })} rotulo="Número no relógio" /> : <b className="num">{f.id}</b>}</Campo>
          <Campo rotulo="Setor"><CampoEscolha rotulo="Setor" valor={f.setor} opcoes={nomes(c.setores)} onMudar={setor => mudar({ setor })} /></Campo>
          <Campo rotulo="Cargo"><CampoEscolha rotulo="Cargo" valor={f.cargo} opcoes={nomes(c.cargos)} onMudar={cargo => mudar({ cargo })} /></Campo>
          <Campo rotulo="Admissão"><CampoDataComCalendario valor={admissao} onMudar={setAdmissao} rotulo="Admissão" /></Campo>
          <Campo rotulo="Saída da empresa"><CampoDataComCalendario valor={rescisao} onMudar={setRescisao} rotulo="Saída da empresa" /></Campo>
          <Campo rotulo="CPF"><Texto valor={f.cpf} onMudar={cpf => mudar({ cpf })} rotulo="CPF" /></Campo>
          <Campo rotulo="CTPS"><Texto valor={f.ctps} onMudar={ctps => mudar({ ctps })} rotulo="CTPS" /></Campo>
          <Campo rotulo="Bate o ponto pelo nads" inteiro>
            <CampoEscolha rotulo="Bate o ponto pelo nads" valor={f.usuario ?? ''} onMudar={usuario => mudar({ usuario })}
              opcoes={[{ valor: '', rotulo: 'Não, só no relógio' }, ...equipe.opcoes]} />
          </Campo>
          <p className="fraco ponto-inteiro">Por enquanto só o Felipe e o Gustavo.S (meio período, sem relógio): aparece um botão Bater ponto no topo do nads dessa pessoa, com a hora do servidor.</p>
        </div>}
        {topico === 'jornada' && <>
          <div className="ponto-grade">
            <Campo rotulo="Escala"><CampoEscolha rotulo="Escala" valor={f.escala} opcoes={nomes(c.escalas)} onMudar={escala => mudar({ escala })} /></Campo>
            <Campo rotulo="Regras"><CampoEscolha rotulo="Regras" valor={f.definicao} opcoes={nomes(c.definicoes)} onMudar={definicao => mudar({ definicao })} /></Campo>
          </div>
          <ConfigLinha titulo="Intervalo automático" descricao="Com só a entrada e a saída batidas, o intervalo do horário entra sozinho."><Interruptor ligado={f.intervalo === 'automatico'} rotulo="Intervalo automático" onMudar={() => mudar({ intervalo: f.intervalo === 'manual' ? 'automatico' : 'manual' })} /></ConfigLinha>
          <ConfigLinha titulo="Intervalo flexível" descricao="Pode sair a qualquer hora, desde que volte dentro da duração do intervalo."><Interruptor ligado={f.intervaloFlexivel} rotulo="Intervalo flexível" onMudar={() => mudar({ intervaloFlexivel: !f.intervaloFlexivel })} /></ConfigLinha>
          <ConfigLinha titulo="Folga no feriado"><Interruptor ligado={f.folgaNoFeriado} rotulo="Folga no feriado" onMudar={() => mudar({ folgaNoFeriado: !f.folgaNoFeriado })} /></ConfigLinha>
          <ConfigLinha titulo="Feriado conta como DSR"><Interruptor ligado={f.feriadoComoDsr} rotulo="Feriado conta como DSR" onMudar={() => mudar({ feriadoComoDsr: !f.feriadoComoDsr })} /></ConfigLinha>
          <Periodos titulo="Outra escala por um tempo" lista={f.trocasDeEscala} nome={x => c.escalas.find(e => e.id === x.escala)?.nome ?? ''} opcoes={nomes(c.escalas)} escolha="Escala" mudar={l => mudar({ trocasDeEscala: l })} novo={(q, escala) => ({ ...q, escala })} />
          <Periodos titulo="Outras regras por um tempo" lista={f.definicoesPorPeriodo} nome={x => c.definicoes.find(e => e.id === x.definicao)?.nome ?? ''} opcoes={nomes(c.definicoes)} escolha="Regras" mudar={l => mudar({ definicoesPorPeriodo: l })} novo={(q, definicao) => ({ ...q, definicao })} />
        </>}
        {topico === 'periodos' && <>
          <Periodos titulo="Férias" lista={f.ferias} mudar={ferias => mudar({ ferias })} novo={q => q} />
          <Periodos titulo="Afastamentos" lista={f.afastamentos} nome={x => c.justificativas.find(j => j.id === x.justificativa)?.nome ?? ''} opcoes={nomes(c.justificativas)} escolha="Justificativa" mudar={afastamentos => mudar({ afastamentos })} novo={(q, justificativa) => ({ ...q, justificativa })} />
        </>}
        {topico === 'anotacoes' && <>
          <Campo rotulo="Observação que sai na folha impressa" inteiro><textarea value={f.observacao} onChange={e => mudar({ observacao: e.target.value })} aria-label="Observação que sai na folha impressa" /></Campo>
          <Campo rotulo="Anotações internas" inteiro><textarea value={f.anotacao} onChange={e => mudar({ anotacao: e.target.value })} aria-label="Anotações internas" /></Campo>
        </>}
      </div>
    </JanelaLateral>
  );
}

/** Uma lista de períodos, com ou sem uma escolha junto. */
function Periodos<T extends p.PeriodoDoPonto>({ titulo, lista, nome, opcoes, escolha, mudar, novo }: {
  titulo: string; lista: readonly T[]; nome?: (x: T) => ReactNode; opcoes?: { valor: string; rotulo: string }[]; escolha?: string; mudar: (l: T[]) => void; novo: (q: p.PeriodoDoPonto, escolhido: string) => T;
}) {
  const [escolhido, setEscolhido] = useState(opcoes?.[0]?.valor ?? '');
  return (
    <section className="ponto-bloco">
      <h4>{titulo}</h4>
      {lista.length > 0 && <ul className="ponto-itens">{[...lista].sort((a, b) => b.inicio.localeCompare(a.inicio)).map(x => (
        <li key={x.inicio + x.fim}><span className="num">{p.dataBr(x.inicio)} a {p.dataBr(x.fim)}</span><span className="fraco">{p.diasEntre(x.inicio, x.fim) + 1} dias</span>{nome && <span>{nome(x)}</span>}
          <span className="tarefas-barra-espaco" /><BotaoIcone pequeno icone="lixeira" titulo="Tirar o período" onClick={() => mudar(lista.filter(y => y !== x))} /></li>
      ))}</ul>}
      <div className="ponto-datas">
        {opcoes && <CampoEscolha rotulo={escolha} valor={escolhido} opcoes={opcoes} onMudar={setEscolhido} />}
        <DuasDatas key={lista.length} botao="Incluir" onPronto={(inicio, fim) => mudar([...lista, novo({ inicio, fim }, escolhido)])} />
      </div>
    </section>
  );
}
