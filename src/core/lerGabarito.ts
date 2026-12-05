import { normalizarVersao } from "./fontes";
import { MARCADOR_DIVISOR } from "./divisores";
import { construirLinhas } from "./pdf/buildLines";
import { lerPdf, PdfEscaneadoError } from "./pdf/readPdf";

export interface EntradaGabarito {
  numero: number;
  valor: string;
  versao?: string;
  linha: number;
  pagina?: number;
}

export interface GabaritoLido {
  arquivo: string;
  entradas: EntradaGabarito[];
  versoes: string[];
  linhasIgnoradas: number;
  paginasSemTexto: number[];
}

interface LinhaGabarito {
  texto: string;
  pagina?: number;
}

const CABECALHO =
  /^(?:gabaritos?(?:\s+(?:oficial|preliminar|definitivo))?|respostas?)\b\s*[:–—-]?\s*/i;
const VERSAO =
  /^(?:vers[ãa]o|caderno(?: de prova)?|tipo(?: de prova)?|modelo|cor)(?:\s*[:–—-]\s*|\s+)([^:]+?)(?:\s*:\s*(.*))?$/i;
const PAR =
  /(?:quest[ãa]o\s+)?(\d{1,4})(?:\s*[:.)=–—-]\s*|\s+)(anulad[ao]|certo|errado|verdadeiro|falso|[VF](?:\s*[-/]\s*[VF]|\s*[VF])*|[A-E])(?=$|[\s.,;|])/gi;
const SEPARADOR = /^[\s.,;|]*$/;

export function interpretarGabarito(linhas: LinhaGabarito[], arquivo: string): GabaritoLido {
  const entradas: EntradaGabarito[] = [];
  const versoes = new Set<string>();
  let versao: string | undefined;
  let linhasIgnoradas = 0;

  for (const [indice, linha] of linhas.entries()) {
    let texto = linha.texto
      .trim()
      .replace(/^#{1,6}\s+|^[-+*]\s+/g, "")
      .replace(/\*\*|__|`/g, "")
      .replace(/\|/g, " ")
      .trim();
    if (
      !texto ||
      texto === MARCADOR_DIVISOR ||
      /^[:\s-]+$/.test(texto) ||
      /^(?:quest[ãa]o|n[úu]mero|item)\s+(?:resposta|gabarito|alternativa)$/i.test(texto)
    )
      continue;

    texto = texto.replace(CABECALHO, "");
    if (!texto) continue;
    const cabecalho = VERSAO.exec(texto);
    if (cabecalho) {
      versao = normalizarVersao(cabecalho[1]);
      versoes.add(versao);
      texto = cabecalho[2]?.trim() ?? "";
      if (!texto) continue;
    }

    const pares = [...texto.matchAll(PAR)];
    let fim = 0;
    const completa = pares.every((par) => {
      const trecho = texto.slice(fim, par.index);
      fim = par.index + par[0].length;
      return SEPARADOR.test(trecho) && Number(par[1]) > 0;
    });
    if (!pares.length || !completa || !SEPARADOR.test(texto.slice(fim))) {
      linhasIgnoradas++;
      continue;
    }
    for (const par of pares) {
      entradas.push({
        numero: Number(par[1]),
        valor: par[2].toUpperCase(),
        versao,
        linha: indice + 1,
        pagina: linha.pagina,
      });
    }
  }

  return { arquivo, entradas, versoes: [...versoes], linhasIgnoradas, paginasSemTexto: [] };
}

export async function lerArquivoGabarito(arquivo: File): Promise<GabaritoLido> {
  const extensao = arquivo.name.toLowerCase().split(".").at(-1);
  let resultado: GabaritoLido;
  if (extensao === "pdf") {
    try {
      const leitura = await lerPdf(arquivo);
      resultado = interpretarGabarito(construirLinhas(leitura.paginas), arquivo.name);
      resultado.paginasSemTexto = leitura.paginasSemTexto;
    } catch (erro) {
      if (erro instanceof PdfEscaneadoError) {
        throw new Error("O PDF está sem texto selecionável. Use um gabarito em TXT ou Markdown.");
      }
      throw erro;
    }
  } else if (extensao && ["txt", "md", "markdown"].includes(extensao)) {
    const texto = await arquivo.text();
    resultado = interpretarGabarito(
      texto.split(/\r\n?|\n/).map((valor) => ({ texto: valor })),
      arquivo.name,
    );
  } else {
    throw new Error("Escolha um gabarito em PDF, TXT ou Markdown.");
  }

  if (!resultado.entradas.length) {
    throw new Error(
      "Nenhuma resposta numerada foi encontrada. Use pares como 1 - B ou 2 - ANULADA.",
    );
  }
  return resultado;
}
