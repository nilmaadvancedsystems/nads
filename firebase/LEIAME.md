# A regra do Firestore no repositório

Desde 30/11/2026, a regra do banco só se muda **por aqui e pelo script**. Antes, ela só existia "no ar": cada sessão baixava a
publicada, juntava a mudança e publicava. Quem publicou de uma cópia velha apagou o trabalho de outra sessão:

- **16/11:** sumiu a conversa dos Feedbacks.
- **18/11:** sumiram o nadsPresenca e a conversa.
- **19/11:** sumiram o Arquivo físico, os insights e as senhas da Área do Cliente.

## Onde está cada coisa

| Pasta | Projeto | O que tem |
| --- | --- | --- |
| `entregas/` | `entregas-2e5e2` (o banco do nads, da Área do Cliente e dos robôs) | `firestore.rules`, `firebase.json`, `publicado.json` |
| `conferencia/` | `conferencia-nilma` (Extrator, Creditor, Lançatudo) | só o `firebase.json` por enquanto (veja abaixo) |

- **`firestore.rules`:** a regra, igual à do ar byte a byte. O `.gitattributes` não deixa o git trocar o fim de linha.
- **`firebase.json`:** só `{ "firestore": { "rules": "firestore.rules" } }`. A trava de conexões (`scripts/conexoes.mjs`) confere.
- **`publicado.json`:** o controle. Diz qual regra no ar o repositório já contém: o nome do ruleset e o sha256 do texto. Só o
  script escreve nele.

## Como mudar a regra

1. **Parta da desenvolvimento atual:** `git fetch origin` e um worktree novo de `origin/desenvolvimento`.
2. **Mude** o `entregas/firestore.rules`. Siga o estilo dele: comentário com a data e o motivo.
3. **Confira e teste:** `npm run regra:entregas`. O script faz, nesta ordem:
   1. baixa a regra no ar (API firebaserules: release `cloud.firestore` → ruleset → texto);
   2. mostra a diferença entre a do repositório (`-`) e a do ar (`+`);
   3. **recusa** se a regra no ar não for a que o `publicado.json` conhece. Quer dizer que outra sessão publicou e a sua cópia
      não tem isso. O script lista as linhas que faltam e diz como juntar (veja abaixo);
   4. testa com `firebase deploy --only firestore:rules --dry-run`, que compila no servidor sem publicar.

   Sem `--publicar`, ele para aqui. Nada vai para o ar.
4. **Publique, só com o ok do dono:** `npm run regra:entregas -- --publicar`. O script repete os passos 1 a 4 e então:
   1. confere de novo, logo antes, que ninguém publicou enquanto o teste rodava;
   2. publica com `firebase deploy --only firestore:rules --project entregas-2e5e2`;
   3. baixa a do ar de novo, confere que é igual à do repositório e grava o novo ruleset no `publicado.json`.
5. **Grave e envie** `firebase/entregas/` (a regra e o `publicado.json`) para a desenvolvimento, com o ok do dono para o push.
   Até isso chegar lá, as outras sessões vão ser recusadas e vão ter de trazer a regra do ar (o passo seguinte).

## Quando o script recusa

1. `git fetch origin && git merge origin/desenvolvimento`. Se a outra sessão publicou pelo script e já enviou, a regra e o
   controle chegam por aí.
2. Se ainda recusar, `npm run regra:entregas -- --trazer`. O script junta a regra do ar com a sua em três vias:
   - a base é a versão que o `publicado.json` conhecia (ele acha no git);
   - a sua é a do repositório;
   - a outra é a do ar.

   Sem conflito, ele grava a junção e atualiza o controle. Com conflito, deixa as marcas `<<<<<<< repositorio` /
   `>>>>>>> no-ar` no arquivo: resolva e rode `--trazer` de novo. Se não achar a base no git, ele mostra as linhas que faltam e
   guarda uma cópia da regra do ar: junte à mão e rode `--trazer` de novo. Ele só aceita quando o repositório tiver tudo o que
   o ar tem.
3. Confira com `git diff` e rode `npm run regra:entregas` de novo.

**Nunca** publique a regra pelo console, pela REST ou pelo `firebase deploy` direto. Se alguém fizer isso, a próxima sessão é
recusada e precisa trazer.

## O tamanho da regra

O Firebase recusa a regra **compilada** com mais de 256.000 bytes, e só na hora de publicar: o `--dry-run` passa. Em 08/12/2026
ela chegou lá. O script diz o tamanho da que está no ar e a folga. Comentário e espaço não contam; cada nome escrito conta.

Em 23/12/2026 ela estava em 250.085 e foi enxugada para 211.317 (folga de 44.683), sem mudar nenhum acesso.

- **Use as funções do começo do arquivo**, em vez de escrever por extenso: `texto(v, max)`, `opcional(d, 'campo', max)`,
  `casa(v, formato)`, `ehMes(v)` e `adminOu('setor')`. Em `pedidosAlterdata`, `noPc`, `naFila` e `periodo`.
- **Menos nas regras mais pesadas** (reuniões, tarefas delegadas, avisos, comissões): ali o que aperta é o outro limite, o de
  1.000 contas por pedido, e a função gasta um pouco mais. Essas ficam por extenso de propósito.
- **Condição com muitos campos:** ponha numa função que recebe os dados, como `function cria1(d) { return … d.campo … ; }` e
  `allow create: if cria1(request.resource.data);`. Encolhe a regra e gasta menos do limite de 1.000 contas por pedido.
- **Só em `create` e `update`:** no `delete` não existe `request.resource`, e a chamada daria erro.
- **O nome da função** não pode repetir dentro do mesmo bloco `match`.

## O que o script precisa

- **Para ler a regra no ar:** o **gcloud** logado com uma conta que leia as regras do projeto. O script usa a conta ativa. Se
  não houver conta ativa e o gcloud tiver uma conta só, usa essa. Ou use a conta da variável `REGRA_GCLOUD_CONTA`.
- **Para testar e publicar:** o **firebase CLI** logado com a conta do escritório.

## O conferencia-nilma

A regra de lá continua **aberta** (`allow read, write: if true`, reaberta em 25/11/2026; o fechamento quebrou o Extrator, o
Creditor e o Lançatudo). Ela fica aberta até as coleções migrarem para o Entregas.

Ela ainda **não** está no repositório. A conta do gcloud deste PC não tem acesso ao `conferencia-nilma` (403 na API das
regras), e o firebase CLI, que tem acesso, não tem comando para ler a regra. Quando a conta do gcloud puder ler, rode:

```bash
npm run regra:conferencia -- --trazer
```

A conta precisa dos papéis "Firebase Rules Viewer" e "Service Usage Consumer" no `conferencia-nilma`, ou de um
`gcloud auth login` com a conta que tem o projeto, informada em `REGRA_GCLOUD_CONTA`. Depois disso, o fluxo é o mesmo:
`npm run regra:conferencia`.
