export function ListaSugestoes({ id, valores }: { id: string; valores: string[] }) {
  return (
    <datalist id={id}>
      {valores.map((valor) => (
        <option key={valor} value={valor} />
      ))}
    </datalist>
  );
}
