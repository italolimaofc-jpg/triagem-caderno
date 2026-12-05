<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- tsconfig: noUncheckedIndexedAccess and exactOptionalPropertyTypes are off — the externally generated core (parser/pdf) was written without them.
- Keep partial V/F selections in an editor-local draft keyed to the question, type, item count and saved answer; only save complete sequences so existing validation and export remain unchanged.

- PDF graphical separators are optional hints for column splitting, with histogram fallback; preserve text extraction when graphics cannot be read.

- Keep shared-case markers in the regex module to avoid circular imports between assembly and warning calculation.
- Pass configured expected alternative counts through every warning recalculation, including edits, conflict resolution and saved-state migration.
- Keep the horizontal separator protocol in a dependency-free module; readers insert hints without changing text order and parsers never export them.
- OCR dependencies load only inside browser actions; transient cancellation tokens invalidate stale results and OCR resources are always released.
