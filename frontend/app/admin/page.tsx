import type { Metadata } from "next";
import { AdminClient } from "@/components/admin/AdminClient";

export const metadata: Metadata = {
  title: "Admin Panel - QuizMeUp",
  description: "Manage public quizzes and view registered accounts.",
};

export default function AdminPage() {
  return <AdminClient />;
}
