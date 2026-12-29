# A maquete do centro (o mapa do escritório no site)

O mapa da parte "O escritório" do site é uma maquete em 3D do centro de Taiobeiras, feita por programa no Blender (não tem
arquivo desenhado à mão). Destes arquivos saem as imagens e os filmes de `apps/web/sites/contabilidade/`:

| Arquivo do site | O que é |
|---|---|
| `mapa.webp`, `mapa-media.webp` | a imagem deitada, para o computador |
| `mapa-celular.webp` | a imagem em pé, para o celular |
| `mapa-telhados.webp`, `mapa-telhados-celular.webp` | o recorte dos telhados: o que a página pinta de vinho em cima do mapa |
| `mapa.mp4`, `mapa-celular.mp4` | o filme de 10 segundos, a 60 quadros por segundo, que se repete sem emenda, com carros, motos e pessoas |
| `mapa-fina.mp4` | o mesmo filme deitado, maior e em AV1, para tela grande de aparelho que abre esse formato sem esforço |

## O que tem em cada arquivo

- `cidade.json`: as ruas e as áreas verdes, do OpenStreetMap (29/12/2026). O crédito "© OpenStreetMap" é obrigatório no site.
- `peca_*.py`: as ferramentas (material, parede, janela, letreiro, árvore), o chão, as casas e a luz. `peca_frota.py` tem os 34 veículos
  (carro, fusca, kombi, van, furgão, picape, caminhão, ônibus) e as motos.
- `centro.py`: o que é de verdade, conferido pelas fotos da rua: o prédio da Nilma, as lojas da Praça do Mercado e da avenida, o Mercado Municipal, a
  praça aberta, o estacionamento da frente do Mercado e os prédios do fim da rua. **Para trocar uma loja, é aqui.**
- `contexto.py`: as casas em volta, que são cenário e vão clareando com a distância.
- `detalhes.py`: portas, molduras, varais, painéis, antenas, placas, setas, postes, bancos e plantas.
- `vida.py`: as pessoas, os carros, as motos e as bicicletas, com o caminho de cada um. Cada um escolhe a hora de sair em que não bate em
  ninguém; quem não acha hora fica de fora e aparece como "SEM VAGA".
- `montar.py`: junta tudo e guarda `cidade.blend` (uns 700 MB, fica fora do projeto). Avisa "EM CIMA DA RUA" se um prédio invadir uma rua.
- `filmar.py`: abre `cidade.blend` e tira os quadros (`larga` para o computador, `alta` para o celular) e duas imagens da cidade vazia, que
  seguram o fundo parado no filme. A posição da câmera está em `VISTAS`.
- `telhados.py`: vê, casa por casa, quem fica inteiro no alto do mapa e quem some no vinho, e faz o recorte das duas vistas. A altura do
  corte está em `LINHA` (0 é o alto da imagem). Se a câmera do `filmar.py` mudar, mude a daqui também.
- `fazer.sh`: roda tudo, do começo ao fim, e deixa as imagens e os filmes prontos numa pasta.
- `atravessa.py`, `bate.py` e `some.py`: a conferência. O primeiro acha quem passa por dentro de casa, poste ou fio
  (`blender -b cidade.blend -P atravessa.py -- <pasta>`); o segundo, quem bate em quem (`python bate.py`, na pasta do
  `vida.json`); o terceiro, quem aparece ou some no meio da rua (`python some.py vida.json`). Rode os três antes de filmar.

## Como refazer

Precisa do Blender 5.3 e do ffmpeg. Copie esta pasta para um lugar fora do projeto (os quadros ocupam alguns GB) e rode lá:

```sh
BLENDER=/caminho/do/blender.exe sh fazer.sh
```

Montar leva uns 2 minutos; filmar as duas vistas, cerca de 1 hora e 15 numa placa RTX 4060. Se parar no meio, é só rodar de novo:
os quadros prontos são aproveitados. As etiquetas (Nilma, TdeB!, D'Farma, Pink Bijoux, Mercado) não estão na imagem: ficam no
`index.html`, com a posição em % no `estilo.css` (`--x` e `--y`); se a câmera mudar, acerte lá.

As lojas mudam. Os letreiros são aproximados de propósito (não são os logos exatos), e não entra o nome de outra contabilidade.
