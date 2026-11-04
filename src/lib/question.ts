import type {
  AnswerMap,
  CategoryScores,
  QuestionOption,
  QuestionType,
} from "@/lib/types";
import { isValidUrl, stripImages } from "@/lib/utils";

export const OPTION_IDS = ["A", "B", "C", "D", "E", "F"];

export function blankOption(id: string): QuestionOption {
  return { id, text: "", image_url: null, is_correct: false, weight: 1 };
}

export function blankOptions(type: QuestionType): QuestionOption[] {
  if (type === "true_false") {
    return [
      { id: "A", text: "Benar", image_url: null, is_correct: true, weight: 1 },
      { id: "B", text: "Salah", image_url: null, is_correct: false, weight: 0 },
    ];
  }
  if (type === "weighted_scale") {
    return ["A", "B", "C", "D", "E"].map((id, index) => ({
      id,
      text: "",
      image_url: null,
      is_correct: index === 0,
      weight: 5 - index,
    }));
  }
  const count = type === "complex_multiple_choice" ? 5 : 4;
  return Array.from({ length: count }, (_, index) => blankOption(OPTION_IDS[index]));
}

export function isAnswered(answers: AnswerMap, questionId: string) {
  const selected = answers?.[questionId];
  return Array.isArray(selected) && selected.some(Boolean);
}

export function parsePassingGrades(text: string): Record<string, number> {
  const result: Record<string, number> = {};
  for (const line of text.split(/\r?\n/)) {
    const [rawKey, rawValue] = line.split(":");
    if (!rawKey || rawValue === undefined) continue;
    const key = rawKey.trim().toUpperCase();
    const value = Number(rawValue.trim());
    if (!key || Number.isNaN(value)) continue;
    result[key] = value;
  }
  return result;
}

export function passingGradesToText(rules: Record<string, number> | null) {
  if (!rules) return "";
  return Object.entries(rules)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");
}

export interface QuestionInput {
  category: string;
  type: QuestionType;
  question_text: string;
  image_url?: string | null;
  explanation?: string | null;
  score_weight?: number;
  options: QuestionOption[];
}

/** Validasi sebelum insert/update; mengembalikan daftar pesan kesalahan. */
export function validateQuestionInput(input: QuestionInput): string[] {
  const errors: string[] = [];

  if (!input.category.trim()) errors.push("Kategori soal wajib diisi.");
  if (!input.question_text.trim()) errors.push("Teks soal wajib diisi.");

  if (input.image_url && !isValidUrl(input.image_url)) {
    errors.push("URL gambar soal tidak valid (harus http/https).");
  }

  const filled = input.options.filter((option) => option.text.trim());
  if (filled.length < 2) {
    errors.push("Minimal dua opsi harus berisi teks.");
  }

  if (input.type !== "weighted_scale") {
    const correct = input.options.filter((option) => option.is_correct);
    if (correct.length === 0) {
      errors.push("Tentukan kunci jawaban.");
    }
    if (input.type !== "complex_multiple_choice" && correct.length > 1) {
      errors.push("Soal pilihan ganda hanya boleh punya satu kunci jawaban.");
    }
    if (input.type === "true_false" && correct.length !== 1) {
      errors.push("Soal Benar/Salah harus punya satu kunci jawaban.");
    }
  }

  for (const option of input.options) {
    if (option.image_url && !isValidUrl(option.image_url)) {
      errors.push(`URL gambar opsi ${option.id} tidak valid.`);
    }
    if (option.weight !== undefined && (Number.isNaN(option.weight) || option.weight < 0)) {
      errors.push(`Bobot opsi ${option.id} harus berupa angka ≥ 0.`);
    }
  }

  if (input.score_weight !== undefined && Number(input.score_weight) <= 0) {
    errors.push("Bobot soal harus lebih besar dari 0.");
  }

  return errors;
}

/** Bersihkan HTML: gambar hanya lewat kolom image_url agar tidak tampil ganda. */
export function sanitizeRichText(html: string) {
  return stripImages(html ?? "").trim();
}

export function normalizeQuestionForSave(input: QuestionInput) {
  return {
    category: input.category.trim().toUpperCase(),
    type: input.type,
    question_text: sanitizeRichText(input.question_text),
    image_url: input.image_url?.trim() || null,
    explanation: input.explanation ? sanitizeRichText(input.explanation) : null,
    score_weight: Number(input.score_weight ?? 1) || 1,
    options: input.options
      .filter((option) => option.text.trim() || option.image_url)
      .map((option) => ({
        id: option.id,
        text: option.text ?? "",
        image_url: option.image_url?.trim() || null,
        is_correct: Boolean(option.is_correct),
        weight: Number(option.weight ?? 1) || 0,
      })),
  };
}

/** Evaluasi ambang batas per kategori dari nilai yang dihitung database. */
export function evaluatePassing(
  categories: CategoryScores,
  rules: Record<string, number>,
) {
  const failed: string[] = [];
  let required = false;

  for (const [category, passing] of Object.entries(rules ?? {})) {
    const value = categories?.[category]?.score ?? 0;
    required = true;
    if (value < passing) failed.push(category);
  }

  return { passed: required ? failed.length === 0 : true, failed, required };
}

export function questionMaxWeight(options: QuestionOption[]) {
  return options.reduce((max, option) => Math.max(max, Number(option.weight ?? 0)), 0);
}
