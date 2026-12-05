const BANCO = "triagem-caderno-arquivos";
const ARQUIVOS = "arquivos";

export const TIPOS_RECURSO = ["application/pdf", "image/png", "application/json"] as const;
export const ID_RECURSO = /^[a-f0-9]{64}$/;
export const PNG_EXPORTAVEL = /^data:image\/png;base64,iVBORw0KGgo/;

export interface RecursoLocal {
  id: string;
  blob: Blob;
}

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(ARQUIVOS);
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error);
  });
}

export class ErroArquivosLocais extends Error {
  constructor() {
    super("Não foi possível guardar o arquivo no navegador. Confira o espaço disponível.");
    this.name = "ErroArquivosLocais";
  }
}

export async function guardarRecursos(recursos: RecursoLocal[]): Promise<void> {
  if (!recursos.length) return;
  let banco: IDBDatabase | undefined;
  try {
    banco = await abrirBanco();
    const transacao = banco.transaction(ARQUIVOS, "readwrite");
    await new Promise<void>((resolve, reject) => {
      transacao.oncomplete = () => resolve();
      transacao.onabort = () => reject(transacao.error ?? new ErroArquivosLocais());
      const arquivos = transacao.objectStore(ARQUIVOS);
      for (const { id, blob } of recursos) arquivos.put(blob, id);
    });
  } catch {
    throw new ErroArquivosLocais();
  } finally {
    banco?.close();
  }
}

export async function lerRecursos(ids: Iterable<string>): Promise<Map<string, Blob>> {
  const unicos = [...new Set(ids)];
  if (!unicos.length) return new Map();
  const banco = await abrirBanco();
  try {
    const arquivos = banco.transaction(ARQUIVOS, "readonly").objectStore(ARQUIVOS);
    const recursos = new Map<string, Blob>();
    await Promise.all(
      unicos.map(
        (id) =>
          new Promise<void>((resolve, reject) => {
            const pedido = arquivos.get(id);
            pedido.onsuccess = () => {
              if (pedido.result instanceof Blob) recursos.set(id, pedido.result);
              resolve();
            };
            pedido.onerror = () => reject(pedido.error);
          }),
      ),
    );
    return recursos;
  } finally {
    banco.close();
  }
}

export async function idDoRecurso(blob: Blob): Promise<string> {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    await new Blob([blob.type, ":", blob]).arrayBuffer(),
  );
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function guardarArquivo(blob: Blob): Promise<string> {
  const id = await idDoRecurso(blob);
  await guardarRecursos([{ id, blob }]);
  return id;
}

export function paraDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(leitor.error);
    leitor.readAsDataURL(blob);
  });
}
