import { expect, test, type Page } from "@playwright/test";
import { io, type Socket } from "socket.io-client";

const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000";

async function createQuizAndHost(page: Page): Promise<string> {
  await page.goto("/host/new");
  await expect(page.getByRole("heading", { name: "Quiz Builder" })).toBeVisible();
  await page.getByLabel("Quiz title").fill("Spectator Show");
  await page.getByLabel("The big question").first().fill("Which planet is the hottest?");
  await page.getByLabel("Answer A text").first().fill("Venus");
  await page.getByLabel("Answer B text").first().fill("Mars");
  await page.getByLabel("Answer C text").first().fill("Earth");
  await page.getByLabel("Answer D text").first().fill("Neptune");
  await page.getByRole("button", { name: /Host This/i }).click();
  await page.waitForURL(/\/host\/\d{6}$/, { timeout: 15_000 });
  const match = page.url().match(/\/host\/(\d{6})$/);
  if (!match?.[1]) throw new Error("Could not extract room code");
  await expect(page.getByText("Host Lobby")).toBeVisible();
  return match[1];
}

async function enterPin(page: Page, code: string) {
  await page.goto("/");
  await page.getByLabel("PIN digit 1").click();
  await page.keyboard.type(code, { delay: 25 });
  await page.waitForURL(new RegExp(`/join/${code}$`), { timeout: 15_000 });
}

async function joinSilentBot(code: string, password: string): Promise<Socket> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const socket = await new Promise<Socket>((resolve, reject) => {
        const s = io(SERVER_URL, { transports: ["websocket"], reconnection: false });
        const timer = setTimeout(() => reject(new Error("bot connect timeout")), 8000);
        s.once("connect", () => {
          clearTimeout(timer);
          resolve(s);
        });
        s.once("connect_error", (err) => {
          clearTimeout(timer);
          reject(err);
        });
      });

      const ack = await new Promise<{ ok: boolean; error?: { message: string } }>((resolve) => {
        socket.emit(
          "room:join",
          {
            code,
            name: "LurkerBot",
            avatarSeed: "bottts:Lurker",
            role: "player",
            password,
          },
          (res: { ok: boolean; error?: { message: string } }) => resolve(res),
        );
      });
      if (!ack.ok) {
        socket.disconnect();
        throw new Error(`bot join failed: ${ack.error?.message ?? "unknown"}`);
      }
      return socket;
    } catch (err) {
      lastError = err;
      if (err instanceof Error && err.message.startsWith("bot join failed")) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw lastError;
}

test.describe("Phase 10 - public/private rooms, passwords, spectator mode, /browse", () => {
  test("private by default, public listing, password gate, spectator live view and counter", async ({
    page: hostPage,
    browser,
  }) => {
    test.setTimeout(120_000);

    const code = await createQuizAndHost(hostPage);

    // --- Private by default: not listed on /browse ---
    const browseContext = await browser.newContext();
    const browsePage = await browseContext.newPage();
    await browsePage.goto("/browse");
    await expect(
      browsePage.getByRole("heading", { name: "Public Rooms", exact: true }),
    ).toBeVisible();
    await expect(browsePage.getByText("No public parties right now.")).toBeVisible({
      timeout: 8000,
    });
    await expect(browsePage.getByText("Spectator Show")).toHaveCount(0);

    // --- Host makes the room public + sets a password ---
    await hostPage.getByRole("switch", { name: "Public room" }).click();
    await expect(hostPage.getByRole("switch", { name: "Public room" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(hostPage.getByText("Public on /browse")).toBeVisible();

    await hostPage.getByLabel("Room password").fill("pickle");
    await hostPage.getByRole("button", { name: "Set Password" }).click();
    await expect(hostPage.getByText("Password On")).toBeVisible({ timeout: 8000 });
    await expect(hostPage.getByRole("button", { name: "Clear Password" })).toBeVisible();

    // --- /browse now lists the room with password badge & live counts ---
    await browsePage.getByRole("button", { name: "Refresh" }).click();
    await expect(browsePage.getByText("Spectator Show")).toBeVisible({ timeout: 8000 });
    await expect(browsePage.getByText("Password", { exact: true })).toBeVisible();
    const joinLink = browsePage.getByRole("link", { name: /Join or Watch/i });
    await expect(joinLink).toBeVisible();

    // --- Password-protected join: wrong password rejected, right password enters ---
    await joinLink.click();
    await browsePage.waitForURL(new RegExp(`/join/${code}$`), { timeout: 8000 });
    await expect(
      browsePage.getByRole("heading", { name: "Pick a name and a face." }),
    ).toBeVisible();
    await browsePage.getByLabel("Your nickname").fill("Puzzler");
    await browsePage.getByLabel("Room password").fill("nope");
    await browsePage.getByRole("button", { name: /Lock Me In/i }).click();
    await expect(browsePage.getByText(/Wrong room password/i)).toBeVisible({ timeout: 8000 });
    await browsePage.getByLabel("Room password").fill("pickle");
    await browsePage.getByRole("button", { name: /Lock Me In/i }).click();
    await browsePage.waitForURL(new RegExp(`/play/${code}$`), { timeout: 15_000 });
    await expect(browsePage.getByText("You're in!")).toBeVisible();

    // --- A silent bot player joins so the question can stay active for live bars ---
    const bot = await joinSilentBot(code, "pickle");

    // --- Spectator joins through the join page role toggle ---
    const spectatorContext = await browser.newContext();
    const spectatorPage = await spectatorContext.newPage();
    await enterPin(spectatorPage, code);
    await spectatorPage
      .getByRole("group", { name: "Join as" })
      .getByRole("button", { name: /Just Watching/i })
      .click();
    await spectatorPage.getByLabel("Your nickname").fill("CouchFan");
    await spectatorPage.getByLabel("Room password").fill("pickle");
    await spectatorPage.getByRole("button", { name: /Watch the Chaos/i }).click();
    await spectatorPage.waitForURL(new RegExp(`/spectate/${code}$`), { timeout: 15_000 });
    await expect(spectatorPage.getByRole("heading", { name: "Watching live!" })).toBeVisible();
    await expect(spectatorPage.getByText("Front Row Seat")).toBeVisible();

    // Host lobby shows separate player & spectator counters
    await expect(hostPage.getByLabel("2 players in lobby")).toBeVisible({ timeout: 8000 });
    await expect(hostPage.getByLabel("1 spectator watching")).toBeVisible({ timeout: 8000 });

    // --- Start game; spectator sees the question read-only ---
    await hostPage.getByRole("button", { name: /Start the Chaos/i }).click({ force: true });
    await expect(
      hostPage.getByRole("heading", { name: "Which planet is the hottest?" }),
    ).toBeVisible({ timeout: 9000 });
    await expect(spectatorPage.getByText("Which planet is the hottest?")).toBeVisible();
    await expect(spectatorPage.getByText("Spectating", { exact: true }).first()).toBeVisible();
    const spectatorTile = spectatorPage.getByRole("button", { name: "Triangle: Venus" });
    await expect(spectatorTile).toBeVisible();
    await expect(spectatorTile).toBeDisabled();
    await expect(spectatorPage.getByText("Live answers")).toBeVisible();

    // --- Player answers; spectator live distribution updates while question stays active ---
    const playerAnswer = browsePage.getByRole("button", { name: "Triangle: Venus" });
    await expect(playerAnswer).toBeVisible({ timeout: 8000 });
    await playerAnswer.click();
    await expect(spectatorPage.getByLabel("Venus: 1 answers")).toBeVisible({ timeout: 8000 });
    await expect(spectatorPage.getByText("1 / 2 answered").first()).toBeVisible();

    // --- Bot answers wrong to close the question -> spectator result reveals distribution ---
    bot.emit("answer:submit", { questionIndex: 0, choice: [2] });
    await expect(spectatorPage.getByText("Answer Revealed")).toBeVisible({ timeout: 8000 });
    await expect(spectatorPage.getByText("How the room split")).toBeVisible();
    await expect(spectatorPage.getByText("Right answer: Venus")).toBeVisible();

    // --- Host advances to leaderboard -> spectator leaderboard ---
    await hostPage.getByRole("button", { name: /Show Leaderboard/i }).click();
    await expect(hostPage.getByRole("heading", { name: "The standings shuffle!" })).toBeVisible();
    await expect(
      spectatorPage.getByRole("heading", { name: "The standings shuffle!" }),
    ).toBeVisible({ timeout: 8000 });
    await expect(spectatorPage.getByText("Waiting for the next question…")).toBeVisible();

    bot.disconnect();
    await browseContext.close();
    await spectatorContext.close();
  });
});
