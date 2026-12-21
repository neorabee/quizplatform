import { expect, test, type Browser, type Page } from "@playwright/test";

async function createSingleQuestionQuizAndHost(page: Page): Promise<string> {
  await page.goto("/host/new");
  await expect(page.getByRole("heading", { name: "Quiz Builder" })).toBeVisible();

  await page.getByLabel("Quiz title").fill("Chaos Proof Quiz");
  await page.getByLabel("The big question").first().fill("Which planet is the hottest?");
  await page.getByLabel("Answer A text").first().fill("Venus");
  await page.getByLabel("Answer B text").first().fill("Mars");
  await page.getByLabel("Answer C text").first().fill("Earth");
  await page.getByLabel("Answer D text").first().fill("Neptune");

  await page.getByRole("button", { name: /Host This/i }).click();
  await page.waitForURL(/\/host\/\d{6}$/, { timeout: 15_000 });
  const match = page.url().match(/\/host\/(\d{6})$/);
  if (!match?.[1]) throw new Error(`Could not extract room code from ${page.url()}`);
  return match[1];
}

async function joinFromLanding(browser: Browser, code: string, name: string) {
  const context = await browser.newContext();
  // Capture raw WebSocket instances so tests can simulate a mid-game network drop
  await context.addInitScript(() => {
    const w = window as unknown as {
      WebSocket: typeof WebSocket;
      __quizblastSockets?: WebSocket[];
    };
    const OriginalWebSocket = w.WebSocket;
    const captured: WebSocket[] = [];
    w.__quizblastSockets = captured;
    class CapturingWebSocket extends OriginalWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        captured.push(this);
      }
    }
    w.WebSocket = CapturingWebSocket as unknown as typeof WebSocket;
  });
  const page = await context.newPage();
  await page.goto("/");
  await page.getByLabel("PIN digit 1").click();
  await page.keyboard.type(code, { delay: 25 });
  await page.waitForURL(new RegExp(`/join/${code}$`), { timeout: 15_000 });
  await page.getByLabel("Your nickname").fill(name);
  await page.getByRole("button", { name: /Lock Me In/i }).click();
  await page.waitForURL(new RegExp(`/play/${code}$`), { timeout: 15_000 });
  return { context, page };
}

test.describe("Phase 7 - network chaos & late join", () => {
  test("host refresh mid-question and player offline/online + background tab recover seamlessly", async ({
    page: hostPage,
    browser,
  }) => {
    test.setTimeout(75_000);

    const code = await createSingleQuestionQuizAndHost(hostPage);
    await expect(hostPage.getByText("Host Lobby")).toBeVisible();

    const player = await joinFromLanding(browser, code, "Sam");
    await expect(player.page.getByText("You're in!")).toBeVisible();
    await expect(
      hostPage.getByRole("list", { name: "Lobby players" }).getByRole("listitem"),
    ).toHaveCount(1);

    await hostPage.getByRole("button", { name: /Start the Chaos/i }).click({ force: true });

    // Wait for the countdown to finish into QUESTION_ACTIVE on both screens
    await expect(
      hostPage.getByRole("heading", { name: "Which planet is the hottest?" }),
    ).toBeVisible({ timeout: 9000 });
    await expect(player.page.getByText("Which planet is the hottest?")).toBeVisible();

    // Refresh the host mid-question -> rejoin with hostToken restores the question
    await hostPage.reload();
    await expect(
      hostPage.getByRole("heading", { name: "Which planet is the hottest?" }),
    ).toBeVisible({ timeout: 9000 });
    // Fast host refresh should not leave the player paused
    await expect(player.page.getByText("Catch your breath!")).toHaveCount(0);

    // Player drops offline mid-question -> reconnect overlay, then online again
    await player.context.setOffline(true);
    await player.page.evaluate(() => {
      const captured =
        (window as unknown as { __quizblastSockets?: WebSocket[] }).__quizblastSockets ?? [];
      for (const socket of captured) {
        try {
          socket.close(4000, "simulated network drop");
        } catch {
          // ignore already-closed sockets
        }
      }
    });
    await expect(player.page.getByText("Connection dipped - reconnecting your seat…")).toBeVisible({
      timeout: 8000,
    });
    await player.page.waitForTimeout(350);

    await player.context.setOffline(false);
    await expect(player.page.getByText("Connection dipped - reconnecting your seat…")).toBeHidden({
      timeout: 15_000,
    });
    await expect(player.page.getByText("Which planet is the hottest?")).toBeVisible();

    // Simulate backgrounding the player tab + a frozen main thread
    const otherTab = await player.context.newPage();
    await otherTab.goto("about:blank");
    await otherTab.bringToFront();
    await player.page.waitForTimeout(450);
    await player.page.bringToFront();
    await player.page.evaluate(() => {
      const end = Date.now() + 600;
      while (Date.now() < end) {
        // simulate a frozen/throttled tab main thread
      }
    });

    // Still able to lock in the answer and see the result on both devices
    await player.page.getByRole("button", { name: "Triangle: Venus" }).click();
    await expect(player.page.getByRole("heading", { name: "Nailed it!" })).toBeVisible({
      timeout: 8000,
    });
    await expect(hostPage.getByRole("button", { name: /Show Leaderboard/i })).toBeVisible({
      timeout: 8000,
    });

    await otherTab.close();
    await player.context.close();
  });

  test("late player joins mid-question through the UI and plays immediately", async ({
    page: hostPage,
    browser,
  }) => {
    test.setTimeout(75_000);

    const code = await createSingleQuestionQuizAndHost(hostPage);
    const early = await joinFromLanding(browser, code, "Early");
    await expect(early.page.getByText("You're in!")).toBeVisible();
    await expect(
      hostPage.getByRole("list", { name: "Lobby players" }).getByRole("listitem"),
    ).toHaveCount(1);

    await hostPage.getByRole("button", { name: /Start the Chaos/i }).click({ force: true });
    await expect(early.page.getByText("Which planet is the hottest?")).toBeVisible({
      timeout: 9000,
    });

    // Latecomer enters the room while QUESTION_ACTIVE is already running
    const late = await joinFromLanding(browser, code, "Latecomer");
    await expect(late.page.getByText("Which planet is the hottest?")).toBeVisible({
      timeout: 9000,
    });
    await expect(late.page.getByRole("button", { name: "Triangle: Venus" })).toBeVisible();

    // Early player locks in a wrong answer, late player locks in the right one
    await early.page.getByRole("button", { name: "Circle: Earth" }).click();
    await expect(early.page.getByText("Locked in! Waiting…")).toBeVisible();

    await late.page.getByRole("button", { name: "Triangle: Venus" }).click();

    await expect(late.page.getByRole("heading", { name: "Nailed it!" })).toBeVisible({
      timeout: 8000,
    });
    await expect(early.page.getByRole("heading", { name: "Ouch. Next one." })).toBeVisible({
      timeout: 8000,
    });
    await expect(hostPage.getByText("How the room split")).toBeVisible({ timeout: 8000 });

    await early.context.close();
    await late.context.close();
  });
});
