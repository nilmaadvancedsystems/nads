// As novidades em teste (Vitor, 13/11/2026: "Em toda aplicação, voce vai mandar para desenvolvedor, aprovando, vc
// disponibiliza para todos"). O que é novo aparece primeiro só para quem está com o modo desenvolvedor ligado. Os outros
// continuam no de antes, sem mudança nenhuma. Só o Vitor aprova: aprovada, a novidade passa a `aprovada: true` e vale para
// todos. Depois, numa limpeza, o código de antes sai junto com a entrada daqui.
import { imitacaoAtual, useImitacao } from './imitacao';
import { modoDesenvolvedor, useModoDesenvolvedor } from './modoDesenvolvedor';

export const NOVIDADES = {
  /** o digitalizador rápido do app do Entregas (23/12/2026: "preciso montar um digitalizador rapido no modulo do entregas"): a aba
   *  Mais › Digitalizar guias; as fotos das guias viram um PDF por cliente na pasta dele no Drive e, se quiser, paradas na rota.
   *  Liberada para todos no mesmo dia, a pedido do dono ("Publicar liberado"): no modo desenvolvedor o envio não grava */
  'entregas-digitalizador': { desde: '23/12/2026', aprovada: true },
  /** as Anotações (21/12/2026: "uma anotação no estilo notion, para anotar coisas na pegada scratchpad"): a janela (popup) e o botão ao
   *  lado do ponto; cada pessoa vê só as suas páginas. Liberada para todos no mesmo dia, a pedido do dono ("libera pra todo mundo") */
  anotacoes: { desde: '21/12/2026', aprovada: true },
  /** o Fiscal sem Minhas empresas no menu (30/12/2026: 'Remove ou oculta a funcao "minhas empresas" para quem tem o cargo do fiscal') */
  'fiscal-sem-minhas-empresas': { desde: '30/12/2026', aprovada: true },
  /** o botão das Anotações no topo com a palavra "Nota rápida" no lugar do lápis (30/12/2026: 'troca esse botao por "Nota Rapida"') */
  'nota-rapida': { desde: '30/12/2026', aprovada: true },
  /** o WhatsApp dos clientes (08/12/2026: "muda pra dev isso o mais rapido possivel"): o módulo, a aba do balão e o aviso; ficou
   *  para todos por umas horas, e voltou a ser só do modo desenvolvedor; fora dele, só o Gustavo.S (robos.usaOWhatsapp, 10/12/2026).
   *  Liberado para toda a equipe em 22/12/2026, a pedido do dono ("libera pro povo"): fechado de novo
   *  no mesmo dia, também a pedido dele ("despublica"), e aberto outra vez em seguida, com a resposta automática
   *  desligada por ele ("pode deixar pra geral"). À tarde, fechado de novo: só os Diretores e o Gustavo.S ("desativa pra quem
   *  não é diretor") */
  whatsapp: { desde: '08/12/2026', aprovada: false },
  /** o Início repaginado (13/11/2026: só no modo desenvolvedor "até eu testar tudo"; aprovado no mesmo dia, para todos: "pode tirar
   *  do modo desenvolvedor e publicar para todos os usuarios, a nova versao do inicio!") */
  'inicio-novo': { desde: '13/11/2026', aprovada: true },
  /** o Administrativo, só para o Diretor e o Dono (13/11/2026: a entrada de clientes no escritório, "desenvolve o prototipo") */
  administrativo: { desde: '13/11/2026', aprovada: false },
  /** a situação da tarefa não se escolhe mais (13/11/2026: "remove em todas, situacao nao deve ser setada"): só o selo e os botões de quem faz */
  'tarefa-sem-situacao': { desde: '13/11/2026', aprovada: false },
  /** o sino de cobrar a tarefa delegada e o Responder cobrança de quem faz (13/11/2026: "Adiciona um icone de sino, nas tarefas delegadas");
   *  aprovado no mesmo dia, para todos ("Aprova para todos") */
  'cobrar-tarefa': { desde: '13/11/2026', aprovada: true },
  /** a cobrança nas Notificações do Início ("Fulano cobrou atualização da tarefa X") e, no Cobrada de Minhas tarefas, quem cobrou e
   *  quando ao passar o mouse (16/11/2026: "faça aparecer em notificações que houve uma cobrança e em minhas tarefas a tarefa ficar
   *  com alguma simbologia que foi cobrada"); e a janela grande da cobrança, que só sai respondendo ou pedindo mais 5 ou 10 minutos
   *  com justificativa, e o andamento para quem cobrou (16/11/2026: "faça uma bela popup") */
  'cobranca-notificada': { desde: '16/11/2026', aprovada: false },
  /** a cobrança e o que volta dela no sino, na tela e no computador, sem a janela grande (a 'cobranca-notificada' continua em
   *  teste; 22/12/2026: "quero que tudo que tenha notificacao caia e funcione") */
  'cobranca-no-sino': { desde: '22/12/2026', aprovada: true },
  /** o Enviar vários meses da Importação importa ao soltar os extratos, sem o botão Enviar (16/11/2026: "Ja importe com todos marcados") */
  'importar-ao-soltar': { desde: '16/11/2026', aprovada: false },
  /** o extrato arrastado até a célula do mês da Importação entra naquele mês (16/11/2026: "Da a opção de arrastar, até o campo do mes, o extrato tbm") */
  'arrastar-no-mes': { desde: '16/11/2026', aprovada: false },
  /** a janela do e-mail principal e a entrada pelo e-mail (16/11/2026: "mande uma requisição a todos os usuarios ao atualizarem o
   *  sistema, de colocar o email principal que eles usam"; "se o usuario for logar, peça o email, ao inves do usuario"); aprovada
   *  para todos no mesmo dia ("Pode publicar"): obrigatória, só para quem entra pelo nome@nilma.local */
  'email-principal': { desde: '16/11/2026', aprovada: true },
  /** o print colado com Ctrl+V nos Detalhes vira anexo, com a miniatura embaixo do campo (16/11/2026: "Coloca a opção de colar
   *  print, nos detalhes, para requerer os pagamentos") */
  'colar-print': { desde: '16/11/2026', aprovada: false },
  /** o Em Lote no seletor de competência da Visão geral da empresa, o mesmo do cabeçalho da Importação (16/11/2026: "Coloca o
   *  iniciar em lote nessa tela tb"); aprovada para todos no mesmo dia ("pode publicar na versão original") */
  'em-lote-na-empresa': { desde: '16/11/2026', aprovada: true },
  /** a comissão escondida (16/11/2026): quem tem uma % própria registra a comissão sem ver o valor; a % fica num lugar do banco
   *  que nenhuma tela lê e o robô da nuvem calcula; o Financeiro vê o valor, sem o do serviço; aprovada para todos com o Ihul!
   *  (23/11/2026: "Pode lançar o ihul na versão final, ocultando TUDO sobre comissões") */
  'comissao-oculta': { desde: '16/11/2026', aprovada: true },
  /** o valor de cada serviço comissionado, definido pelo Financeiro, e a quantidade na comissão (23/11/2026: "O valor que nao foi
   *  inputado no financeiro, o usuario coloca manual, mas deixa configurado no financeiro"; "Adiciona quantidade tambem") */
  'comissao-quantidade': { desde: '23/11/2026', aprovada: true },
  /** o Diretor e o Dono digitam o valor do serviço na comissão, mesmo com o do Financeiro, que vem já no campo (30/11/2026: "Coloca
   *  pro diretor definir o valor tbm, que nao fique bloqueado pelo financeiro, ele pode colocar o valor que quiser"); aprovada para todos no mesmo dia ("PUBLICA NA FINAL") */
  'comissao-valor-do-diretor': { desde: '30/11/2026', aprovada: true },
  /** a Entrega na tarefa nova delegada ao office boy (16/11/2026: "quando for delegado para o officeboy, a opcao 'entrega' que vai
   *  jogar direto no modulo de entregas"); desde 30/11/2026, com a aba Solicitações fora do Entregas, marcada, a tarefa é criada e
   *  vai junto a parada na Rota (confirmada a parada, o robô conclui a tarefa) */
  'entrega-do-office-boy': { desde: '16/11/2026', aprovada: false },
  /** a conversa de cada feedback (16/11/2026: "preciso de um chat onde eu possa responder os feedbacks, para entender mais,
   *  fazendo perguntas"): o Perguntar na janela do feedback do admin; quem mandou responde na janela grande e no balão (só aparece
   *  depois que o admin pergunta); aprovada para todos no mesmo dia ("Aprova para todos") */
  'conversa-feedback': { desde: '16/11/2026', aprovada: true },
  /** a Tela de Insights, só Diretor e admin (18/11/2026: "a Tela de Insights eu quero"; "Todos os seis"): os números do escritório
   *  em seis painéis, um por página no menu lateral, e a visão de cada pessoa (o Modo TV saiu: "remove o modo tv"); o robô do PC
   *  monta os números (Robôs › Ajustes › Tela de Insights) */
  insights: { desde: '18/11/2026', aprovada: true }, // aprovada em 19/11/2026 (o dono: "publica para admin e diretor"): só admin e Diretor veem
  /** o Lançatudo (17/11/2026: "desenvolver um Mister dentro do nads"): o extrato do banco em lançamentos para o Alterdata, com as
   *  regras de cada empresa; só o Contábil e o admin */
  lancatudo: { desde: '17/11/2026', aprovada: false },
  /** o Arquivo físico (19/11/2026: "preciso montar no nads um controle do arquivo físico do escritório"): as caixas e os envelopes,
   *  a busca, a retirada e a devolução, o descarte pelo prazo e as etiquetas com QR; aprovada para todo o escritório no mesmo dia ("Liberar para todos") */
  'arquivo-fisico': { desde: '19/11/2026', aprovada: true },
  /** Delegadas por mim reestruturada (uma tabela só, sem cortes) e o Por pessoa: os números de quem recebe as tarefas (23/11/2026: "Dá uma
   *  reestruturada nesse painel de delegadas por mim, quero tambem uma opção de ver dados de tarefas delegadas por usuario, quanto tempo tá
   *  demorando, etc, dados uteis para mim"); aprovada para todos no mesmo dia ("Sim, liberar") */
  'delegadas-por-pessoa': { desde: '23/11/2026', aprovada: true },
  /** a tarefa que veio de uma etapa em Minhas tarefas e Concluídas: o nome da etapa com o período embaixo, e no Cliente o código em
   *  destaque e o nome ao lado (23/11/2026: "Deixa mais bonitinho essa apresentacao, de empresa, periodo e tarefa"); na Delegadas
   *  por mim, vem junto com a 'delegadas-por-pessoa'; aprovada para todos no mesmo dia ("Sim, liberar") */
  'titulo-da-etapa': { desde: '23/11/2026', aprovada: true },
  /** o ShadersCI (23/11/2026: "Vamos buildar um aplicativo chamado ShadersCI … uma abinha de lançamentos onde o usuario lance, adicione,
   *  remova, edite … copie e cole com o botao direito"): a aba de lançamentos do SCI, com os planos padrão 90113 e 90011; só o Contábil
   *  e o admin; os lançamentos ficam só no navegador */
  // de volta só no modo desenvolvedor (25/11/2026: "Desabilita o botao do minimum por enquanto")
  shadersci: { desde: '23/11/2026', aprovada: false },
  /** o Está no SCI e o plano de contas do SCI em Cadastro › Dados da empresa (24/11/2026); aprovada para todos no mesmo dia, à
   *  parte do minimum, que segue no modo desenvolvedor ("Publica em cadastros na versao final a parte de estar no SCI") */
  'sci-no-cadastro': { desde: '24/11/2026', aprovada: true },
  /** Outros colaboradores nas Tarefas (24/11/2026: "os seniores, diretores e donos, conseguem ver as tarefas dos juniores e plenos …
   *  apenas visualizar"): as tarefas delegadas para os Juniores e Plenos, por pessoa, só para ver */
  'outros-colaboradores': { desde: '24/11/2026', aprovada: false },
  /** o ok na resposta da cobrança (24/11/2026: "Coloca alguma coisa para [quem respondeu] saber que eu vi e dei um ok na resposta da cobrança e
   *  que ela fique informada disso"): quem cobrou dá o ok; quem respondeu vê na tarefa e nas Notificações */
  'ok-na-resposta': { desde: '24/11/2026', aprovada: false },
  /** a ferramenta nads → SCI (23/11/2026, docs/sci): as planilhas de importação do nads viram a planilha que o SCI importa,
   *  sem banco ("é só um intermediador entre o NADS e SCI"); nas Ferramentas, só no modo desenvolvedor até o teste no SCI */
  sci: { desde: '23/11/2026', aprovada: false },
  /** o Controle contábil (23/11/2026: a planilha "CONTROLE CONTÁBIL 2026" do Fernando no nads): o mês feito de cada empresa no ano,
   *  a situação e a pendência; o Contábil e o admin no modo desenvolvedor, e o Fernando também fora dele ("Fernando primeiro") */
  'controle-contabil': { desde: '23/11/2026', aprovada: true },
  /** Cadastro › Obrigações (25/11/2026, plano do Acessórias, ficha E08): ligar, desligar e mudar o dia do prazo de uma etapa só
   *  numa empresa, a partir de uma competência; e o regime com "a partir de" (ficha E10) em Fiscal › Parâmetros */
  'obrigacoes-por-empresa': { desde: '25/11/2026', aprovada: false },
  /** Cadastro › empresa: os Parâmetros do Contábil e do Fiscal numa aba só, Particularidades (26/11/2026) */
  particularidades: { desde: '26/11/2026', aprovada: true },
  /** a troca de responsável mostra o que está pendente em cada empresa (25/11/2026, plano do Acessórias, ficha M02): o selo na
   *  janela Trocar empresas, o "Vão junto" na frase e o "Vêm pendentes" no cartão de aceite */
  'pendencias-na-troca': { desde: '25/11/2026', aprovada: false },
  /** o "Mostrar apenas as minhas" na barra de Minhas empresas (26/11/2026): para quem vê a coluna Responsável, esconde as empresas
   *  de outra pessoa; aprovada para todos no mesmo dia ("Liberar para todos") */
  'apenas-as-minhas': { desde: '26/11/2026', aprovada: true },
  /** a Tarefa em conjunto (08/12/2026: "na secao de delegar tem essa opcao, onde vem com o criador marcado e ele marca outras pessoas
   *  para ver aquela tarefa"; "publica modo dev primeiro"): quem criou marca quem mais vê a tarefa; os marcados só veem. Antes de
   *  aprovar para todos, publicar a regra do banco (nadsTarefasDelegadas aceitar o campo participantes) */
  'tarefa-em-conjunto': { desde: '08/12/2026', aprovada: true }, // na final, com a regra publicada (Vitor, 11/12/2026)
  /** quem só participa da tarefa em conjunto marca o item com o nome dele (11/12/2026) */
  'participante-marca': { desde: '11/12/2026', aprovada: true }, // na final, com a regra publicada (11/12/2026)
  /** o Ponto do escritório (07/12/2026: "integre todas as funcoes [do Expert Ponto] no nads com um layout bonito"): a folha, o banco de
   *  horas, os funcionários, a importação do relógio e as regras; só o Diretor e o Dono; aprovada no mesmo dia ("Pode colocar") */
  ponto: { desde: '07/12/2026', aprovada: true },
  /** o Chamar na mesa do treinamento (10/12/2026: "Quem é júnior, no início e no menu lateral vai ter algo para chamar"; "faz isso
   *  no modo dev primeiro antes de publicar na final"): o júnior chama o supervisor (o som, a aba piscando, a notificação), que
   *  responde Já vou ou 1, 5 ou 10 min; as notificações num popup na foto de perfil. Antes de aprovar para todos, publicar a regra
   *  do banco (nadsMesa e nadsMesaPares). Aprovada para todos no mesmo dia ("pode deixar esse botão para todos os juniores") */
  'chamar-na-mesa': { desde: '10/12/2026', aprovada: true }, // virou "Chama", para todo colaborador; na final (Vitor, 10/12/2026: "Sim, libera")
  /** as notificações num popup na foto de perfil, sem a aba Notificações (10/12/2026); separadas do Chamar na mesa no mesmo dia:
   *  "vc publicou notificacoes na final, deixa so no dev" */
  // aprovada para todos (Vitor, 10/12/2026: "pode publicar tudo na final, ta pronto"): os avisos, as reuniões, a corujinha, o suporte
  'notificacoes-no-perfil': { desde: '10/12/2026', aprovada: true },
  /** o Nova tarefa do Painel pergunta antes: Uma tarefa ou Pedir documentos (10/12/2026: "pessoal ta confundindo em qual
   *  situacao usar qual"); "Só no dev" no mesmo dia. Sem ela, o Painel volta a ter o Delegar documentos e o Nova tarefa */
  'o-que-voce-precisa': { desde: '10/12/2026', aprovada: true }, // na final (Vitor, 10/12/2026: "as alteracoes nas tarefas publica na final tbm")
  /** o SIEG por período (10/12/2026: "no SIEG, em vez de puxar por competência, coloca a opção de puxar por período"): no Fiscal ›
   *  SIEG, Competência ou Período (de dd/mm/aaaa até dd/mm/aaaa); por período, os meses que ele toca juntos e só as notas das datas */
  'sieg-por-periodo': { desde: '10/12/2026', aprovada: true }, // na final (Vitor, 10/12/2026: "o sieg tbm publica na final")
  /** o anexo das notificações no Drive (10/12/2026: "notificacoes que possuem anexo, sao armazenadas no drive e a cada 30 dias, e
   *  excluida"; "fica so o texto"): o PDF do comunicado e o print da dúvida vão para "Anexos do nads" no Drive, não para o banco */
  'anexo-no-drive': { desde: '10/12/2026', aprovada: false },
  /** o cliente da tarefa nova digitado (Vitor, 10/12/2026: "coloca um input de digitacao, o usuario pode colocar o numero direto e
   *  selecionar"; "Se for avulso ele pode continuar digitando e dar proximo"; "Nao existe tarefa sem cliente"): só no dev */
  'cliente-digitado': { desde: '10/12/2026', aprovada: true }, // na final (Vitor, 10/12/2026: "as alteracoes nas tarefas publica na final tbm")
  /** toda tarefa nova com prazo e o Adicionar lembrete (minutos antes), que aparece nas Notificações de quem faz (Vitor, 10/12/2026):
   *  só no dev. O lembrete grava na criação (o campo lembreteMin); mudar depois ainda não */
  'lembrete-do-prazo': { desde: '10/12/2026', aprovada: true }, // na final, com a regra publicada (Vitor, 11/12/2026)
  /** quem recebe a tarefa só marca o check (na em conjunto, só o item com o nome dele) e anexa; não muda o nome, a descrição nem tira
   *  anexo (Vitor, 10/12/2026): só no dev. Quem só vê (a tarefa em conjunto) marcar precisa da regra do banco publicada */
  'recebe-so-marca': { desde: '10/12/2026', aprovada: true }, // na final (Vitor, 10/12/2026: "as alteracoes nas tarefas publica na final tbm")
  /** os documentos nas Notificações: pediram, mandaram e responderam o meu pedido (Vitor, 10/12/2026): só no dev */
  'documentos-nas-notificacoes': { desde: '10/12/2026', aprovada: true }, // na final (Vitor, 10/12/2026: "as alteracoes nas tarefas publica na final tbm")
  /** a foto de perfil obrigatória: quem não tem vê a janela fixa desde o primeiro login, até salvar a foto (Vitor, 10 e
   *  16/12/2026) */
  'lembrete-da-foto': { desde: '10/12/2026', aprovada: true }, // na final (Vitor, 16/12/2026: "libera... quem nao tem foto de perfil, ja deixa obrigatorio apos o primeiro login")
  /** o número do sino igual ao da Caixa de entrada, vermelho e maior, e a tarefa nova que me passaram na lista (Vitor, 16/12/2026) */
  'sino-da-caixa': { desde: '16/12/2026', aprovada: true }, // na final (Vitor, 16/12/2026: "Libera")
  /** o certificado vencendo numa janela, para quem é responsável pela empresa (o admin vê todas; Vitor, 10/12/2026): só no dev */
  'certificado-em-popup': { desde: '10/12/2026', aprovada: false },
  /** o botão Atualizações do Início, com as apresentações da corujinha, para o Desenvolvedor (Vitor, 10/12/2026) */
  /** no Novo aviso, "Publicar como" (a pessoa ou a Direção) e o "Confirmar recebimento" opcional, os dois na prévia (Vitor, 14/12/2026): só no dev */
  'aviso-publicar-como': { desde: '14/12/2026', aprovada: false },
  /** as notificações dizem o que a pessoa fez de verdade ("Clara iniciou ATUALIZAÇÃO NADS", "Savio publicou o aviso…", o certificado
   *  com a empresa) e as repetidas do mesmo assunto ficam juntas (Vitor, 14/12/2026: "comunicar melhor nessas notificacoes"): só no dev */
  'notificacoes-claras': { desde: '14/12/2026', aprovada: false },
  /** na atualização da tarefa, o que a pessoa marcou no checklist vira uma lista com o check, e a observação vai entre aspas na conta
   *  (Vitor, 17/12/2026: "Consegue fazer algo de checklist nessa parte de marcou? E ao invés de observou, colocar entre aspas"): só no dev */
  'checklist-na-notificacao': { desde: '17/12/2026', aprovada: true }, // na final (Vitor, 17/12/2026: "só deixar essa notificação mais visual, atualiza pra final")
  'atualizacoes': { desde: '10/12/2026', aprovada: true }, // na final, só para o Desenvolvedor (Vitor, 10/12/2026)
  /** no checklist do balancete, a observação de cada pessoa separada (Vitor, 11/12/2026: "Tem observacoes que eu faco e que clara faz,
   *  tem como separar isso?"): só no dev */
  /** as notificações de hoje no popup da foto, sem o filtro Hoje na central (Vitor, 11/12/2026): só no dev */
  /** o Novo aviso pergunta antes (aviso pronto ou digitar) e mostra como a equipe vai ver (Vitor, 11/12/2026; na final no mesmo dia) */
  'aviso-em-passos': { desde: '11/12/2026', aprovada: true },
  /** Minhas tarefas, Concluídas e Documentos organizadas: o cliente embaixo da tarefa, sem cortar nem passar da tela (Vitor, 11/12/2026): só no dev */
  'lista-organizada': { desde: '11/12/2026', aprovada: true }, // na final (Vitor, 11/12/2026: "Publica")
  /** a foto do alto e o sino de cobrar das delegadas, maiores (Vitor, 11/12/2026: "aumenta o tamanho disso"): só no dev */
  'foto-e-sino-maiores': { desde: '11/12/2026', aprovada: true }, // na final (Vitor, 11/12/2026: "Publica")
  /** no popup da foto, o título só "Hoje" e sem o Chamar alguém (Vitor, 11/12/2026): só no dev */
  'hoje-enxuto': { desde: '11/12/2026', aprovada: true }, // na final (Vitor, 11/12/2026)
  'hoje-no-perfil': { desde: '11/12/2026', aprovada: true }, // na final (Vitor, 11/12/2026: "os de hoje pode publicar tudo")
  /** as abas abertas dentro do cabeçalho, no lugar do "NADS", com a lista de todas (Vitor, 11/12/2026: "monta um novo sistema delas,
   *  to achando muito separado do sistema"): só no dev */
  'abas-no-cabecalho': { desde: '11/12/2026', aprovada: true }, // na final (Vitor, 11/12/2026)
  /** o check na sintética do balancete: todas as contas dela vão para o checklist, com ela de título (Vitor, 11/12/2026): só no dev */
  'grupo-no-checklist': { desde: '11/12/2026', aprovada: false },
  /** o Filtro das notificações enxuto, uma linha por escolha (Vitor, 11/12/2026: "deixa o balao mais enxuto"); para todos no mesmo dia ("Publica os dois") */
  'filtro-enxuto': { desde: '11/12/2026', aprovada: true },
  /** a notificação não vista em cinza, no lugar do verde; a vista, sem fundo (Vitor, 11/12/2026); para todos no mesmo dia ("corrige e publica na final") */
  'nao-vista-cinza': { desde: '11/12/2026', aprovada: true },
  /** o período do balancete numa linha só, com os meses num campo (Vitor, 11/12/2026: "Feio demais, melhora isso"); para todos no mesmo dia ("Publica os dois") */
  'periodo-do-balancete': { desde: '11/12/2026', aprovada: true },
  /** o aviso pronto sai sem o nome de quem publicou, só com a data e a hora (Vitor, 11/12/2026: "normalmente e a direcao que manda") */
  'aviso-sem-nome': { desde: '11/12/2026', aprovada: true }, // na final (Vitor, 11/12/2026: "Pode publicar")
  /** reimportar o balancete no checklist, com o aviso de que os checks se perdem (Vitor, 11/12/2026): só no dev */
  'reimportar-balancete': { desde: '11/12/2026', aprovada: true }, // na final (Vitor, 11/12/2026: "os de hoje pode publicar tudo")
  'observacao-por-pessoa': { desde: '11/12/2026', aprovada: true }, // na final (Vitor, 11/12/2026: "os de hoje pode publicar tudo")
  /** as atualizações das tarefas da pessoa feitas pelos outros, em destaque nas Notificações (Vitor, 11/12/2026: "notificar a pessoa
   *  sobre as atualizacoes daquela tarefa, destacando na aba de notificacoes"): só no dev */
  'atualizacao-da-tarefa': { desde: '11/12/2026', aprovada: true }, // na final (Vitor, 11/12/2026: "os de hoje pode publicar tudo")
  /** o balancete do checklist em árvore, com as sintéticas que abrem e fecham (Vitor, 11/12/2026): só no dev */
  'balancete-em-arvore': { desde: '11/12/2026', aprovada: true }, // na final (Vitor, 11/12/2026: "os de hoje pode publicar tudo")
  /** no checklist, o item marcado apaga, desce e some 24 horas depois (Vitor, 11/12/2026: "deixar superior apenas as pendentes"): só no dev */
  'checklist-feitas-descem': { desde: '11/12/2026', aprovada: true }, // na final (Vitor, 11/12/2026: "os de hoje pode publicar tudo")
  /** o filtro de responsável em Minhas empresas (Vitor, 14/12/2026: "filtro aqui ta bem lixo para seniores e diretores, donos. Queria um
   *  filtro de responsavel"; "a box ta toda bugada"): o sênior, o diretor e o dono escolhem uma ou várias pessoas (pelo uid) ou as sem
   *  responsável, com o "Só as minhas" dentro; e a barra de cima arrumada (a busca à esquerda, sem o menu Situação): só no dev */
  'filtro-de-responsavel': { desde: '14/12/2026', aprovada: true }, // na final (Vitor, 14/12/2026: "o fitro das minhas empresas publica na final")
  /** o Lembrar REINF no Painel do DP: a janela com as não transmitidas avisa o responsável fiscal nas Notificações, uma vez por dia; transmitiu, quem cobrou
   *  fica sabendo; do dia 13 ao prazo (dia 15), o lembrete das que faltam (Vitor, 14/12/2026: "o cara do dp quer cobrar isso") */
  'cobrar-reinf': { desde: '14/12/2026', aprovada: true }, // na final (Vitor, 14/12/2026: "publica na final")
  /** o histórico no Trocar a devedora do Corrigir no Alterdata pelo robô, com o modelo do pagamento a fornecedor ("Pagamento de título
   *  nº [NF]/[DUP] - [NOME]", a NF tirada da compra no razão do fornecedor) e o atalho para o F7 na conta dele (Vitor, 14/12/2026) */
  'historico-do-titulo': { desde: '14/12/2026', aprovada: false },
  /** o pedido de atendimento do WhatsApp na tela (o cartão com Aceitar): desligado para todos, só no dev (Vitor, 16/12/2026:
   *  "desliga isso para todos, essas tarefas de atendimento... apenas modo dev") */
  'atendimento-do-whatsapp': { desde: '16/12/2026', aprovada: false },
  /** quem criou incluiu na tarefa em conjunto: edita, anexa, comenta e conclui; todos da tarefa concluem (Vitor, 16/12/2026).
   *  na final no mesmo dia, com a regra do banco publicada ("publica na final do modo dev") */
  'conjunto-mexe': { desde: '16/12/2026', aprovada: true },
  /** o Extrato de Vendas - Detalhado da Getnet em PDF na etapa do extrato dos cartões (Vitor, 16/12/2026: "consegue deixar para
   *  ele ler tb?"); na final no mesmo dia ("Libera") */
  'getnet-em-pdf': { desde: '16/12/2026', aprovada: true },
  /** o teclado no lançamento do minimum e do Infinitus: o Enter vai para o próximo campo, no último (ou com Ctrl+Enter) lança; e o
   *  Esc nas janelas com × que ainda não fechavam por ele (Vitor, 17/12/2026: "deixa o teclado ativado, comandos tipo enter, esc,
   *  coloca o esc nas popups do nads que tem o 'x' para fechar"): só no dev */
  'teclado-no-lancamento': { desde: '17/12/2026', aprovada: false },
  /** o holerite entra a receber no Ihul! e a baixa é o comprovante do salário, na mesma linha (Vitor, 17/12/2026: "holerite entra a
   *  receber e vc paga com o comprovante, ok?"); e, nas Contas a pagar, o Pagar pelo Caixa, que lança a saída no Caixa e dá a baixa
   *  do holerite sem comprovante, e o Salários no Caixa, que lança os já pagos ("vc mesmo cria o lançamento replicando os salários
   *  pagos com o caixa"): só no dev */
  'holerite-com-baixa': { desde: '17/12/2026', aprovada: false },
  /** as bandeiras da maquininha no Cadastro da empresa (Parâmetros › Receitas, com o Possui maquininha), e a etapa Vendas no cartão
   *  sem a tela Bandeiras, com a conta de cada bandeira puxada do balancete (Vitor, 21/12/2026: "bandeiras, eu acho que deveria estar
   *  no cadastro da empresa, pode tirar daqui"; "Conta contabil da bandeira, ja tem no balancete, ja puxa isso de uma vez"): só no dev */
  'bandeiras-no-cadastro': { desde: '21/12/2026', aprovada: false },
  /** a relação de documentos por empresa: no cadastro (Área do Cliente) e a conferência da equipe (29/12/2026: "na empresa, vai existir
   *  uma configuracao de relacao de documentos"; "vai ter uma tela pra quem for colaborador... checar esses itens"); publicada em 30/12/2026 ("Publica as telas"). Configurar é só do desenvolvedor */
  'relacao-de-documentos': { desde: '29/12/2026', aprovada: true },
  /** Configurações › Desenvolvedor › Gestão de documentos: o que cada empresa manda por mês e o liga/desliga do checklist dela. Só o
   *  desenvolvedor vê; publicada em 30/12/2026 ("Publica os dois") */
  'gestao-de-documentos': { desde: '30/12/2026', aprovada: true },
  /** o que o cliente manda e pede na Área do Cliente chegando legível para a equipe (29/12/2026: "A interface e do nads, apenas faca
   *  de como as informacoes chegam para o usuario da contabilidade"): no Hoje, os arquivos do mês juntos por empresa, o que é e o que
   *  fazer; nas Solicitações, o pedido em campos e o recálculo guia a guia; nos Documentos, o documento, o mês e o banco; publicada em 30/12/2026 ("Publica as telas") */
  'chegada-da-area-do-cliente': { desde: '29/12/2026', aprovada: true },
  /** o pedido de admissão, férias ou demissão fica "Vista pelo DP" para o cliente quando alguém do DP abre a solicitação
   *  (29/12/2026: "deixa uma aba para ver essas solicitacoes, se foi atendida ou vista pelo dp"); publicada em 30/12/2026 ("Publica as telas") */
  'visto-pelo-dp': { desde: '29/12/2026', aprovada: true },
  /** as Particularidades do Cadastro da empresa sem o dropdown: o Contábil e o Fiscal sempre abertos, com o título em cima (Vitor,
   *  21/12/2026: "deixa sem o dropdown, nao gostei"): só no dev */
  'particularidades-abertas': { desde: '21/12/2026', aprovada: false },
  /** as notas de multa e juros do SIEG numa aba própria e a coluna Multa e juros nas saídas e nas entradas (22/12/2026: "quero que o
   *  sieg (robo) identifique e separe elas e coloque uma coluna nova"); liberada para todos no mesmo dia ("libera pra todo mundo") */
  'sieg-multa-juros': { desde: '22/12/2026', aprovada: true },
  /** a escolha Tudo | Só tomados no Baixar do Fiscal › SIEG (28/12/2026: "quero que so venha notas de servicos tomados e ctes
   *  tomadas"): só o .zip muda, o robô continua baixando tudo; para todos no mesmo dia ("pode publica quando terminar") */
  'sieg-so-tomados': { desde: '28/12/2026', aprovada: true },
  /** o Arquivo físico refeito (23/12/2026: "quero que refaca a tela melhore como fuiona visual e afins"): as prateleiras na tela, a busca
   *  que responde onde está o documento, o cadastro de várias caixas de uma vez e as filas por fileira e por pessoa; só no dev até
   *  o dono aprovar. Fora dela, a tela de antes, sem mudança */
  'arquivo-fisico-novo': { desde: '23/12/2026', aprovada: false },
  /** o status da equipe (23/12/2026: "preciso trabalhar em status para lidar com a questão de férias e afins no nads"): Ausente
   *  (sozinho das 10h50 às 13h10), férias e folga, na foto de perfil e em Usuários; a Sona avisa o cliente e passa a conversa a quem cobre */
  'status-da-equipe': { desde: '23/12/2026', aprovada: true },
  /** a consultoria vendida pelo chat (23/12/2026: "dá pra marcar uma consultoria usando diretamente o chat"): o bloco Consultoria pelo
   *  chat em Central dos robôs › Ajustes › WhatsApp (o que a Sona oferece: valor, duração, formato e pagamento, em config/whatsapp ›
   *  consultoria), a etiqueta Consultoria marcada no atendimento e o filtro Consultorias do Nadszap: só no dev */
  'consultoria-pelo-chat': { desde: '23/12/2026', aprovada: false },
  /** os ajustes da Sona numa tela (29/12/2026: "uma interface para que eu possa configurar e mudar os usuarios"): Configurações ›
   *  Desenvolvedor › Sona, com quem ela chama em cada caminho e os tempos da espera (config/whatsappAjustes, grava de verdade). Na
   *  final em 29/12/2026 ("ja publica na final a sona la"): a página continua só de quem é desenvolvedor */
  'ajustes-da-sona': { desde: '29/12/2026', aprovada: true },
  /** a Área do Cliente da equipe refeita, por setor (30/12/2026: "redesenha isso do zero… Area do cliente para quem trabalha no dp e
   *  do fiscal/contabil, sao diferentes, separe por setor isso / Nao quero nada inutil, tudo usual"): uma tela só no lugar de Hoje,
   *  Solicitações e Documentos (telas/area-cliente/setor), com a fila do que espera cada setor e os dados de teste no ⚡. No menu
   *  saem os Comunicados (o sino da Área do Cliente está oculto: ninguém lê) e os Atendimentos ficam com quem abre a Sona */
  'area-cliente-por-setor': { desde: '30/12/2026', aprovada: true },
  /** A Área do Cliente em três setores e o planilhão (30/12/2026: "extrato e comprovante e com o contabil, igual os esquemas de pastas
   *  do drive, separe em 3 setores... Depois coloque um planilhao com o check de cada um que foi conferido e aceito"): o Fiscal e o
   *  Contábil separados, o planilhão no lugar de Documentos do mês e a tela mais limpa e larga */
  'area-cliente-tres-setores': { desde: '30/12/2026', aprovada: false },
} satisfies Record<string, { desde: string; aprovada: boolean }>;

export type IdNovidade = keyof typeof NOVIDADES;

/**
 * A pessoa vê a novidade? (aprovada, todos; ainda em teste, só com o modo desenvolvedor ligado). Imitando alguém da equipe
 * (comum/imitacao.ts), as em teste ficam de fora, como ela vê o nads hoje, a não ser que quem imita peça para ver com elas.
 */
export function novidadeLigada(id: IdNovidade, dev = modoDesenvolvedor()): boolean {
  const n: { aprovada: boolean } = NOVIDADES[id];
  return n.aprovada || (dev && (imitacaoAtual()?.novidades ?? true));
}

/** O mesmo, numa tela (acompanha o modo desenvolvedor e a imitação) */
export function useNovidade(id: IdNovidade): boolean {
  const [dev] = useModoDesenvolvedor();
  useImitacao();
  return novidadeLigada(id, dev);
}
