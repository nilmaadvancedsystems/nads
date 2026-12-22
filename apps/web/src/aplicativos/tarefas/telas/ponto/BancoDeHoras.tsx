// O Banco de horas: o saldo de cada pessoa e, ao lado, os lançamentos da escolhida.
import { ponto as p } from '@nads/core';
import { BotaoIcone, CampoDataComCalendario, Esqueleto, Icone, MenuSuspenso, Segmentado, Stat, Vazio } from '@nads/ui';
import { useState } from 'react';
import { imprimirHtml } from '../dp/imprimirHtml';
import { Campo, DuasDatas, Hora, JanelaDoPonto, Pessoa, Saldo, Texto } from './partes';
import { useBancoDeHoras, type VmDoBanco } from './useBancoDeHoras';
import { hojeIso, isoDe } from './usePonto';

export function BancoDeHoras() {
  const vm = useBancoDeHoras();
  const [janela, setJanela] = useState<'lancar' | 'pagar' | ''>('');
  if (!vm.carregado) return <Esqueleto linhas={6} numeros={3} />;
  const a = vm.aberto;
  return (
    <>
      <div className="stat-grid">
        <Stat rotulo="A favor da equipe" valor={p.duracao(vm.aFavor)} />
        <Stat rotulo="Devido pela equipe" valor={p.duracao(Math.abs(vm.devido))} />
        <Stat rotulo="Saldo geral" valor={p.duracao(vm.aFavor + vm.devido)} />
      </div>
      <div className="ponto-colunas invertida">
        <section className="card dp-lista">
          <div className="dp-lista-topo"><h3 className="dp-titulo">Saldos</h3><span className="badge badge-neutral">{vm.pessoas.length}</span></div>
          <ul className="ponto-saldos">
            {vm.pessoas.map(({ funcionario: f, saldo }) => (
              <li key={f.id}><button type="button" aria-pressed={a?.id === f.id} className={a?.id === f.id ? 'ativo' : ''} onClick={() => vm.abrir(f.id)}><Pessoa nome={f.nome} sub={f.rescisao ? 'Saiu em ' + p.dataBr(f.rescisao) : vm.setorDe(f)} /><b className="num"><Saldo minutos={saldo} /></b></button></li>
            ))}
          </ul>
        </section>
        <section className="card dp-lista">
          {!a ? <Vazio compacto icone="scale" texto="Nenhum funcionário cadastrado." /> : <>
            <div className="dp-lista-topo">
              <h3 className="dp-titulo">{a.nome}</h3>
              <span className="tarefas-barra-espaco" />
              <button type="button" className={'btn btn-outline' + (vm.pagos ? ' ativo' : '')} aria-pressed={vm.pagos} onClick={() => vm.setPagos(!vm.pagos)}>Mostrar pagos</button>
              <MenuSuspenso rotulo="Extrato" icone="printer" titulo="Imprimir o extrato" direita largura={460} conteudo={fechar => (
                <div className="ponto-menu"><DuasDatas inicio={hojeIso().slice(0, 4) + '-01-01'} fim={hojeIso()} botao="Imprimir" onPronto={(inicio, fim) => { fechar(); imprimirHtml(p.htmlDoBanco(vm.cadastro, [a.id], vm.banco, { inicio, fim })); }} /></div>
              )} />
              <button type="button" className="btn btn-outline" disabled={!vm.temAberto} onClick={() => setJanela('pagar')}>Pagar ou zerar</button>
              <button type="button" className="btn btn-primary" onClick={() => setJanela('lancar')}><Icone nome="plus" width={16} height={16} />Lançar</button>
            </div>
            {vm.lancamentos.length ? (
              <div className="table-wrap ponto-rola"><table className="dp-tabela ponto-tabela">
                <thead><tr><th>Dia</th><th>Origem</th><th>Anotação</th><th className="num">Horas</th><th>Por</th><th aria-label="Excluir" /></tr></thead>
                <tbody>{vm.lancamentos.map(l => (
                  <tr key={l.id} className={l.liquidado ? 'ponto-descanso' : ''}>
                    <td className="num">{p.dataBr(l.data)}</td><td>{p.ORIGENS_DO_BANCO[l.origem]}</td><td className="ponto-texto">{l.anotacao || <span className="fraco">—</span>}</td>
                    <td className="num">{l.liquidado ? p.duracao(l.minutos) : <Saldo minutos={l.minutos} />}</td><td className="fraco">{l.por}</td>
                    <td>{l.liquidado ? <span className="badge badge-neutral">Pago</span> : <BotaoIcone pequeno icone="lixeira" titulo="Excluir o lançamento" disabled={vm.ocupado} onClick={() => void vm.apagar(l)} />}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            ) : <Vazio compacto icone="scale" texto="Nenhum lançamento em aberto." />}
          </>}
        </section>
      </div>
      {janela === 'lancar' && <JanelaDeLancar vm={vm} fechar={() => setJanela('')} />}
      {janela === 'pagar' && <JanelaDePagar vm={vm} fechar={() => setJanela('')} />}
    </>
  );
}

function JanelaDeLancar({ vm, fechar }: { vm: VmDoBanco; fechar: () => void }) {
  const [sinal, setSinal] = useState<'mais' | 'menos'>('mais');
  const [minutos, setMinutos] = useState<number | null>(null);
  const [data, setData] = useState(p.dataBr(hojeIso()));
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const salvar = async () => {
    const dia = isoDe(data);
    if (!dia || !minutos || minutos < 0 || !motivo.trim()) { setErro('Preencha o dia, as horas e o motivo.'); return; }
    if (await vm.lancar(dia, sinal === 'mais' ? minutos : -minutos, motivo.trim())) fechar();
  };
  return (
    <JanelaDoPonto icone="scale" area={vm.aberto?.nome ?? ''} titulo="Lançar no banco de horas" fechar={fechar} salvar={() => void salvar()} rotuloSalvar="Lançar" salvando={vm.ocupado} erro={erro}>
      <Segmentado valor={sinal} onMudar={setSinal} opcoes={[{ valor: 'mais', rotulo: 'A favor' }, { valor: 'menos', rotulo: 'A descontar' }]} />
      <div className="ponto-grade">
        <Campo rotulo="Dia"><CampoDataComCalendario valor={data} onMudar={setData} rotulo="Dia" /></Campo>
        <Campo rotulo="Horas"><Hora valor={minutos} onMudar={setMinutos} rotulo="Horas" /></Campo>
        <Campo rotulo="Motivo" inteiro><Texto valor={motivo} onMudar={setMotivo} rotulo="Motivo" /></Campo>
      </div>
    </JanelaDoPonto>
  );
}

function JanelaDePagar({ vm, fechar }: { vm: VmDoBanco; fechar: () => void }) {
  const [quanto, setQuanto] = useState<'tudo' | 'parte'>('tudo');
  const [minutos, setMinutos] = useState<number | null>(null);
  const [data, setData] = useState(p.dataBr(hojeIso()));
  const [nota, setNota] = useState('');
  const [erro, setErro] = useState('');
  const salvar = async () => {
    const dia = isoDe(data);
    if (!dia) { setErro('Confira o dia.'); return; }
    if (quanto === 'parte' && (!minutos || minutos <= 0 || minutos > Math.abs(vm.saldo))) { setErro('As horas precisam ser até ' + p.duracao(Math.abs(vm.saldo)) + '.'); return; }
    if (await (quanto === 'tudo' ? vm.zerar(dia, nota.trim()) : vm.pagarParte(dia, minutos ?? 0, nota.trim()))) fechar();
  };
  return (
    <JanelaDoPonto icone="scale" area={vm.aberto?.nome ?? ''} titulo="Pagar ou zerar" fechar={fechar} salvar={() => void salvar()} rotuloSalvar={quanto === 'tudo' ? 'Zerar o saldo' : 'Registrar'} salvando={vm.ocupado} erro={erro}>
      <p className="ponto-do-relogio"><span>Saldo de hoje<b className="num"><Saldo minutos={vm.saldo} /></b></span></p>
      <Segmentado valor={quanto} onMudar={setQuanto} opcoes={[{ valor: 'tudo', rotulo: 'O saldo todo' }, { valor: 'parte', rotulo: 'Uma parte' }]} />
      <div className="ponto-grade">
        <Campo rotulo="Dia do acerto"><CampoDataComCalendario valor={data} onMudar={setData} rotulo="Dia do acerto" /></Campo>
        {quanto === 'parte' && <Campo rotulo="Horas"><Hora valor={minutos} onMudar={setMinutos} rotulo="Horas" /></Campo>}
        <Campo rotulo="Anotação" inteiro><Texto valor={nota} onMudar={setNota} rotulo="Anotação" dica="Opcional" /></Campo>
      </div>
    </JanelaDoPonto>
  );
}
