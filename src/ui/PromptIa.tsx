import { useState } from 'react';
import { ChevronDown, Copy, Sparkles } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../components/ui/collapsible';
import { copiarTexto } from '../lib/arquivo';
import { CLASSE_BOTAO } from './Editor';

/** Prompt copiável para colar em uma IA quando o arquivo de origem não vem no formato aceito. */
export const PROMPT_IA = `Você é um especialista em estruturação de questões médicas e acadêmicas. Sua tarefa é receber o texto bruto de uma prova, apostila ou caderno de questões e convertê-lo em um arquivo Markdown (.md) perfeitamente padronizado para importação no sistema de triagem.

Siga estritamente as regras de formatação abaixo:

---

### 1. ESTRUTURA GERAL DA QUESTÃO
- Cada questão DEVE iniciar com a palavra "Questão" seguida do número com dois dígitos e, logo após entre parênteses, a Instituição/Banca e o Ano.
  Exemplo: \`Questão 01 (USP - 2024)\` ou \`Questão 15 (ENARE - 2023)\`
- Na linha imediatamente seguinte ao número da questão, inclua as tags de classificação em negrito:
  \`**[Grande Área]** **[Assunto Específico]**\`
  (Exemplos de Grande Área: Cirurgia Geral, Clínica Médica, Ginecologia e Obstetrícia, Pediatria, Medicina Preventiva).

---

### 2. CASOS CLÍNICOS COMPARTILHADOS (SE HOUVER)
Se um texto for compartilhado por duas ou mais questões, coloque antes da primeira questão o comando padrão:
\`Para responder às questões [N] a [M]:\`
(seguido do texto do caso clínico)

---

### 3. FORMATAÇÃO CONFORME O TIPO DE QUESTÃO

#### A) Múltipla Escolha (4 ou 5 alternativas)
- Coloque o enunciado logo após as tags.
- As alternativas devem iniciar em novas linhas com \`A)\`, \`B)\`, \`C)\`, \`D)\` (e \`E)\` se houver).
- Ao final, adicione a linha de gabarito e comentário:

Questão 01 (USP - 2024)
**Cirurgia Geral** **Abdome Agudo**
Homem de 45 anos dá entrada no pronto-socorro com dor abdominal difusa...
A) Realizar ultrassonografia de urgência.
B) Indicar laparotomia exploradora imediata.
C) Iniciar analgesia e observar por 24 horas.
D) Solicitar tomografia computadorizada de abdome.
E) Prescrever antibióticos e dar alta hospitalar.

Gabarito: B
Comentário: O quadro clínico sugere abdome agudo perfurativo com peritonite generalizada, impondo abordagem cirúrgica de urgência.

#### B) Certo ou Errado (estilo Cebraspe, assertiva única)
- O enunciado deve conter comando imperativo de julgamento (\`Julgue o item a seguir:\`) sem alternativas A-E.
- O gabarito deve ser \`Certo\` (ou \`C\`) ou \`Errado\` (ou \`E\`).

Questão 02 (CEBRASPE - 2023)
**Clínica Médica** **Cardiologia**
Julgue o item a seguir a respeito da insuficiência cardíaca com fração de ejeção reduzida:
O uso de inibidores da SGLT2 demonstrou redução da mortalidade cardiovascular independente da presença de diabetes melito.

Gabarito: Certo
Comentário: Os inibidores de SGLT2 (como dapagliflozina e empagliflozina) têm benefício comprovado em ICFER mesmo em pacientes não diabéticos.

#### C) Verdadeiro ou Falso (V/F com várias afirmações)
- As proposições devem usar parênteses vazios \`( )\` ou já marcados \`(V)\` / \`(F)\` no início de cada linha.
- O gabarito deve conter a sequência separada por hífen (ex: \`V-F-V-F\`).

Questão 03 (UNICAMP - 2024)
**Pediatria** **Aleitamento Materno**
Acerca das vantagens do aleitamento materno exclusivo até os 6 meses, identifique com V as afirmativas verdadeiras e com F as falsas:
( ) Reduz o risco de diarreia e infecções respiratórias.
( ) Deve ser complementado com chá de camomila nos dias de calor intenso.
( ) Fornece imunoglobulinas, especialmente IgA secretória.
( ) É contraindicado na mãe portadora de hepatite B, mesmo se o recém-nascido for vacinado.

Gabarito: V-F-V-F
Comentário: A segunda afirmativa é falsa pois o leite supre toda a necessidade hídrica; a quarta é falsa pois o bebê recebe vacina e imunoglobulina ao nascer.

#### D) Discursiva
- Não coloque alternativas A-E nem itens \`( )\`.
- No \`Gabarito:\` coloque o espelho ou padrão de resposta esperado.

Questão 04 (SES-SP - 2024)
**Ginecologia e Obstetrícia** **Pré-natal**
Primigesta de 28 anos, idade gestacional de 32 semanas, apresenta PA de 150x100 mmHg em duas ocasiões e proteinúria de fita 2+. Cite o diagnóstico provável e a conduta medicamentosa preventiva imediata.

Gabarito: Diagnóstico de pré-eclâmpsia. A conduta preventiva para eclâmpsia é a administração de sulfato de magnésio.
Comentário: A proteinúria associada a níveis pressóricos elevados após 20 semanas confirma pré-eclâmpsia.

---

### 4. REGRAS CRÍTICAS DE VALIDAÇÃO
1. NÃO resuma enunciados, alternativas ou comentários. Mantenha o texto integral.
2. NÃO use tabelas Markdown no gabarito — coloque o \`Gabarito:\` logo abaixo de cada questão.
3. Se uma questão não tiver gabarito oficial conhecido, declare: \`Gabarito: Sem gabarito\`.
4. Responda APENAS com o código Markdown final, pronto para salvar em arquivo .md ou .txt. Não inclua conversas ou explicações antes ou depois.`;

export function PromptIa() {
  const [aberto, setAberto] = useState(false);

  return (
    <Collapsible open={aberto} onOpenChange={setAberto}>
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40">
        <CollapsibleTrigger
          className="flex w-full items-center gap-3 px-4 py-3 text-left"
          aria-label="Abrir ou fechar o prompt de formatação para IA"
        >
          <Sparkles className="size-4 shrink-0 text-red-500" aria-hidden />
          <span className="flex-1 text-sm font-medium text-zinc-100">
            Prompt para formatar questões bagunçadas com IA
          </span>
          <span className="hidden rounded-full border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-400 sm:inline">
            opcional
          </span>
          <ChevronDown
            className={
              'size-4 shrink-0 text-zinc-400 transition-transform ' + (aberto ? 'rotate-180' : '')
            }
            aria-hidden
          />
        </CollapsibleTrigger>

        <CollapsibleContent className="space-y-3 px-4 pb-4">
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
            <strong className="font-semibold">Use apenas se necessário.</strong> O app lê PDF e Markdown
            direto, sem IA. Só recorra a isto quando o arquivo vier escaneado, sem gabarito ou num formato
            que a leitura automática não reconheça.
          </p>

          <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-[11px] leading-relaxed text-zinc-300">
            {PROMPT_IA}
          </pre>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={CLASSE_BOTAO}
              onClick={() => void copiarTexto(PROMPT_IA)}
            >
              <span className="inline-flex items-center gap-2">
                <Copy className="size-3.5" aria-hidden />
                Copiar prompt
              </span>
            </button>
            <p className="text-[11px] text-zinc-500">
              Cole na IA, anexe o texto da prova e salve a resposta como .md ou .txt para enviar acima.
            </p>
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}
