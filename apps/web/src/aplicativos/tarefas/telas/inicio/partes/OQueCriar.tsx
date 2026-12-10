// O "Nova tarefa" do Painel pergunta antes o que a pessoa precisa (Vitor, 10/12/2026: "coloca algo que mistura a tarefa com esse
// pedir documento, pessoal ta confundindo em qual situacao usar qual"). Num balão preso ao botão, sem janela por cima da tela
// ("nao precisa de uma popup, deixa so um balao", "quando clicar em nova tarefa"): os dois caminhos lado a lado, a tarefa à
// direita e em destaque ("deixa do lado direito, de uma cor diferente induzindo o usuario a clicar"), só o título. O botão se chama
// "Novo" ("Ao inves de nova tarefa, troca o botao por Novo").
import { Icone, MenuSuspenso, type NomeIcone } from '@nads/ui';

const OPCOES: { id: 'tarefa' | 'documentos'; icone: NomeIcone; titulo: string }[] = [
  { id: 'documentos', icone: 'clipe', titulo: 'Pedir ou enviar documentos' },
  { id: 'tarefa', icone: 'checkCircle', titulo: 'Uma tarefa' },
];

export function BotaoDaNovaTarefa({ escolher }: { escolher: (o: 'tarefa' | 'documentos') => void }) {
  return (
    <MenuSuspenso className="btn btn-primary" semSeta direita largura={340} titulo="Uma tarefa ou pedir documentos"
      rotulo={<><Icone nome="plus" />Novo</>}
      conteudo={fechar => (
        <div className="ini-o-que-balao" role="group" aria-label="O que você precisa?">
          <span className="ini-o-que-pergunta">O que você precisa?</span>
          <div className="ini-o-que-opcoes">
            {OPCOES.map(o => (
              <button key={o.id} type="button" className={'ini-o-que-opcao' + (o.id === 'tarefa' ? ' principal' : '')} onClick={() => { fechar(); escolher(o.id); }} autoFocus={o.id === 'tarefa'}>
                <span className="ini-o-que-icone"><Icone nome={o.icone} /></span>
                <b>{o.titulo}</b>
              </button>
            ))}
          </div>
        </div>
      )} />
  );
}
