// Os campos de cada etapa da admissão (as etapas e o que cada uma exige estão em dados/regras.ts).
import { CampoData, CampoEscolha, Icone } from '@nads/ui';
import { sci } from '@nads/core';
import { contaDaAdmissao, type EtapaDaAdmissao, type PedidoDeAdmissao } from '../dados/regras';
import { celularDigitado, cepDigitado, cpfDigitado, pisDigitado } from '../dados/digitando';
import { CampoNumero } from './CampoNumero';
import { PassoDoResumo } from './PassoDoResumo';

const CONTRATOS = ['Prazo indeterminado', 'Experiência (45 + 45 dias)', 'Estágio', 'Aprendiz'];
/** (26/11/2026) como recebe: o "Tipo de colaborador" da pré-admissão do SCI */
const RECEBE_POR = ['Por mês (mensalista)', 'Por hora (horista)', 'Por dia (diarista)', 'Por comissão'];
/** as opções do cadastro completo (26/11/2026), as mesmas que o robô lê para o RH NET */
const OPC = sci.integracao.OPCOES_DA_ADMISSAO;
const rotulos = (l: readonly (readonly [string, number])[]) => l.map(([r]) => r);
const UFS = [...sci.integracao.UFS];

export function CamposDaAdmissao({ etapa, a, mudar, cargos, hoje }: {
  etapa: EtapaDaAdmissao; a: PedidoDeAdmissao; mudar: (m: Partial<PedidoDeAdmissao>) => void; cargos: string[]; hoje: Date;
}) {
  const contaA = contaDaAdmissao(a, hoje);
  return (
    <>
      {etapa === 'pessoa' && <>
      <div className="field cli-pa-dois"><label htmlFor="cli-nome">Nome completo</label><input id="cli-nome" type="text" value={a.nome} onChange={e => mudar({ nome: e.target.value })} placeholder="Como está no documento" /></div>
      <div className="field"><label htmlFor="cli-cpf">CPF</label><CampoNumero id="cli-cpf" valor={a.cpf} formato={cpfDigitado} onMudar={cpf => mudar({ cpf })} placeholder="000.000.000-00" /></div>
      {/* (26/11/2026: "aqui os campos necessarios para a pre admissao") o que a pré-admissão do SCI pede a mais */}
      <div className="field"><label htmlFor="cli-nasc">Data de nascimento</label><CampoData id="cli-nasc" rotulo="Data de nascimento" valor={a.nascimento ?? ''} onMudar={v => mudar({ nascimento: v })} /></div>
      {/* (26/11/2026: "quero verificacao na tela de registro, que nao deixa nem passar") o cadastro completo que o RH NET
          exige para liberar; o Enviar só passa com tudo preenchido */}
      <div className="field"><label>Sexo</label><CampoEscolha rotulo="Sexo" valor={a.sexo ?? ''} opcoes={rotulos(OPC.sexo)} onMudar={v => mudar({ sexo: v })} /></div>
      </>}
      {etapa === 'mais' && <>
      <div className="field"><label>Estado civil</label><CampoEscolha rotulo="Estado civil" valor={a.estadoCivil ?? ''} opcoes={rotulos(OPC.estadoCivil)} onMudar={v => mudar({ estadoCivil: v })} /></div>
      <div className="field"><label>Raça/cor</label><CampoEscolha rotulo="Raça/cor" valor={a.racaCor ?? ''} opcoes={rotulos(OPC.racaCor)} onMudar={v => mudar({ racaCor: v })} /></div>
      <div className="field cli-pa-dois"><label>Escolaridade</label><CampoEscolha rotulo="Escolaridade" valor={a.escolaridade ?? ''} opcoes={rotulos(OPC.escolaridade)} onMudar={v => mudar({ escolaridade: v })} /></div>
      <div className="field"><label htmlFor="cli-nasc-cid">Cidade de nascimento</label><input id="cli-nasc-cid" type="text" value={a.nascCidade ?? ''} onChange={e => mudar({ nascCidade: e.target.value })} placeholder="Ex.: Montes Claros" /></div>
      <div className="field"><label>UF de nascimento</label><CampoEscolha rotulo="UF de nascimento" valor={a.nascUf ?? ''} opcoes={UFS} onMudar={v => mudar({ nascUf: v })} /></div>
      <div className="field cli-pa-dois"><label htmlFor="cli-mae">Nome da mãe</label><input id="cli-mae" type="text" value={a.maeNome ?? ''} onChange={e => mudar({ maeNome: e.target.value })} placeholder="Como está no documento" /></div>
      </>}
      {etapa === 'documento' && <>
      <div className="field"><label htmlFor="cli-rg">RG</label><input id="cli-rg" type="text" value={a.rg ?? ''} onChange={e => mudar({ rg: e.target.value })} placeholder="Número do RG" /></div>
      <div className="field"><label htmlFor="cli-rg-emi">Emissão do RG</label><CampoData id="cli-rg-emi" rotulo="Emissão do RG" valor={a.rgEmissao ?? ''} onMudar={v => mudar({ rgEmissao: v })} /></div>
      <div className="field"><label htmlFor="cli-rg-org">Órgão emissor</label><input id="cli-rg-org" type="text" value={a.rgOrgao ?? ''} onChange={e => mudar({ rgOrgao: e.target.value.toUpperCase() })} placeholder="Ex.: SSP" /></div>
      <div className="field"><label>UF do RG</label><CampoEscolha rotulo="UF do RG" valor={a.rgUf ?? ''} opcoes={UFS} onMudar={v => mudar({ rgUf: v })} /></div>
      <div className="field"><label htmlFor="cli-pis">PIS <span className="cli-pf-opc">opcional</span></label><CampoNumero id="cli-pis" valor={a.pis ?? ''} formato={pisDigitado} onMudar={pis => mudar({ pis })} placeholder="000.00000.00-0" /></div>
      </>}
      {etapa === 'endereco' && <>
      <div className="field"><label htmlFor="cli-cel">Celular</label><CampoNumero id="cli-cel" telefone valor={a.celular ?? ''} formato={celularDigitado} onMudar={celular => mudar({ celular })} placeholder="(38) 99999-9999" /></div>
      <div className="field"><label htmlFor="cli-cep">CEP</label><CampoNumero id="cli-cep" valor={a.cep ?? ''} formato={cepDigitado} onMudar={cep => mudar({ cep })} placeholder="00000-000" /></div>
      <div className="field"><label htmlFor="cli-cid">Cidade</label><input id="cli-cid" type="text" value={a.cidade ?? ''} onChange={e => mudar({ cidade: e.target.value })} placeholder="Ex.: Montes Claros" /></div>
      <div className="field"><label>UF</label><CampoEscolha rotulo="UF do endereço" valor={a.uf ?? ''} opcoes={UFS} onMudar={v => mudar({ uf: v })} /></div>
      <div className="field"><label htmlFor="cli-bairro">Bairro</label><input id="cli-bairro" type="text" value={a.bairro ?? ''} onChange={e => mudar({ bairro: e.target.value })} /></div>
      <div className="field"><label>Tipo</label><CampoEscolha rotulo="Tipo de logradouro" valor={a.logradouroTipo ?? 'Rua'} opcoes={rotulos(OPC.logradouro)} onMudar={v => mudar({ logradouroTipo: v })} /></div>
      <div className="field cli-pa-dois"><label htmlFor="cli-log">Rua</label><input id="cli-log" type="text" value={a.logradouro ?? ''} onChange={e => mudar({ logradouro: e.target.value })} placeholder="Ex.: Doutor Santos" /></div>
      <div className="field"><label htmlFor="cli-num">Número</label><input id="cli-num" type="text" value={a.numero ?? ''} onChange={e => mudar({ numero: e.target.value })} placeholder="Ex.: 100 ou S/N" /></div>
      <div className="field"><label htmlFor="cli-comp">Complemento <span className="cli-pf-opc">opcional</span></label><input id="cli-comp" type="text" value={a.complemento ?? ''} onChange={e => mudar({ complemento: e.target.value })} placeholder="Apto, casa, fundos…" /></div>
      </>}
      {etapa === 'trabalho' && <>
      {/* (26/11/2026: "funcao selecionavel puxando do rh net pois os cargos sao variaveis e criados por empresa") com os
          cargos da empresa no sistema de folha, escolhe da lista (só os do SCI) */}
      {cargos.length > 0 ? (
        <div className="field cli-pa-dois">
          <label>Cargo</label>
          {/* (26/11/2026: "tira a parte de escrever", "e apenas para puxar o que ja foi cadastrado no sci") só os cargos do SCI */}
          <CampoEscolha rotulo="Cargo" valor={cargos.includes(a.cargo) ? a.cargo : ''} opcoes={cargos} onMudar={v => mudar({ cargo: v })} />
        </div>
      ) : (
        <div className="field cli-pa-dois"><label htmlFor="cli-cargo">Cargo</label><input id="cli-cargo" type="text" value={a.cargo} onChange={e => mudar({ cargo: e.target.value })} placeholder="Ex.: Auxiliar administrativo" /></div>
      )}
      <div className="field"><label htmlFor="cli-sal">Salário</label><input id="cli-sal" type="text" inputMode="decimal" value={a.salario} onChange={e => mudar({ salario: e.target.value })} placeholder="R$ 2.000,00" /></div>
      <div className="field"><label htmlFor="cli-inicio">Primeiro dia</label><CampoData id="cli-inicio" rotulo="Primeiro dia" valor={a.inicio} onMudar={v => mudar({ inicio: v })} /></div>
      <div className="field cli-pa-dois">
        <label>Recebe</label>
        <CampoEscolha rotulo="Recebe" valor={a.recebePor || RECEBE_POR[0]} opcoes={RECEBE_POR} onMudar={v => mudar({ recebePor: v })} />
      </div>
      <div className="field cli-pa-dois">
        <label>Contrato</label>
        <CampoEscolha rotulo="Contrato" valor={a.contrato} opcoes={CONTRATOS} onMudar={v => mudar({ contrato: v })} />
      </div>
      <div className="field"><label htmlFor="cli-horas">Horas por semana</label><input id="cli-horas" type="text" inputMode="numeric" value={a.horasSemana ?? '44'} onChange={e => mudar({ horasSemana: e.target.value.replace(/[^\d,]/g, '') })} placeholder="44" /></div>
      <div className="field"><label>À noite (22h às 5h)?</label><CampoEscolha rotulo="Trabalha à noite" valor={a.noturno ?? 'Não'} opcoes={['Não', 'Sim']} onMudar={v => mudar({ noturno: v })} /></div>
      {contaA ? (
        <ul className="cli-pf-resumo cli-largo">
          <PassoDoResumo icone="clock" rotulo="Registro no eSocial até" valor={contaA.registrarAte} detalhe="um dia antes do primeiro dia" />
          {contaA.experiencia && <PassoDoResumo icone="calendar" rotulo="Contrato de experiência" valor={contaA.experiencia} />}
        </ul>
      ) : <p className="cli-pf-vazio cli-largo"><Icone nome="ajuda" width={15} height={15} />O eSocial pede o registro até um dia antes do primeiro dia de trabalho.</p>}
      {contaA?.aviso && <p className="cli-pf-aviso cli-largo"><Icone nome="alert" width={15} height={15} />{contaA.aviso}</p>}
      <div className="field cli-largo"><label htmlFor="cli-obs">Horário, vale-transporte e outros detalhes <span className="cli-pf-opc">opcional</span></label><textarea id="cli-obs" rows={2} value={a.observacoes} onChange={e => mudar({ observacoes: e.target.value })} placeholder="Ex.: seg a sex, 8h às 17h; usa 2 conduções por dia" /></div>
      </>}
    </>
  );
}
