export type UserRole = "admin" | "user";

export type QuestionType =
  | "multiple_choice"
  | "complex_multiple_choice"
  | "true_false"
  | "weighted_scale";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  created_at: string;
}

export interface ClassRow {
  id: string;
  name: string;
  description: string | null;
  is_free_tier: boolean;
  created_at: string;
}

export interface ClaimCodeRow {
  id: string;
  class_id: string;
  code: string;
  max_uses: number;
  used_count: number;
  is_active: boolean;
  created_at: string;
}

export interface QuestionPackage {
  id: string;
  title: string;
  description: string | null;
  duration_minutes: number;
  passing_grade_rules: Record<string, number>;
  created_at: string;
}

export interface QuestionOption {
  id: string;
  text: string;
  image_url?: string | null;
  is_correct?: boolean;
  weight?: number;
}

export interface Question {
  id: string;
  package_id: string;
  category: string;
  type: QuestionType;
  question_text: string;
  image_url: string | null;
  options: QuestionOption[];
  explanation: string | null;
  score_weight: number;
  created_at: string;
}

/** Soal yang dikirim ke peserta: tanpa kunci jawaban maupun bobot. */
export interface SafeQuestion {
  id: string;
  category: string;
  type: QuestionType;
  question_text: string;
  image_url: string | null;
  options: { id: string; text: string; image_url: string | null }[];
}

export interface ExamAssignment {
  id: string;
  package_id: string;
  class_id: string;
  title: string;
  start_time: string | null;
  end_time: string | null;
  is_active: boolean;
  created_at: string;
}

export type SessionStatus = "ongoing" | "submitted" | "reset";

export interface ExamSession {
  id: string;
  assignment_id: string;
  user_id: string;
  started_at: string;
  submitted_at: string | null;
  status: SessionStatus;
  answers: AnswerMap;
  total_score: number;
  score_per_category: CategoryScores;
  violation_count: number;
}

export type AnswerMap = Record<string, string[]>;

export interface CategoryScore {
  score: number;
  max: number;
  passing: number | null;
}

export type CategoryScores = Record<string, CategoryScore>;

export interface ExamStartPayload {
  session_id: string;
  status: SessionStatus;
  started_at: string;
  deadline: string;
  assignment_title: string;
  package_title: string;
  package_description: string | null;
  duration_minutes: number;
  answers: AnswerMap;
  violation_count: number;
  questions: SafeQuestion[];
}

export interface SubmitPayload {
  already_submitted: boolean;
  total_score: number;
  max_score: number;
  correct_count: number;
  total_questions: number;
  score_per_category: CategoryScores;
}

export interface AppSettings {
  app_name: string;
  app_description: string;
  logo_url: string | null;
  primary_color: string;
  accent_color: string;
  show_landing: boolean;
  updated_at?: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  app_name: "CBT Indonesia",
  app_description:
    "Platform tryout Computer Based Test untuk CPNS, PPPK, UTBK-SNBT, dan TKA.",
  logo_url: null,
  primary_color: "#1E40AF",
  accent_color: "#0F766E",
  show_landing: true,
};

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  multiple_choice: "Pilihan Ganda",
  complex_multiple_choice: "Pilihan Ganda Kompleks",
  true_false: "Benar / Salah",
  weighted_scale: "Skala Bobot (TKP)",
};

export const QUESTION_TYPES: QuestionType[] = [
  "multiple_choice",
  "complex_multiple_choice",
  "true_false",
  "weighted_scale",
];

export const APP_VERSION = "4.1";
export const MAX_VIOLATIONS = 3;
