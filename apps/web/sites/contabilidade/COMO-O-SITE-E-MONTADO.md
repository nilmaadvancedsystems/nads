# Como o site é montado

Site institucional novo da Nilma Contabilidade. Escrito em 23/12/2026, lendo o código. Os arquivos ainda estavam mudando nesse dia: procure sempre pelo nome (id, classe, função), não pelo número da linha.

## Em poucas linhas

- É **uma página só**: a pessoa rola de cima a baixo. São 11 partes, mais um botão de WhatsApp que flutua.
- São **três arquivos principais**: `index.html` (os textos e as peças), `estilo.css` (cores, letra e tamanhos) e `site.js` (o movimento). Junto vão o ícone da aba (`icone.svg`) e a logo (`logo-branca.svg` no rodapé; `logo.svg` está na pasta).
- A página definitiva está na raiz de `apps/web/sites/contabilidade/` (`index.html`, `estilo.css` e `site.js`). É a versão que o dono escolheu (a do vinho, redonda, com o leque na primeira tela).
- **Não precisa "compilar"**: o que está escrito nesses arquivos é o que o navegador mostra.
- A animação usa o **anime.js**, um código pronto, de terceiros.
- Não tem banco de dados nem cadastro. Os contatos são links (WhatsApp, telefone, e-mail, mapa).
- Para ver no computador: `npm run site:contabilidade`.
- Para separar os arquivos que vão para a hospedagem: `npm run site:contabilidade -- montar`. Ele sai junto com a Área do Cliente, no mesmo endereço (veja "Como ver e como publicar").
- **O site novo não foi publicado.** Nada vai ao ar sem o dono mandar.

## Os componentes, de cima a baixo

Antes da primeira parte há duas peças que não aparecem: o link "Pular para o conteúdo" (`.pular`, só surge pelo teclado) e o depósito de desenhos (`svg.sprite`, com os ícones e as duas metades do N).

### 1. Primeira tela (o "leque")

> É a tela que o dono escolheu, já na página definitiva. Os tempos da entrada animada foram mexidos depois deste texto: valem os do `site.js`.

- **Onde:** `section.hero#topo`.
- **Mostra:** o título "Os contadores que entendem do seu negócio", o nome do escritório e a cidade, dois botões (WhatsApp e "Já sou cliente", que leva à Área do Cliente). Embaixo, três peças abertas em leque.
- **Peças:** `.hero-texto`; `.cena` (só enfeite) com o cartão do N (`.lq-n`, que traz "A gente cuida" e cinco serviços do escritório, em `.lq-nome` e `.lq-lista`), o celular da Área do Cliente (`.cel-hero`), a guia do mês (`.lq-guia`, com dados de exemplo) e duas lâminas cor de vinho atrás (`.lq-tom-a`, `.lq-tom-b`). O cartão, o celular e a guia têm três caixas cada um: `.camada` (rolagem), `.boia` (flutuar) e a peça em si (inclinação e entrada). As lâminas não flutuam.
- **Movimento:** `abertura()` faz o texto entrar, o celular subir, o leque abrir, o N se desenhar e a guia passar de "A vencer" para "Pago". `boiar()` faz as três peças flutuarem. `profundidade()` move o leque na rolagem. Auxiliares: `abrirFolha()` e `soltarFolhas()`.
- **CSS:** bloco "abertura". Há dois arranjos: deitado (leque inteiro) e em pé (celular no meio, os cartões aparecendo em fatia).
- Na `r3-vinho` ainda está a tela antiga (o N grande, o celular e o cartão solto "Guia do mês").
- **Cuidado ao juntar:** da pasta `tela-1-leque` só vale a primeira tela. As partes de baixo dela são uma cópia antiga (a Área do Cliente, por exemplo, ainda não tem o botão de entrar).

### 2. Faixa dos números

- **Onde:** `section.nums#numeros`.
- **Mostra:** 300 empresas ativas, 600 clientes atendidos, 4 departamentos.
- **Peças:** `.nums-lista`, com três números em três formas.
- **Movimento:** `numeros()`: os algarismos giram como um contador e param no número.
- **CSS:** bloco "números".

### 3. Departamentos

- **Onde:** `section.deps#departamentos`.
- **Mostra:** Contábil, Fiscal, Departamento Pessoal e Societário.
- **Peças:** quatro cartões (`.dep-a` a `.dep-d`), cada um com nome, frase, lista com vistos e miniatura (`.dep-cena`); e o medalhão do N (`.medalhao`).
- **Movimento:** `departamentos()`: os cartões assentam, o medalhão encaixa e cada miniatura faz um serviço (`miniatura()`). Com o mouse, repete.
- **CSS:** bloco "departamentos". No celular os cartões passam de lado: com o dedo, pelas setas e bolinhas ou arrastando com o mouse (`passarDepartamentos()`, que cria a barra `.deps-passa`); duas colunas de 640 px para cima; de 1024 px para cima o medalhão fica no centro dos quatro.

### 4. Área do Cliente

- **Onde:** `section.area#area-do-cliente`.
- **Mostra:** o botão "Entrar na Área do Cliente", a linha de ajuda e uma maquete (imitação da tela, com dados inventados: "Empresa Exemplo Ltda").
- **Peças:** `.ac`; o aparelho `.apar` (celular; notebook de 768 px para cima); cinco telas `.tela` (`.t-geral`, `.t-docs`, `.t-guias`, `.t-dp`, `.t-pedidos`); a lista de partes `.ac-lista`; cartões soltos `.solto`.
- **Movimento:** `areaDoCliente()`: passa sozinha pelas partes uma vez, na ordem da lista, e paga uma guia na tela. Para quando a pessoa escolhe uma parte ou toca na maquete. A maquete funciona como a Área (`maqueteViva()`, uma demonstração: nada é enviado): ver e pagar guia, ver, filtrar e enviar documento, admissão em passos, férias, solicitação com resposta, avisos, busca e troca de empresa. No celular ela copia a Área no celular (barra embaixo, títulos com ícone colorido): se a Área mudar, mude aqui também. A troca de parte funciona mesmo sem JavaScript (são botões de escolha, `.ac-r`, que o CSS lê).
- **CSS:** blocos "Área do Cliente" e "a tela da Área do Cliente".

### 5. O escritório

- **Onde:** `section.esc#escritorio`.
- **Mostra:** "Do imposto à folha, a gente faz", um parágrafo sobre o escritório e o botão "Como chegar".
- **Peças:** a borda ondulada (`.onda`), a maquete do centro (`.mapa`, ao lado do texto em tela larga e embaixo dele nas outras; a imagem `mapa.webp`; o recorte dos telhados contra o vinho, que é a máscara `mapa-telhados.webp`, ou `mapa-telhados-celular.webp`; o filme que a cobre com carros e pessoas andando, `mapa.mp4`, ou `mapa-fina.mp4` em tela grande de aparelho que abre AV1 sem esforço; as versões em pé para o celular, `mapa-celular.*`; e as etiquetas em HTML, que crescem junto com o mapa: Nilma, TdeB!, D'Farma, Pink Bijoux e Mercado Municipal; ruas do OpenStreetMap de 29/12/2026, com o escritório, as lojas da praça e o Mercado; as casas em volta são cenário; o crédito "© OpenStreetMap" é obrigatório; para refazer, veja `scripts/mapa-do-centro/LEIA.md`; o `firebase.json` deixa guardar os `.mp4` por um dia, porque só assim a hospedagem entrega o filme em trechos, que o iPhone exige) e o texto (`.esc-texto`).
- **Movimento:** `escritorio()`: os vizinhos brotam do chão, o prédio do escritório sobe e a plaquinha pousa. `fraseQueAcende()`: as palavras acendem conforme a rolagem.
- **CSS:** bloco "o escritório".

### 6. Para quem

- **Onde:** `section.quem#para-quem`.
- **Mostra:** "Com quem a gente trabalha".
- **Peças:** quatro cartões com desenho: quem vai abrir empresa (`.qc-abrir`), Simples Nacional, Lucro Presumido e Lucro Real (`.qc-simples`), produtor rural (`.qc-rural`), quem quer trocar de contador (`.qc-trocar`). Sem botões: a chamada é só a pílula do WhatsApp (o dono, 29/12/2026).
- **Movimento:** `comQuem()`: a loja abre, a guia é conferida, o sol nasce, a pasta muda. Uma cena por vez.
- **CSS:** bloco "com quem a gente trabalha".

### 7. Como começar

- **Onde:** `section.passos#como-comecar`.
- **Mostra:** três passos (você chama, a gente conversa, começa o atendimento). Sem botões e sem telefone (o dono, 29/12/2026).
- **Peças:** `.trilha`, o caminho desenhado (`.caminho-h` deitado, `.caminho-v` em pé) e `.passos-lista`.
- **Movimento:** `comoComecar()`: o caminho se desenha com a rolagem, os círculos acendem e o botão chama no fim.
- **CSS:** bloco "como começar".

### 8. Perguntas

- **Onde:** `section.duvidas#perguntas`.
- **Mostra:** cinco perguntas que abrem e fecham (a primeira começa aberta).
- **Peças:** o desenho dos balões (`.baloes`) e a lista (`.duvidas-lista`, com blocos `details`).
- **Movimento:** `duvidas()` cuida dos balões; `respostas()` faz a resposta abrir macio.
- **CSS:** bloco "dúvidas".

### 9. Contato

- **Onde:** `section.contato#contato`.
- **Mostra:** "Vamos conversar?", três mensagens prontas de WhatsApp, telefone, e-mail, endereço e horário.
- **Peças:** `.conversa` (as três `.fala` e o número em `.conversa-num`) e `.dados` (`.dado-fone`, `.dado-mail`, `.dado-end` com o `.pino`, `.dado-hora` com o desenho `.semana`).
- **Movimento:** `contato()`: as mensagens chegam, o pino pousa e a semana acende.
- **CSS:** bloco "contato".

### 10. Quer trabalhar conosco?

- **Onde:** `section.trabalhe#trabalhe-conosco`.
- **Mostra:** convite para mandar o currículo, por WhatsApp ou e-mail. A página não recebe arquivo: a pessoa anexa na conversa.
- **Peças:** `.trab-faixa`, a miniatura `.trab-cena`, dois botões e a nota (`.trab-nota`).
- **Movimento:** `trabalheConosco()`: a folha chega e o clipe se desenha.
- **CSS:** bloco "quer trabalhar conosco".

### 11. Rodapé

- **Onde:** `footer.rodape`. A borda de cima é reta (pedido do dono em 29/12/2026).
- **Mostra:** a logo, os links para as partes da página, WhatsApp, telefone, mapa e "© 2026".
- **Peças:** `.rod-marca`, `nav#rodape-nav`, `.rod-falar`, o N em contorno (`.rod-n`) e `.rod-pe`. A linha de CNPJ e CRC existe, mas está escondida (`hidden`).
- **Movimento:** nenhum próprio.
- **CSS:** bloco "rodapé".

### 12. Pílula do WhatsApp (flutua)

- **Onde:** `aside.flu-pos`, com `.flu-nilma` dentro.
- **Mostra:** um botão preso embaixo da tela. No computador, com a frase "Vamos conversar sobre a sua empresa?"; abaixo de 900 px, o botão e um ícone de telefone.
- **Movimento:** `pilula()`: aparece depois da primeira tela, chama até três vezes e some no contato, no "trabalhar conosco" e no rodapé (no celular, também na Área do Cliente).
- **CSS:** bloco "a pílula do WhatsApp". No celular ela é um botão redondo no canto.

## As peças que se repetem

| Peça | Classe | Onde aparece |
|---|---|---|
| Botão em pílula (base) | `.bt` | em quase toda a página |
| Vermelho cheio | `.bt-cheio` | Área do Cliente, trocar de contador, currículo |
| Branco | `.bt-branco` | primeira tela, escritório, para quem, como começar, pílula |
| Contorno claro (sobre fundo escuro) | `.bt-contorno-claro` | primeira tela, como começar |
| Contorno vermelho | `.bt-contorno` | endereço, currículo por e-mail |
| Menor (soma-se às outras) | `.bt-p` | endereço, currículo |
| Grupo de botões | `.acoes` (centralizado: `.acoes-meio`) | primeira tela, Área do Cliente, escritório, como começar |
| Cartões | `.dep`, `.qc`, `.dado`, `.conversa`, `.trab-faixa`; na maquete, `.m-card` | cada um na sua seção |
| Lista com vistos | `ul.vistos` | departamentos |
| Formas dos números: pétala, disco, folha | `.f-petala`, `.f-disco`, `.f-folha` (sobre `.num`) | faixa dos números |
| Medalhão do N | `.medalhao` | departamentos |
| O N | desenhos `#n-v` (metade vermelha) e `#n-p` (prata) | primeira tela, medalhão, maquete da Área, pino. O contorno do N na primeira tela e no rodapé é o traçado copiado |
| Miniaturas (SVG, desenho em código dentro do HTML) | `.dep-cena`, `.cena-svg`, `.campo`, `.trab-cena`, `.baloes`, `.pino` | departamentos, para quem, currículo, perguntas, contato |
| Ícones | `svg.i` com `<use href="#i-...">` | quase todos são desenhados uma vez só, no `svg.sprite`, e reaproveitados. |
| Caixa que limita a largura | `.caixa` (até 1200 px de conteúdo) | todas as seções e o rodapé |
| Título de seção | `.cabeca` (centralizado); somando `.cabeca-esq`, fica à esquerda | departamentos, Área e como começar; à esquerda, em "para quem" |
| Palavra em destaque | `.cor` | nos títulos |

## Cores, letra e medidas

Ficam no começo do `estilo.css`, em `:root` (variáveis: o valor é escrito uma vez e usado pelo nome).

| Cor | Valor | Uso principal |
|---|---|---|
| `--vinho` | `#7A1620` | cor da casa |
| `--vinho-fundo` | `#5C0F17` | rodapé, pílula |
| `--vinho-claro` | `#8E2430` | detalhes sobre o vinho |
| `--carmim` | `#B0262D` | vermelho de destaque |
| `--carmim-forte` | `#8E1F25` | vermelho com o mouse em cima, links |
| `--rubor` | `#FFC4C7` | destaque sobre o vinho |
| `--rose`, `--rose-2` | `#FBF0F1`, `#F6DDDF` | fundos rosados |
| `--prata`, `--cinza` | `#E7E7EB`, `#F5F5F7` | formas e fundos neutros |
| `--tinta`, `--apoio` | `#1D1C1F`, `#56545C` | texto e texto de apoio |
| `--fio` | `#E3E3E8` | linha fina (está declarada, mas hoje nada usa: trocar o valor não muda nada) |
| `--bom`, `--bom-suave` | `#116329`, `#DAFBE1` | selo "Pago" |
| `--aviso`, `--aviso-suave` | `#8A5C00`, `#FFF4C2` | selo "A vencer" |

**Cuidado:** os desenhos (SVG) e a maquete têm cores escritas direto. Mudar a variável não muda todos. A cor da barra do navegador no celular está no `index.html` (`theme-color`).

**Letra:** variável `--fonte`. É a letra que o aparelho já tem (Segoe UI no Windows; em outros, a do sistema). Nada é baixado.

**Outras variáveis:** `--m` (margem lateral: 20, 40 e 48 px), `--secao` (respiro entre seções: 72, 88 e 92 px), `--sombra`, `--sombra-alta` e `--assentar` (a curva do movimento).

**Raios (cantos redondos):** não há variável. Botões 999 px (pílula); cartões de 32 a 48 px (a faixa dos números vira pílula a partir de 900 px, e a do currículo a partir de 1000 px); departamentos, como começar e contato (este só em cima) com 48 px; a primeira tela, o escritório e o rodapé têm a borda curva.

**Larguras em que o desenho muda** (as principais):

| Largura | O que muda |
|---|---|
| 600 px | botões da primeira tela lado a lado |
| 640 px | departamentos em duas colunas; formas dos números maiores; telefone e e-mail lado a lado no contato (endereço e horário embaixo, na largura toda) |
| 768 px | margens maiores; a maquete vira notebook; "para quem" em grade; rodapé em colunas |
| 900 px | números numa pílula só; escritório, perguntas e como começar lado a lado; pílula com a frase; o `site.js` também muda (variável `largo`) |
| 1024 px | medalhão no centro; Área com a lista ao lado; contato em dois blocos |
| 1000, 1240 e 1600 px | ajustes da faixa do currículo, do contato e de telas grandes |

**Celular (até 639 px):** desde 27/12/2026 tudo o que é só dele mora num bloco único, "CELULAR", no fim do `estilo.css`: abertura com duas peças (sem a guia solta), ícones da Área do Cliente em cima do aparelho, departamentos de lado, sem medalhão, balões das dúvidas nem barras do horário.

A primeira tela nova tem as suas: **deitado** é a partir de 820 px e mais largo que alto; o resto é **em pé**. Há ainda ajustes para celular baixo, notebook baixo (até 740 px de altura) e tela grande.

## Como o movimento funciona

A ideia: o `index.html` já é o estado final (guia paga, números certos). O `site.js` só acrescenta o movimento, mexendo em posição, tamanho, giro, transparência e traço dos desenhos.

**Ferramentas do começo do `site.js`:**

- `ASSENTAR`, `SAIR`, `TRACO`, `firme()`, `viva()`, `T`, `PASSO`, `MIUDO`, `ATO`, `D`, `MENOR`, `APAGADO`, `PULSO`, `ACENO`: as curvas, tempos e distâncias da casa.
- `VER`, `VER_MIUDO`, `PASSOU`, `COLA`: quando uma cena dispara e como segue a rolagem.
- `um()`, `todos()`: acham peças na página.
- `soltar()`: tira o que a animação deixou na peça.
- `preparar()`: põe a cena no ponto de partida.
- `tocar()`: toca e garante que chega ao fim.
- `quandoEntrar()`: faz algo uma vez, quando a peça aparece na tela.
- `emFila()`: uma cena por vez.
- `cena()`: junta `preparar()`, `tocar()` e `quandoEntrar()`; só anima o que estava abaixo da tela quando o script chegou.
- `linhaDoTempo()`, `rolando()`: sequência de passos; acompanhar a rolagem.
- `encaixarN()`, `pagar()`, `acenar()`: o N fecha; a guia vira "Pago"; o ícone balança.
- `encenar()`, `miniatura()`: os gestos dos desenhos (departamentos, para quem, currículo).
- `pendentes` e `completarTudo()`: terminam as cenas na hora ao imprimir ou chegar pelo teclado.

`botoes()` dá a resposta ao toque e ao mouse.

**A ordem em que tudo começa** (fim do arquivo, bloco "começo"):

1. `pilula()`, `areaDoCliente()`, `respostas()`.
2. Se há movimento: avisos de impressão, `numeros()`, `abertura()`, `profundidade()`, `departamentos()`, `escritorio()`, `fraseQueAcende()`, `comQuem()`, `comoComecar()`, `duvidas()`, `contato()`, `trabalheConosco()`, `botoes()`.

**As classes do `html`:** um script pequeno no alto do `index.html` põe `abre` (esconde o texto da primeira tela) e `monta` (esconde as imagens) até o `site.js` chegar. Se ele não chegar, `abre` sai aos 0,9 s e `monta` aos 2,6 s, e tudo aparece.

| Situação | O que acontece |
|---|---|
| `?parado=1` no fim do endereço | classe `parado`: nada se anima; a pílula só aparece e some; a maquete não passeia |
| Aparelho pede menos movimento | o mesmo que acima |
| Sem JavaScript | página inteira no estado final; perguntas e troca de partes da Área funcionam; a pílula flutuante não aparece |
| Abrir o `index.html` com duplo clique | o navegador não carrega o `site.js`: fica sem animação e sem pílula. Use o servidor |

## Como trocar as coisas mais comuns

Edite a `r3-vinho`. Depois de salvar, recarregue a página no servidor local. As contagens abaixo são dela.

**Enquanto a primeira tela nova não entrar:** o que você mudar na primeira tela da `r3-vinho` vai ser trocado pelo leque. Mude também na `tela-1-leque`.

| O quê | Onde e como achar | Cuidado |
|---|---|---|
| WhatsApp (link) | `index.html`: procure `5538984221364` (17 links) | 55 + 38 + número, sem espaços. A mensagem pronta vem depois de `text=`, codificada (`%20` é espaço); há mensagens diferentes |
| WhatsApp (escrito) | `index.html`: procure `98422-1364` (3: perguntas, contato, rodapé) | `&nbsp;` é um espaço que não quebra linha; mantenha |
| Telefone (o celular da Nilma desde 24/12/2026) | `index.html`: `+5538988384827` (4 links), `98838-4827` (3 escritos, mais o `aria-label` da pílula) e `98838-4827` no bloco `ld+json` do alto | `ld+json` são os dados que o Google lê |
| E-mail | `index.html`: `nilmacontabilidade@gmail.com` (`ld+json`, perguntas, contato duas vezes, currículo) | no contato, trocar o link e o texto |
| Endereço | `index.html`: procure `Martinho`: acha o texto (`ld+json`, perguntas, contato) e também os 4 links de mapa (`maps/search`; neles os espaços são `+` e `ê` é `%C3%AA`) | se mudarem o CEP, o bairro ou a cidade, procure também `39550-000`, `Centro` e `Taiobeiras` |
| Horário | `index.html`: perguntas e `.dado-hora` | o desenho da semana é separado: larguras `.b-m`, `.b-t`, `.sexta .b-t` e posições `.sem-h em` no `estilo.css`, calculadas de 7h a 18h; os rótulos `7h`, `11h`, `13h`, `18h` estão no HTML |
| Números da faixa | `index.html`: `data-conta` | troque o texto entre `<b>` e `</b>` (é ele que aparece e anima) e o `data-conta` igual. Só algarismos: com "+" ou ponto, não gira. Com mais de 3 algarismos, confira se o número ainda cabe dentro da forma |
| Serviço de um departamento | `index.html`: dentro de `.dep-a` a `.dep-d`, copie um `<li>` de `ul.vistos` e troque o texto do `<span>` | os quatro cartões crescem juntos no computador; confira se o medalhão não encosta no texto |
| Pergunta nova | `index.html`: em `.duvidas-lista`, copie um bloco `<details>…</details>` sem o `open` | o movimento vale sozinho; não precisa mexer no `site.js` |
| Texto de um botão | `index.html`: ache o texto e troque só as palavras. O trecho `<svg …>…</svg>` é o ícone: deixe como está (ele pode vir antes ou depois das palavras) | o mesmo texto pode estar em vários lugares ("Quero abrir uma empresa" está em 4). Texto comprido pode estourar na primeira tela (os botões não quebram linha em alguns tamanhos). A mensagem do WhatsApp não muda junto |
| Título da aba e descrição (o que o Google e um link enviado mostram) | `index.html`, no alto: `<title>`, `description`, `og:title` e `og:description` | são quatro lugares; o título se repete em dois, e as duas descrições são parecidas, mas não iguais |
| Endereço da Área do Cliente | `index.html`: os links `/cliente` ("Já sou cliente", "Entrar na Área do Cliente" e a resposta das perguntas) | a Área fica no mesmo endereço do site |

## Como ver e como publicar

Na raiz do projeto, com os pacotes já instalados:

| Comando | O que faz |
|---|---|
| `npm run site:contabilidade` | o site em `http://localhost:5990/`. Ctrl+C para parar |
| `npm run site:contabilidade -- 5990 http://localhost:5991` | o site e, no mesmo endereço, a Área do Cliente que roda na porta 5991 (o `npm run dev` dela): `http://localhost:5990/cliente` |
| `npm run site:contabilidade -- montar` | só o site, em `apps/web/dist-sites/contabilidade/` (para ver o que vai) |
| `npm run site:contabilidade -- conferir` | o pacote do site com a Área (`apps/web/dist-sites/site`), servido com as regras do `firebase.json` |
| `npm run sites -- site --canal=<nome> --exemplos` | uma prévia no próprio Firebase, com dados de exemplo, num link à parte que some sozinho |
| `npm run sites -- site` | **publica** (só com o dono mandando) |

- A página parada, sem as animações: acrescente `?parado=1` ao endereço.
- No `.claude/launch.json`, a entrada `site-contabilidade` sobe o mesmo servidor.
- O servidor, a montagem e a conferência são do `scripts/site-contabilidade.mjs`. O anime.js vem de `node_modules`: o servidor o entrega em `lib/anime.esm.min.js` e a montagem o copia para lá.
- Arquivos que começam com `.` ou `_`, a pasta `variantes` e este `.md` não vão para a hospedagem.

### O site e a Área do Cliente no mesmo endereço (24/12/2026)

O dono pediu que a Área do Cliente ficasse no mesmo endereço do site (`nilmacontabilidade.com/cliente`), "pra n ficar sambando de um site pro outro". Ficou assim:

- **Um site do Firebase só para isso**, o `nilma-contabilidade` (projeto `entregas-2e5e2`): o site na raiz e a Área em `/cliente` (e em `/mandei` e `/simulador-jornada`, que são dela). É para ele que o domínio `nilmacontabilidade.com` aponta.
- **O endereço só da Área** (`cliente.nilmacontabilidade.com`, o site `nilma-cliente`) continua como sempre foi: é dele todo link já mandado a cliente, e nele a raiz e qualquer caminho abrem a Área.
- Os dois saem **sempre juntos**, da mesma cópia do código: `npm run sites -- site` leva o `cliente`, e o contrário também (`scripts/sites.mjs`, `JUNTOS`).
- Ao publicar, o `scripts/sites.mjs` gera a Área e chama o `juntarComAArea()`: os arquivos do site vão para a raiz do pacote e a página da Área passa a se chamar `area.html`. As regras do `apps/web/firebase.json` mandam `/cliente`, `/mandei` e `/simulador-jornada` para ela. A raiz é do site, então **não existe a regra geral `**`**: endereço que não existe mostra o `404.html`.
- Rota nova na Área precisa da regra correspondente no `firebase.json`. O teste `apps/web/src/aplicativos/cliente/dados/hospedagem.test.ts` reprova se as duas listas ficarem diferentes.
- No site junto, a página da Área leva a marca `<meta name="nilma-site" content="/">`: com ela, o "Voltar ao site" fica no mesmo endereço (`apps/web/src/aplicativos/cliente/dados/site.ts`).
- O "não indexar" vale só nos caminhos da Área; o site em si é para o Google achar.
- No endereço do site, as guias e os recibos do SCI Report dependem de a função `nads-sci-report` aceitar esse endereço (a lista `ORIGENS` do `funcoes/index.js`, que só muda com o dono mandando). O dono liberou `https://nilmacontabilidade.com` em 24/12/2026; o endereço provisório (`nilma-contabilidade.web.app`) continua de fora.

## O que ainda falta

- O dono conferir os textos (as regras de construção os tratam como provisórios).
- Confirmar os números: o 300 foi ele que pediu; o "600 clientes atendidos" veio do site antigo (de 2023) e ele ainda não disse se muda.
- CNPJ e CRC, para mostrar a linha escondida do rodapé.
- Fotos do escritório e da equipe, se houver. O `index.html` tem comentários dizendo onde entrariam (primeira tela).
- Apontar o domínio `nilmacontabilidade.com` para o site novo (o DNS fica na Hostinger; hoje ele ainda mostra o WordPress antigo).
- Depois que o endereço novo firmar: os links que o escritório e os robôs mandam passam a sair com ele, e o app do Android passa a reconhecê-lo.
