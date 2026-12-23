// A janela do envelope lido (?envelope-lido=, o QR da etiqueta do envelope e o Criar a caixa da fila): onde ele está e com quem;
// ou, se ainda não está no arquivo, guardar na caixa certa ou criar a caixa. Depois de guardar, o próximo da fila; quando
// quem abriu foi a câmera, ela volta sozinha. Com a leitura das caixas falha, só o tentar de novo: guardar ou criar aqui
// poderia repetir o que já está no arquivo.
import { arquivoFisico as af } from '@nads/core';
import { CampoEscolha, Vazio } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { registrarNaJanela, useCaixaDoEnvelope } from '../useJanelaDaCaixa';
import { Empresa, TextoDoRetirado } from './pecas';
import { FormDaRetirada, Janela, LugarDaCaixa, nomeNaEtiqueta } from './pecasDasJanelas';

type Lido = NonNullable<ArquivoNovo['hoje']['lido']>;
type AchadoNaCaixa = Extract<af.EnvelopeLido, { situacao: 'guardado' }>;

export function JanelaDoEnvelopeLido({ vm }: { vm: ArquivoNovo }) {
  const { lido, lidoSemResposta, fecharLido } = vm.hoje;
  // o que foi guardado nesta janela (o mesmo código pode abrir de novo mais tarde, já guardado)
  const [guardei, setGuardei] = useState('');
  const guardadoAgora = !!lido && lido.achado.situacao === 'guardado' && guardei === lido.codigo;
  const voltarParaACamera = guardadoAgora && vm.cameraAberta;
  const fechar = useRef(fecharLido);
  useEffect(() => { fechar.current = fecharLido; });
  useEffect(() => { if (voltarParaACamera) fechar.current(); }, [voltarParaACamera]);

  if (lidoSemResposta) {
    return (
      <Janela nome="Envelope lido" baixa titulo={tituloDo(lidoSemResposta)} sub={<Quem vm={vm} envelope={lidoSemResposta} />} fechar={fecharLido}>
        <div className="afn-bloco">
          <div role="status">Não deu para ler o arquivo agora. Tente de novo antes de guardar este envelope.</div>
          <div className="af-painel-acoes"><button type="button" className="btn btn-primary" disabled={vm.lendo} onClick={vm.reler}>Tentar de novo</button></div>
        </div>
      </Janela>
    );
  }
  if (!lido) return <Janela nome="QR não reconhecido" baixa titulo="QR não reconhecido" fechar={fecharLido}><Vazio compacto icone="alert" texto="Esse QR não é de um envelope do arquivo." /></Janela>;
  const { ref, achado } = lido;
  return (
    <Janela nome="Envelope lido" baixa titulo={tituloDo(ref)} sub={<Quem vm={vm} envelope={ref} caixa={achado.situacao === 'guardado' ? achado.caixa : null} />} fechar={fecharLido}>
      {achado.situacao === 'guardado' ? <Guardado vm={vm} codigo={lido.codigo} achado={achado} agora={guardadoAgora} /> : <Solto key={lido.codigo} vm={vm} lido={lido} aoGuardar={() => setGuardei(lido.codigo)} />}
      <p className="hint afn-rodape">Código do envelope: {lido.codigo}</p>
    </Janela>
  );
}

const tituloDo = (r: af.RefDoEnvelope) => 'Envelope ' + af.rotuloDaCompetencia(r.competencia);
const impressoPor = (x: af.EnvelopeImpresso, quando: string) => 'Impresso' + (x.impressoPor ? ' por ' + x.impressoPor : '') + ' em ' + quando + '.';

/** A empresa e o departamento do envelope. O guardado leva o nome escrito na caixa. */
const Quem = ({ vm, envelope: { codigo, departamento }, caixa }: { vm: ArquivoNovo; envelope: af.RefDoEnvelope; caixa?: af.Caixa | null }) => (
  <><Empresa codigo={codigo} nome={(caixa ?? vm.empresas.find(e => e.codigo === codigo))?.nome ?? ''} /> · {departamento}</>
);

function Guardado({ vm, codigo, achado: { caixa, envelope }, agora }: { vm: ArquivoNovo; codigo: string; achado: AchadoNaCaixa; /** acabou de ser guardado aqui */ agora: boolean }) {
  const { hoje } = vm;
  const linha = af.linhaDaCaixa(caixa, new Date());
  const fora = linha.fora.find(f => f.alvo.envelope === envelope.id);
  const foraACaixa = linha.fora.find(f => f.alvo.envelope == null);
  const x = fora ?? foraACaixa;
  const proximo = agora ? vm.proximoDaFila({ id: codigo, lugar: linha.lugar }) : null;
  const principal = 'btn ' + (proximo ? 'btn-outline' : 'btn-primary');
  return (
    <section className="afn-bloco">
      <div>
        <LugarDaCaixa vm={vm} linha={linha} />
        <div>{nomeNaEtiqueta(caixa)}</div>
      </div>
      {x ? <div><TextoDoRetirado texto={(fora ? 'O envelope está ' : 'A caixa inteira está ') + af.comQuem(x.retirada, x.dias)} dias={x.dias} atrasada={x.atrasada} />{x.retirada.motivo && ' · ' + x.retirada.motivo}</div> : <div>Na caixa.</div>}
      {envelope.observacao && <div>Observação: {envelope.observacao}</div>}
      {envelope.arquivadoPor && <div className="hint">Arquivado por {envelope.arquivadoPor} em {hoje.quando(envelope.arquivadoEm)}</div>}
      {hoje.retirando?.alvo.envelope === envelope.id ? <FormDaRetirada vm={vm} registrar={() => registrarNaJanela(vm, caixa.id)} /> : (
        <div className="af-painel-acoes">
          {proximo && <button key={proximo.id} type="button" className="btn btn-primary" autoFocus onClick={() => vm.abrirEnvelope(proximo.id)}>Próximo da fila</button>}
          {x && <button type="button" className={principal} disabled={vm.ocupado} onClick={() => void vm.devolver(x)}>{fora ? 'Devolver' : 'Devolver a caixa'}</button>}
          {!x && <button type="button" className={principal} onClick={() => hoje.comecarRetirada(envelope.id)}>Retirar</button>}
          <button type="button" className="btn btn-outline" onClick={() => hoje.abrirCaixaDoLido(caixa.id, envelope.id)}>Abrir a caixa</button>
        </div>
      )}
      {proximo && <div className="hint">O próximo: {proximo.envelope} de {proximo.impresso.codigo} {proximo.impresso.nome} · {proximo.opcoes[0]?.local ?? 'sem caixa ainda'}</div>}
      {agora && !proximo && <div className="hint">Não há mais envelope esperando na fila.</div>}
    </section>
  );
}

function Solto({ vm, lido, aoGuardar }: { vm: ArquivoNovo; lido: Lido; aoGuardar: () => void }) {
  const { hoje } = vm;
  const { ref } = lido;
  const [criando, setCriando] = useState(false);
  const ano = af.anoDoEnvelope(ref);
  const opcoes = af.opcoesParaGuardar(vm.caixas, ref);
  const nova = 'caixa ' + af.codigoDaCaixa(lido.numeroNovo);
  // a que tem este envelope e já saiu do escritório não conta como guardada, mas é bom saber
  const queSaiu = vm.caixas.find(c => c.codigo === ref.codigo && af.saiuDoEscritorio(c) && c.envelopes.some(e => e.competencia === ref.competencia && e.departamento === ref.departamento));
  const impresso = hoje.impressoLido;
  return (
    <section className="afn-bloco">
      <strong>Este envelope ainda não está no arquivo.</strong>
      {impresso && <div className="hint">{impressoPor(impresso, hoje.quando(impresso.impressoEm))} Guardar confirma o arquivamento.</div>}
      {queSaiu && <div className="hint">A caixa {af.codigoDaCaixa(queSaiu.numero)} de {queSaiu.ano} tinha este envelope. {af.linhaDaCaixa(queSaiu, new Date()).aviso}.</div>}
      {opcoes.length > 0 && (
        <div className="afn-opcoes">
          {/* as que estão no lugar vêm primeiro: a principal é a primeira delas; se todas estão fora, nenhuma */}
          {opcoes.map((o, i) => (
            <div key={o.id}>
              <button type="button" className={'btn ' + (i === 0 && o.noLugar && !criando ? 'btn-primary' : 'btn-outline')} disabled={vm.ocupado}
                onClick={() => void vm.guardarNaCaixa(ref, o).then(ok => { if (ok) aoGuardar(); })}>Guardar na caixa {o.numero} · {o.local}</button>
              {o.aviso && <div className="hint">{o.aviso}</div>}
            </div>
          ))}
        </div>
      )}
      {!opcoes.length && <div>Ainda não há caixa de {ano} do {ref.departamento} desta empresa.</div>}
      {opcoes.length > 0 && !criando
        ? <div><button type="button" className="link-btn" onClick={() => setCriando(true)}>Criar a {nova}</button></div>
        : <CriarACaixa vm={vm} envelope={ref} aoGuardar={aoGuardar} />}
    </section>
  );
}

function CriarACaixa({ vm, envelope, aoGuardar }: { vm: ArquivoNovo; envelope: af.RefDoEnvelope; aoGuardar: () => void }) {
  const { numero, lugarNovo, mudarLugarNovo, falta, criar } = useCaixaDoEnvelope(vm, envelope);
  const fileiras = [...vm.mapa.fileiras].sort((a, b) => a - b);
  return (
    <form className="afn-criar" onSubmit={e => { e.preventDefault(); if (!falta && !vm.ocupado) void criar().then(ok => { if (ok) aoGuardar(); }); }}>
      <div className="hint">A caixa {numero} nasce com este envelope dentro. Onde ela vai ficar?</div>
      <div className="afn-criar-lugar">
        <CampoEscolha rotulo="Prateleira" vazio="Prateleira" valor={lugarNovo.prateleira} onMudar={v => mudarLugarNovo({ prateleira: v })} opcoes={vm.mapa.prateleiras.map(n => ({ valor: String(n), rotulo: 'Prateleira ' + n }))} />
        <CampoEscolha rotulo="Fileira" vazio="Fileira" valor={lugarNovo.fileira} onMudar={v => mudarLugarNovo({ fileira: v })} opcoes={fileiras.map(n => ({ valor: String(n), rotulo: 'Fileira ' + n }))} />
      </div>
      {falta && <div className="hint" role="status">{falta}</div>}
      <div><button type="submit" className="btn btn-primary" disabled={!!falta || vm.ocupado}>Criar a caixa {numero} e guardar</button></div>
    </form>
  );
}
