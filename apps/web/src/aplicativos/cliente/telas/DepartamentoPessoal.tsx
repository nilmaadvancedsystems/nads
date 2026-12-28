// O Registro da Área do Cliente (12/11/2026: "a função de registro, onde o cliente vai ter acesso aos funcionários
// registrados, folha de pagamento, férias e afins"), no lugar da "Gestão de empregados" do protótipo (Vitor, 16/10/2026):
// o título com Solicitar admissão e Programar férias; os quatro números; os funcionários (pelas guias do FGTS, com o CPF
// mascarado; quem saiu, no interruptor) com a ficha de cada um e os documentos dele; e os documentos do DP mês a mês, por
// categoria (a folha, os recibos, o pró-labore, as férias, as rescisões, o ponto, o FGTS e o INSS), para baixar. Os
// pedidos abrem em janela, como no protótipo, e viram uma solicitação do tipo certo.
// 28/12/2026 (pela referência da Attio): a equipe é uma tabela de borda a borda e a ficha entra pela direita, por cima dela; as férias
// são a linha do tempo do prazo; a folha, um número e a curva; o calendário, o próximo compromisso. As janelas dos pedidos não mudaram.
import { animacoesPedidas, BotaoFechar, CampoData, CampoEscolha, Icone, useJanela, useRetorno } from '@nads/ui';
import { IconeDoArquivo } from '../partes/IconeDoArquivo';
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '../partes/Avatar';
import { CurvaDoMes } from '../partes/CurvaDoMes';
import { JanelaDoArquivo } from '../partes/JanelaDoArquivo';
import { Vazio } from '../partes/Vazio';
import { AVISOS_DA_DEMISSAO, MOTIVOS_DA_DEMISSAO, avisosDoMotivo, contaDaAdmissao, contaDasFerias, marcarNoCalendario, mesDasFerias, primeiraDataDasFerias, type PedidoDeAdmissao, type PedidoDeDemissao, type PedidoDeFerias } from '../dados/regras';
import { formatos, sci } from '@nads/core';
import { useDp, type DadosDoPedido, type Pedido } from './useDp';
import type { DaCasca } from './useAreaCliente';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { Fatos, ListaDoQuadro, Pilulas, Quadro, Reais, Valor } from '../partes/Quadro';
import './registro.css';

const CONTRATOS = ['Prazo indeterminado', 'Experiência (45 + 45 dias)', 'Estágio', 'Aprendiz'];
/** (26/11/2026) como recebe: o "Tipo de colaborador" da pré-admissão do SCI */
const RECEBE_POR = ['Por mês (mensalista)', 'Por hora (horista)', 'Por dia (diarista)', 'Por comissão'];
const DIAS = ['30 dias', '20 dias e vender 10', '15 dias (primeira parte)', '10 dias (uma parte)'];
/** os dias em botões: o número grande e o que é */
const ROTULO_DOS_DIAS: Record<string, { n: string; t: string }> = {
  '30 dias': { n: '30', t: 'dias corridos' }, '20 dias e vender 10': { n: '20', t: 'e vende 10' },
  '15 dias (primeira parte)': { n: '15', t: 'uma parte' }, '10 dias (uma parte)': { n: '10', t: 'uma parte' },
};
const TITULO: Record<Pedido, string> = { admissao: 'Solicitar admissão', ferias: 'Programar férias', demissao: 'Demitir um funcionário' };

/** o nome e o último sobrenome, para as fichas da janela de férias */
const nomeCurto = (n: string) => { const p = n.split(' ').filter(Boolean); return p.length > 2 ? p[0] + ' ' + p[p.length - 1] : n; };

type PessoaDasFerias = { nome: string; rotulo: string; tom: string; texto: string; limite: string };

/** uma linha do resumo que a janela monta enquanto preenche (o pagamento, as férias, a volta, o prazo do eSocial) */
function PassoDoResumo({ icone, rotulo, valor, detalhe }: { icone: 'dinheiro' | 'calendar' | 'checkCircle' | 'clock'; rotulo: string; valor: string; detalhe?: string }) {
  return (
    <li className="cli-pf-passo">
      <span className="cli-pf-passo-ico"><Icone nome={icone} width={16} height={16} /></span>
      <span className="cli-pf-passo-txt"><span className="hint">{rotulo}</span><b>{valor}</b>{detalhe && <span className="hint">{detalhe}</span>}</span>
    </li>
  );
}

const LETRAS_DA_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const mesDoBr = (br: string) => br.slice(6, 10) + '-' + br.slice(3, 5);
const andarMes = (mes: string, n: number) => { const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };

/** o calendário da janela de férias, como reserva de hotel (13/11/2026: "coloca para poder marcar no calendário para
 *  selecionar os dias, tipo de um hotel"): o primeiro toque marca o começo, o segundo o último dia (com a prévia ao passar o
 *  mouse); o pagamento e a volta aparecem pintados; sexta e sábado, apagados (não podem começar ali). */
function CalendarioDasFerias({ pedido, hoje, aoMarcar }: { pedido: PedidoDeFerias; hoje: Date; aoMarcar: (m: { inicio: string; dias: string }) => void }) {
  const valido = /^\d{2}\/\d{2}\/\d{4}$/.test(pedido.inicio);
  const [visto, setVisto] = useState<string | null>(null);
  const [fase, setFase] = useState<'inicio' | 'fim'>('inicio');
  const [sobre, setSobre] = useState('');
  const mes = visto ?? mesDoBr(valido ? pedido.inicio : primeiraDataDasFerias(hoje));
  const deHoje = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0');
  const escolhendoFim = fase === 'fim' && valido;
  const dias = mesDasFerias(mes, pedido, hoje, escolhendoFim ? sobre : '');
  const tocar = (br: string, doMes: boolean) => {
    const m = marcarNoCalendario(pedido, br, fase);
    setFase(m.fase); setSobre('');
    if (!doMes) setVisto(mesDoBr(br));
    aoMarcar({ inicio: m.inicio, dias: m.dias });
  };
  return (
    <div className={'cli-pf-cal' + (escolhendoFim ? ' escolhendo' : '')} onMouseLeave={() => setSobre('')}>
      <div className="cli-pf-cal-topo">
        <button type="button" className="icon-btn" aria-label="Mês anterior" disabled={mes <= deHoje} onClick={() => setVisto(andarMes(mes, -1))}><Icone nome="chevronLeft" width={16} height={16} /></button>
        <b>{formatos.capital(formatos.rot(mes).toLowerCase())}</b>
        <button type="button" className="icon-btn" aria-label="Próximo mês" onClick={() => setVisto(andarMes(mes, 1))}><Icone nome="chevronRight" width={16} height={16} /></button>
      </div>
      {/* o passo da escolha, como no hotel */}
      <p className="cli-pf-cal-passo" aria-live="polite">
        <span className={'cli-pf-cal-etapa' + (!escolhendoFim ? ' agora' : ' feita')}><i>1</i>Primeiro dia</span>
        <span className="cli-pf-cal-seta" aria-hidden="true" />
        <span className={'cli-pf-cal-etapa' + (escolhendoFim ? ' agora' : '')}><i>2</i>Último dia</span>
      </p>
      <div className="cli-pf-cal-grade" role="grid" aria-label={escolhendoFim ? 'Escolha o último dia das férias' : 'Escolha o primeiro dia das férias'}>
        {LETRAS_DA_SEMANA.map((l, k) => <span key={'s' + k} className="cli-pf-cal-sem" aria-hidden="true">{l}</span>)}
        {dias.map(d => (
          <button key={d.br} type="button" disabled={d.passou}
            className={'cli-pf-cal-dia' + (d.doMes ? '' : ' fora') + (d.hoje ? ' hoje' : '') + (d.ferias ? ' ferias' : '') + (d.inicio ? ' ini' : '') + (d.fim ? ' fim' : '') + (d.volta ? ' volta' : '') + (d.pagamento ? ' pag' : '') + (d.evitar ? ' evitar' : '')}
            aria-pressed={d.inicio || d.fim} aria-label={d.br + (d.pagamento ? ', pagamento' : d.inicio ? ', primeiro dia' : d.fim ? ', último dia' : d.volta ? ', volta' : '')}
            onMouseEnter={() => { if (escolhendoFim) setSobre(d.br); }}
            onClick={() => tocar(d.br, d.doMes)}>
            <span>{d.dia}</span>
          </button>
        ))}
      </div>
      <div className="cli-pf-cal-legenda" aria-hidden="true">
        <span><i className="pag" />Pagamento</span><span><i className="ferias" />Férias</span><span><i className="volta" />Volta</span>
      </div>
    </div>
  );
}

/** o formulário de um pedido dentro da janela; cada mudança volta para quem abriu (que envia ao fechar com "Enviar")
 *  (13/11/2026: "melhore visualmente esses dois, principalmente a parte de programar férias"): as férias escolhem a pessoa
 *  por cartões (com o selo das férias de cada um), os dias em botões e mostram a conta (o pagamento, de quando a quando e a
 *  volta); a admissão tem a foto no alto, os campos em dois blocos e o prazo do eSocial pela data. */
/** o que está em andamento na ficha: o segundo clique no mesmo item não faz nada; fechar não interrompe o que já começou */
function useAndamento() {
  const emCurso = useRef(new Set<string>());
  const [ids, setIds] = useState<string[]>([]);
  // a ação começa no próprio clique (o recibo abre a aba na hora, senão o navegador bloqueia)
  const fazer = async (id: string, acao: () => Promise<void>) => {
    if (emCurso.current.has(id)) return;
    emCurso.current.add(id);
    setIds([...emCurso.current]);
    try { await acao(); } finally { emCurso.current.delete(id); setIds([...emCurso.current]); }
  };
  return { emAndamento: (id: string) => ids.includes(id), fazer };
}

/**
 * O registro em passos (02/12/2026: "nao gostei de como ficou a parte de registro"; escolhido "Em passos", como o Gusto e
 * o Deel): a pessoa, o documento, o contato e o endereço, e o trabalho, um de cada vez, com a barra no alto (o passo pronto
 * ganha o ✓). O que cada passo pede é só para o ✓; o Enviar continua conferindo tudo, como antes.
 */
const PASSOS_DA_ADMISSAO: readonly { rotulo: string; pede: readonly (keyof PedidoDeAdmissao)[] }[] = [
  { rotulo: 'A pessoa', pede: ['nome', 'cpf', 'nascimento', 'sexo', 'estadoCivil', 'racaCor', 'escolaridade', 'nascCidade', 'maeNome', 'nascUf'] },
  { rotulo: 'Documento', pede: ['rg', 'rgEmissao', 'rgOrgao', 'rgUf'] },
  { rotulo: 'Contato e endereço', pede: ['celular', 'cep', 'logradouro', 'numero', 'bairro', 'cidade', 'uf'] },
  { rotulo: 'O trabalho', pede: ['cargo', 'salario', 'inicio', 'contrato'] },
];
const passoPronto = (a: PedidoDeAdmissao, i: number) => PASSOS_DA_ADMISSAO[i].pede.every(k => String(a[k] ?? '').trim() !== '');

/** a barra dos passos do registro: o número (ou o ✓ do passo pronto) e o nome; tocar leva ao passo */
function BarraDosPassos({ passo, prontos, aoIr }: { passo: number; prontos: boolean[]; aoIr: (i: number) => void }) {
  return (
    <ol className="cli-pa-passos cli-largo" aria-label="Os passos do registro">
      {PASSOS_DA_ADMISSAO.map((x, i) => (
        <li key={x.rotulo} className={(i === passo ? 'agora' : '') + (prontos[i] ? ' pronto' : '')}>
          <button type="button" aria-current={i === passo ? 'step' : undefined} onClick={() => aoIr(i)}>
            <i aria-hidden="true">{prontos[i] && i !== passo ? <Icone nome="check" width={12} height={12} /> : i + 1}</i>
            <span>{x.rotulo}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** as opções do cadastro completo (26/11/2026), as mesmas que o robô lê para o RH NET */
const OPC = sci.integracao.OPCOES_DA_ADMISSAO;
const rotulos = (l: readonly (readonly [string, number])[]) => l.map(([r]) => r);
const UFS = [...sci.integracao.UFS];


export function FormDoPedido({ pedido, inicial, erro, nomes, equipe, hoje, aoMudar, cargos = [], passoInicial = 0, aoMudarPasso }: { pedido: Pedido; inicial: DadosDoPedido; erro: string; nomes: string[]; equipe: PessoaDasFerias[]; hoje: Date; aoMudar: (d: DadosDoPedido) => void; cargos?: string[]; passoInicial?: number; aoMudarPasso?: (i: number) => void }) {
  const [d, setD] = useState(inicial);
  const [passo, setPasso] = useState(passoInicial);
  const irAoPasso = (i: number) => { setPasso(i); aoMudarPasso?.(i); };
  // pelo valor de antes (duas mudanças seguidas não se atropelam)
  const mudar = (m: Partial<PedidoDeAdmissao & PedidoDeFerias & PedidoDeDemissao>) => setD(antes => { const novo = { ...antes, ...m } as DadosDoPedido; aoMudar(novo); return novo; });
  const a = d as PedidoDeAdmissao, f = d as PedidoDeFerias, x = d as PedidoDeDemissao;
  const funcionario = (valor: string) => (
    <div className="field cli-largo">
      <label>Funcionário</label>
      <CampoEscolha rotulo="Funcionário" valor={valor} opcoes={nomes} onMudar={v => mudar({ empregado: v })} />
    </div>
  );
  const escolhida = pedido === 'ferias' ? equipe.find(p => p.nome === f.empregado) : undefined;
  const sugestao = primeiraDataDasFerias(hoje);
  const contaF = pedido === 'ferias' ? contaDasFerias(f, hoje, escolhida?.limite) : null;
  const contaA = pedido === 'admissao' ? contaDaAdmissao(a, hoje) : null;
  return (
    <div className={'cli-app cli-janela cli-pedido' + (pedido === 'ferias' ? ' cli-pf' : pedido === 'admissao' ? ' cli-pa' : ' cli-pd')}>
      {pedido === 'admissao' && (
        <>
          <BarraDosPassos passo={passo} prontos={PASSOS_DA_ADMISSAO.map((_, i) => passoPronto(a, i))} aoIr={irAoPasso} />
          {passo === 0 && <>
          <div className="field cli-pa-dois"><label htmlFor="cli-nome">Nome completo</label><input id="cli-nome" type="text" value={a.nome} onChange={e => mudar({ nome: e.target.value })} placeholder="Como está no documento" /></div>
          <div className="field"><label htmlFor="cli-cpf">CPF</label><input id="cli-cpf" type="text" inputMode="numeric" value={a.cpf} onChange={e => mudar({ cpf: e.target.value })} placeholder="000.000.000-00" /></div>
          {/* (26/11/2026: "aqui os campos necessarios para a pre admissao") o que a pré-admissão do SCI pede a mais */}
          <div className="field"><label htmlFor="cli-nasc">Data de nascimento</label><CampoData id="cli-nasc" rotulo="Data de nascimento" valor={a.nascimento ?? ''} onMudar={v => mudar({ nascimento: v })} /></div>
          {/* (26/11/2026: "quero verificacao na tela de registro, que nao deixa nem passar") o cadastro completo que o RH NET
              exige para liberar; o Enviar só passa com tudo preenchido */}
          <div className="field"><label>Sexo</label><CampoEscolha rotulo="Sexo" valor={a.sexo ?? ''} opcoes={rotulos(OPC.sexo)} onMudar={v => mudar({ sexo: v })} /></div>
          <div className="field"><label>Estado civil</label><CampoEscolha rotulo="Estado civil" valor={a.estadoCivil ?? ''} opcoes={rotulos(OPC.estadoCivil)} onMudar={v => mudar({ estadoCivil: v })} /></div>
          <div className="field"><label>Raça/cor</label><CampoEscolha rotulo="Raça/cor" valor={a.racaCor ?? ''} opcoes={rotulos(OPC.racaCor)} onMudar={v => mudar({ racaCor: v })} /></div>
          <div className="field"><label>Escolaridade</label><CampoEscolha rotulo="Escolaridade" valor={a.escolaridade ?? ''} opcoes={rotulos(OPC.escolaridade)} onMudar={v => mudar({ escolaridade: v })} /></div>
          <div className="field"><label htmlFor="cli-nasc-cid">Cidade de nascimento</label><input id="cli-nasc-cid" type="text" value={a.nascCidade ?? ''} onChange={e => mudar({ nascCidade: e.target.value })} placeholder="Ex.: Montes Claros" /></div>
          <div className="field cli-pa-dois"><label htmlFor="cli-mae">Nome da mãe</label><input id="cli-mae" type="text" value={a.maeNome ?? ''} onChange={e => mudar({ maeNome: e.target.value })} placeholder="Como está no documento" /></div>
          <div className="field"><label>UF de nascimento</label><CampoEscolha rotulo="UF de nascimento" valor={a.nascUf ?? ''} opcoes={UFS} onMudar={v => mudar({ nascUf: v })} /></div>
          </>}
          {passo === 1 && <>
          <div className="field"><label htmlFor="cli-rg">RG</label><input id="cli-rg" type="text" value={a.rg ?? ''} onChange={e => mudar({ rg: e.target.value })} placeholder="Número do RG" /></div>
          <div className="field"><label htmlFor="cli-rg-emi">Emissão do RG</label><CampoData id="cli-rg-emi" rotulo="Emissão do RG" valor={a.rgEmissao ?? ''} onMudar={v => mudar({ rgEmissao: v })} /></div>
          <div className="field"><label htmlFor="cli-rg-org">Órgão emissor</label><input id="cli-rg-org" type="text" value={a.rgOrgao ?? ''} onChange={e => mudar({ rgOrgao: e.target.value.toUpperCase() })} placeholder="Ex.: SSP" /></div>
          <div className="field"><label>UF do RG</label><CampoEscolha rotulo="UF do RG" valor={a.rgUf ?? ''} opcoes={UFS} onMudar={v => mudar({ rgUf: v })} /></div>
          <div className="field"><label htmlFor="cli-pis">PIS <span className="cli-pf-opc">opcional</span></label><input id="cli-pis" type="text" inputMode="numeric" value={a.pis ?? ''} onChange={e => mudar({ pis: e.target.value })} placeholder="000.00000.00-0" /></div>
          </>}
          {passo === 2 && <>
          <div className="field"><label htmlFor="cli-cel">Celular</label><input id="cli-cel" type="tel" inputMode="tel" value={a.celular ?? ''} onChange={e => mudar({ celular: e.target.value })} placeholder="(38) 99999-9999" /></div>
          <div className="field"><label htmlFor="cli-cep">CEP</label><input id="cli-cep" type="text" inputMode="numeric" value={a.cep ?? ''} onChange={e => mudar({ cep: e.target.value })} placeholder="00000-000" /></div>
          <div className="field"><label>Tipo</label><CampoEscolha rotulo="Tipo de logradouro" valor={a.logradouroTipo ?? 'Rua'} opcoes={rotulos(OPC.logradouro)} onMudar={v => mudar({ logradouroTipo: v })} /></div>
          <div className="field cli-pa-dois"><label htmlFor="cli-log">Rua</label><input id="cli-log" type="text" value={a.logradouro ?? ''} onChange={e => mudar({ logradouro: e.target.value })} placeholder="Ex.: Doutor Santos" /></div>
          <div className="field"><label htmlFor="cli-num">Número</label><input id="cli-num" type="text" value={a.numero ?? ''} onChange={e => mudar({ numero: e.target.value })} placeholder="Ex.: 100 ou S/N" /></div>
          <div className="field"><label htmlFor="cli-comp">Complemento <span className="cli-pf-opc">opcional</span></label><input id="cli-comp" type="text" value={a.complemento ?? ''} onChange={e => mudar({ complemento: e.target.value })} placeholder="Apto, casa, fundos…" /></div>
          <div className="field"><label htmlFor="cli-bairro">Bairro</label><input id="cli-bairro" type="text" value={a.bairro ?? ''} onChange={e => mudar({ bairro: e.target.value })} /></div>
          <div className="field"><label htmlFor="cli-cid">Cidade</label><input id="cli-cid" type="text" value={a.cidade ?? ''} onChange={e => mudar({ cidade: e.target.value })} placeholder="Ex.: Montes Claros" /></div>
          <div className="field"><label>UF</label><CampoEscolha rotulo="UF do endereço" valor={a.uf ?? ''} opcoes={UFS} onMudar={v => mudar({ uf: v })} /></div>
          </>}
          {passo === 3 && <>
          {/* (26/11/2026: "funcao selecionavel puxando do rh net pois os cargos sao variaveis e criados por empresa") com os
              cargos da empresa no sistema de folha, escolhe da lista (só os do SCI) */}
          {cargos.length > 0 ? (
            <div className="field">
              <label>Cargo</label>
              {/* (26/11/2026: "tira a parte de escrever", "e apenas para puxar o que ja foi cadastrado no sci") só os cargos do SCI */}
              <CampoEscolha rotulo="Cargo" valor={cargos.includes(a.cargo) ? a.cargo : ''} opcoes={cargos} onMudar={v => mudar({ cargo: v })} />
            </div>
          ) : (
            <div className="field"><label htmlFor="cli-cargo">Cargo</label><input id="cli-cargo" type="text" value={a.cargo} onChange={e => mudar({ cargo: e.target.value })} placeholder="Ex.: Auxiliar administrativo" /></div>
          )}
          <div className="field">
            <label>Recebe</label>
            <CampoEscolha rotulo="Recebe" valor={a.recebePor || RECEBE_POR[0]} opcoes={RECEBE_POR} onMudar={v => mudar({ recebePor: v })} />
          </div>
          <div className="field"><label htmlFor="cli-sal">Salário</label><input id="cli-sal" type="text" inputMode="decimal" value={a.salario} onChange={e => mudar({ salario: e.target.value })} placeholder="R$ 2.000,00" /></div>
          <div className="field"><label htmlFor="cli-inicio">Primeiro dia</label><CampoData id="cli-inicio" rotulo="Primeiro dia" valor={a.inicio} onMudar={v => mudar({ inicio: v })} /></div>
          <div className="field">
            <label>Contrato</label>
            <CampoEscolha rotulo="Contrato" valor={a.contrato} opcoes={CONTRATOS} onMudar={v => mudar({ contrato: v })} />
          </div>
          <div className="field"><label htmlFor="cli-horas">Horas por semana</label><input id="cli-horas" type="text" inputMode="numeric" value={a.horasSemana ?? '44'} onChange={e => mudar({ horasSemana: e.target.value.replace(/[^\d,]/g, '') })} placeholder="44" /></div>
          <div className="field"><label>Trabalha à noite (22h às 5h)?</label><CampoEscolha rotulo="Trabalha à noite" valor={a.noturno ?? 'Não'} opcoes={['Não', 'Sim']} onMudar={v => mudar({ noturno: v })} /></div>
          {contaA ? (
            <ul className="cli-pf-resumo cli-largo">
              <PassoDoResumo icone="clock" rotulo="Registro no eSocial até" valor={contaA.registrarAte} detalhe="um dia antes do primeiro dia" />
              {contaA.experiencia && <PassoDoResumo icone="calendar" rotulo="Contrato de experiência" valor={contaA.experiencia} />}
            </ul>
          ) : <p className="cli-pf-vazio cli-largo"><Icone nome="ajuda" width={15} height={15} />O eSocial pede o registro até um dia antes do primeiro dia de trabalho.</p>}
          {contaA?.aviso && <p className="cli-pf-aviso cli-largo"><Icone nome="alert" width={15} height={15} />{contaA.aviso}</p>}
          <div className="field cli-largo"><label htmlFor="cli-obs">Horário, vale-transporte e outros detalhes <span className="cli-pf-opc">opcional</span></label><textarea id="cli-obs" rows={2} value={a.observacoes} onChange={e => mudar({ observacoes: e.target.value })} placeholder="Ex.: seg a sex, 8h às 17h; usa 2 conduções por dia" /></div>
          </>}
          {/* Voltar e Continuar; no último passo, o lembrete do Enviar */}
          <div className="cli-pa-navegar cli-largo">
            {passo > 0 ? <button type="button" className="btn btn-outline" onClick={() => irAoPasso(passo - 1)}><Icone nome="chevronLeft" width={16} height={16} />Voltar</button> : <span />}
            <span className="hint">Passo {passo + 1} de {PASSOS_DA_ADMISSAO.length}</span>
            {passo < PASSOS_DA_ADMISSAO.length - 1
              ? <button type="button" className="btn btn-primary" onClick={() => irAoPasso(passo + 1)}>Continuar<Icone nome="chevronRight" width={16} height={16} /></button>
              : <span className="hint cli-pa-fim">{PASSOS_DA_ADMISSAO.every((_, i) => passoPronto(a, i)) ? 'Tudo pronto: é só enviar.' : 'Falta preencher os passos sem ✓.'}</span>}
          </div>
        </>
      )}
      {pedido === 'ferias' && (
        <>
          {/* (13/11/2026: "não quero scroll para baixo") tudo numa tela só: as pessoas em fichas numa linha, o calendário à
              esquerda e, à direita, os dias, a conta, os avisos e o 13º; a data se escolhe só no calendário */}
          <div className="cli-largo cli-pf-quem">
            {equipe.length ? (
              <div className="cli-pf-fichas" role="radiogroup" aria-label="Quem vai sair de férias">
                {equipe.map(p => (
                  <button key={p.nome} type="button" role="radio" aria-checked={f.empregado === p.nome} title={p.nome + (p.rotulo ? ' · ' + p.rotulo : '')}
                    className={'cli-pf-ficha' + (f.empregado === p.nome ? ' sel' : '')} onClick={() => mudar({ empregado: p.nome })}>
                    <Avatar nome={p.nome} tamanho={24} />
                    <span>{nomeCurto(p.nome)}</span>
                    {p.rotulo && <i className={'cli-pf-ficha-ponto t-' + p.tom} aria-label={p.rotulo} />}
                  </button>
                ))}
              </div>
            ) : <p className="hint">Nenhum funcionário ativo no registro.</p>}
            <p className="cli-pf-sobre">
              {escolhida
                ? <>{escolhida.rotulo && <span className={'cli-eq-ferias t-' + escolhida.tom}>{escolhida.rotulo}</span>}<span>{escolhida.texto || escolhida.nome}</span></>
                : <span>Escolha quem vai sair de férias.</span>}
            </p>
          </div>
          <div className="cli-pf-quando cli-largo">
            <CalendarioDasFerias pedido={f} hoje={hoje} aoMarcar={m => mudar(m)} />
            <div className="cli-pf-lado">
              {/* sem rótulo em cima (13/11/2026: "fica desalinhado"): os botões começam na altura do calendário */}
              <div className="field">
                <div className="cli-pf-dias" role="radiogroup" aria-label="Quantos dias de férias (ou marque o último dia no calendário)">
                  {DIAS.map(o => (
                    <button key={o} type="button" role="radio" aria-checked={f.dias === o} className={'cli-pf-dia' + (f.dias === o ? ' sel' : '')} onClick={() => mudar({ dias: o })}>
                      <b>{ROTULO_DOS_DIAS[o].n}</b><span>{ROTULO_DOS_DIAS[o].t}</span>
                    </button>
                  ))}
                </div>
              </div>
              {contaF ? (
                <ul className="cli-pf-resumo">
                  <PassoDoResumo icone="dinheiro" rotulo="Pagamento até" valor={contaF.pagarAte} />
                  <PassoDoResumo icone="calendar" rotulo={'De férias · ' + contaF.dias + ' dias' + (contaF.vende ? ' (vende ' + contaF.vende + ')' : '')} valor={contaF.de + ' a ' + contaF.ate} />
                  <PassoDoResumo icone="checkCircle" rotulo="Volta ao trabalho" valor={contaF.volta} />
                </ul>
              ) : (
                <div className="cli-pf-vazio">
                  <span>Marque no calendário o primeiro e o último dia, como numa reserva de hotel.</span>
                  <button type="button" className="cli-pf-sugestao" onClick={() => mudar({ inicio: sugestao })}>
                    <Icone nome="lampada" width={14} height={14} /><span>Sugestão: <b>{sugestao.slice(0, 5)}</b>, a primeira segunda com 30 dias de aviso</span>
                  </button>
                </div>
              )}
              {!!contaF?.avisos.length && (
                <div className="cli-pf-aviso" role="note">
                  <Icone nome="alert" width={14} height={14} />
                  {contaF.avisos.length === 1 ? <span>{contaF.avisos[0]}</span> : <ul>{contaF.avisos.map(t => <li key={t}>{t}</li>)}</ul>}
                </div>
              )}
              <label className="cli-pf-chave">
                <input type="checkbox" role="switch" checked={f.adiantar13} onChange={e => mudar({ adiantar13: e.target.checked })} />
                <span className="cli-pf-chave-trilho" aria-hidden="true" />
                <span className="cli-pf-chave-txt"><b>Adiantar metade do 13º</b><span className="hint">Paga junto com as férias</span></span>
              </label>
            </div>
          </div>
        </>
      )}
      {pedido === 'demissao' && (
        <>
          {/* (23/11/2026: "se a pessoa nao entender, como ela vai preencher isso?") o motivo em cartões, cada um com a frase
              do que é; o aviso prévio só quando cabe no motivo, com a explicação do escolhido; e o "Ainda não sei" */}
          {funcionario(x.empregado)}
          <div className="field cli-largo">
            <span className="cli-sol-form-rotulo" id="cli-motivo">Por que a pessoa vai sair?</span>
            <div className="cli-dm-motivos" role="radiogroup" aria-labelledby="cli-motivo">
              {MOTIVOS_DA_DEMISSAO.map(m => (
                <button key={m.valor} type="button" role="radio" aria-checked={x.motivo === m.valor} className={'cli-dm-motivo' + (x.motivo === m.valor ? ' sel' : '')}
                  onClick={() => mudar({ motivo: m.valor, aviso: avisosDoMotivo(m.valor).includes(x.aviso) ? x.aviso : avisosDoMotivo(m.valor)[0] ?? '' })}>
                  <span className="cli-dm-marca" aria-hidden="true" />
                  <span className="cli-dm-txt"><b>{m.titulo}</b><span>{m.explica}</span></span>
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor="cli-ud">Último dia de trabalho</label>
            <CampoData id="cli-ud" rotulo="Último dia de trabalho" valor={x.ultimoDia} onMudar={v => mudar({ ultimoDia: v })} />
            <span className="hint cli-dm-dica">{x.aviso === 'Trabalhado' ? 'O último dia do aviso.' : 'O último dia em que a pessoa vai trabalhar.'} Não tem certeza? Ponha a data mais provável.</span>
          </div>
          {avisosDoMotivo(x.motivo).length > 0 && (
            <div className="field">
              <span className="cli-sol-form-rotulo" id="cli-aviso">Aviso prévio</span>
              <span className="cli-sol-prioridade cli-dm-avisos" role="radiogroup" aria-labelledby="cli-aviso">
                {avisosDoMotivo(x.motivo).map(a => <button key={a} type="button" role="radio" aria-checked={x.aviso === a} className={x.aviso === a ? 'on' : ''} onClick={() => mudar({ aviso: a })}>{a}</button>)}
              </span>
              {AVISOS_DA_DEMISSAO[x.aviso] && <span className="hint cli-dm-dica">{AVISOS_DA_DEMISSAO[x.aviso]}</span>}
            </div>
          )}
          <div className="field cli-largo"><label htmlFor="cli-dm-obs">Quer contar mais alguma coisa? <span className="cli-pf-opc">opcional</span></label><textarea id="cli-dm-obs" rows={2} value={x.observacoes} onChange={e => mudar({ observacoes: e.target.value })} placeholder="Ex.: ele vai tirar as férias vencidas antes; já conversamos com ele" /></div>
        </>
      )}
      {erro && <p className="cli-erro cli-largo" role="alert">{erro}</p>}
    </div>
  );
}

type VM = ReturnType<typeof useDp>;
type Doc = VM['funcionarios'][number]['docs'][number];

/** Uma linha de documento, na folha e na ficha: o ícone pelo tipo, o nome (tocar abre a visualização) e o Baixar. */
function LinhaDoDocumento({ d, sub, vm }: { d: Doc; sub: string; vm: VM }) {
  const abrindo = vm.vista.abrindo === d.id;
  return (
    <li className="cli-reg-doc cli-rg-doc">
      <IconeDoArquivo formato={d.formato} tamanho={32} />
      {d.podeBaixar ? (
        <button type="button" className="cli-reg-doc-txt cli-biblioteca-abrir" disabled={abrindo} onClick={() => vm.verDoc(d.id)} title={'Ver ' + d.nome}>
          <b>{d.nome}</b>
          {(abrindo || sub) && <span className="hint">{abrindo ? 'Abrindo…' : sub}</span>}
        </button>
      ) : (
        <span className="cli-reg-doc-txt">
          <b>{d.nome}</b>
          <span className="hint">Grande demais: peça ao escritório</span>
        </span>
      )}
      {d.podeBaixar && <button type="button" className="icon-btn cli-rg-baixar" title="Baixar" aria-label={'Baixar ' + d.nome} disabled={vm.baixando === d.id} onClick={() => vm.baixar(d.id)}><Icone nome="download" width={17} height={17} /></button>}
    </li>
  );
}

/** a situação: a bolinha na cor do aviso e o texto, sem fundo */
const Situacao = ({ tom, children }: { tom: string; children: ReactNode }) => <span className={'cli-eq-ferias cli-rg-ponto t-' + tom}>{children}</span>;

/** a linha da equipe: o rosto, o nome e as colunas. O rótulo do dado só aparece quando não é o do cabeçalho da coluna */
function LinhaDaPessoa({ nome, sub, selo, tempo, coluna, valor, onAbrir }: { nome: string; sub: string; selo?: { rotulo: string; tom: string } | null; tempo: { rotulo: string; valor: string }; coluna: string; valor: { rotulo: string; valor: string | number }; onAbrir: () => void }) {
  const dado = (d: { rotulo: string; valor: string | number }, daColuna: string, classe: string) => (
    <span className={'cli-rg-dado ' + classe}><small className={d.rotulo === daColuna ? 'sr-only' : undefined}>{d.rotulo} </small>{typeof d.valor === 'number' ? <span><Reais v={d.valor} /></span> : <span>{d.valor}</span>}</span>
  );
  return (
    <li>
      <button type="button" className="cli-q-linha cli-eq-cartao cli-rg-pessoa" aria-haspopup="dialog" onClick={onAbrir}>
        <Avatar nome={nome} tamanho={36} />
        <span className="cli-q-nome"><b>{nome}</b><small>{sub}</small></span>
        <span className="cli-rg-selo">{selo && <Situacao tom={selo.tom}>{selo.rotulo}</Situacao>}</span>
        {dado(tempo, coluna, 'tempo')}
        {dado(valor, 'Salário', 'valor')}
      </button>
    </li>
  );
}

interface AcaoDaFicha { rotulo: string; classe?: string; fazer: () => void }

/** A ficha (28/12/2026, pela referência da Attio): entra pela direita por cima da lista, com o nome e as ações no alto e os dados em
 *  linhas. Fecha no ×, no Esc e fora dela, e o foco volta para a linha (useJanela). A ação roda depois que ela saiu. */
function PainelDaPessoa({ nome, cargo, acoes, aoFechar, children }: { nome: string; cargo: string; acoes: AcaoDaFicha[]; aoFechar: () => void; children: ReactNode }) {
  const fundo = useRef<HTMLDivElement>(null), painel = useRef<HTMLDivElement>(null), saindo = useRef(false);
  const sair = (depois?: () => void) => {
    if (saindo.current) return;
    saindo.current = true;
    const fim = () => { aoFechar(); depois?.(); };
    if (!animacoesPedidas() || !fundo.current || !painel.current) { fim(); return; }
    const jeito = { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' as const };
    fundo.current.animate([{ opacity: 1 }, { opacity: 0 }], jeito);
    void painel.current.animate([{ translate: '0 0' }, { translate: '100% 0' }], jeito).finished.catch(() => undefined).then(fim);
  };
  useJanela(painel, () => sair());
  useLayoutEffect(() => {
    if (!animacoesPedidas()) return;
    const a = painel.current?.animate([{ translate: '100% 0' }, { translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    return () => a?.cancel();
  }, []);
  return createPortal(
    <div ref={fundo} className="modal-overlay cli-fp-fundo" data-entrada-propria="" data-saida-propria="" data-fecha-fora="" onMouseDown={e => { if (e.target === e.currentTarget) sair(); }}>
      <div ref={painel} className="cli-app cli-fp" role="dialog" aria-modal="true" aria-labelledby="cli-fp-nome">
        <header className="cli-fp-topo">
          <div className="cli-fp-quem">
            <Avatar nome={nome} tamanho={52} />
            <div><h2 id="cli-fp-nome">{nome}</h2><p>{cargo}</p></div>
            <BotaoFechar className="cli-fp-fechar" onClick={() => sair()} />
          </div>
          {acoes.length > 0 && <div className="cli-fp-acoes">{acoes.map(a => <button key={a.rotulo} type="button" className={'cli-q-pilula ' + (a.classe ?? '')} onClick={() => sair(a.fazer)}>{a.rotulo}</button>)}</div>}
        </header>
        <div className="cli-fp-corpo">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** um grupo da ficha; com muita coisa, recolhido */
function Grupo({ titulo, n, children }: { titulo: string; n: number; children: ReactNode }) {
  if (!n) return null;
  return n > 5
    ? <details className="cli-fp-grupo cli-rg-detalhes"><summary><Icone nome="chevronRight" width={15} height={15} />{titulo}<small>{n}</small></summary>{children}</details>
    : <section className="cli-fp-grupo"><h3>{titulo}</h3>{children}</section>;
}

/** (27/11/2026: "faz puxar o recibo de pró-labore pelo sci report") os recibos da pessoa (pró-labore, salário, férias, 13º) */
function RecibosDaPessoa({ recibos, onAbrir }: { recibos: { id: string; nome: string; quando: string }[]; onAbrir: (id: string) => Promise<void> }) {
  const { emAndamento, fazer } = useAndamento();
  return (
    <Grupo titulo="Recibos" n={recibos.length}>
      <ul className="cli-reg-docs">
        {recibos.map(r => (
          <li key={r.id} className="cli-recibo">
            <span className="cli-recibo-nome"><b>{r.nome}</b><span className="hint">{r.quando}</span></span>
            <button type="button" className="cli-q-pilula pequena" aria-label={'Ver ' + r.nome + ' de ' + r.quando} disabled={emAndamento(r.id)} onClick={() => void fazer(r.id, () => onAbrir(r.id))}>{emAndamento(r.id) ? 'Abrindo…' : 'Ver'}</button>
          </li>
        ))}
      </ul>
    </Grupo>
  );
}

/** um dado da ficha: o rótulo à esquerda, o valor à direita */
const Dado = ({ rotulo, sub, children }: { rotulo: string; sub?: string; children: ReactNode }) => <div><dt>{rotulo}</dt><dd>{children}{sub && <small>{sub}</small>}</dd></div>;
/** "há 5 anos"; quem entrou agora, "este mês" */
const haQuanto = (tempo: string) => (!tempo || tempo === 'este mês' ? tempo : 'há ' + tempo);

function DataDoDp({ d }: { d: VM['calendario']['datas'][number] }) {
  return (
    <li className={'cli-q-linha cli-rg-data' + (d.passou ? ' passou' : '')}>
      <span className="cli-rg-dia"><b>{d.dia || '•'}</b><small>{d.semana}</small></span>
      <span className="cli-q-nome"><b>{d.titulo}</b><small>{d.detalhe}</small></span>
    </li>
  );
}

export function DepartamentoPessoal(props: DaCasca) {
  const vm = useDp(props);
  const { modal } = useRetorno();
  const [aberta, setAberta] = useState('');
  const [detalhes, setDetalhes] = useState(false);

  const rascunho = useRef<PedidoDeAdmissao | null>(null);
  /** abre a janela do pedido; se faltar algo, abre de novo com o que já foi preenchido e o aviso */
  const abrirPedido = async (pedido: Pedido, dados: DadosDoPedido, erro = '', passoInicial = 0): Promise<void> => {
    let atual = dados;
    let passo = passoInicial;
    const enviar = await modal<boolean>({
      titulo: pedido === 'admissao' && (dados as PedidoDeAdmissao).idNoRhNet ? 'Completar o cadastro e liberar' : TITULO[pedido],
      corpo: <FormDoPedido pedido={pedido} inicial={dados} erro={erro} nomes={vm.nomes} equipe={vm.equipeDasFerias} hoje={vm.hoje} cargos={vm.cargos} aoMudar={d => { atual = d; }} passoInicial={passoInicial} aoMudarPasso={i => { passo = i; }} />,
      botoes: [{ rotulo: pedido === 'admissao' ? ((dados as PedidoDeAdmissao).idNoRhNet ? 'Liberar admissão completa' : 'Liberar admissão preliminar') : 'Enviar ao escritório', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
    });
    // fechou sem enviar (um toque fora da janela): a admissão nova volta preenchida; só na memória, por ter o CPF (28/12/2026)
    const admissaoNova = pedido === 'admissao' && !(atual as PedidoDeAdmissao).idNoRhNet;
    if (!enviar) { if (admissaoNova) rascunho.current = atual as PedidoDeAdmissao; return; }
    const problema = await vm.pedir(pedido, atual, true);
    if (!problema && admissaoNova) rascunho.current = null;
    // abre de novo no primeiro passo sem ✓; com todos prontos, no passo em que estava
    if (problema) {
      const falta = pedido === 'admissao' ? PASSOS_DA_ADMISSAO.findIndex((_, i) => !passoPronto(atual as PedidoDeAdmissao, i)) : -1;
      await abrirPedido(pedido, atual, problema, falta >= 0 ? falta : passo);
    }
  };

  const fechar = () => setAberta('');
  /** a ficha de quem está nas guias do FGTS */
  const ficha = (f: VM['funcionarios'][number]) => {
    const ferias = f.ativo ? vm.ferias.find(x => x.id === f.id) : undefined;
    const fora = f.ativo ? f.afastado : f.situacao;
    return (
      <PainelDaPessoa nome={f.nome} cargo={f.cargoOuFuncao} aoFechar={fechar} acoes={[
        ...(f.ativo ? [{ rotulo: 'Programar férias', classe: 'principal', fazer: () => void abrirPedido('ferias', vm.novasFerias(f.nome)) }] : []),
        // a solicitação já vai com o nome da pessoa (atestado, mudança de dado)
        { rotulo: 'Abrir solicitação', fazer: () => props.irPara('chamados', { novoChamado: { tipo: 'outro', titulo: 'Sobre ' + f.nome } }) },
        ...(f.ativo ? [{ rotulo: 'Demitir', classe: 'cli-fp-demitir', fazer: () => void abrirPedido('demissao', vm.novaDemissao(f.nome)) }] : []),
      ]}>
        <dl className="cli-fp-dados">
          {fora && <Dado rotulo="Situação"><Situacao tom="neutro">{fora}</Situacao></Dado>}
          {f.salarioBase != null ? <Dado rotulo="Salário"><span><Reais v={f.salarioBase} /></span></Dado>
            : f.remuneracao != null && <Dado rotulo={'Remuneração' + (vm.competencia && f.ativo ? ' de ' + vm.competencia : '')}><span><Reais v={f.remuneracao} /></span></Dado>}
          {f.liquido != null && <Dado rotulo="Último líquido"><span><Reais v={f.liquido} /></span></Dado>}
          {ferias && <Dado rotulo="Férias" sub={ferias.resto}><Situacao tom={ferias.tom}>{ferias.frase}</Situacao></Dado>}
          <Dado rotulo={f.admissao ? 'Admissão' : 'No registro desde'} sub={haQuanto(f.tempo)}>{f.admissao || f.desde || '—'}</Dado>
          {f.matricula && <Dado rotulo="Matrícula">{f.matricula}</Dado>}
          <Dado rotulo="CPF">{f.cpf || '—'}</Dado>
        </dl>
        <RecibosDaPessoa recibos={f.recibos} onAbrir={vm.abrirRecibo} />
        <Grupo titulo="Documentos" n={f.docs.length}><ul className="cli-reg-docs">{f.docs.map(d => <LinhaDoDocumento key={d.id} d={d} sub={d.detalhe} vm={vm} />)}</ul></Grupo>
      </PainelDaPessoa>
    );
  };
  /** (26/11/2026: "nao tem como abrir o funcionario com click") a ficha de quem veio do sistema de folha (RH NET), sem salário; na
   *  admissão não liberada, a própria empresa completa e libera */
  const fichaDoRh = (c: VM['rhnet'][number]) => (
    <PainelDaPessoa nome={c.nome} cargo={c.tipo} aoFechar={fechar}
      acoes={c.podeCompletar ? [{ rotulo: 'Completar e liberar', classe: 'principal', fazer: () => void abrirPedido('admissao', vm.completarAdmissao({ id: c.id, nome: c.nome, entrada: c.pe.entrada })) }] : []}>
      <dl className="cli-fp-dados">
        {c.selo && <Dado rotulo="Situação"><Situacao tom={c.selo.tom}>{c.situacao}</Situacao></Dado>}
        <Dado rotulo="Entrada" sub={haQuanto(c.tempo)}>{c.pe.entrada}</Dado>
        <Dado rotulo="CPF">{c.cpf}</Dado>
      </dl>
      <p className="cli-fp-nota">{c.explica}{c.podeCompletar && ' Falta completar o cadastro: preencha tudo e libere.'}</p>
      <RecibosDaPessoa recibos={c.recibos} onAbrir={vm.abrirRecibo} />
    </PainelDaPessoa>
  );
  const pessoaAberta = vm.funcionarios.find(f => f.id === aberta), doRhAberto = vm.rhnet.find(c => c.id === aberta);

  /** ← e → andam pelas abas */
  const andarNasAbas = (e: KeyboardEvent<HTMLElement>) => {
    const passo = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    const ids = vm.abas.map(x => x.id), nova = ids[(ids.indexOf(vm.aba) + passo + ids.length) % ids.length];
    vm.escolherAba(nova);
    e.currentTarget.querySelector<HTMLElement>('[data-aba="' + nova + '"]')?.focus();
  };

  const { ativos, vencendo, socios } = vm.numeros;
  // um número só: quem está na lista (só com o sócio do RH NET, ele)
  const [quantos, unidade]: [number, string] = vm.mostrarSaidas ? [vm.saidas, vm.saidas === 1 ? 'inativo' : 'inativos']
    : ativos || !socios ? [ativos, ativos === 1 ? 'ativo' : 'ativos'] : [socios, socios === 1 ? 'sócio no pró-labore' : 'sócios no pró-labore'];
  const colunaDoTempo = vm.mostrarSaidas ? 'Saiu em' : 'Registrado há';
  const temSelo = [...vm.funcionarios, ...vm.rhnet].some(x => x.selo);
  const custo = vm.custoDoMes, h = custo?.holerite;
  const datasQueVem = vm.calendario.datas.filter(d => !d.passou), datasQuePassaram = vm.calendario.datas.filter(d => d.passou);
  // o próximo compromisso (o dia inteiro: o FGTS e o INSS vencem juntos)
  const proximo = datasQueVem[0]?.dia ? datasQueVem[0] : null;
  const doProximo = proximo ? datasQueVem.filter(d => d.dia === proximo.dia) : [], depois = datasQueVem.slice(doProximo.length);
  return (
    <>
      <div className="cli-rg-cabeca">
        <div className="cli-titulo"><div><MarcaDaTela /><h1 className="page-title">RH</h1><AjudaDaTela /></div></div>
        <div className="cli-rh-barra">
          <Pilulas itens={[
            { id: 'admissao', rotulo: 'Solicitar admissão', icone: 'plus', classe: 'btn-primary', onClick: () => void abrirPedido('admissao', rascunho.current ?? vm.novaAdmissao()) },
            // na aba Férias, cada pessoa já tem o Programar
            ...(vm.aba === 'ferias' && vm.ferias.length ? [] : [{ id: 'ferias', rotulo: 'Programar férias', icone: 'calendar' as const, onClick: () => void abrirPedido('ferias', vm.novasFerias()) }]),
          ]} />
        </div>
      </div>

      <div className="cli-rg-barra">
        <nav className="cli-fat-abas cli-rg-abas" role="tablist" aria-label="Partes do RH" onKeyDown={andarNasAbas}>
          {vm.abas.map(x => (
            <button key={x.id} id={'cli-rg-aba-' + x.id} type="button" role="tab" data-aba={x.id} aria-selected={vm.aba === x.id} aria-controls="cli-rg-painel" tabIndex={vm.aba === x.id ? 0 : -1} className={'cli-fat-aba' + (vm.aba === x.id ? ' ativa' : '')} onClick={() => vm.escolherAba(x.id)}>
              {x.rotulo}{x.conta > 0 && <span className="cli-aba-conta" title="Férias vencendo">{x.conta}</span>}
            </button>
          ))}
        </nav>
        {/* um mês só para a aba Folha: o custo e os documentos mudam juntos */}
        {vm.aba === 'folha' && vm.meses.length > 1 && <span className="cli-biblioteca-mes-campo cli-rg-mes"><CampoEscolha rotulo="Mês da folha" valor={vm.mes} opcoes={vm.meses} onMudar={vm.mudarMes} /></span>}
      </div>

      <div id="cli-rg-painel" className="cli-q-grade cli-rg-painel" role="tabpanel" aria-labelledby={'cli-rg-aba-' + vm.aba}>
        {/* a equipe (28/12/2026, pela referência da Attio): a tabela de borda a borda; tocar na pessoa abre a ficha por cima */}
        {vm.aba === 'equipe' && <Quadro className="largo cli-reg-equipe">
          {vm.temFuncionarios || vm.temRhNet ? (
            <>
              <div className="cli-rg-alto">
                <Valor v={String(quantos)} unidade={unidade} />
                {/* o número das férias leva à aba Férias e já abre o pedido de quem tem mais pressa (23/11/2026) */}
                {vencendo > 0 && !vm.mostrarSaidas && <button type="button" className="cli-rg-vencendo" onClick={() => { vm.escolherAba('ferias'); void abrirPedido('ferias', vm.novasFerias(vm.primeiraParaTirar)); }}>{vencendo} com férias vencendo<Icone nome="chevronRight" width={14} height={14} /></button>}
                {/* a busca e o filtro só com funcionário pelas guias (só com o sócio do RH NET, não há o que filtrar) */}
                {vm.temFuncionarios && <div className="cli-rg-procurar">
                  {vm.saidas > 0 && <div className="cli-rg-filtro" role="group" aria-label="Quem mostrar">
                    <button type="button" aria-pressed={!vm.mostrarSaidas} onClick={vm.verAtivos}>Ativos</button>
                    <button type="button" aria-pressed={vm.mostrarSaidas} onClick={vm.verSaidas}>Inativos</button>
                  </div>}
                  <label className="cli-busca cli-reg-busca">
                    <Icone nome="search" width={17} height={17} />
                    <input type="text" value={vm.busca} onChange={e => vm.mudarBusca(e.target.value)} placeholder="Nome, CPF ou matrícula" aria-label="Buscar funcionário" />
                  </label>
                </div>}
              </div>
              {vm.funcionarios.length || vm.rhnet.length ? <div className={'cli-rg-tabela' + (temSelo ? '' : ' sem-selo')}>
                <div className="cli-rg-cabecalho" aria-hidden="true"><span>Pessoa</span><span className="cli-rg-selo">Situação</span><span>{colunaDoTempo}</span><span>Salário</span></div>
                <ListaDoQuadro>
                  {vm.funcionarios.map(f => <LinhaDaPessoa key={f.id} nome={f.nome} sub={f.cargoOuFuncao} selo={f.selo} coluna={colunaDoTempo} onAbrir={() => setAberta(f.id)}
                    tempo={{ rotulo: f.pe.rotuloDoTempo, valor: f.pe.tempo }} valor={{ rotulo: f.pe.rotulo, valor: f.pe.salario }} />)}
                  {/* (25/11/2026) quem está no sistema de folha da SCI (RH NET): a mesma linha, sem o salário */}
                  {vm.rhnet.map(c => <LinhaDaPessoa key={c.id} nome={c.nome} sub={c.tipo} selo={c.selo} coluna={colunaDoTempo} onAbrir={() => setAberta(c.id)}
                    tempo={{ rotulo: c.pe.rotulo, valor: c.pe.valor }} valor={{ rotulo: 'Entrada', valor: c.pe.entrada }} />)}
                </ListaDoQuadro>
              </div> : <p className="cli-rg-ninguem">{vm.busca ? <>Ninguém com esse nome. <button type="button" className="cli-link-mini" onClick={() => vm.mudarBusca('')}>Limpar a busca</button></>
                : vm.mostrarSaidas ? 'Nenhum funcionário inativo.' : 'Nenhum funcionário ativo.'}</p>}
            </>
          ) : <Vazio icone="equipe" titulo="Nenhum funcionário no registro" texto="Os funcionários aparecem aqui quando o escritório faz o registro deles." />}
        </Quadro>}

        {/* as férias de cada um (13/11/2026): a mais urgente primeiro, com o prazo enchendo até o limite */}
        {vm.aba === 'ferias' && <Quadro className="largo cli-fe">
          {vm.ferias.length ? (
            <ListaDoQuadro>
              {vm.ferias.map(x => (
                <li key={x.id} className="cli-q-linha cli-fe-linha">
                  <Avatar nome={x.nome} tamanho={38} />
                  <span className="cli-q-nome"><b>{x.nome}</b><small>{x.frase}</small></span>
                  <span className={'cli-rg-prazo t-' + x.tom} aria-hidden="true"><i style={{ width: x.passou + '%' }} /></span>
                  <Situacao tom={x.tom}>{x.falta}</Situacao>
                  <span className="cli-rg-acao">{x.podeProgramar && <button type="button" className="btn cli-q-pilula pequena" aria-label={'Programar férias de ' + x.nome} onClick={() => void abrirPedido('ferias', vm.novasFerias(x.nome))}>Programar</button>}</span>
                </li>
              ))}
            </ListaDoQuadro>
          ) : <Vazio icone="calendar" titulo={vm.ativosN ? 'As férias ainda não estão aqui' : 'Nenhum funcionário ativo'} texto={vm.ativosN ? 'Os períodos aparecem quando o escritório salva a previsão de férias.' : 'As férias aparecem aqui pelo tempo de cada um no registro.'} />}
          {vm.ferias.length > 0 && <p className="cli-rg-nota">{vm.notaDasFerias}</p>}
        </Quadro>}

        {/* o custo da folha (13/11/2026): o total, a comparação e a curva; o resto, no Ver detalhes */}
        {vm.aba === 'folha' && custo && <Quadro titulo={'Custo da folha em ' + custo.mes} className={'largo cli-cf' + (vm.folhaCurva.length ? ' com-curva' : '')}
          acoes={<button type="button" className="cli-q-pilula pequena" aria-expanded={detalhes} aria-controls="cli-cf-detalhes" onClick={() => setDetalhes(!detalhes)}>{detalhes ? 'Esconder detalhes' : 'Ver detalhes'}</button>}>
          <div className="cli-cf-alto">
            <div>
              <Valor v={custo.total} grande />
              {custo.variacao != null && <p className="cli-q-sub"><span><span className={'cli-variacao' + (custo.variacao > 0 ? ' desce' : custo.variacao < 0 ? ' sobe' : '')}>{(custo.variacao > 0 ? '+' : '') + String(custo.variacao).replace('.', ',')}%</span> sobre o mês anterior</span></p>}
            </div>
            <div id="cli-cf-detalhes" hidden={!detalhes}>
              <Fatos itens={[
                { rotulo: 'Salários', valor: <Reais v={custo.salarios} /> }, { rotulo: 'FGTS', valor: <Reais v={custo.fgts} /> },
                { rotulo: 'Por funcionário', valor: custo.porFuncionario == null ? '—' : <Reais v={custo.porFuncionario} /> },
                ...(h ? [{ rotulo: 'Líquido pago', valor: <Reais v={h.liquido} /> }, { rotulo: 'INSS descontado', valor: <Reais v={h.inss} /> }, { rotulo: 'IRRF descontado', valor: <Reais v={h.irrf} /> }, { rotulo: 'Todos os descontos', valor: <Reais v={h.descontos} /> }] : []),
              ]} />
            </div>
          </div>
          {vm.folhaCurva.length ? <CurvaDoMes pontos={vm.folhaCurva} rotulo="Custo da folha mês a mês" /> : (
            <div className="cli-cf-lista" role="group" aria-label="O custo da folha nos últimos meses">
              {vm.folhaLista.map(m => (
                <button key={m.chave} type="button" className={m.foco ? 'escolhido' : ''} aria-pressed={m.foco} aria-label={m.aria} onClick={m.escolher}>
                  <span>{m.mes}</span><span className="cli-cf-barra"><span style={{ width: m.largura + '%' }} /></span><b>{m.valor}</b>
                </button>
              ))}
            </div>
          )}
        </Quadro>}

        {/* os documentos do DP no mês, por categoria, em colunas */}
        {vm.aba === 'folha' && <Quadro className="largo cli-reg-folha" titulo={'Documentos ' + (vm.meses.length ? 'de ' + (vm.meses.find(m => m.valor === vm.mes)?.rotulo.toLowerCase() ?? '') : 'do mês')}
          acoes={vm.docsDoMesN > 1 && <button type="button" className="cli-q-pilula pequena" disabled={!!vm.juntando} onClick={vm.baixarFolha} title={vm.separados ? 'Baixar todos os documentos do mês, um por um' : 'Baixar todos os documentos do mês num .zip'}>{vm.juntando || 'Baixar todos'}</button>}>
          {vm.grupos.length ? <div className="cli-rg-grupos">{vm.grupos.map(g => (
            <div key={g.categoria} className={'cli-rg-grupo' + (g.docs.length > 6 ? ' comprido' : '')}>
              <h3>{g.rotulo}</h3>
              <ul className="cli-reg-docs">{g.docs.map(d => <LinhaDoDocumento key={d.id} d={d} sub={d.quem} vm={vm} />)}</ul>
            </div>
          ))}</div> : <Vazio icone="pastaAberta" titulo="Nenhum documento ainda" texto="A folha, os recibos e as guias deste mês aparecem aqui quando o escritório salva na pasta da empresa." />}
        </Quadro>}

        {/* o calendário do DP do mês (13/11/2026): o próximo em destaque, os outros ao lado; o que já passou fica recolhido */}
        {vm.aba === 'calendario' && <Quadro titulo={<span aria-live="polite">{vm.calendario.titulo}</span>} className="largo cli-cd" acoes={<span className="cli-rg-troca">
          <button type="button" className="icon-btn" onClick={vm.calendario.anterior} aria-label="Mês anterior"><Icone nome="chevronLeft" width={17} height={17} /></button>
          <button type="button" className="icon-btn" onClick={vm.calendario.proximo} aria-label="Próximo mês"><Icone nome="chevronRight" width={17} height={17} /></button>
        </span>}>
          {vm.calendario.datas.length ? (
            <div className={'cli-rg-datas' + (proximo ? '' : ' sem-proximo')}>
              {proximo && <div className="cli-rg-proximo">
                <p>{formatos.capital(proximo.quando)}</p>
                <strong>{proximo.dia}</strong>
                <p>{proximo.diaDaSemana}</p>
                <ul>{doProximo.map(d => <li key={d.chave}><b>{d.titulo}</b><small>{d.detalhe}</small></li>)}</ul>
              </div>}
              <div className="cli-rg-outras">
                {depois.length > 0 && <ListaDoQuadro>{depois.map(d => <DataDoDp key={d.chave} d={d} />)}</ListaDoQuadro>}
                {datasQuePassaram.length > 0 && (datasQueVem.length > 0 ? (
                  <details className="cli-rg-detalhes">
                    <summary><Icone nome="chevronRight" width={15} height={15} />Já {datasQuePassaram.length === 1 ? 'passou' : 'passaram'}<small>{datasQuePassaram.length}</small></summary>
                    <ListaDoQuadro>{datasQuePassaram.map(d => <DataDoDp key={d.chave} d={d} />)}</ListaDoQuadro>
                  </details>
                ) : <ListaDoQuadro>{datasQuePassaram.map(d => <DataDoDp key={d.chave} d={d} />)}</ListaDoQuadro>)}
              </div>
            </div>
          ) : <Vazio icone="calendar" titulo="Nada neste mês" texto="Sem funcionário ativo, o DP não tem datas." />}
          {vm.calendario.datas.length > 0 && <p className="cli-rg-nota">As datas não contam os feriados: quando cai num deles, o escritório avisa.</p>}
        </Quadro>}
      </div>
      {pessoaAberta ? ficha(pessoaAberta) : doRhAberto && fichaDoRh(doRhAberto)}
      {vm.vista.aberto && <JanelaDoArquivo arquivo={vm.vista.aberto} onBaixar={vm.vista.baixar} onFechar={vm.vista.fechar} onCompartilhar={vm.vista.compartilhar}
        onAnterior={vm.setas.anterior} onProximo={vm.setas.proximo} posicao={vm.setas.posicao} abrindo={!!vm.vista.abrindo} />}
    </>
  );
}
