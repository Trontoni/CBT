import { lazy, Suspense } from "react";
import { Toaster } from "sonner";
import { Navigate, Route, Routes } from "react-router-dom";

import { RequireAuth } from "@/components/layout/RequireAuth";
import { SetupNotice } from "@/components/SetupNotice";
import { Spinner } from "@/components/ui/field";
import { isSupabaseConfigured } from "@/lib/supabase";

import LandingPage from "@/pages/LandingPage";
import LoginPage from "@/pages/auth/LoginPage";

/* Rute berat dimuat terpisah agar bundel awal tetap ringan. */
const RegisterPage = lazy(() => import("@/pages/auth/RegisterPage"));
const ResetPasswordPage = lazy(() => import("@/pages/auth/ResetPasswordPage"));
const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const ClaimCodePage = lazy(() => import("@/pages/ClaimCodePage"));
const HistoryPage = lazy(() => import("@/pages/HistoryPage"));
const ExamPage = lazy(() => import("@/pages/ExamPage"));
const ExamResultPage = lazy(() => import("@/pages/ExamResultPage"));
const AdminOverviewPage = lazy(() => import("@/pages/admin/AdminOverviewPage"));
const AdminClassesPage = lazy(() => import("@/pages/admin/AdminClassesPage"));
const AdminPackagesPage = lazy(() => import("@/pages/admin/AdminPackagesPage"));
const AdminQuestionsPage = lazy(
  () => import("@/pages/admin/AdminQuestionsPage"),
);
const AdminAssignmentsPage = lazy(
  () => import("@/pages/admin/AdminAssignmentsPage"),
);
const AdminResultsPage = lazy(() => import("@/pages/admin/AdminResultsPage"));
const AdminSettingsPage = lazy(() => import("@/pages/admin/AdminSettingsPage"));

function PageFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-muted-foreground">
      <Spinner /> Memuat halaman…
    </div>
  );
}

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <>
        <SetupNotice />
        <Toaster richColors position="top-right" />
      </>
    );
  }

  return (
    <>
      <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <DashboardPage />
            </RequireAuth>
          }
        />
        <Route
          path="/claim-code"
          element={
            <RequireAuth>
              <ClaimCodePage />
            </RequireAuth>
          }
        />
        <Route
          path="/history"
          element={
            <RequireAuth>
              <HistoryPage />
            </RequireAuth>
          }
        />

        <Route
          path="/exam/:sessionId"
          element={
            <RequireAuth>
              <ExamPage />
            </RequireAuth>
          }
        />
        <Route
          path="/exam/:sessionId/result"
          element={
            <RequireAuth>
              <ExamResultPage />
            </RequireAuth>
          }
        />

        <Route
          path="/admin"
          element={
            <RequireAuth admin>
              <AdminOverviewPage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/classes"
          element={
            <RequireAuth admin>
              <AdminClassesPage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/packages"
          element={
            <RequireAuth admin>
              <AdminPackagesPage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/packages/:packageId/questions"
          element={
            <RequireAuth admin>
              <AdminQuestionsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/assignments"
          element={
            <RequireAuth admin>
              <AdminAssignmentsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/results"
          element={
            <RequireAuth admin>
              <AdminResultsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <RequireAuth admin>
              <AdminSettingsPage />
            </RequireAuth>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      <Toaster richColors position="top-right" />
    </>
  );
}
