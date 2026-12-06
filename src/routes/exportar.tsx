import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useStore } from "@/store/useStore";
import { numerarLotes, rotuloFonte } from "@/core/fontes";
import { paginaDaPendencia, prepararExportacao } from "@/core/exportacao";
import { useImagensRecortes } from "@/hooks/use-imagens-recortes";
import { exportarRascunho } from "@/core/rascunho";
import { baixarJson, copiarTexto } from "@/lib/arquivo";
import { CLASSE_BOTAO, CLASSE_BOTAO_PRIMARIO } from "@/ui/Editor";

export const Route = createFileRoute("/exportar")({
  head: () => ({
    meta: [
      { title: "Exportar JSON — Triagem Caderno" },
      { name: "description", content: "Copie ou baixe o JSON padronizado das questões." },
      { property: "og:title", content: "Exportar JSON — Triagem Caderno" },
      { property: "og:description", content: "Copie ou baixe o JSON padronizado das questões." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Exportar,
});

export function Exportar() {
  const questoes = useStore((s) => s.questoes);
  const lotesPdf = useStore((s) => s.lotesPdf);
  const lotes = useMemo(() => numerarLotes(questoes), [questoes]);
  const alternativasEsperadas = useStore((s) => s.config.alternativasEsperadas);
  const { carregando, imagens } = useImagensRecortes(questoes);
  const [preparandoRascunho, setPreparandoRascunho] = useState(false);
  const [erroRascunho, setErroRascunho] = useState("");
  const { avaliacoes, contagem, json } = useMemo(
    () => prepararExportacao(questoes, alternativasEsperadas, imagens),
    [questoes, alternativasEsperadas, imagens],
  );

  const comImagemPendente = avaliacoes.filter(
    ({ status, avisosImagem }) => status === "pronta" && avisosImagem.length > 0,
  ).length;

  const comEnunciadoCurto = avaliacoes.filter(
    ({ status, enunciadoCurto }) => status === "pronta" && enunciadoCurto,
  ).length;

  const gerarRascunho = async () => {
    setPreparandoRascunho(true);
    setErroRascunho("");
    try {
      const texto = await exportarRascunho(useStore.getState());
      baixarJson(texto, "rascunho-triagem-caderno");
    } catch {
      setErroRascunho("Não foi possível preparar o rascunho com os arquivos locais.");
    } finally {
      setPreparandoRascunho(false);
    }
  };

  return (
    <div className="min-w-0 space-y-4 pb-24">
      <h1 className="font-serif text-4xl">Exportar</h1>
      {carregando ? (
        <p role="status" className="text-sm text-zinc-400">
          Carregando recortes…
        </p>
      ) : (
        <p className="text-sm text-zinc-400">
          {contagem.pronta} prontas · {contagem.revisar} para revisar · {contagem.bloqueada}{" "}
          bloqueadas
          {comImagemPendente > 0 && ` · ${comImagemPendente} prontas com imagem pendente`}
          {comEnunciadoCurto > 0 && ` · ${comEnunciadoCurto} prontas com enunciado curto`}
        </p>
      )}

      <section className="space-y-3">
        <h2 className="font-serif text-xl">JSON do Caderno</h2>
        <div className="flex flex-wrap gap-2">
          <button
            className={CLASSE_BOTAO_PRIMARIO}
            disabled={carregando || !contagem.pronta}
            onClick={() => baixarJson(json)}
          >
            Exportar só as prontas
          </button>
          <button
            className={CLASSE_BOTAO}
            disabled={carregando || !contagem.pronta}
            onClick={() => void copiarTexto(json)}
          >
            Copiar JSON do Caderno
          </button>
        </div>
        {!carregando && contagem.pronta > 0 && !imagens.size && (
          <pre className="max-h-[60vh] overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs">
            {json}
          </pre>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-xl">Rascunho do Triagem</h2>
        <p className="text-sm text-zinc-400">
          Guarda o lote inteiro para continuar a revisão na aba Enviar.
        </p>
        <button
          className={CLASSE_BOTAO}
          disabled={(!questoes.length && !lotesPdf?.length) || preparandoRascunho}
          onClick={() => void gerarRascunho()}
        >
          {preparandoRascunho ? "Preparando rascunho…" : "Baixar rascunho com pendências"}
        </button>
        {erroRascunho && (
          <p role="alert" className="text-sm text-amber-300">
            {erroRascunho}
          </p>
        )}
      </section>

      {!carregando && contagem.revisar + contagem.bloqueada + comImagemPendente + comEnunciadoCurto > 0 && (
        <section className="space-y-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3">
          <h2 className="font-serif text-xl">Pendências</h2>
          <ul className="space-y-2 text-sm">
            {avaliacoes.map(
              ({ status, motivos, avisosImagem, enunciadoCurto }, i) =>
                (status !== "pronta" || avisosImagem.length > 0 || enunciadoCurto) && (
                  <li key={questoes[i].id}>
                    <strong>Questão {questoes[i].numero ?? `sem número (posição ${i + 1})`}</strong>
                    {" · "}
                    {status === "bloqueada"
                      ? "Bloqueada"
                      : status === "revisar"
                        ? "Revisar"
                        : enunciadoCurto
                          ? "Exportável com enunciado curto"
                          : "Exportável com imagem pendente"}
                    {questoes[i].fonte && (
                      <p className="break-all text-xs text-zinc-400">
                        {rotuloFonte(questoes[i], lotes)}
                      </p>
                    )}
                    <ul className="list-disc pl-5">
                      {motivos.map((motivo) => (
                        <li key={motivo}>{motivo}</li>
                      ))}
                    </ul>
                    <Link
                      to="/revisar"
                      search={{
                        questao: questoes[i].id,
                        fonte: !!questoes[i].fonte,
                        pagina: paginaDaPendencia(questoes[i]),
                      }}
                      className="text-zinc-300 underline"
                    >
                      {questoes[i].fonte ? "Abrir fonte" : "Revisar questão"}
                    </Link>
                  </li>
                ),
            )}
          </ul>
          <Link to="/revisar" className={CLASSE_BOTAO}>
            Revisar lote
          </Link>
        </section>
      )}
    </div>
  );
}
