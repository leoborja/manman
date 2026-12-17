# Instruções pro Claude deste repositório

O Mànmàn é um app de flashcards de mandarim que já está no ar em
https://leoborja.github.io/manman/ — servido pelo GitHub Pages **direto do `main`**.
Não existe staging: o que entra no `main` está publicado no celular das quatro pessoas
da turma em segundos. É HTML/JS puro, sem build e sem dependências.

Antes de qualquer coisa, decida em qual dos dois trabalhos você está — as regras são
diferentes e misturá-los é o que quebra o app:

- **Conteúdo** (palavra ou frase nova) → mexe em `seed/seed_cards.json` e nos arquivos
  gerados a partir dele. Vai direto no `main`. É o fluxo descrito aqui embaixo.
- **Funcionalidade** (`app.js`, `index.html`) → branch + PR, nunca direto no `main`.
  Ver "Trabalhando junto" no `README.md`.

**Um trabalho de conteúdo não toca em `app.js` nem em `index.html`.** Se você se pegou
editando um dos dois pra fazer uma palavra aparecer, pare: ou o JSON está com o campo
errado, ou é outra tarefa. Deck que ainda não tem rótulo em `DECK_LABELS` aparece com o
nome capitalizado sozinho — funciona, não precisa de código.

## Primeiro clone (uma vez por máquina)

```bash
git clone https://github.com/leoborja/manman.git && cd manman
git config core.hooksPath hooks          # hook que barra commit com chave do Supabase
python3 -m pip install fonttools brotli  # só pra gerar a fonte
brew install ffmpeg                      # só pra baixar áudio nativo
```

O `git config` não é opcional: o git não instala hook sozinho, então **cada clone precisa
rodar essa linha uma vez** — sem ela a trava contra vazar chave não existe nessa máquina.

### A chave do Supabase

Os scripts que falam com o banco precisam dela — o `supabase/seed.py`, o passo final
do `build_audio_nativo.py` e o `tools/push_historias.py`. Ela chega pelo Leo, por canal
privado, e **mora fora da pasta do projeto**, junto da `ELEVEN_API_KEY` que o áudio das
frases e das histórias usa:

```bash
mkdir -p ~/.config
cat > ~/.config/manman.env <<'EOF'
export SUPABASE_URL=https://xxxxxxxx.supabase.co
export SUPABASE_SERVICE_KEY=eyJ...
export ELEVEN_API_KEY=sk_...
EOF
chmod 600 ~/.config/manman.env
```

Depois disso, todo comando que fala com o banco começa com
`source ~/.config/manman.env &&`.

Por que fora da pasta: este repositório é **público** e a `SUPABASE_SERVICE_KEY` ignora o
RLS por completo — quem a tem apaga o deck e sobrescreve o progresso dos quatro. Segredo
publicado não se apaga: sai do arquivo mas fica no histórico, nos forks e em qualquer
clone que já exista, e a recuperação é rotacionar a chave (o que derruba todo mundo), não
editar o commit. O `.gitignore` cobre o que a gente previu, não o que ninguém imaginou —
por isso a regra é o arquivo nunca existir dentro de `manman/`, nem temporariamente, nem
"só pra testar um script".

Rodar local: `python3 -m http.server 8080` → http://localhost:8080/

## Adicionar palavras e frases — o passo a passo

### 0. Puxe antes de começar

```bash
git pull --rebase origin main
```

Sem isso o pipeline regenera a fonte e os traçados a partir de um seed velho e **apaga os
caracteres que a outra pessoa acabou de adicionar** — os dois arquivos são binário / JSON
de uma linha, que o git não sabe mesclar. Os scripts têm uma trava (`tools/sync_guard.py`)
que barra justamente isso; se ela reclamar, a resposta é o `git pull --rebase`, nunca
`MANMAN_SKIP_SYNC=1`.

Depois do pull, traga o que foi mexido no backoffice (ver "Backoffice" mais abaixo):

```bash
source ~/.config/manman.env && python3 tools/puxa_cartas.py
```

Se ele trouxe alguma coisa, commite isso sozinho antes de começar o seu trabalho — o diff
é o que o professor mudou, e merece um commit com nome próprio.

### 1. Editar `seed/seed_cards.json`

É a **fonte de verdade** do deck. O banco é a cópia — editar pelo painel do Supabase é
perda de tempo, o próximo seed sobrescreve.

Palavra:

```json
{
  "id": "shu",
  "hanzi": "书",
  "pinyin": "shū",
  "pt": "livro",
  "deck": "escola",
  "fonte": "cap3",
  "data_aula": "2026-09-10",
  "nota": "O que a pessoa precisa lembrar — opcional"
}
```

Frase:

```json
{
  "id": "fr-sou-brasileiro",
  "tipo": "frase",
  "hanzi": "我是巴西人",
  "pinyin": "Wǒ shì Bāxī rén",
  "pt": "Eu sou brasileiro",
  "deck": "paises",
  "data_aula": "2026-09-10",
  "nota": "País + 人. O 是 liga substantivo a substantivo — com adjetivo seria 很"
}
```

Regras que importam:

- **`id`** é o pinyin sem tom e sem espaço (`shu`, `nihao`). Repetiu, desempate com
  sufixo em português: `ma-cavalo`, `ma-mae`, `ma-pergunta`. Frase começa com `fr-` e um
  resumo em português. **O id é a chave do upsert e do arquivo de áudio** — reaproveitar
  um id existente sobrescreve a carta do outro; trocar o id de uma carta antiga cria uma
  segunda carta e zera o histórico de quem já estudava a primeira.
- **`pinyin` com tom** (`shū`, `mǎ`) — é o que a carta mostra e o que procura a gravação.
- **Na frase, pinyin separado por palavra** (`Wǒ shì Bāxī rén`, não `Wǒshìbāxīrén`): é
  daí que sai a segmentação do modo 🧩 ordenar, contando as sílabas de cada pedaço. Colar
  tudo junto não dá erro — a frase simplesmente some desse exercício.
- **`deck`** é o tema, em minúscula e sem acento. Os que já existem:
  `saudacoes, numeros, pronomes, verbos, uteis, estados, nomes, familia, comida, paises,
  escola, identidade, gostos, animais, natureza, tempo, interrogativos`. Reaproveite um antes de inventar outro — cada
  deck novo é mais um chip na tela de filtro.
- **`fonte`** é a origem da palavra, e vira o filtro 📖 do app. A turma estuda pelo
  *New Practical Chinese Reader 1* (o `book-1.pdf` da pasta), então é o capítulo:
  `"cap1"`, `"cap2"`, `"cap3"`… — vale o que está no 生词 da lição e as palavras dos
  exercícios dela que o livro escreve em 汉字. O que aparece só em pinyin (os 双音节连读
  e as frases de sala de aula, 听我发音, 跟我念…) é treino de pronúncia e não entra. O que o professor trouxe na aula, fora do livro,
  vai pro capítulo que a turma estudava naquele dia (pela `data_aula`) — não existe
  mais grupo de extras, a turma estuda as duas coisas juntas. Frase escrita pra
  praticar vai pro capítulo do caractere mais avançado dela, pra fase do Curso nunca
  perguntar o que ainda não veio. Fora da aula: `"duolingo"`. Capítulo novo não precisa de código, o chip "Cap. 3" aparece
  sozinho. `"caractere"` é a sala de espera: o ideograma que só entrou no deck por ter
  sido quebrado de uma palavra maior (啡 de 咖啡, 朋 e 友 de 朋友) e que a turma ainda
  não estudou. Quando o livro o ensinar como palavra, a carta SAI de `caractere` e vai
  pro capítulo — o critério é estar listado no 生词 da lição. Caractere solto que só
  aparece na seção 汉字 (土, 可, 匕…) continua onde estava: lá o livro ensina a
  escrever, não uma palavra nova. Por isso o chip fica logo
  depois dos capítulos, antes de "Extras da aula". Na dúvida sobre de onde veio, pergunte ao Leo em vez de chutar.
  **Outro livro:** o Livro 1 (*NPCR 1*) é `"cap3"`, sem prefixo. Livro novo leva o id dele
  na frente: `"npcr2-cap3"`. O livro precisa existir na tabela `livros` (aba Livros do
  backoffice, `supabase/livros.sql`), que dá o nome e a sigla que o app mostra; teoria,
  folhas e o `escopo` das histórias usam o mesmo `npcr2-cap3`.
- **`data_aula`** é o dia da aula em que a palavra entrou (`"2026-09-10"`). Fica como
  registro — não é mais filtro. Palavra que não veio de aula não leva.
- **`nota`** é opcional e aparece no verso.
- **Frase-chave** (as 核心句 / KEY SENTENCES da lição) leva `"tags": ["chave"]`. É
  `tags`, e não um campo próprio, porque o banco só guarda as colunas que o `seed.py`
  manda — um `"chave": true` sumiria no caminho e o app nunca o veria. Se a frase-chave
  já existe no deck (de outro capítulo), só ganha a tag: não troca de `fonte` nem de id.
  Se o livro a escreve diferente de uma frase do texto, entra como frase própria.
- **Não apague cartas do JSON.** O seed é upsert: insere e atualiza, nunca remove. A carta
  fica viva no banco e no app, e some do JSON — que é o pior dos dois mundos. Pra tirar
  de verdade (com o ok do Leo), marque `"deleted": true` na carta: o seed manda, e ela
  sai do app de todo mundo sem sumir do registro.

Antes de seguir, confira que o JSON continua válido e sem id repetido:

```bash
python3 -c "
import json,collections
d=json.load(open('seed/seed_cards.json'))
r=[i for i,n in collections.Counter(c['id'] for c in d).items() if n>1]
print('total:',len(d),'| ids repetidos:', r or 'nenhum')
faltando=[c['id'] for c in d if not all(c.get(k) for k in ('id','hanzi','pinyin','pt','deck'))]
print('cartas com campo obrigatório vazio:', faltando or 'nenhuma')"
```

**Todo 汉字 do deck precisa do bloco cinza** (a decomposição no verso da carta: sentido,
radical em vermelho, peça de som em azul e o porquê). Ele mora em
`Manman/Resources/ideogramas.json`, no repositório do app iOS, e chega aqui como
`seed/ideogramas.json` pelo `tools/traz_do_ios.sh`. Caractere novo sem entrada não dá erro
no app: o bloco simplesmente não aparece. Por isso, a cada capítulo, escreva a entrada dos
caracteres novos e rode no iOS:

```bash
python3 Scripts/check_ideogramas.py ../caminho/do/web/seed/seed_cards.json   # falha se faltar algum
python3 Scripts/build_radical_de.py /tmp/makemeahanzi-dictionary.txt
```

Evite glifo raro (fora do Hanzi.ttf, ou acima de U+FFFF) no texto da explicação: a fonte
não o desenha.

### 2. Mandar pro banco

```bash
source ~/.config/manman.env && python3 supabase/seed.py
```

Sobe as cartas novas e atualiza as que mudaram (upsert por `id`). O caminho do `.env` é
o de cada máquina: `~/.config/manman.env` é a convenção deste repositório (é o que os
scripts citam quando a chave falta), mas quem já tem as variáveis em outro arquivo usa o
seu — o que não pode é o arquivo morar dentro de `manman/`.

Se ele parar com 🛑 "editada(s) no backoffice", é porque o banco tem edição que o JSON
ainda não trouxe — subir assim desfaria essa edição. Rode o `tools/puxa_cartas.py`,
confira o diff e rode o seed de novo.

### 3. Caractere novo? Fonte e traçados

Só é preciso quando entrou um 汉字 que o deck ainda não tinha. Pra saber:

```bash
python3 -c "
import json,re
cards=json.load(open('seed/seed_cards.json'))
have=set(k for k in json.load(open('strokes/strokes.json')) if k!='_')
want=set()
for c in cards: want.update(re.findall(r'[一-鿿]',c['hanzi']))
print('caracteres novos:', ''.join(sorted(want-have)) or 'nenhum')"
```

Deu "nenhum"? Pule este passo — rodar à toa só gera diff binário. Se veio alguma coisa:

```bash
python3 tools/build_strokes.py       # baixa ~14MB pro /tmp na primeira vez
python3 tools/build_radicals.py      # traço→radical, pro azul da Grade (baixa ~2MB)
python3 tools/build_font.py          # precisa do ukai.ttc em /tmp, ver abaixo
```

O `build_font.py` faz um subset da AR PL UKai CN e procura a fonte de origem em
`/tmp/ukai.ttc`. A completa tem ~20MB e **não vai pro repositório** — se não estiver lá,
baixe de novo (some a cada reboot, e tudo bem):

```bash
cd /tmp && curl -sLO http://ftp.debian.org/debian/pool/main/f/fonts-arphic-ukai/fonts-arphic-ukai_0.2.20080216.2.orig.tar.bz2 \
  && tar xjf fonts-arphic-ukai_0.2.20080216.2.orig.tar.bz2 \
  && cp $(find . -name ukai.ttc | head -1) /tmp/ukai.ttc
```

### 4. Áudio nativo

```bash
source ~/.config/manman.env && python3 tools/build_audio_nativo.py
```

Baixa a gravação de falante nativo do Wikimedia Commons pras cartas novas e liga o
`audio_url` no banco. **Frases ele pula de propósito** — o Commons nomeia arquivo por
sílaba de palavra, então frase inteira é consulta garantidamente vazia lá; elas são o
passo seguinte. Palavra sem gravação disponível cai no TTS do aparelho sozinha, sem
precisar de nada.

### 5. Frase nova? Voz sintética

```bash
source ~/.config/manman.env && python3 tools/build_audio_frases.py
```

Gera `audio/frases/<id>.mp3` na ElevenLabs **só das frases que ainda não têm arquivo** —
rodar duas vezes não refaz nada nem gasta crédito à toa. Voz sintética numa frase é
aceitável (o defeito dela é o 3º tom *isolado*, e frase não tem sílaba isolada), e o TTS
do celular perde no ritmo e na entonação, que é o que a frase precisa.

Se não entrou frase nova, pule — é chamada paga.

**Esse script não toca em palavra**, nem no arquivo nem no banco: lista filtrada por
tipo, conferência do id antes do PATCH e pasta própria. A versão antiga dele
(`tools/build_audio.py`, apagada em 01/09) apagava o `audio_url` do deck inteiro e
desligava as gravações humanas de uma vez — se você encontrar esse nome em algum texto
velho, é a versão que não existe mais.

### 5b. Diálogo novo? Só o roteiro

O modo 💬 diálogo lê `seed/dialogos.json`, que **não tem conteúdo**: é a lista dos ids de
frases que já existem, na ordem em que são ditas.

```json
{ "id": "dl-no-cafe", "titulo": "No café", "deck": "comida",
  "cena": "Você senta com um amigo e o garçom já vem vindo.",
  "falas": [ { "quem": "outro", "card": "fr-beber-oque" },
             { "quem": "voce",  "card": "fr-quero-cafe", "dica": "peça um café" } ] }
```

Regras que importam:

- **Todo `card` tem que existir no `seed_cards.json` e ser frase.** Roteiro com um id que
  não existe (ou que a pessoa desligou) simplesmente não aparece no app — some inteiro,
  sem erro na tela. Se o diálogo que você acabou de escrever não aparece, é isto.
- **Escreva a conversa, não a lista.** A pergunta e a resposta precisam fechar de verdade:
  你饿吗 → 我很饿，我要米饭. Pareamento por tema ("as duas são de comida") produz diálogo
  que ensina errado, e foi justamente por isso que o roteiro é à mão.
- **`dica` é o que DIZER em português**, não a tradução da frase (essa o app já mostra
  embaixo, menor). "diga que está bem e devolva a pergunta" ensina; "Estou bem, e você?"
  só entrega.
- **`deck`** é o tema do roteiro, e é o único filtro que vale no modo — uma conversa no
  café atravessa comida e estados, então escolha o tema da CONVERSA.
- Conferir antes de commitar:

```bash
python3 -c "
import json
cards={c['id']:c for c in json.load(open('seed/seed_cards.json'))}
for d in json.load(open('seed/dialogos.json')):
  for f in d['falas']:
    c=cards.get(f['card'])
    if not c or c.get('tipo')!='frase': print('!!!', d['id'], f['card'])
print('conferido')"
```

Não precisa de banco, de áudio nem de fonte: as frases do roteiro já passaram por tudo
isso quando entraram. Um diálogo novo é conteúdo — vai direto no `main`, com o JSON.

### 5c. História nova? Texto, áudio e bucket

O modo 📖 Histórias (app iOS) lê `seed/historias.json`: uma história curta, linha a
linha, com perguntas de compreensão. **Ao contrário do diálogo, ela tem conteúdo
próprio** — cada linha é texto corrido, com pinyin, português e uma faixa de áudio.

As histórias formam uma **escada de nível**. Cada uma declara no `escopo` as origens
(`fonte` das cartas) de onde tira o vocabulário, e o app só a mostra a quem escolheu
TODAS essas origens. Os degraus são "até o cap. N", em dois sabores:

| escopo | quem vê |
|---|---|
| `["cap1","cap2","cap3"]` | quem está no cap. 3 ou além |
| `["cap1","cap2","cap3","duolingo"]` | isso + a chave "Duolingo" |

**Entrou capítulo novo?** Escreva 2–3 histórias do degrau novo. As antigas não
estragam — o escopo delas continua valendo.

```json
{ "id": "h-no-mercado", "titulo": "去超市", "pinyin": "Qù chāoshì", "pt": "Ao supermercado",
  "escopo": ["cap1","cap2","cap3","cap4","duolingo"],
  "linhas": [
    { "hanzi": "今天很热。", "pinyin": "Jīntiān hěn rè.", "pt": "Hoje está calor." },
    { "quem": "林娜", "hanzi": "我要冰奶茶。", "pinyin": "Wǒ yào bīng nǎichá.", "pt": "Quero chá gelado." } ],
  "perguntas": [
    { "hanzi": "林娜要什么？", "pinyin": "Lín Nà yào shénme?", "pt": "O que a Lin Na quer?",
      "opcoes": [ { "hanzi": "她要咖啡。", "pinyin": "Tā yào kāfēi.", "pt": "Café." },
                  { "hanzi": "她要冰奶茶。", "pinyin": "Tā yào bīng nǎichá.", "pt": "Chá gelado." } ],
      "certa": 1 } ] }
```

Regras que importam:

- **`id` começa com `h-`** e nunca muda depois de publicado — o áudio é `<id>-NN.mp3`.
- **Só vocabulário do escopo, inclusive nas perguntas e nos nomes.** Olhe o deck por
  origem antes de escrever. Pegadinha: até o cap. 2 não existe 是 nem 她 (são do cap. 3),
  então esses degraus saem em diálogo ("他很忙", "我要咖啡").
- **Linha com pontuação final** (。？！) — a voz usa ela pra entonação.
- **Linha nova vai no FIM.** O áudio é numerado pela posição: inserir no meio
  desalinha todas as de baixo (aí apague as faixas daquela história e gere de novo).
- **3 perguntas**, uma resposta certa cada, sobre fatos do texto.

O passo a passo, nesta ordem:

```bash
python3 tools/check_historias.py                                              # grátis: cada 汉字 contra o escopo
source ~/.config/manman.env && python3 tools/build_audio_historias.py         # PAGO: só as linhas sem áudio
source ~/.config/manman.env && python3 tools/push_historias.py --dry-run      # o que subiria
source ~/.config/manman.env && python3 tools/push_historias.py                # publica
```

- O `check` barra caractere fora do escopo. Ele confere caractere, não palavra — dois
  caracteres conhecidos podem formar uma palavra que o deck não tem, e isso é olho seu.
- O áudio usa a mesma voz das frases (ElevenLabs), e ela já trocou 林娜 por "李诺" e
  哪国人 por "哪个人". **Ouça as faixas novas antes de publicar.** Faixa errada: apague o
  mp3 e rode o `build_audio_historias.py` de novo.
- O `push` sobe pro bucket público `historias` do Supabase só as faixas que mudaram, e a
  lista por último. **Quem abrir o app com internet já recebe** — sem release do app.
- Depois do push, commite `seed/historias.json` e `audio/historias/` no `main` (passo 6):
  o repo é a fonte, o bucket é a cópia publicada.

### 6. Commitar e publicar

```bash
git add seed/seed_cards.json seed/dialogos.json seed/historias.json audio/nativo/ audio/frases/ audio/historias/ fonts/ strokes/
git commit -m "..."
git push origin main
```

Num trabalho de conteúdo os arquivos gerados **vão junto no commit** — os MP3s precisam
estar publicados no Pages, senão o `audio_url` que o passo 4 gravou no banco aponta pra
404 no celular de todo mundo. (Ao contrário do trabalho de funcionalidade, onde arquivo
gerado nunca entra no commit.)

## Backoffice (`admin.html`)

https://leoborja.github.io/manman/admin.html — a lista de todas as cartas do banco, com
filtro, agrupar por capítulo/livro/tema e colunas, e a edição de cada uma (livro e
capítulo, 汉字, pinyin, português, tema, nota). É por onde o professor parceiro reorganiza o
deck sem mexer no git. Entra com a conta do app; **só grava quem está na tabela `admins`**
do banco (o RLS barra o resto, a página só mostra "Só leitura").

- **Grava direto no banco.** Quem abrir o app com internet já recebe. Cada mudança fica em
  `cards_historico` (quem, quando, antes e depois) e aparece na aba Histórico.
- **O JSON vem depois.** A carta editada ganha `editado_em`; o `tools/puxa_cartas.py`
  reescreve no `seed_cards.json` só as linhas dessas cartas (e põe no fim as criadas lá),
  levando o `editado_em` junto. O `seed.py` compara esse campo e **se recusa a subir** o
  JSON enquanto o banco tiver edição mais nova — é o que impede o seed de desfazer o
  trabalho do professor.
- **Não escreva `editado_em` à mão.** Ele só serve de marca para essa comparação.
- **O que o backoffice não faz:** fonte e traçados de 汉字 novo (passo 3) e áudio (passos
  4 e 5). O editor avisa quando um caractere não está na fonte, e oferece desligar a
  gravação quando o 汉字 ou o pinyin mudam (a gravação antiga não bate mais).
- **Tirar do app** é `deleted = true`, como no JSON. Ninguém apaga carta pelo backoffice.

Ligar o backoffice no banco é uma vez só: `supabase/fase3_backoffice.sql` no SQL Editor.
Dar acesso a alguém (que já tenha conta no app), também no SQL Editor — e-mail nunca no
repositório, que é público:

```sql
insert into admins (user_id, nome)
select id, 'Nome' from auth.users where email = '<e-mail>'
on conflict (user_id) do nothing returning *;
```

## Nunca

- **Não escreva `audio_url` no seed nem no painel do Supabase.** Quem manda nessa coluna
  são os dois scripts de áudio, e é por isso que rodar o `seed.py` não desliga as
  gravações — ele mandaria a coluna vazia junto.
- **Não commite PDF.** O livro do professor fica na pasta e o repositório é público — o
  `.gitignore` barra `*.pdf` por isso.
- **Não passe `--no-verify`** pra escapar do hook de pre-commit sem entender o que ele
  achou. Ele existe pra uma coisa só: chave do Supabase indo pro público.
- **Não force push no `main`.** É o que está no ar.
