import { useMemo, useState } from "react";
import { normalizarVersao, numerarLotes, rotuloFonte, versaoDoLote } from "../core/fontes";
import { prepararGabarito, type DecisaoGabarito, type VinculoGabarito } from "../core/gabarito";
import { lerArquivoGabarito, type GabaritoLido } from "../core/lerGabarito";
import { useStore } from "../store/useStore";
import type { AlvoGabarito, Questao } from "../types";
import { CLASSE_BOTAO, CLASSE_BOTAO_PRIMARIO, CLASSE_INPUT } from "./Editor";

const ROTULOS: Record<VinculoGabarito["situacao"], string> = {
  novo: "Novos vínculos",
  igual: "Iguais",
  conflito: "Conflitos",
  semQuestao: "Números sem questão",
  semResposta: "Questões sem par no arquivo",
  anulada: "Anuladas",
};

function listarAlvos(questoes: Questao[]) {
  const lotes = numerarLotes(questoes);
  const opcoes = new Map<string, { alvo: AlvoGabarito; rotulo: string }>();
  for (const q of questoes) {
    if (!q.fonte) continue;
    const alvo = { loteId: q.fonte.loteId, versao: versaoDoLote(q) };
    const chave = JSON.stringify(alvo);
    if (!opcoes.has(chave))
      opcoes.set(chave, { alvo, rotulo: rotuloFonte(q, lotes) ?? q.fonte.nomeArquivo });
  }
  return opcoes;
}

export function PainelGabarito() {
  const questoes = useStore((s) => s.questoes);
  const processando = useStore((s) => s.processando);
  const ultimaAplicacao = useStore((s) => s.ultimaAplicacaoGabarito);
  const salvarVersao = useStore((s) => s.definirVersaoDoLote);
  const aplicar = useStore((s) => s.aplicarGabarito);
  const desfazer = useStore((s) => s.desfazerGabarito);

  const alvos = useMemo(() => listarAlvos(questoes), [questoes]);
  const [selecionado, setSelecionado] = useState("");
  const [versaoDigitada, setVersaoDigitada] = useState("");
  const [gabarito, setGabarito] = useState<GabaritoLido | null>(null);
  const [lendo, setLendo] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const [confirmado, setConfirmado] = useState(false);
  const [escolhas, setEscolhas] = useState<Record<number, DecisaoGabarito>>({});

  const destino = alvos.get(selecionado);
  const alvo = destino?.alvo;
  const versoes = gabarito?.versoes ?? [];
  const semSecao = versoes.length > 0 && !!alvo?.versao && !versoes.includes(alvo.versao);
  const previa = useMemo(
    () => (gabarito && alvo?.versao && !semSecao ? prepararGabarito(questoes, alvo, gabarito) : []),
    [questoes, alvo, gabarito, semSecao],
  );
  const totais = new Map<VinculoGabarito["situacao"], number>();
  const decisoes: DecisaoGabarito[] = [];
  for (const item of previa) {
    totais.set(item.situacao, (totais.get(item.situacao) ?? 0) + 1);
    const escolha = escolhas[item.numero];
    if (!item.assinatura || !item.opcoes.length) continue;
    if (!item.escolher) {
      decisoes.push({
        numero: item.numero,
        assinatura: item.assinatura,
        valor: item.opcoes[0].valor,
      });
    } else if (
      escolha?.assinatura === item.assinatura &&
      item.opcoes.some((o) => o.valor === escolha.valor)
    ) {
      decisoes.push(escolha);
    }
  }

  function limparEscolhas() {
    setEscolhas({});
    setConfirmado(false);
    setMensagem("");
  }

  async function ler(arquivo: File) {
    if (lendo) return;
    setLendo(true);
    limparEscolhas();
    setErro("");
    setGabarito(null);
    try {
      setGabarito(await lerArquivoGabarito(arquivo));
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível ler o gabarito.");
    } finally {
      setLendo(false);
    }
  }

  function definirVersao() {
    const versao = normalizarVersao(versaoDigitada);
    if (!alvo || !versao) return;
    salvarVersao(alvo, versao);
    setSelecionado(JSON.stringify({ loteId: alvo.loteId, versao }));
    setVersaoDigitada(versao);
    limparEscolhas();
  }

  function confirmar() {
    if (!alvo || !gabarito || !confirmado || !decisoes.length) return;
    const resultado = aplicar(alvo, gabarito, decisoes);
    limparEscolhas();
    setMensagem(
      `${resultado.aplicadas} alteração(ões) aplicada(s).` +
        (resultado.desatualizadas
          ? ` ${resultado.desatualizadas} vínculo(s) mudou(aram). Confira a prévia antes de tentar novamente.`
          : ""),
    );
  }

  return (
    <details className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
      <summary className="cursor-pointer font-medium">Importar gabarito separado</summary>
      <div className="mt-3 min-w-0 space-y-3 text-sm">
        {ultimaAplicacao && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={CLASSE_BOTAO}
              disabled={processando}
              onClick={() => {
                const { restauradas, preservadas } = desfazer();
                limparEscolhas();
                setMensagem(
                  `${restauradas} vínculo(s) desfeito(s).` +
                    (preservadas
                      ? ` ${preservadas} preservado(s) por alterações posteriores ou remoção da questão.`
                      : ""),
                );
              }}
            >
              Desfazer última aplicação
            </button>
            <span className="min-w-0 break-all text-zinc-400">{ultimaAplicacao.arquivo}</span>
          </div>
        )}
        {mensagem && (
          <p role="status" className="text-zinc-200">
            {mensagem}
          </p>
        )}
        {alvos.size === 0 ? (
          <p className="text-zinc-400">
            Carregue uma prova com origem registrada para vincular um gabarito.
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <label htmlFor="gabarito-lote">Lote da prova</label>
                <select
                  id="gabarito-lote"
                  className={CLASSE_INPUT}
                  value={destino ? selecionado : ""}
                  onChange={(e) => {
                    const chave = e.target.value;
                    setSelecionado(chave);
                    setVersaoDigitada(alvos.get(chave)?.alvo.versao ?? "");
                    limparEscolhas();
                  }}
                >
                  <option value="">Selecione o lote e confira a versão</option>
                  {[...alvos].map(([chave, item]) => (
                    <option key={chave} value={chave}>
                      {item.rotulo} ·{" "}
                      {item.alvo.versao ? `versão ${item.alvo.versao}` : "sem versão"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0 space-y-2">
                <label className="block space-y-1">
                  <span>Versão da prova</span>
                  <input
                    className={CLASSE_INPUT}
                    value={versaoDigitada}
                    disabled={!alvo || processando}
                    placeholder="Ex.: A ou Única"
                    onChange={(e) => setVersaoDigitada(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className={CLASSE_BOTAO}
                  disabled={
                    !alvo ||
                    processando ||
                    !normalizarVersao(versaoDigitada) ||
                    alvo.versao === normalizarVersao(versaoDigitada)
                  }
                  onClick={definirVersao}
                >
                  Salvar versão do lote
                </button>
              </div>
            </div>

            <label className="block max-w-full space-y-1">
              <span>Arquivo de gabarito (PDF, TXT ou Markdown)</span>
              <input
                type="file"
                accept=".pdf,.txt,.md,.markdown"
                disabled={lendo || processando}
                className={CLASSE_INPUT}
                onChange={(e) => {
                  const arquivo = e.target.files?.[0];
                  e.target.value = "";
                  if (arquivo) void ler(arquivo);
                }}
              />
            </label>
            {lendo && <p role="status">Lendo gabarito no navegador…</p>}
            {erro && (
              <p role="alert" className="text-amber-300">
                {erro}
              </p>
            )}
            {gabarito && (
              <div className="space-y-1 text-zinc-400">
                <p className="break-all">
                  {gabarito.arquivo} · {gabarito.entradas.length} respostas numeradas
                </p>
                <p>
                  {versoes.length
                    ? `Versões no arquivo: ${versoes.join(", ")}.`
                    : "O arquivo não identifica a versão."}
                </p>
                {gabarito.linhasIgnoradas > 0 && (
                  <p>{gabarito.linhasIgnoradas} linha(s) sem pares reconhecidos.</p>
                )}
                {gabarito.paginasSemTexto.length > 0 && (
                  <p>Páginas sem texto suficiente: {gabarito.paginasSemTexto.join(", ")}.</p>
                )}
                {versoes.length > 0 && gabarito.entradas.some((e) => !e.versao) && (
                  <p>Respostas fora de uma seção identificada ficaram sem vínculo.</p>
                )}
                {!alvo?.versao && (
                  <p>Selecione o lote e salve a versão da prova para gerar a prévia.</p>
                )}
                {semSecao && (
                  <p className="text-amber-300">O arquivo não contém a versão {alvo?.versao}.</p>
                )}
              </div>
            )}
          </>
        )}

        {previa.length > 0 && (
          <section
            aria-label="Prévia do gabarito"
            className="space-y-3 border-t border-zinc-800 pt-3"
          >
            <ul className="grid gap-1 sm:grid-cols-3">
              {Object.entries(ROTULOS).map(([situacao, rotulo]) => (
                <li key={situacao}>
                  {rotulo} ({totais.get(situacao as VinculoGabarito["situacao"]) ?? 0})
                </li>
              ))}
            </ul>
            <ul className="max-h-96 space-y-2 overflow-y-auto rounded border border-zinc-800 p-3">
              {previa.map((item) => (
                <li
                  key={item.numero}
                  className="space-y-1 border-b border-zinc-800 pb-2 last:border-b-0"
                >
                  <p className="font-medium">
                    Questão original {item.numero} · {ROTULOS[item.situacao]}
                  </p>
                  {item.atual !== undefined && <p>Atual: {item.atual.trim() || "sem resposta"}</p>}
                  {item.recebidos.length > 0 && <p>Arquivo: {item.recebidos.join(", ")}</p>}
                  {item.motivo && <p className="text-amber-300">{item.motivo}</p>}
                  {item.escolher && item.assinatura && item.opcoes.length > 0 && (
                    <div className="space-y-1">
                      <label htmlFor={`gabarito-conflito-${item.numero}`}>
                        Resolver questão {item.numero}
                      </label>
                      <select
                        id={`gabarito-conflito-${item.numero}`}
                        className={CLASSE_INPUT}
                        value={
                          escolhas[item.numero]?.assinatura === item.assinatura
                            ? escolhas[item.numero].valor
                            : ""
                        }
                        onChange={(e) =>
                          setEscolhas({
                            ...escolhas,
                            [item.numero]: {
                              numero: item.numero,
                              assinatura: item.assinatura!,
                              valor: e.target.value,
                            },
                          })
                        }
                      >
                        <option value="">Manter resposta atual</option>
                        {item.opcoes.map((o) => (
                          <option value={o.valor} key={o.valor}>
                            Aplicar {o.valor}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <label className="flex items-start gap-2">
              <input
                className="mt-1"
                type="checkbox"
                checked={confirmado}
                onChange={(e) => setConfirmado(e.target.checked)}
              />
              <span className="min-w-0 break-words">
                Confirmo o gabarito para {destino?.rotulo}, versão {alvo?.versao}.
              </span>
            </label>
            <button
              type="button"
              className={CLASSE_BOTAO_PRIMARIO}
              disabled={!confirmado || !decisoes.length || processando || lendo}
              onClick={confirmar}
            >
              Aplicar gabarito ({decisoes.length})
            </button>
          </section>
        )}
      </div>
    </details>
  );
}
