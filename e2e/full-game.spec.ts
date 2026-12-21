import { expect, test, type Browser, type Page } from "@playwright/test";
import { io, type Socket } from "socket.io-client";

const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000";

async function createTwoQuestionQuizAndHost(page: Page): Promise<string> {
  await page.goto("/host/new");
  await expect(page.getByRole("heading", { name: "Quiz Builder" })).toBeVisible();

  await page.getByLabel("Quiz title").fill("Full Game Blast");

  // Q1: Which planet is the hottest? correct = Venus (A / index 0)
  await page.getByLabel("The big question").first().fill("Which planet is the hottest?");
  await page.getByLabel("Answer A text").first().fill("Venus");
  await page.getByLabel("Answer B text").first().fill("Mars");
  await page.getByLabel("Answer C text").first().fill("Earth");
  await page.getByLabel("Answer D text").first().fill("Neptune");

  // Q2: What is 2 + 2? correct = 4 (B / index 1)
  await page.getByRole("button", { name: /Add Another Question/i }).click();
  await page.getByLabel("The big question").nth(1).fill("What is 2 + 2?");
  await page.getByLabel("Answer A text").nth(1).fill("3");
  await page.getByLabel("Answer B text").nth(1).fill("4");
  await page.getByLabel("Answer C text").nth(1).fill("5");
  await page.getByLabel("Answer D text").nth(1).fill("22");
  await page.getByRole("button", { name: "Mark answer B as correct" }).nth(1).click();

  await page.getByRole("button", { name: /Host This/i }).click();
  await page.waitForURL(/\/host\/\d{6}$/, { timeout: 15_000 });
  const match = page.url().match(/\/host\/(\d{6})$/);
  if (!match?.[1]) throw new Error(`Could not extract room code from ${page.url()}`);
  return match[1];
}

async function joinPlayerViaUi(browser: Browser, code: string, name: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/");
  await page.getByLabel("PIN digit 1").click();
  await page.keyboard.type(code, { delay: 25 });
  await page.waitForURL(new RegExp(`/join/${code}$`), { timeout: 15_000 });
  await page.getByLabel("Your nickname").fill(name);
  await page.getByRole("button", { name: /Lock Me In/i }).click();
  await page.waitForURL(new RegExp(`/play/${code}$`), { timeout: 15_000 });
  await expect(page.getByText("You're in!")).toBeVisible();
  return { context, page };
}

function spawnBots(
  code: string,
  count: number,
  plans: Record<number, number[]>,
): Promise<Socket[]> {
  return Promise.all(
    Array.from({ length: count }, (_, idx) => {
      return new Promise<Socket>((resolve, reject) => {
        const socket = io(SERVER_URL, { transports: ["websocket"], reconnection: false });
        const timer = setTimeout(() => reject(new Error(`bot ${idx + 1} join timeout`)), 8000);

        socket.on("connect_error", (err) => {
          clearTimeout(timer);
          reject(err);
        });

        socket.on("connect", () => {
          socket.emit(
            "room:join",
            {
              code,
              name: `Bot ${idx + 1}`,
              avatarSeed: `bottts:bot-${idx + 1}`,
              role: "player",
            },
            (ack: { ok: boolean; error?: { message: string } }) => {
              clearTimeout(timer);
              if (ack.ok) resolve(socket);
              else reject(new Error(ack.error?.message ?? `bot ${idx + 1} join failed`));
            },
          );
        });

        socket.on("question:show", (q: { index: number; options: string[] }) => {
          const answerPlan = plans[idx] ?? [];
          const choice = answerPlan[q.index] ?? 0;
          setTimeout(
            () => {
              socket.emit("answer:submit", { questionIndex: q.index, choice: [choice] });
            },
            140 + idx * 35,
          );
        });
      });
    }),
  );
}

test.describe("Phase 6 - full game loop", () => {
  test("host + 2 browser players + 5 bots play start to podium with synced countdown", async ({
    page: hostPage,
    browser,
  }) => {
    test.setTimeout(90_000);

    const code = await createTwoQuestionQuizAndHost(hostPage);
    await expect(hostPage.getByText("Host Lobby")).toBeVisible();

    // Two real browser players join through the UI
    const p1 = await joinPlayerViaUi(browser, code, "Sam");
    const p2 = await joinPlayerViaUi(browser, code, "Jo");

    // Five bots join directly over Socket.IO
    // Even bots (0,2,4) answer both correctly; odd bots (1,3) answer wrong.
    const bots = await spawnBots(code, 5, {
      0: [0, 1],
      1: [1, 2],
      2: [0, 1],
      3: [2, 3],
      4: [0, 1],
    });

    try {
      const hostLobbyList = hostPage.getByRole("list", { name: "Lobby players" });
      await expect(hostLobbyList.getByRole("listitem")).toHaveCount(7, { timeout: 15_000 });

      // Host starts the game -> COUNTDOWN (force click since the Start button breathes continuously)
      await hostPage.getByRole("button", { name: /Start the Chaos/i }).click({ force: true });

      await expect(hostPage.locator("[data-countdown-screen]")).toBeVisible();
      await expect(p1.page.locator("[data-countdown-screen]")).toBeVisible();
      await expect(p2.page.locator("[data-countdown-screen]")).toBeVisible();

      // Countdown sync check across host + both devices (< ~100ms spread, §7.3/Phase 6 done-when)
      await hostPage.waitForTimeout(450);
      const readRemaining = (page: Page) =>
        page.evaluate(() => {
          const el = document.querySelector("[data-countdown-screen]");
          return el ? Number(el.getAttribute("data-remaining-ms")) : NaN;
        });

      for (let sample = 0; sample < 3; sample++) {
        const [hMs, p1Ms, p2Ms] = await Promise.all([
          readRemaining(hostPage),
          readRemaining(p1.page),
          readRemaining(p2.page),
        ]);
        const spread = Math.max(hMs, p1Ms, p2Ms) - Math.min(hMs, p1Ms, p2Ms);
        expect(Number.isFinite(spread)).toBe(true);
        expect(spread).toBeLessThanOrEqual(100);
        await hostPage.waitForTimeout(180);
      }

      // ---------------- Question 1 ----------------
      await expect(
        hostPage.getByRole("heading", { name: "Which planet is the hottest?" }),
      ).toBeVisible({
        timeout: 8000,
      });
      await expect(p1.page.getByText("Which planet is the hottest?")).toBeVisible();
      await expect(p2.page.getByText("Which planet is the hottest?")).toBeVisible();

      // Host sees who's locked in panel
      await expect(hostPage.getByText("Who's locked in")).toBeVisible();

      // Sam answers correctly (Venus = Triangle / index 0)
      const samAnswer = p1.page.getByRole("button", { name: "Triangle: Venus" });
      await expect(samAnswer).toBeVisible();
      await samAnswer.click();
      await expect(p1.page.getByText("Locked in! Waiting…")).toBeVisible();

      // Jo answers wrong (Earth = Circle / index 2)
      const joAnswer = p2.page.getByRole("button", { name: "Circle: Earth" });
      await expect(joAnswer).toBeVisible();
      await joAnswer.click();

      // All 7 connected players answered -> early finish into QUESTION_RESULT
      await expect(p1.page.getByRole("heading", { name: "Nailed it!" })).toBeVisible({
        timeout: 8000,
      });
      await expect(p1.page.getByText("points banked", { exact: true })).toBeVisible();
      await expect(p2.page.getByRole("heading", { name: "Ouch. Next one." })).toBeVisible();
      await expect(p2.page.getByText("Correct answer").first()).toBeVisible();

      // Host result screen shows reveal + distribution + next button
      await expect(
        hostPage.getByRole("heading", { name: "Which planet is the hottest?" }),
      ).toBeVisible();
      await expect(hostPage.getByText("How the room split")).toBeVisible();
      const showLeaderboardBtn = hostPage.getByRole("button", { name: /Show Leaderboard/i });
      await expect(showLeaderboardBtn).toBeVisible();
      await showLeaderboardBtn.click();

      // ---------------- Leaderboard after Q1 ----------------
      await expect(hostPage.getByRole("heading", { name: "The standings shuffle!" })).toBeVisible();
      await expect(p1.page.getByRole("heading", { name: "The board just shifted!" })).toBeVisible();
      await expect(p2.page.getByRole("heading", { name: "The board just shifted!" })).toBeVisible();

      const nextQuestionBtn = hostPage.getByRole("button", { name: /Next Question/i });
      await expect(nextQuestionBtn).toBeVisible();
      await nextQuestionBtn.click();

      // ---------------- Question 2 ----------------
      await expect(hostPage.getByRole("heading", { name: "What is 2 + 2?" })).toBeVisible({
        timeout: 8000,
      });
      await expect(p1.page.getByText("What is 2 + 2?")).toBeVisible();

      // Sam answers correctly (4 = Diamond / index 1) -> streak 2
      await p1.page.getByRole("button", { name: "Diamond: 4" }).click();
      // Jo answers wrong again (22 = Square / index 3)
      await p2.page.getByRole("button", { name: "Square: 22" }).click();

      await expect(p1.page.getByRole("heading", { name: "Nailed it!" })).toBeVisible({
        timeout: 8000,
      });
      await expect(p1.page.getByText("Streak ×2")).toBeVisible();
      await expect(p2.page.getByRole("heading", { name: "Ouch. Next one." })).toBeVisible();

      // Host result -> leaderboard -> podium
      await hostPage.getByRole("button", { name: /Show Leaderboard/i }).click();
      await expect(hostPage.getByRole("heading", { name: "The standings shuffle!" })).toBeVisible();
      await expect(p1.page.getByRole("heading", { name: "The board just shifted!" })).toBeVisible();

      await hostPage.getByRole("button", { name: /To the Podium/i }).click();

      // ---------------- Podium ----------------
      await expect(hostPage.getByText(/takes the crown!/)).toBeVisible({ timeout: 8000 });
      await expect(hostPage.getByText("Final Podium")).toBeVisible();
      await expect(hostPage.getByText("The rest of the pack")).toBeVisible();

      await expect(
        p1.page.getByRole("heading", { name: /You took the crown!|Podium finish|You finished #/ }),
      ).toBeVisible();
      await expect(p1.page.getByText("final points")).toBeVisible();
      await expect(
        p2.page.getByRole("heading", { name: /You took the crown!|Podium finish|You finished #/ }),
      ).toBeVisible();

      // Host wraps up the room -> ENDED
      await hostPage.getByRole("button", { name: /Wrap It Up/i }).click();
      await expect(hostPage.getByText("Room Closed")).toBeVisible({ timeout: 6000 });
      await expect(hostPage.getByRole("link", { name: /Back to Crate/i })).toBeVisible();

      await expect(p1.page.getByRole("button", { name: /Back Home/i })).toBeVisible({
        timeout: 6000,
      });
      await expect(p2.page.getByRole("button", { name: /Back Home/i })).toBeVisible();
    } finally {
      for (const bot of bots) bot.disconnect();
      await p1.context.close();
      await p2.context.close();
    }
  });
});
