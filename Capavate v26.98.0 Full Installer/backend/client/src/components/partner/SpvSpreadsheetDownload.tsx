/**
 * Release 26.98.0 · vehicle reporting · the spreadsheet download of a vehicle screen.
 *
 * SpvSpreadsheetDownload draws the one download button with its words read from the stored lines of the partner
 * workspace, and beside it, where a screen asks for one, the note that says what the file holds. The file itself is
 * made on the server from the same rows the screen reads; this component fetches it and builds nothing.
 *
 * SpvSpreadsheetNote draws the note alone, for the two lists on the Tax screen whose rows each carry a button.
 *
 * The button reads no cached answer of the screen and changes none.
 *
 * Where the note stands: under the button on a narrow screen, where it takes a row of its own; beside the button
 * on a wider screen, in the width the button leaves, where its words wrap; and under the button at every width
 * where the screen asks for that with `noteBelow` (the fee statement, whose lines stand one under the other).
 */
import PartnerCsvDownloadButton from "@/components/partner/PartnerCsvDownloadButton";
import { usePartnerText } from "@/lib/partnerWorkspaceText";

/** Which note: `rows` for a file of the rows on the screen, `stored` for a file of a stored tax output. */
export type SpvSpreadsheetNoteKind = "rows" | "stored";

export function SpvSpreadsheetDownload({ url, filename, testid, note, noteBelow }: { url: string; filename: string; testid: string; note?: SpvSpreadsheetNoteKind; noteBelow?: boolean }) {
  const t = usePartnerText(["vehicle.reports.download", "vehicle.reports.download_busy", "vehicle.reports.download_failed", "vehicle.reports.note_rows", "vehicle.reports.note_stored"], true);
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid={`${testid}-row`}>
      <PartnerCsvDownloadButton
        url={url}
        filename={filename}
        testid={testid}
        label={t.body("vehicle.reports.download")}
        busyLabel={t.body("vehicle.reports.download_busy")}
        failedMessage={t.body("vehicle.reports.download_failed")}
      />
      {note === "rows" || note === "stored" ? (
        <span
          className={noteBelow
            ? "min-w-0 basis-full text-xs text-[var(--cv-color-text-muted)]"
            : "min-w-0 basis-full text-xs text-[var(--cv-color-text-muted)] sm:basis-64 sm:grow"}
          data-testid={`${testid}-note`}
        >
          {note === "rows" ? t.body("vehicle.reports.note_rows") : t.body("vehicle.reports.note_stored")}
        </span>
      ) : null}
    </div>
  );
}

export function SpvSpreadsheetNote({ kind, testid }: { kind: SpvSpreadsheetNoteKind; testid: string }) {
  const t = usePartnerText(["vehicle.reports.note_rows", "vehicle.reports.note_stored"], true);
  return (
    <p className="text-xs text-[var(--cv-color-text-muted)]" data-testid={testid}>
      {kind === "rows" ? t.body("vehicle.reports.note_rows") : t.body("vehicle.reports.note_stored")}
    </p>
  );
}

export default SpvSpreadsheetDownload;
