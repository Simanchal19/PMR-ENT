import LoginView from "@/components/auth/LoginView";
import { Suspense } from "react";

export const metadata = {
  title: "Login — SHRI SAHU SONS",
  description: "Sign in to SHRI SAHU SONS Owner, Manager, or Admin portal",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0F1A2A]" />}>
      <LoginView />
    </Suspense>
  );
}

