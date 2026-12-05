import type { AlvoGabarito, AplicacaoGabarito, Questao } from "../types";
import type { EntradaGabarito, GabaritoLido } from "./lerGabarito";
import { gabaritoDeOutraVersao, versaoDoLote } from "./fontes";
import { RE_ANULADA } from "./regex";
import { estaAnulada, recalcularAvisos, respostaValida } from "./status";

const ANULADA = "ANULADA";

type Situacao = "novo" | "igual" | "conflito" | "semQuestao" | "semResposta" | "anulada";

interface Opcao {
  valor: string;
  entrada: EntradaGabarito;
}

export interface VinculoGabarito {
  numero: number;
  situacao: Situacao;
  atual?: string;
  recebidos: string[];
  opcoes: Opcao[];
  escolher: boolean;
  motivo?: string;
  assinatura?: string;
}

export interface DecisaoGabarito {
  numero: number;
  assinatura: string;
  valor: string;
}

export function correspondeAoAlvo(q: Questao, alvo: AlvoGabarito): boolean {
  return !!q.fonte && q.fonte.loteId === alvo.loteId && versaoDoLote(q) === alvo.versao;
}

function valorDaResposta(q: Questao, valor: string): string | undefined {
  if (RE_ANULADA.test(valor)) return ANULADA;
  const resposta = valor.trim().toUpperCase();
  switch (q.tipo) {
    case "fechada": {
      const correspondentes = q.alternativas.filter(
        (a) => a.letra.trim().toUpperCase() === resposta,
      );
      return /^[A-E]$/.test(resposta) &&
        correspondentes.length === 1 &&
        correspondentes[0].texto.trim()
        ? resposta
        : undefined;
    }
    case "certo_errado":
      if (["C", "V", "CERTO", "VERDADEIRO"].includes(resposta)) return "C";
      if (["E", "F", "ERRADO", "FALSO"].includes(resposta)) return "E";
      return;
    case "vf": {
      const marcas = resposta
        .replace(/[\s/-]/g, "")
        .split("")
        .join("-");
      return q.alternativas.length >= 2 && respostaValida({ ...q, resposta: marcas })
        ? marcas
        : undefined;
    }
    case "discursiva":
      return;
  }
}

function agrupar<T>(itens: T[], numero: (item: T) => number): Map<number, T[]> {
  const mapa = new Map<number, T[]>();
  for (const item of itens) {
    const chave = numero(item);
    const grupo = mapa.get(chave);
    if (grupo) grupo.push(item);
    else mapa.set(chave, [item]);
  }
  return mapa;
}

export function prepararGabarito(
  questoes: Questao[],
  alvo: AlvoGabarito,
  gabarito: GabaritoLido,
): VinculoGabarito[] {
  if (!alvo.versao) return [];
  const temVersoes = gabarito.versoes.length > 0;
  const entradas = agrupar(
    gabarito.entradas.filter((entrada) => !temVersoes || entrada.versao === alvo.versao),
    (entrada) => entrada.numero,
  );
  const candidatas = agrupar(
    questoes.filter((q) => correspondeAoAlvo(q, alvo)),
    (q) => q.fonte!.numeroOriginal,
  );
  const numeros = [...new Set([...entradas.keys(), ...candidatas.keys()])].sort((a, b) => a - b);

  return numeros.map((numero) => {
    const itens = entradas.get(numero) ?? [];
    const correspondentes = candidatas.get(numero) ?? [];
    const recebidos = [...new Set(itens.map((item) => item.valor))];
    const base = { numero, recebidos, opcoes: [], escolher: false };
    if (!itens.length) return { ...base, situacao: "semResposta" };
    if (!correspondentes.length) return { ...base, situacao: "semQuestao" };
    if (correspondentes.length !== 1) {
      return {
        ...base,
        situacao: "conflito",
        motivo: "O número aparece mais de uma vez neste lote e versão.",
      };
    }

    const [q] = correspondentes;
    const anulada = estaAnulada(q);
    const outraVersao = gabaritoDeOutraVersao(q);
    const atual = anulada ? ANULADA : q.resposta;
    const opcoesPorValor = new Map<string, Opcao>();
    const invalidas = new Set<string>();
    for (const entrada of itens) {
      const valor = valorDaResposta(q, entrada.valor);
      if (!valor) invalidas.add(entrada.valor);
      else if (!opcoesPorValor.has(valor)) opcoesPorValor.set(valor, { valor, entrada });
    }
    const opcoes = [...opcoesPorValor.values()];
    const ambiguo = opcoes.length !== 1 || invalidas.size > 0;
    const valor = opcoes[0]?.valor;
    const igual =
      !ambiguo &&
      !outraVersao &&
      (valor === ANULADA ? anulada : !anulada && valorDaResposta(q, q.resposta) === valor);
    const escolher = !igual && (ambiguo || !!atual.trim() || outraVersao);
    const situacao: Situacao = ambiguo
      ? "conflito"
      : valor === ANULADA
        ? "anulada"
        : igual
          ? "igual"
          : escolher
            ? "conflito"
            : "novo";
    const motivo = invalidas.size
      ? `Incompatível com a questão: ${[...invalidas].join(", ")}.`
      : opcoes.length > 1
        ? "O arquivo contém respostas diferentes para este número."
        : outraVersao
          ? "A resposta atual veio de um gabarito de outra versão."
          : undefined;
    const assinatura = JSON.stringify([
      q.id,
      q.tipo,
      q.resposta,
      q.anulada,
      q.origemGabarito?.operacaoId,
      q.alternativas,
      situacao,
      opcoes.map((opcao) => opcao.valor),
      igual,
    ]);
    return {
      numero,
      recebidos,
      situacao,
      atual,
      escolher,
      motivo,
      assinatura,
      opcoes: igual ? [] : opcoes,
    };
  });
}

export function aplicarVinculos(
  questoes: Questao[],
  alvo: AlvoGabarito,
  gabarito: GabaritoLido,
  decisoes: DecisaoGabarito[],
  operacaoId: string,
  alternativasEsperadas: number,
) {
  const solicitadas = new Map(decisoes.map((d) => [d.numero, d]));
  const opcoes = new Map<number, Opcao>();
  for (const item of prepararGabarito(questoes, alvo, gabarito)) {
    const decisao = solicitadas.get(item.numero);
    if (!decisao || decisao.assinatura !== item.assinatura) continue;
    const opcao = item.opcoes.find((o) => o.valor === decisao.valor);
    if (opcao) opcoes.set(item.numero, opcao);
  }

  const aplicacao: AplicacaoGabarito = {
    id: operacaoId,
    arquivo: gabarito.arquivo,
    alvo,
    alteracoes: [],
  };
  const atualizadas = questoes.map((questao) => {
    if (!correspondeAoAlvo(questao, alvo)) return questao;
    const numero = questao.fonte!.numeroOriginal;
    const opcao = opcoes.get(numero);
    if (!opcao) return questao;
    const anulada = opcao.valor === ANULADA;
    const depois = { resposta: anulada ? "" : opcao.valor, anulada };
    aplicacao.alteracoes.push({
      questaoId: questao.id,
      numero,
      depois,
      antes: {
        resposta: questao.resposta,
        anulada: questao.anulada,
        origemGabarito: questao.origemGabarito,
      },
    });
    return recalcularAvisos(
      {
        ...questao,
        ...depois,
        origemGabarito: {
          ...alvo,
          operacaoId,
          arquivo: gabarito.arquivo,
          linha: opcao.entrada.linha,
          pagina: opcao.entrada.pagina,
        },
      },
      alternativasEsperadas,
    );
  });

  return {
    questoes: atualizadas,
    aplicacao,
    desatualizadas: solicitadas.size - aplicacao.alteracoes.length,
  };
}

export function desfazerVinculos(
  questoes: Questao[],
  aplicacao: AplicacaoGabarito,
  alternativasEsperadas: number,
) {
  const anteriores = new Map(aplicacao.alteracoes.map((item) => [item.questaoId, item]));
  let restauradas = 0;
  const atualizadas = questoes.map((q) => {
    const item = anteriores.get(q.id);
    if (
      !item ||
      q.origemGabarito?.operacaoId !== aplicacao.id ||
      !correspondeAoAlvo(q, aplicacao.alvo) ||
      q.fonte?.numeroOriginal !== item.numero ||
      q.resposta !== item.depois.resposta ||
      q.anulada !== item.depois.anulada
    )
      return q;
    restauradas++;
    return recalcularAvisos(
      {
        ...q,
        resposta: item.antes.resposta,
        anulada: item.antes.anulada,
        origemGabarito: item.antes.origemGabarito,
      },
      alternativasEsperadas,
    );
  });
  return {
    questoes: atualizadas,
    restauradas,
    preservadas: aplicacao.alteracoes.length - restauradas,
  };
}
