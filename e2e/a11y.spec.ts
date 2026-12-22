import { expect, test } from "@playwright/test";
import { io, type Socket } from "socket.io-client";

const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000";

async function createRoomForJoin(): Promise<{ code: string; close: () => void }> {
  const quizRes = await fetch(`${SERVER_URL}/quizzes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ownerKey: "owner_a11y",
      title: "A11y Test Quiz",
      questions: [
        {
          type: "mcq",
          text: "Accessible?",
          timeLimitS: 20,
          options: ["Yes", "No"],
          correct: [0],
        },
      ],
    }),
  });
  const quiz = (await quizRes.json()) as { id: string };

  const socket: Socket = await new Promise((resolve, reject) => {
    const s = io(SERVER_URL, { transports: ["websocket"], reconnection: false });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });

  const ack = await new Promise<{ ok: boolean; code?: string; error?: { message: string } }>(
    (resolve) => {
      socket.emit(
        "room:create",
        { quizId: quiz.id, ownerKey: "owner_a11y" },
        (res: { ok: boolean; code?: string; error?: { message: string } }) => resolve(res),
      );
    },
  );
  if (!ack.ok || !ack.code) {
    socket.disconnect();
    throw new Error(ack.error?.message ?? "room create failed");
  }
  return { code: ack.code, close: () => socket.disconnect() };
}

test.describe("Phase 7 - accessibility & reduced motion", () => {
  test("landing works with reduced motion and full keyboard PIN entry", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");
    await expect(page.getByRole("group", { name: "6-digit room PIN" })).toBeVisible();

    await page.getByLabel("PIN digit 1").focus();
    await page.keyboard.type("000000", { delay: 20 });
    await expect(page.getByText("That code's not live")).toBeVisible();
    await expect(page).toHaveURL(/\/$/);

    expect(pageErrors).toEqual([]);
  });

  test("join page has labelled controls, keyboard-friendly avatar choices, and accessible validation alert", async ({
    page,
  }) => {
    const room = await createRoomForJoin();
    try {
      await page.goto(`/join/${room.code}`);
      await expect(page.getByRole("heading", { name: "Pick a name and a face." })).toBeVisible();

      const nameInput = page.getByLabel("Your nickname");
      await expect(nameInput).toBeVisible();

      // Submitting empty shows an accessible alert
      await page.getByRole("button", { name: /Lock Me In/i }).click();
      await expect(page.getByRole("alert").filter({ hasText: "Give 'em a name" })).toBeVisible();

      // Avatar choices expose aria-pressed and can be toggled from the keyboard
      const avatarButtons = page.getByRole("button", { name: /Choose avatar/ });
      await expect(avatarButtons.first()).toBeVisible();
      await expect(avatarButtons.first()).toHaveAttribute("aria-pressed", "true");
      await avatarButtons.nth(1).focus();
      await page.keyboard.press("Enter");
      await expect(avatarButtons.nth(1)).toHaveAttribute("aria-pressed", "true");

      // Charset validation
      await nameInput.fill("!!!");
      await page.getByRole("button", { name: /Lock Me In/i }).click();
      await expect(page.getByText(/Letters, numbers, spaces/)).toBeVisible();
    } finally {
      room.close();
    }
  });
});
