import { toast } from "sonner";

export function baixarJson(texto: string, prefixo = "triagem-caderno") {
  const d = new Date();
  const nome = `${prefixo}-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.json`;
  const url = URL.createObjectURL(new Blob([texto], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copiarTexto(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    toast("Copiado");
  } catch {
    toast("Não foi possível copiar. Use “Baixar .json”.");
  }
}
