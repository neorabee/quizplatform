import type { Metadata } from "next";
import { BrowseClient } from "@/components/browse/BrowseClient";

export const metadata: Metadata = {
  title: "Public Rooms - QuizBlast",
};

export default function BrowsePage() {
  return <BrowseClient />;
}
