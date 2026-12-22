// As Configurações do ponto: um cartão por assunto; o clique abre a janela de cada item.
import { ponto as p } from '@nads/core';
import { CampoDataComCalendario, Esqueleto, Icone, Segmentado, type NomeIcone } from '@nads/ui';
import { useState, type ReactNode } from 'react';
import { EditorDaDefinicao, EditorDaEscala, EditorDoHorario } from './editores';
import { Campo, JanelaDoPonto, Texto } from './partes';
import { useConfiguracoes, type VmDasConfiguracoes } from './useConfiguracoes';
import { isoDe } from './usePonto';

type Aberta =
  | { tipo: 'empresa' }
  | { tipo: 'definicoes'; item: p.DefinicaoDoPonto }
  | { tipo: 'horarios'; item: p.HorarioDoPonto }
  | { tipo: 'escalas'; item: p.EscalaDoPonto }
  | { tipo: 'justificativas'; item: p.JustificativaDoPonto }
  | { tipo: 'setores' | 'cargos'; item: p.ItemDoPonto }
  | { tipo: 'feriados'; item: p.FeriadoDoPonto };

const TIPOS = { fixa: 'Fixa', flexivel: 'Flexível', ciclica: 'Cíclica', livre: 'Livre' } as const;

function Cartao({ titulo, novo, children }: { titulo: string; novo?: () => void; children: ReactNode }) {
  return <section className="card"><div className="card-head"><h3>{titulo}</h3>{novo && <button type="button" className="btn btn-outline btn-sm" onClick={novo}><Icone nome="plus" width={14} height={14} />Novo</button>}</div><ul>{children}</ul></section>;
}
const Linha = ({ nome, sub, abrir }: { nome: string; sub?: ReactNode; abrir: () => void }) => <li><button type="button" onClick={abrir}><span>{nome}</span><span className="fraco num">{sub}</span></button></li>;

export function Configuracoes() {
  const vm = useConfiguracoes();
  const [aberta, setAberta] = useState<Aberta | null>(null);
  if (!vm.carregado) return <Esqueleto linhas={8} />;
  const c = vm.cadastro, fechar = () => setAberta(null);
  const semana = (e: p.EscalaDoPonto) => e.semana.reduce((s, d) => s + p.cargaDoDia(d, c.horarios), 0);
  return (
    <>
      <div className="ponto-cartoes">
        <Cartao titulo="Regras" novo={() => setAberta({ tipo: 'definicoes', item: p.novaDefinicao(vm.proximo('definicoes')) })}>
          {c.definicoes.map(d => <Linha key={d.id} nome={d.nome} sub={d.tolClt ? 'Tolerância da CLT' : 'Extra a partir de ' + (d.tolExtra + 1) + ' min'} abrir={() => setAberta({ tipo: 'definicoes', item: d })} />)}
        </Cartao>
        <Cartao titulo="Horários" novo={() => setAberta({ tipo: 'horarios', item: p.novoHorario(vm.proximo('horarios')) })}>
          {c.horarios.map(h => <Linha key={h.id} nome={h.nome} sub={h.pontos.map(p.horaCerta).join(' ')} abrir={() => setAberta({ tipo: 'horarios', item: h })} />)}
        </Cartao>
        <Cartao titulo="Escalas" novo={() => setAberta({ tipo: 'escalas', item: p.novaEscala(vm.proximo('escalas')) })}>
          {c.escalas.map(e => <Linha key={e.id} nome={e.nome} sub={TIPOS[e.tipo] + (e.tipo === 'fixa' || e.tipo === 'flexivel' ? ' · ' + p.duracao(semana(e)) + ' por semana' : '')} abrir={() => setAberta({ tipo: 'escalas', item: e })} />)}
        </Cartao>
        <Cartao titulo="Justificativas" novo={() => setAberta({ tipo: 'justificativas', item: { id: vm.proximo('justificativas'), nome: '', sigla: '', conta: 'abonada' } })}>
          {c.justificativas.map(j => <Linha key={j.id} nome={j.nome} sub={j.sigla + ' · ' + (j.conta === 'abonada' ? 'Abonada' : 'Trabalhada')} abrir={() => setAberta({ tipo: 'justificativas', item: j })} />)}
        </Cartao>
        <Cartao titulo="Feriados" novo={() => setAberta({ tipo: 'feriados', item: { data: '', nome: '' } })}>
          {vm.faltamFeriados.length > 0 && <Linha nome={'Incluir ' + vm.faltamFeriados.length + ' do calendário de Taiobeiras'} abrir={() => void vm.incluirFeriados()} />}
          {[...c.feriados].reverse().map(f => <Linha key={f.data} nome={f.nome} sub={p.dataBr(f.data)} abrir={() => setAberta({ tipo: 'feriados', item: f })} />)}
        </Cartao>
        <Cartao titulo="Setores" novo={() => setAberta({ tipo: 'setores', item: { id: vm.proximo('setores'), nome: '' } })}>
          {c.setores.map(s => <Linha key={s.id} nome={s.nome} abrir={() => setAberta({ tipo: 'setores', item: s })} />)}
        </Cartao>
        <Cartao titulo="Cargos" novo={() => setAberta({ tipo: 'cargos', item: { id: vm.proximo('cargos'), nome: '' } })}>
          {c.cargos.map(s => <Linha key={s.id} nome={s.nome} abrir={() => setAberta({ tipo: 'cargos', item: s })} />)}
        </Cartao>
        <Cartao titulo="Empresa"><Linha nome={c.empresa.nome || 'Preencher os dados da folha impressa'} sub={c.empresa.cnpj} abrir={() => setAberta({ tipo: 'empresa' })} /></Cartao>
      </div>
      {aberta?.tipo === 'empresa' && <JanelaDaEmpresa vm={vm} fechar={fechar} />}
      {aberta?.tipo === 'definicoes' && <Editor vm={vm} lista="definicoes" icone="settings" area="Regras" inicial={aberta.item} fechar={fechar} larga campos={(x, m) => <EditorDaDefinicao d={x} mudar={m} />} />}
      {aberta?.tipo === 'horarios' && <Editor vm={vm} lista="horarios" icone="clock" area="Horários" inicial={aberta.item} fechar={fechar} campos={(x, m) => <EditorDoHorario h={x} mudar={m} />} />}
      {aberta?.tipo === 'escalas' && <Editor vm={vm} lista="escalas" icone="calendar" area="Escalas" inicial={aberta.item} fechar={fechar} campos={(x, m) => <EditorDaEscala e={x} mudar={m} horarios={c.horarios} />} />}
      {aberta?.tipo === 'justificativas' && <Editor vm={vm} lista="justificativas" icone="fileText" area="Justificativas" inicial={aberta.item} fechar={fechar} campos={(x, m) => <>
        <Campo rotulo="Sigla na folha"><Texto valor={x.sigla} onMudar={v => m({ sigla: v.toUpperCase().slice(0, 5) })} rotulo="Sigla" /></Campo>
        <Campo rotulo="As horas contam como"><Segmentado valor={x.conta} onMudar={conta => m({ conta })} opcoes={[{ valor: 'abonada', rotulo: 'Abonadas' }, { valor: 'trabalhada', rotulo: 'Trabalhadas' }]} /></Campo>
      </>} />}
      {(aberta?.tipo === 'setores' || aberta?.tipo === 'cargos') && <Editor vm={vm} lista={aberta.tipo} icone="equipe" area={aberta.tipo === 'setores' ? 'Setores' : 'Cargos'} inicial={aberta.item} fechar={fechar} />}
      {aberta?.tipo === 'feriados' && <JanelaDoFeriado vm={vm} inicial={aberta.item} fechar={fechar} />}
    </>
  );
}

/** A janela de um item com nome: o nome, os campos dele, gravar e apagar. */
function Editor<T extends p.ItemDoPonto>({ vm, lista, icone, area, inicial, fechar, campos, larga }: {
  vm: VmDasConfiguracoes; lista: Parameters<VmDasConfiguracoes['proximo']>[0]; icone: NomeIcone; area: string; inicial: T; fechar: () => void; campos?: (x: T, mudar: (parte: Partial<T>) => void) => ReactNode; larga?: boolean;
}) {
  const [x, setX] = useState(inicial);
  const [erro, setErro] = useState('');
  const mudar = (parte: Partial<T>) => setX(a => ({ ...a, ...parte }));
  const existe = vm.cadastro[lista].some(i => i.id === inicial.id);
  const tentar = async (acao: Promise<string>) => { const r = await acao; if (r === 'ok') fechar(); else setErro(r); };
  return (
    <JanelaDoPonto icone={icone} area={area} titulo={inicial.nome || 'Novo'} fechar={fechar} larga={larga} erro={erro} salvando={vm.ocupado} salvar={() => void tentar(vm.salvarItem(lista, x))}
      pe={existe && <button type="button" className="btn btn-ghost" disabled={vm.ocupado} onClick={() => void tentar(vm.apagarItem(lista, inicial))}>Excluir</button>}>
      <Campo rotulo="Nome"><Texto valor={x.nome} onMudar={nome => setX(a => ({ ...a, nome }))} rotulo="Nome" /></Campo>
      {campos?.(x, mudar)}
    </JanelaDoPonto>
  );
}

function JanelaDaEmpresa({ vm, fechar }: { vm: VmDasConfiguracoes; fechar: () => void }) {
  const [e, setE] = useState(vm.cadastro.empresa);
  const salvar = async () => { if (await vm.salvarCadastro({ empresa: e }, 'Alterou os dados da empresa')) fechar(); };
  return (
    <JanelaDoPonto icone="predio" area="Configurações" titulo="Empresa" fechar={fechar} salvando={vm.ocupado} salvar={() => void salvar()}>
      <Campo rotulo="Nome"><Texto valor={e.nome} onMudar={nome => setE({ ...e, nome })} rotulo="Nome" /></Campo>
      <Campo rotulo="CNPJ"><Texto valor={e.cnpj} onMudar={cnpj => setE({ ...e, cnpj })} rotulo="CNPJ" /></Campo>
      <Campo rotulo="Endereço"><Texto valor={e.endereco} onMudar={endereco => setE({ ...e, endereco })} rotulo="Endereço" /></Campo>
    </JanelaDoPonto>
  );
}

function JanelaDoFeriado({ vm, inicial, fechar }: { vm: VmDasConfiguracoes; inicial: p.FeriadoDoPonto; fechar: () => void }) {
  const [data, setData] = useState(p.dataBr(inicial.data));
  const [nome, setNome] = useState(inicial.nome);
  const [erro, setErro] = useState('');
  const salvar = async () => {
    const dia = isoDe(data);
    if (!dia || !nome.trim()) { setErro('Preencha o dia e o nome.'); return; }
    if (await vm.salvarFeriado(inicial.data, { data: dia, nome: nome.trim() })) fechar();
  };
  const apagar = async () => {
    if (!await vm.confirmar('Excluir o feriado?', p.dataBr(inicial.data) + ' ' + inicial.nome + ' deixa de contar como feriado na folha.', 'Excluir')) return;
    if (await vm.salvarFeriado(inicial.data, null)) fechar();
  };
  return (
    <JanelaDoPonto icone="calendar" area="Feriados" titulo={inicial.nome || 'Novo'} fechar={fechar} erro={erro} salvando={vm.ocupado} salvar={() => void salvar()}
      pe={inicial.data && <button type="button" className="btn btn-ghost" disabled={vm.ocupado} onClick={() => void apagar()}>Excluir</button>}>
      <Campo rotulo="Dia"><CampoDataComCalendario valor={data} onMudar={setData} rotulo="Dia" /></Campo>
      <Campo rotulo="Nome"><Texto valor={nome} onMudar={setNome} rotulo="Nome" /></Campo>
    </JanelaDoPonto>
  );
}
