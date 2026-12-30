// A Central de documentos como biblioteca (12/11/2026: "retrabalhe completamente a central de documentos"; a escolhida:
// "biblioteca com pastas"; 13/11/2026: "preciso de mais melhoras", "tudo isso"). No alto, as pastas em cartões com o
// ícone e a contagem; embaixo a busca e o mês e a lista por mês de referência: marcar, o ícone do arquivo, o nome (clicar
// abre a visualização, com as setas para o anterior e o próximo), a pasta num selo colorido, a data e as ações (ver e
// baixar, que aparecem ao passar o mouse). Marcar vários (ou "Baixar o mês") junta tudo num .zip. O que o cliente enviou
// aparece como "Recebido": o arquivo fica com o escritório. Só desenha: o estado e as ações vêm de useDocumentos.ts.
// 16/11/2026 (o dono apresentou a área e ouviu "muita informação"): a mesma estrutura, menos texto. A linha de baixo
// sem o que já está na linha (o vencimento, o "recebido pelo escritório em", o mês), e o selo da pasta só no "Tudo";
// numa pasta escolhida a coluna do selo some (documentos.css). Na revisão de consistência (16/11/2026, "muita
// informação"): a linha tem uma ação, o Baixar; o Ver (o mesmo do clique no nome) foi para o "⋯", como nas Guias e no Registro.
// 28/12/2026 ("mais bem separado", "visualmente mais agradável"): cada mês num cartão, com os documentos em blocos por tipo (o nome
// do tipo ao lado da lista); o valor numa coluna; a caixinha de marcar aparece ao passar o mouse.
// 28/12/2026 ("o que aparece em guias nao aparece em documentos"): sem as guias, que ficam em Guias › Todas. As pastas ficam em
// cima, em cartões: ao lado da lista ele não gostou ("pq isso veio pro lado").
import { Icone, Segmentado } from '@nads/ui';
import { useState } from 'react';
import { useJanelaDeEnvio } from './JanelaDeEnvio';
import { ListaDeArquivos } from './ListaDeArquivos';
import { useDocumentos } from './useDocumentos';
import type { DaCasca } from './useAreaCliente';
import { oculto } from '../dados/ocultos';
import { CaixaDeEnvio } from '../partes/CaixaDeEnvio';
import { JanelaDeDocumentos, mesAtras } from '../partes/JanelaDeDocumentos';
import { areaCliente as ac } from '@nads/core';

export function Documentos(props: DaCasca & { onWhatsapp?: (mensagem: string) => void }) {
  const vm = useDocumentos(props);
  const enviar = useJanelaDeEnvio(props);
  // o checklist da relação de documentos (29/12/2026); sem a relação da empresa, a janela de sempre
  const [checklist, setChecklist] = useState(false);
  // o mês do checklist: começa no passado, que é o que se manda agora; a barra da caixa acompanha a escolha
  const [competencia, setCompetencia] = useState(() => mesAtras(props.hoje, 1));
  const { relacao, envios } = props.area;
  const andamento = relacao ? ac.andamentoDaRelacao(ac.relacaoDaEmpresa(relacao, relacao.desmarcados, competencia), envios, competencia, relacao.conferidos) : null;
  return (
    <>
      <h1 className="sr-only">Documentos</h1>
      <CaixaDeEnvio onClick={() => { if (relacao) setChecklist(true); else enviar(); }}
        andamento={andamento ? { mes: competencia.slice(5, 7) + '/' + competencia.slice(0, 4), total: andamento.total, feitos: andamento.feitos, faltam: andamento.faltam.map(i => i.rotulo), obrigatorios: andamento.faltam.filter(i => i.obrigatorio).map(i => i.rotulo) } : undefined} />
      {checklist && props.area.relacao && (
        <JanelaDeDocumentos token={props.token} codigo={props.area.resumo?.empresas[0]?.codigo} relacao={props.area.relacao} envios={props.area.envios} chamados={props.area.chamados} hoje={props.hoje}
          competencia={competencia} mudarCompetencia={setCompetencia}
          fechar={() => setChecklist(false)} outro={() => { setChecklist(false); enviar(); }} />
      )}

      {/* as pastas em cartões: ocultas em 29/12/2026, as categorias ficam dentro de cada mês */}
      {!oculto('documentos.pastas') && <nav className="cli-pastas-cartoes" aria-label="Pastas">
        {vm.pastas.map(p => (
          <button key={p.id || 'tudo'} type="button" className={'cli-pasta-cartao t-' + p.tom + (p.ativa ? ' ativa' : '') + (!p.n && !p.ativa && p.id ? ' vazia' : '')} aria-pressed={p.ativa} title={p.id ? undefined : 'Mostrar todas as pastas'} onClick={() => vm.escolherPasta(p.id)}>
            <span className="cli-pasta-cartao-ico" aria-hidden="true"><Icone nome={p.icone} width={17} height={17} /></span>
            <span className="cli-pasta-cartao-txt"><b>{p.n}</b><span>{p.rotulo}</span></span>
          </button>
        ))}
      </nav>}

      <div className="cli-doc-lados cli-menu-fio">
        <Segmentado valor={vm.lado} onMudar={vm.mudarLado} opcoes={[{ valor: 'recebidos', rotulo: 'Recebidos' }, { valor: 'enviados', rotulo: 'Enviados' }]} />
      </div>

      <ListaDeArquivos vm={vm} onWhatsapp={props.onWhatsapp} vazio={vm.lado === 'enviados'
        ? { titulo: 'Nada enviado ainda', texto: 'O que você mandar ao escritório aparece aqui.' }
        : { titulo: 'Nada recebido ainda', texto: 'A folha, as notas e o que o escritório mandar aparecem aqui.' }} />
    </>
  );
}
