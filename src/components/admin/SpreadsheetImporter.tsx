import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Spinner } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import {
  buildTemplateCsv,
  parsePastedTable,
  parseSpreadsheetRows,
  readSpreadsheetFile,
  type ParseResult,
} from "@/lib/spreadsheet";
import { QUESTION_TYPE_LABEL } from "@/lib/types";
import { downloadTextFile } from "@/lib/utils";

export function SpreadsheetImporter({
  open,
  onOpenChange,
  packageId,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packageId: string;
  onImported: () => void;
}) {
  const [pasted, setPasted] = useState("");
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);

  function reset() {
    setParsed(null);
    setPasted("");
    setFileName(null);
    setBusy(false);
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const rows = await readSpreadsheetFile(file);
      const result = parseSpreadsheetRows(rows);
      setParsed(result);
      setFileName(file.name);
      if (result.rows.length === 0) {
        toast.error("Tidak ada baris soal yang terbaca.");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal membaca file spreadsheet.",
      );
    } finally {
      setBusy(false);
    }
  }

  function handleParsePaste() {
    if (!pasted.trim()) {
      toast.error("Tempel data terlebih dahulu.");
      return;
    }
    const result = parseSpreadsheetRows(parsePastedTable(pasted));
    setParsed(result);
    setFileName(null);
  }

  async function handleImport() {
    if (!parsed) return;
    const validRows = parsed.rows.filter((row) => row.errors.length === 0);

    if (validRows.length === 0) {
      toast.error("Tidak ada baris valid untuk diimpor.");
      return;
    }

    setImporting(true);
    const payload = validRows.map((row) => ({
      package_id: packageId,
      category: row.category,
      type: row.type,
      question_text: row.question_text,
      image_url: row.image_url,
      explanation: row.explanation,
      score_weight: row.score_weight,
      options: row.options,
    }));

    const { error } = await supabase.from("questions").insert(payload);
    setImporting(false);

    if (error) {
      toast.error(`Gagal mengimpor: ${error.message}`);
      return;
    }

    toast.success(`${validRows.length} soal berhasil diimpor.`);
    reset();
    onImported();
    onOpenChange(false);
  }

  const typeSummary = parsed
    ? Object.entries(
        parsed.rows.reduce<Record<string, number>>((accumulator, row) => {
          accumulator[row.type] = (accumulator[row.type] ?? 0) + 1;
          return accumulator;
        }, {}),
      )
    : [];

  const validCount = parsed?.rows.filter((row) => row.errors.length === 0).length ?? 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import soal dari spreadsheet</DialogTitle>
          <DialogDescription>
            Unggah .xlsx/.xls/.csv atau tempel langsung dari Excel. Template sudah berisi
            contoh untuk setiap jenis soal.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              downloadTextFile("template-soal-cbt.csv", buildTemplateCsv())
            }
          >
            <Download /> Unduh template CSV
          </Button>
          <Button asChild variant="secondary" size="sm">
            <label className="cursor-pointer">
              <Upload /> Pilih file
              <input
                type="file"
                accept=".xlsx,.xls,.csv,text/csv"
                className="hidden"
                onChange={(event) => void handleFile(event.target.files?.[0])}
              />
            </label>
          </Button>
          {fileName && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <FileSpreadsheet className="h-3.5 w-3.5" /> {fileName}
            </span>
          )}
        </div>

        <Field
          label="Atau tempel tabel (TSV/CSV)"
          hint="Salin sel dari Excel/Google Sheets, tempel di sini, lalu klik Pratinjau."
        >
          <Textarea
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            placeholder={"Kategori\tTipe Soal\tTeks Soal\t…"}
            className="min-h-[96px] font-mono text-xs"
          />
        </Field>

        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-fit"
          onClick={handleParsePaste}
          disabled={!pasted.trim()}
        >
          Pratinjau tempelan
        </Button>

        {busy && (
          <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Membaca file…
          </p>
        )}

        {parsed && (
          <div className="space-y-3 rounded-md border p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                <CheckCircle2 className="h-4 w-4" /> {validCount} baris siap diimpor
              </span>
              {parsed.errors.length > 0 && (
                <span className="inline-flex items-center gap-1 font-medium text-destructive">
                  <AlertTriangle className="h-4 w-4" /> {parsed.errors.length} baris
                  bermasalah
                </span>
              )}
            </div>

            {typeSummary.length > 0 && (
              <div className="flex flex-wrap gap-2 text-xs">
                {typeSummary.map(([type, count]) => (
                  <span key={type} className="rounded-full bg-muted px-2 py-0.5">
                    {QUESTION_TYPE_LABEL[type as keyof typeof QUESTION_TYPE_LABEL] ??
                      type}
                    : {count}
                  </span>
                ))}
              </div>
            )}

            {parsed.errors.length > 0 && (
              <ul className="max-h-32 space-y-1 overflow-y-auto rounded bg-destructive/10 p-2 text-[11px] text-destructive">
                {parsed.errors.slice(0, 12).map((error) => (
                  <li key={`${error.rowNumber}-${error.message}`}>
                    Baris {error.rowNumber}: {error.message}
                  </li>
                ))}
                {parsed.errors.length > 12 && (
                  <li>…dan {parsed.errors.length - 12} baris lainnya.</li>
                )}
              </ul>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            onClick={() => void handleImport()}
            disabled={!parsed || validCount === 0 || importing}
          >
            {importing && <Spinner />} Impor {validCount > 0 ? validCount : ""} soal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
