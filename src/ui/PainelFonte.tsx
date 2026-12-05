import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { prepararPdf } from "../core/pdf/documento";
import { lerRecursos, paraDataUrl } from "../lib/arquivosLocais";
import { useImagensRecortes } from "../hooks/use-imagens-recortes";
import { useStore } from "../store/useStore";
import type { FonteQuestao, Questao } from "../types";
import { CLASSE_BOTAO, CLASSE_BOTAO_PRIMARIO, CLASSE_INPUT } from "./Editor";

const ROTULOS_METODO = {
  pdf: "Texto do PDF",
  ocr: "OCR",
  texto: "Texto/Markdown",
  misto: "Extração combinada",
  markdown: "Markdown da fonte",
};

export function PainelFonte({
  questao,
  paginaInicial,
}: {
  questao: Questao;
  paginaInicial?: number;
}) {
  const { fonte } = questao;
  const { carregando, imagens } = useImagensRecortes([questao]);
  const remover = useStore((s) => s.removerRecorte);
  const paginas = fonte?.paginas;

  return (
    <section
      aria-label="Fonte da questão"
      className="min-w-0 space-y-3 rounded-xl border border-zinc-800 p-3"
    >
      {fonte ? (
        <div className="space-y-1 text-sm">
          <h3 className="break-all font-medium">{fonte.nomeArquivo}</h3>
          <p className="text-zinc-400">
            Questão original {fonte.numeroOriginal} · {ROTULOS_METODO[fonte.metodo]}
            {fonte.versao && ` · Versão ${fonte.versao}`}
            {paginas &&
              (paginas.inicio === paginas.fim
                ? ` · Página ${paginas.inicio}`
                : ` · Páginas ${paginas.inicio} a ${paginas.fim}`)}
          </p>
        </div>
      ) : (
        <p className="text-sm text-zinc-400">Este rascunho não guarda a fonte desta questão.</p>
      )}
      {fonte?.arquivoId && (
        <FontePdf fonte={fonte} questaoId={questao.id} paginaInicial={paginaInicial} />
      )}
      {!carregando && !!questao.recortes?.length && (
        <ul aria-label="Recortes anexados" className="grid grid-cols-2 gap-2">
          {questao.recortes.map(({ arquivoId, pagina }, i) => {
            const imagem = imagens.get(arquivoId);
            return (
              <li
                key={`${arquivoId}-${pagina}`}
                className="min-w-0 space-y-2 rounded border border-zinc-800 p-2"
              >
                {imagem ? (
                  <img
                    src={imagem}
                    alt={`Recorte ${i + 1}, página ${pagina}`}
                    className="max-h-40 w-full rounded bg-white object-contain"
                  />
                ) : (
                  <p className="text-xs text-amber-300">Recorte indisponível · página {pagina}</p>
                )}
                <button
                  type="button"
                  className={CLASSE_BOTAO}
                  aria-label={`Remover recorte ${i + 1}`}
                  onClick={() => remover(questao.id, pagina, arquivoId)}
                >
                  Remover
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function FontePdf({
  fonte,
  questaoId,
  paginaInicial,
}: {
  fonte: FonteQuestao;
  questaoId: string;
  paginaInicial?: number;
}) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [erro, setErro] = useState("");
  const [pagina, setPagina] = useState(paginaInicial ?? fonte.paginas?.inicio ?? 1);
  const inicio = fonte.paginas?.inicio;
  const inicioCaso = fonte.paginas?.inicioCaso;

  useEffect(() => {
    let ativo = true;
    let tarefa: PDFDocumentLoadingTask | undefined;
    async function abrir() {
      const id = fonte.arquivoId;
      if (!id) return;
      const arquivo = (await lerRecursos([id])).get(id);
      if (!arquivo || arquivo.type !== "application/pdf")
        throw new Error("O PDF de origem está indisponível neste navegador.");
      const [pdfjs, data] = await Promise.all([prepararPdf(), arquivo.arrayBuffer()]);
      if (!ativo) return;
      tarefa = pdfjs.getDocument({ data });
      const documento = await tarefa.promise;
      if (ativo) setDoc(documento);
    }
    void abrir().catch((e: unknown) => {
      if (ativo)
        setErro(e instanceof Error ? e.message : "Não foi possível abrir o PDF de origem.");
    });
    return () => {
      ativo = false;
      void tarefa?.destroy().catch(() => {});
    };
  }, [fonte.arquivoId]);

  if (erro)
    return (
      <p role="alert" className="break-words text-sm text-amber-300">
        {erro}
      </p>
    );
  if (!doc)
    return (
      <p role="status" className="text-sm text-zinc-400">
        Abrindo PDF de origem…
      </p>
    );

  const atual = Math.min(pagina, doc.numPages);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button
          type="button"
          className={CLASSE_BOTAO}
          disabled={atual === 1}
          onClick={() => setPagina(atual - 1)}
        >
          Página anterior
        </button>
        <span aria-live="polite">
          Página {atual} de {doc.numPages}
        </span>
        <button
          type="button"
          className={CLASSE_BOTAO}
          disabled={atual === doc.numPages}
          onClick={() => setPagina(atual + 1)}
        >
          Próxima página
        </button>
        {inicio && atual !== inicio && (
          <button type="button" className={CLASSE_BOTAO} onClick={() => setPagina(inicio)}>
            Ir à questão
          </button>
        )}
        {inicioCaso && inicioCaso !== inicio && atual !== inicioCaso && (
          <button type="button" className={CLASSE_BOTAO} onClick={() => setPagina(inicioCaso)}>
            Ir ao caso compartilhado
          </button>
        )}
      </div>
      <PaginaPdf key={atual} doc={doc} pagina={atual} questaoId={questaoId} />
    </>
  );
}

interface Caixa {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const CAIXA_INICIAL: Caixa = { x1: 15, y1: 15, x2: 85, y2: 65 };
const limitar = (n: number) => Math.max(0, Math.min(100, n));

function PaginaPdf({
  doc,
  pagina,
  questaoId,
}: {
  doc: PDFDocumentProxy;
  pagina: number;
  questaoId: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const arrasto = useRef<{ x: number; y: number } | null>(null);
  const [pronta, setPronta] = useState(false);
  const [erro, setErro] = useState("");
  const [marcando, setMarcando] = useState(false);
  const [caixa, setCaixa] = useState(CAIXA_INICIAL);
  const [previa, setPrevia] = useState<{ blob: Blob; url: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const anexar = useStore((s) => s.anexarRecorte);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const destino = canvas;
    let ativo = true;
    let tarefa: RenderTask | undefined;
    async function renderizar() {
      const folha = await doc.getPage(pagina);
      if (!ativo) return;
      const original = folha.getViewport({ scale: 1 });
      const viewport = folha.getViewport({
        scale: Math.min(2, 1600 / Math.max(original.width, original.height)),
      });
      destino.width = Math.ceil(viewport.width);
      destino.height = Math.ceil(viewport.height);
      tarefa = folha.render({ canvas: destino, viewport });
      await tarefa.promise;
      if (ativo) setPronta(true);
    }
    void renderizar().catch(() => {
      if (ativo) setErro("Não foi possível visualizar esta página.");
    });
    return () => {
      ativo = false;
      tarefa?.cancel();
    };
  }, [doc, pagina]);

  const bordas = {
    esquerda: Math.min(caixa.x1, caixa.x2),
    topo: Math.min(caixa.y1, caixa.y2),
    largura: Math.abs(caixa.x2 - caixa.x1),
    altura: Math.abs(caixa.y2 - caixa.y1),
  };

  function ponto(e: PointerEvent<HTMLDivElement>) {
    const limites = e.currentTarget.getBoundingClientRect();
    return {
      x: limitar((100 * (e.clientX - limites.left)) / limites.width),
      y: limitar((100 * (e.clientY - limites.top)) / limites.height),
    };
  }

  function mover(e: PointerEvent<HTMLDivElement>) {
    if (!arrasto.current) return;
    const destino = ponto(e);
    setCaixa({ x1: arrasto.current.x, y1: arrasto.current.y, x2: destino.x, y2: destino.y });
  }

  async function gerarPrevia() {
    const paginaCanvas = canvasRef.current;
    if (!paginaCanvas || !bordas.altura || !bordas.largura) return;
    setOcupado(true);
    setErro("");
    try {
      const imagem = document.createElement("canvas");
      const x = Math.floor((paginaCanvas.width * bordas.esquerda) / 100);
      const y = Math.floor((paginaCanvas.height * bordas.topo) / 100);
      imagem.width = Math.ceil((paginaCanvas.width * bordas.largura) / 100);
      imagem.height = Math.ceil((paginaCanvas.height * bordas.altura) / 100);
      const ctx = imagem.getContext("2d");
      if (!ctx) throw new Error("Canvas indisponível.");
      ctx.drawImage(
        paginaCanvas,
        x,
        y,
        imagem.width,
        imagem.height,
        0,
        0,
        imagem.width,
        imagem.height,
      );
      const blob = await new Promise<Blob>((resolve, reject) => {
        imagem.toBlob(
          (resultado) =>
            resultado ? resolve(resultado) : reject(new Error("Não foi possível recortar.")),
          "image/png",
        );
      });
      setPrevia({ blob, url: await paraDataUrl(blob) });
    } catch {
      setErro("Não foi possível gerar a prévia do recorte.");
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar() {
    if (!previa) return;
    setOcupado(true);
    setErro("");
    try {
      await anexar(questaoId, pagina, previa.blob);
      setPrevia(null);
      setMarcando(false);
    } catch {
      setErro("Não foi possível guardar o recorte neste navegador.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-3">
      {erro && (
        <p role="alert" className="text-sm text-amber-300">
          {erro}
        </p>
      )}
      {!pronta && !erro && (
        <p role="status" className="text-sm text-zinc-400">
          Renderizando página…
        </p>
      )}
      <div
        className={`relative overflow-hidden rounded bg-white ${!pronta ? "hidden" : ""} ${marcando && !ocupado ? "touch-none cursor-crosshair" : ""}`}
        onPointerDown={(e) => {
          if (!marcando || ocupado || !e.isPrimary || e.button !== 0) return;
          const inicio = ponto(e);
          arrasto.current = inicio;
          e.currentTarget.setPointerCapture(e.pointerId);
          setPrevia(null);
          setCaixa({ x1: inicio.x, y1: inicio.y, x2: inicio.x, y2: inicio.y });
        }}
        onPointerMove={mover}
        onPointerUp={(e) => {
          mover(e);
          arrasto.current = null;
        }}
        onPointerCancel={() => {
          arrasto.current = null;
        }}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`Página ${pagina} do PDF`}
          className="block w-full"
        />
        {marcando && (
          <div
            className="pointer-events-none absolute border-2 border-red-600 bg-red-600/10"
            style={{
              left: `${bordas.esquerda}%`,
              top: `${bordas.topo}%`,
              width: `${bordas.largura}%`,
              height: `${bordas.altura}%`,
            }}
          />
        )}
      </div>
      {pronta && !marcando && (
        <button type="button" className={CLASSE_BOTAO} onClick={() => setMarcando(true)}>
          Recortar figura ou tabela
        </button>
      )}
      {marcando && (
        <>
          <p className="text-sm text-zinc-400">
            Arraste sobre a página ou ajuste as coordenadas em porcentagem.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["x1", "Horizontal inicial"],
                ["y1", "Vertical inicial"],
                ["x2", "Horizontal final"],
                ["y2", "Vertical final"],
              ] as const
            ).map(([chave, rotulo]) => (
              <label key={chave} className="min-w-0 text-xs text-zinc-300">
                {rotulo}
                <input
                  className={CLASSE_INPUT}
                  type="number"
                  min={0}
                  max={100}
                  value={Math.round(caixa[chave])}
                  disabled={ocupado}
                  onChange={(e) => {
                    setPrevia(null);
                    setCaixa({ ...caixa, [chave]: limitar(Number(e.target.value)) });
                  }}
                />
              </label>
            ))}
          </div>
          {previa && (
            <img
              src={previa.url}
              alt="Prévia do recorte"
              className="max-h-56 max-w-full rounded bg-white"
            />
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={CLASSE_BOTAO}
              disabled={ocupado || !bordas.altura || !bordas.largura}
              onClick={() => void gerarPrevia()}
            >
              Gerar prévia
            </button>
            {previa && (
              <button
                type="button"
                className={CLASSE_BOTAO_PRIMARIO}
                disabled={ocupado}
                onClick={() => void confirmar()}
              >
                Anexar à questão
              </button>
            )}
            <button
              type="button"
              className={CLASSE_BOTAO}
              disabled={ocupado}
              onClick={() => {
                setPrevia(null);
                setMarcando(false);
              }}
            >
              Cancelar recorte
            </button>
          </div>
        </>
      )}
    </div>
  );
}
