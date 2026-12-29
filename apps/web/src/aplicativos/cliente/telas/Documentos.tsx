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
import { Icone } from '@nads/ui';
import { useJanelaDeEnvio } from './JanelaDeEnvio';
import { ListaDeArquivos } from './ListaDeArquivos';
import { useDocumentos } from './useDocumentos';
import type { DaCasca } from './useAreaCliente';
import { oculto } from '../dados/ocultos';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { Pilulas } from '../partes/Quadro';

export function Documentos(props: DaCasca & { onWhatsapp?: (mensagem: string) => void }) {
  const vm = useDocumentos(props);
  const enviar = useJanelaDeEnvio(props);
  return (
    <>
      <div className="cli-titulo">
        <div>
          <MarcaDaTela /><h1 className="page-title">Documentos</h1><AjudaDaTela />
        </div>
      </div>
      <Pilulas itens={[
        { id: 'enviar', rotulo: 'Enviar documento', icone: 'upload', onClick: enviar },
        { id: 'pedir', rotulo: 'Pedir documento', icone: 'arquivo', onClick: () => props.irPara('chamados', { novoChamado: { tipo: 'documento', titulo: '' } }) },
      ]} />

      {/* as pastas em cartões: ocultas em 29/12/2026, as categorias ficam dentro de cada mês */}
      {!oculto('documentos.pastas') && <nav className="cli-pastas-cartoes" aria-label="Pastas">
        {vm.pastas.map(p => (
          <button key={p.id || 'tudo'} type="button" className={'cli-pasta-cartao t-' + p.tom + (p.ativa ? ' ativa' : '') + (!p.n && !p.ativa && p.id ? ' vazia' : '')} aria-pressed={p.ativa} title={p.id ? undefined : 'Mostrar todas as pastas'} onClick={() => vm.escolherPasta(p.id)}>
            <span className="cli-pasta-cartao-ico" aria-hidden="true"><Icone nome={p.icone} width={17} height={17} /></span>
            <span className="cli-pasta-cartao-txt"><b>{p.n}</b><span>{p.rotulo}</span></span>
          </button>
        ))}
      </nav>}

      <ListaDeArquivos vm={vm} onWhatsapp={props.onWhatsapp} vazio={{ titulo: 'Nenhum documento ainda', texto: 'A folha, as notas e o que você enviar ao escritório aparecem aqui.' }} />
    </>
  );
}
