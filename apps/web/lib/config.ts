export function getServerUrl(): string {
  return process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000";
}
