import os from "node:os";
import type { NextRequest } from "next/server";
import { buildLanOrigins, pickLanAddresses } from "@/lib/lanOrigins";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function resolvePort(hostHeader: string): string | null {
  if (hostHeader) {
    try {
      const parsed = new URL(`http://${hostHeader}`);
      if (parsed.port) return parsed.port;
    } catch {
      // fall through to PORT env
    }
  }
  const envPort = process.env.PORT?.trim();
  if (envPort && envPort !== "80" && envPort !== "443") return envPort;
  return null;
}

export function GET(request: NextRequest) {
  const hostHeader = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "")
    .split(",")[0]!
    .trim();
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const protocol = forwardedProto?.split(",")[0]?.trim() || "http";
  const port = resolvePort(hostHeader);
  const origins = buildLanOrigins(pickLanAddresses(os.networkInterfaces()), protocol, port);

  return Response.json({ origins }, { headers: { "Cache-Control": "no-store" } });
}
