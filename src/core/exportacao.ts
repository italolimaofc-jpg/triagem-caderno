import { PNG_EXPORTAVEL } from "../lib/arquivosLocais";
import { questaoExportSchema, type Questao } from "../types";
import { gabaritoDeOutraVersao } from "./fontes";
import { paraExportacao } from "./montar";
import { LETRAS, RE_REF_IMAGEM } from "./regex";
import { calcularAvisos, estaAnulada, respostaValida, ROTULO_AVISO } from "./status";

export type Prontidao = "pronta" | "revisar" | "bloqueada";

export function exigeFigura(q: Questao): boolean {
  return (
    q.figuraIndispensavel ??
    (q.avisos.includes("REF_IMAGEM") ||
      [q.enunciado, ...q.alternativas.map((a) => a.texto)].some((texto) =>
        RE_REF_IMAGEM.test(texto),
      ))
  );
}

export function paginaDaPendencia(q: Questao): number | undefined {
  return exigeFigura(q) ? q.fonte?.paginas?.figura : undefined;
}

export function avaliarExportacao(
  q: Questao,
  alternativasEsperadas: number,
  recortes?: ReadonlyMap<string, string>,
) {
  const imagens = (q.recortes ?? []).flatMap(({ arquivoId }) => {
    const url = recortes?.get(arquivoId);
    return url && PNG_EXPORTAVEL.test(url) ? [url] : [];
  });
  const questao = paraExportacao(q, imagens);
  const leitura = questaoExportSchema.safeParse(questao);
  const incompatibilidades = leitura.success
    ? []
    : leitura.error.issues.map(
        ({ path }) => `Campo inválido no JSON do Caderno (${path.join(".")}).`,
      );

  if (!questao.enunciado.trim()) incompatibilidades.push("O Caderno exige um enunciado.");
  if (q.tipo === "vf" && (![4, 5].includes(q.alternativas.length) || !respostaValida(q))) {
    incompatibilidades.push(
      "O Caderno exige 4 ou 5 afirmações de V/F com uma marca para cada uma.",
    );
  }
  if (q.tipo === "fechada" && questao.resposta && !respostaValida(q)) {
    incompatibilidades.push("O gabarito não corresponde a uma alternativa.");
  }

  const bloqueios: string[] = [];
  const avisosImagem: string[] = [];
  const avisos = calcularAvisos(q, alternativasEsperadas);
  const enunciadoCurto = avisos.includes("ENUNCIADO_CURTO");
  const revisoes = avisos
    .filter((aviso) => aviso !== "REF_IMAGEM" && aviso !== "ENUNCIADO_CURTO")
    .map((aviso) => ROTULO_AVISO[aviso]);
  if (gabaritoDeOutraVersao(q)) revisoes.push("A resposta veio de um gabarito de outra versão.");
  if (estaAnulada(q)) bloqueios.push("Questão anulada.");
  if (q.tipo === "discursiva" && q.recortes?.length) {
    avisosImagem.push(
      "O JSON não leva os recortes de discursivas. Adicione as imagens no Caderno.",
    );
  } else {
    const recortesIndisponiveis = (q.recortes?.length ?? 0) > imagens.length;
    if (recortesIndisponiveis) {
      avisosImagem.push("Há recortes indisponíveis. Adicione as imagens faltantes no Caderno.");
    } else if (exigeFigura(q) && !questao.imagens?.length) {
      avisosImagem.push("Figura indispensável sem anexo. Adicione a imagem no Caderno.");
    }
  }
  if (q.tipo === "discursiva" && !q.resposta.trim()) revisoes.push("Sem espelho da discursiva.");
  if (q.tipo === "fechada") {
    const letras = q.alternativas.map((a) => a.letra.trim().toUpperCase());
    if (
      new Set(letras).size !== letras.length ||
      letras.some((letra) => !LETRAS.some((permitida) => permitida === letra))
    ) {
      revisoes.push("As alternativas precisam de letras distintas de A a E.");
    }
  }
  if (q.alternativas.some((a) => !a.texto.trim())) revisoes.push("Há alternativa sem texto.");
  if ((q.tipo === "certo_errado" || q.tipo === "discursiva") && q.alternativas.length) {
    revisoes.push("O tipo da questão não usa alternativas.");
  }

  const compatibilidade = {
    compativel: incompatibilidades.length === 0,
    motivos: incompatibilidades,
  };
  const prontidao: Prontidao = bloqueios.length
    ? "bloqueada"
    : revisoes.length
      ? "revisar"
      : "pronta";
  const status: Prontidao = compatibilidade.compativel ? prontidao : "bloqueada";
  return {
    questao,
    compatibilidade,
    prontidao,
    status,
    avisosImagem,
    enunciadoCurto,
    motivos: [
      ...new Set([
        ...incompatibilidades,
        ...bloqueios,
        ...revisoes,
        ...avisosImagem,
        ...(enunciadoCurto ? [ROTULO_AVISO.ENUNCIADO_CURTO] : []),
      ]),
    ],
  };
}

export function prepararExportacao(
  questoes: Questao[],
  alternativasEsperadas: number,
  recortes?: ReadonlyMap<string, string>,
) {
  const avaliacoes = questoes.map((q) => avaliarExportacao(q, alternativasEsperadas, recortes));
  const contagem: Record<Prontidao, number> = { pronta: 0, revisar: 0, bloqueada: 0 };
  for (const { status } of avaliacoes) contagem[status]++;
  const prontas = avaliacoes
    .filter(({ status }) => status === "pronta")
    .map(({ questao }) => questao);
  return { avaliacoes, contagem, json: JSON.stringify(prontas, null, 2) };
}
