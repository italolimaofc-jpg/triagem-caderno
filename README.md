# Triagem caderno

Implemente exatamente esta especificação em anexo (triagem-caderno-lovable.md), na ordem da seção 14, para construir o app Triagem Caderno. Ele extrai questões de PDF e Markdown e converte para o formato JSON especificado de forma 100% determinística e client-side.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://triagem-caderno.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/9c342fca-4ad9-42ef-a301-3cb7f8a1ff01).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Catálogo oficial do Caderno

O Triagem consulta `/api/catalogo` no Caderno ao abrir. Em **Config**, o botão
**Atualizar catálogo** repete a consulta. Use `VITE_CADERNO_CATALOGO_URL` para
apontar para outro servidor durante o desenvolvimento.

```sh
VITE_CADERNO_CATALOGO_URL=http://localhost:3001/api/catalogo npm run dev
```

O catálogo inicial em `src/core/catalogo-inicial.json` é uma cópia do catálogo
versionado do Caderno. A última resposta válida fica no navegador, separada dos
rascunhos. A atualização das sugestões não reclassifica as questões salvas.

## Dicionários de áreas e assuntos

Em **Configurações → Dicionário de áreas**, use **Preencher e vincular ao Caderno**.
O Triagem monta as palavras-chave a partir dos pares oficiais de área e assunto
e inclui variações revisadas apenas quando o par existe no catálogo. Termos
ambíguos não viram regras automáticas; as palavras-chave oficiais são buscadas
no enunciado, não nas alternativas ou na explicação. Se houver conflito entre
áreas, a questão conserva o aviso de revisão.

Com o vínculo ativado, atualizações do catálogo renovam as regras oficiais para
as próximas importações. Regras personalizadas e questões já carregadas não são
reescritas. É possível pausar o vínculo sem apagar os dicionários.

## Fonte e recortes

Em **Revisar**, abra uma questão para ver seu arquivo, número original, páginas e
modo de extração. Em **Avisos** e **Exportar**, use **Abrir fonte** para ir à página
da pendência. No celular, os painéis ficam nas abas **Questão** e **Fonte**.

Para anexar uma figura ou tabela, marque a região da página, gere a prévia e
confirme. O PDF e os recortes ficam no IndexedDB. O rascunho baixado inclui os
arquivos disponíveis e pode ser reaberto em outro navegador. Figuras faltantes
ou recortes indisponíveis aparecem como aviso em **Revisar** e **Exportar**,
sem excluir a questão do JSON quando ela estiver pronta nos demais campos.
Recortes válidos seguem no JSON dos tipos compatíveis. As discursivas são
exportadas sem anexos; adicione essas imagens diretamente no Caderno.

## Gabarito separado

Em **Revisar**, abra **Importar gabarito separado**, selecione o lote e salve a
versão impressa na prova. Para uma prova de versão única, use um rótulo como
`Única`. Carregue um PDF com texto selecionável, TXT ou Markdown.

Use pares numerados, como `1 - B`, `2 - V-F-V-F` ou `3 - ANULADA`. Se o
arquivo tiver várias versões, use um cabeçalho como `Versão A` antes dos pares
de cada versão. Quando o arquivo não identifica a versão, a confirmação na
prévia associa o arquivo à versão selecionada.

Na prévia, escolha quais conflitos aplicar e confirme o lote e a versão. A
origem fica registrada na questão. **Desfazer última aplicação** restaura as
respostas que ainda correspondem à aplicação, preservando as edições posteriores.

## OCR seletivo e Markdown

Ao abrir um PDF, o Triagem extrai o texto nativo e sugere as páginas com pouco
texto no painel **OCR seletivo do PDF**. Aceita seleções como `2, 4-6`. O OCR
roda somente nessas páginas. Cancele ou tente de novo pelo mesmo painel, sem
duplicar questões. O reprocessamento mantém edições e gabaritos já vinculados.

Em **Organizar trechos em Markdown (opcional)**, prepare só as páginas
selecionadas. O prompt pode ser copiado manualmente e o Markdown conferido pode
ser colado no Triagem. Mantenha os marcadores `<!-- página N -->`, a ordem do
texto e o número original. Use `[ILEGÍVEL]` onde não for possível ler e
`Gabarito: [SEM GABARITO]` quando a resposta não estiver na fonte. A colagem
aceita reorganização do texto local e não atribui novos gabaritos.

O rascunho inclui as páginas processadas para continuar a revisão em outro
navegador. O PDF e os trechos ficam no dispositivo. O OCR pode baixar seus
recursos estáticos na primeira execução.

## Área, assunto e tags nas provas em Markdown

Na importação direta de `prova.md` (`.md` ou `.markdown`), cada questão pode
trazer os campos opcionais `Área:` e `Assunto:` em linhas próprias, após as
alternativas (ou o enunciado discursivo) e antes de `Comentário:`. Exemplo:

```markdown
Área: Pediatria
Assunto: Asma
Tags: Crise asmática grave; Corticoide sistêmico
```

O primeiro valor não vazio de cada campo tem prioridade sobre a classificação
automática. Se um campo faltar ou vier vazio, só ele segue a classificação
habitual. Se apenas a área for informada, o dicionário de assuntos usa essa
área. Os campos aparecem em **Revisar** e no JSON, sem entrar no enunciado,
nas alternativas ou no comentário. Não os inclua no gabarito separado.

### Tags

Arquivos `.md` e `.markdown` podem trazer uma linha opcional `Tags:` por questão.
Use ponto e vírgula para separar os rótulos. Exemplo:

```markdown
Tags: Crise asmática grave; Corticoide sistêmico
```

Importe o arquivo de prova no Triagem, confira **Tags da questão** em **Revisar**
e exporte o JSON. A linha não faz parte do enunciado, da alternativa nem do
comentário. As tags seguem no campo `"tags"` do JSON; questões sem tags
continuam no formato anterior. O Triagem mantém a primeira grafia válida de
cada tag, desconsiderando diferenças de caixa, acentos e espaços. Rótulos
vazios ou com mais de 40 caracteres são ignorados e são mantidas até 10 tags.
Não coloque tags no gabarito separado.

**Trecho para acrescentar ao prompt de transcrição:**

```text
Em prova.md, após as alternativas (ou o enunciado discursivo) e antes
de "Comentário:", use linhas próprias: "Área: nome da área", "Assunto: nome
do assunto" e "Tags: tema específico; outro tema". Use, se fornecidos, os nomes
do catálogo do Caderno. Omita os campos sobre os quais não tiver confiança.
Use de 1 a 3 tags temáticas em português, com até 40 caracteres cada,
separadas por ponto e vírgula. Use apenas conceitos realmente cobrados.
Preserve a numeração e o texto originais, as tabelas Markdown e os
marcadores [IMAGEM]. Não adicione esses campos a gabarito.md.
```
