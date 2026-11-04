import { OPTION_IDS } from "@/lib/question";
import type { QuestionOption, QuestionType } from "@/lib/types";
import { isValidUrl } from "@/lib/utils";

export const SPREADSHEET_HEADERS = [
  "Kategori",
  "Tipe Soal",
  "Teks Soal",
  "URL Gambar Soal",
  "Opsi A",
  "Opsi B",
  "Opsi C",
  "Opsi D",
  "Opsi E",
  "Opsi F",
  "Gambar A",
  "Gambar B",
  "Gambar C",
  "Gambar D",
  "Gambar E",
  "Gambar F",
  "Kunci / Bobot",
  "Bobot Soal",
  "Pembahasan",
] as const;

export interface ParsedQuestionRow {
  rowNumber: number;
  category: string;
  type: QuestionType;
  question_text: string;
  image_url: string | null;
  explanation: string | null;
  score_weight: number;
  options: QuestionOption[];
  errors: string[];
}

export interface ParseResult {
  rows: ParsedQuestionRow[];
  errors: { rowNumber: number; message: string }[];
}

function normalizeHeader(value: string) {
  return value
    .toString()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const HEADER_ALIASES: Record<string, string> = {
  kategori: "category",
  category: "category",
  tipesoal: "type",
  tipe: "type",
  type: "type",
  tekssoal: "text",
  soal: "text",
  pertanyaan: "text",
  urlgambarsoal: "image",
  gambsoal: "image",
  gambaroal: "image",
  gambarsoal: "image",
  image: "image",
  kunci: "key",
  kuncibobot: "key",
  kuncijawaban: "key",
  jawaban: "key",
  bobot: "key",
  bobotsoal: "scoreWeight",
  bobotnilai: "scoreWeight",
  pembahasan: "explanation",
  penjelasan: "explanation",
};

function mapHeader(header: string): string | null {
  const normalized = normalizeHeader(header);
  if (HEADER_ALIASES[normalized]) return HEADER_ALIASES[normalized];

  const optionMatch = normalized.match(/^opsi([a-f])$/);
  if (optionMatch) return `option_${optionMatch[1]}`;

  const imageMatch = normalized.match(/^gambar(opsi)?([a-f])$/);
  if (imageMatch) return `image_${imageMatch[2]}`;

  return null;
}

export function parseQuestionType(value: string): QuestionType | null {
  const normalized = normalizeHeader(value);
  if (!normalized) return null;
  if (["pg", "pilihanganda", "multiplechoice", "pilgan"].includes(normalized)) {
    return "multiple_choice";
  }
  if (
    ["pgkompleks", "kompleks", "complexmultiplechoice", "pilihangandakompleks"].includes(
      normalized,
    )
  ) {
    return "complex_multiple_choice";
  }
  if (["bs", "benarsalah", "truefalse", "benarsalah"].includes(normalized)) {
    return "true_false";
  }
  if (["tkp", "skalabobot", "weightedscale", "skala"].includes(normalized)) {
    return "weighted_scale";
  }
  return null;
}

function normalizeText(value: string) {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "";
  if (/<[a-z][\s\S]*>/i.test(trimmed)) return trimmed;
  return `<p>${trimmed.replace(/\r?\n/g, "<br />")}</p>`;
}

const LETTERS = OPTION_IDS;

function buildOptions(
  values: Record<string, string>,
  type: QuestionType,
  key: string,
): { options: QuestionOption[]; errors: string[] } {
  const errors: string[] = [];
  const options: QuestionOption[] = [];

  const weights = key
    .split(/[;,|]/)
    .map((part) => Number(part.trim()))
    .filter((value) => !Number.isNaN(value));

  const keys = key
    .toUpperCase()
    .split(/[;,|]/)
    .map((part) => part.trim())
    .filter(Boolean);

  const maxCount = type === "true_false" ? 2 : LETTERS.length;

  for (let index = 0; index < maxCount; index += 1) {
    const id = LETTERS[index];
    const text = normalizeText(values[`option_${id.toLowerCase()}`] ?? "");
    const image = (values[`image_${id.toLowerCase()}`] ?? "").trim() || null;
    if (!text && !image) continue;

    if (image && !isValidUrl(image)) {
      errors.push(`URL gambar opsi ${id} tidak valid.`);
    }

    const option: QuestionOption = { id, text, image_url: image, is_correct: false, weight: 1 };

    if (type === "true_false") {
      option.is_correct =
        key.trim().toLowerCase() === "benar" ? id === "A" : key.trim().toLowerCase() === "salah" ? id === "B" : keys.includes(id);
      option.weight = option.is_correct ? 1 : 0;
    } else if (type === "weighted_scale") {
      option.weight = weights[index] ?? 0;
      option.is_correct = weights[index] === Math.max(...weights);
    } else {
      option.is_correct = keys.includes(id);
      option.weight = option.is_correct ? Math.max(1, weights[0] ?? 1) : 0;
    }

    options.push(option);
  }

  if (options.length < 2) {
    errors.push("Minimal dua opsi harus terisi.");
  }

  if (type !== "weighted_scale" && !options.some((option) => option.is_correct)) {
    errors.push("Kunci jawaban tidak ditemukan pada kolom Kunci/Bobot.");
  }

  return { options, errors };
}

/** Ubah matriks baris (CSV/XLSX/tempel) menjadi soal siap impor. */
export function parseSpreadsheetRows(rawRows: string[][]): ParseResult {
  const rows: ParsedQuestionRow[] = [];
  const errors: { rowNumber: number; message: string }[] = [];

  const headerIndex = rawRows.findIndex((row) =>
    row.some((cell) => normalizeHeader(cell) === "kategori" || normalizeHeader(cell) === "category"),
  );

  if (headerIndex === -1) {
    return {
      rows,
      errors: [{ rowNumber: 0, message: "Baris header (Kategori, Tipe Soal, ...) tidak ditemukan." }],
    };
  }

  const headerRow = rawRows[headerIndex];
  const columnMap = headerRow.map((header) => mapHeader(header));
  const hasQuestionColumn = columnMap.includes("text");

  if (!hasQuestionColumn) {
    return {
      rows,
      errors: [{ rowNumber: headerIndex + 1, message: "Kolom 'Teks Soal' tidak ditemukan pada header." }],
    };
  }

  for (let index = headerIndex + 1; index < rawRows.length; index += 1) {
    const row = rawRows[index];
    if (!row || row.every((cell) => !String(cell ?? "").trim())) continue;

    const values: Record<string, string> = {};
    columnMap.forEach((key, columnIndex) => {
      if (!key) return;
      values[key] = String(row[columnIndex] ?? "").trim();
    });

    const rowNumber = index + 1;
    const rowErrors: string[] = [];
    const category = (values.category ?? "").toUpperCase();
    const questionText = normalizeText(values.text ?? "");

    if (!category) rowErrors.push("Kategori kosong.");
    if (!questionText) rowErrors.push("Teks soal kosong.");

    const imageUrl = (values.image ?? "").trim();
    if (imageUrl && !isValidUrl(imageUrl)) {
      rowErrors.push("URL gambar soal tidak valid (harus http/https).");
    }

    const type = parseQuestionType(values.type ?? "");
    if (!type) {
      rowErrors.push(
        `Tipe soal '${values.type ?? ""}' tidak dikenali (gunakan PG, PG Kompleks, Benar/Salah, atau TKP).`,
      );
    }

    const effectiveType: QuestionType = type ?? "multiple_choice";
    const { options, errors: optionErrors } = buildOptions(
      values,
      effectiveType,
      values.key ?? "",
    );
    rowErrors.push(...optionErrors);

    const scoreWeight = Number(values.scoreWeight ?? 1);
    if (Number.isNaN(scoreWeight) || scoreWeight <= 0) {
      rowErrors.push("Bobot soal harus angka > 0.");
    }

    const parsed: ParsedQuestionRow = {
      rowNumber,
      category,
      type: effectiveType,
      question_text: questionText,
      image_url: imageUrl || null,
      explanation: values.explanation ? normalizeText(values.explanation) : null,
      score_weight: Number.isNaN(scoreWeight) || scoreWeight <= 0 ? 1 : scoreWeight,
      options,
      errors: rowErrors,
    };

    rows.push(parsed);
    if (rowErrors.length > 0) {
      errors.push({ rowNumber, message: rowErrors.join(" ") });
    }
  }

  return { rows, errors };
}

function detectDelimiter(line: string) {
  const tabs = (line.match(/\t/g) ?? []).length;
  const semicolons = (line.match(/;/g) ?? []).length;
  const commas = (line.match(/,/g) ?? []).length;
  if (tabs > 0 && tabs >= commas && tabs >= semicolons) return "\t";
  if (semicolons > commas) return ";";
  return ",";
}

/** Parser CSV sederhana yang mendukung tanda kutip ganda. */
export function parseCsv(content: string): string[][] {
  const text = content.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/).find((line) => line.trim()) ?? "";
  const delimiter = detectDelimiter(firstLine);

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          currentCell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      currentRow.push(currentCell);
      currentCell = "";
    } else if (char === "\n") {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = "";
    } else if (char === "\r") {
      // abaikan
    } else {
      currentCell += char;
    }
  }

  if (currentCell || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows;
}

/** Tempelan langsung dari Excel/Google Sheets (TSV). */
export function parsePastedTable(text: string): string[][] {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim()) ?? "";
  if (firstLine.includes("\t")) {
    return text
      .split(/\r?\n/)
      .filter((line) => line.trim())
      .map((line) => line.split("\t"));
  }
  return parseCsv(text);
}

/** Baca file .xlsx/.xls/.csv menjadi matriks baris. */
export async function readSpreadsheetFile(file: File): Promise<string[][]> {
  const isCsv =
    file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv";

  if (isCsv) {
    return parseCsv(await file.text());
  }

  // Library xlsx (~400 kB) hanya diunduh saat admin mengimpor file Excel.
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return [];

  const matrix = XLSX.utils.sheet_to_json<string[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });

  return matrix.map((row) => row.map((cell) => String(cell ?? "")));
}

function toCsv(rows: string[][]) {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const value = cell ?? "";
          return /[",;\n\t]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
        })
        .join(","),
    )
    .join("\n");
}

/** Template CSV dengan satu contoh untuk setiap jenis soal. */
export function buildTemplateCsv(): string {
  const rows: string[][] = [
    [...SPREADSHEET_HEADERS],
    [
      "TWK",
      "PG",
      "<p>Pancasila sebagai dasar negara disahkan secara konstitusional pada tanggal ...</p>",
      "https://placehold.co/720x360/png?text=Ilustrasi+Soal+TWK",
      "<p>1 Juni 1945</p>",
      "<p>18 Agustus 1945</p>",
      "<p>17 Agustus 1945</p>",
      "<p>22 Juni 1945</p>",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "B",
      "1",
      "<p>Pengesahan UUD 1945 oleh PPKI pada 18 Agustus 1945 menetapkan Pancasila sebagai dasar negara.</p>",
    ],
    [
      "TWK",
      "PG Kompleks",
      "<p>Manakah pernyataan berikut yang mencerminkan nilai sila ke-3 Pancasila?</p>",
      "",
      "<p>Mengutamakan musyawarah untuk mufakat</p>",
      "<p>Bangga menggunakan produk dalam negeri</p>",
      "<p>Menghormati keberagaman suku dan budaya</p>",
      "<p>Menolong korban bencana tanpa membeda-bedakan</p>",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "B,C",
      "1",
      "<p>Opsi B dan C menunjukkan persatuan dan toleransi antar suku/budaya. Opsi A milik sila ke-4, opsi D milik sila ke-2.</p>",
    ],
    [
      "TIU",
      "Benar/Salah",
      "<p>Jika semua pegawai rajin, maka tidak ada pegawai yang terlambat.</p>",
      "",
      "<p>Benar</p>",
      "<p>Salah</p>",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "Benar",
      "1",
      "<p>Kesimpulan tersebut valid secara deduktif dari premis yang diberikan.</p>",
    ],
    [
      "TKP",
      "TKP",
      "<p>Anda ditugaskan memimpin tim yang anggotanya memiliki latar belakang berbeda. Sikap Anda ...</p>",
      "https://placehold.co/720x360/png?text=Ilustrasi+Soal+TKP",
      "<p>Membagi tugas sesuai keahlian dan membuka diskusi terbuka</p>",
      "<p>Membagi tugas secara acak agar semua mendapat pengalaman</p>",
      "<p>Mengerjakan bagian tersulit sendiri agar cepat selesai</p>",
      "<p>Menyerahkan pembagian tugas kepada anggota senior</p>",
      "<p>Menunggu arahan atasan sebelum memulai</p>",
      "",
      "https://placehold.co/240x160/png?text=Opsi+A",
      "",
      "",
      "",
      "",
      "",
      "",
      "5,4,3,2,1",
      "1",
      "<p>Pemimpin yang efektif memetakan kompetensi anggota dan membangun komunikasi terbuka (skor 5).</p>",
    ],
  ];

  return toCsv(rows);
}
