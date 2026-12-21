import { notFound } from "next/navigation";
import { DesignShowcaseClient } from "./DesignShowcaseClient";

export default function DesignSystemPage() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PUBLIC_ENABLE_DESIGN_ROUTE !== "1"
  ) {
    notFound();
  }

  return <DesignShowcaseClient />;
}
