import { expect, test, type Browser, type Page } from "@playwright/test";

const LETTERS = ["A", "B", "C", "D"] as const;

async function createQuizAndHost(
  page: Page,
  title: string,
  questions: Array<{ text: string; options: [string, string, string, string] }>,
): Promise<string> {
  await page.goto("/host/new");
  await expect(page.getByRole("heading", { name: "Quiz Builder" })).toBeVisible();
  await page.getByLabel("Quiz title").fill(title);

  for (let idx = 0; idx < questions.length; idx++) {
    if (idx > 0) {
      await page.getByRole("button", { name: /Add Another Question/i }).click();
    }
    const q = questions[idx]!;
    await page.getByLabel("The big question").nth(idx).fill(q.text);
    for (let optIdx = 0; optIdx < 4; optIdx++) {
      await page.getByLabel(`Answer ${LETTERS[optIdx]} text`).nth(idx).fill(q.options[optIdx]!);
    }
  }

  await page.getByRole("button", { name: /Host This/i }).click();
  await page.waitForURL(/\/host\/\d{6}$/, { timeout: 15_000 });
  const match = page.url().match(/\/host\/(\d{6})$/);
  if (!match?.[1]) throw new Error(`Could not extract room code from ${page.url()}`);
  return match[1];
}

async function joinFromLanding(browser: Browser, code: string, name: string) {
  const context = await browser.newContext();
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

test.describe("Phase 8 - brownie host controls", () => {
  test("lock/unlock room, kick with confirm, pause/resume, and end game early", async ({
    page: hostPage,
    browser,
  }) => {
    test.setTimeout(90_000);

    const code = await createQuizAndHost(hostPage, "Host Controls Blast", [
      {
        text: "Which planet is the hottest?",
        options: ["Venus", "Mars", "Earth", "Neptune"],
      },
    ]);
    await expect(hostPage.getByText("Host Lobby")).toBeVisible();

    const kickme = await joinFromLanding(browser, code, "Kickme");
    const stay = await joinFromLanding(browser, code, "Stay");
    await expect(kickme.page.getByText("You're in!")).toBeVisible();
    await expect(stay.page.getByText("You're in!")).toBeVisible();

    const lobbyList = hostPage.getByRole("list", { name: "Lobby players" });
    await expect(lobbyList.getByRole("listitem")).toHaveCount(2);

    const toolbar = hostPage.getByRole("toolbar", { name: "Host controls" });
    await expect(toolbar).toBeVisible();

    // --- Lock room blocks new joins; unlock restores it ---
    await toolbar.getByRole("button", { name: "Lock Room" }).click();
    await expect(hostPage.getByText("Room Locked")).toBeVisible();
    await expect(hostPage.getByText(/Room is locked/)).toBeVisible();

    const blockedContext = await browser.newContext();
    const blockedPage = await blockedContext.newPage();
    await blockedPage.goto("/");
    await blockedPage.getByLabel("PIN digit 1").click();
    await blockedPage.keyboard.type(code, { delay: 25 });
    await expect(blockedPage.getByText(/locked tight/i)).toBeVisible({ timeout: 8000 });
    await blockedContext.close();

    await toolbar.getByRole("button", { name: "Unlock Room" }).click();
    await expect(hostPage.getByText("Room Locked")).toBeHidden();

    // --- Kick player with confirm animation; kicked player sees "You got yeeted!" ---
    await toolbar.getByRole("button", { name: "Players" }).click();
    const dialog = hostPage.getByRole("dialog", { name: "Players in room" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Kick Kickme" }).click();
    await expect(dialog.getByRole("button", { name: "Yes, kick" })).toBeVisible();
    await dialog.getByRole("button", { name: "Yes, kick" }).click();

    await expect(kickme.page.getByRole("heading", { name: "You got yeeted!" })).toBeVisible({
      timeout: 8000,
    });
    await expect(dialog.getByRole("listitem")).toHaveCount(1);
    await dialog.getByRole("button", { name: "Close players list" }).click();
    await expect(lobbyList.getByRole("listitem")).toHaveCount(1);

    // --- Start, pause/resume with overlay on both screens ---
    await hostPage.getByRole("button", { name: /Start the Chaos/i }).click({ force: true });
    await expect(
      hostPage.getByRole("heading", { name: "Which planet is the hottest?" }),
    ).toBeVisible({ timeout: 9000 });
    await expect(stay.page.getByText("Which planet is the hottest?")).toBeVisible();

    await toolbar.getByRole("button", { name: "Pause" }).click();
    await expect(hostPage.getByRole("dialog", { name: "Game paused" })).toBeVisible();
    await expect(stay.page.getByRole("dialog", { name: "Game paused" })).toBeVisible({
      timeout: 6000,
    });
    await expect(hostPage.getByRole("heading", { name: "Game paused!" })).toBeVisible();

    // Resume from the overlay button on the host screen
    await hostPage.getByRole("button", { name: "Resume Game" }).click();
    await expect(hostPage.getByRole("dialog", { name: "Game paused" })).toBeHidden();
    await expect(stay.page.getByRole("dialog", { name: "Game paused" })).toBeHidden({
      timeout: 6000,
    });

    // --- Player answers -> result; host ends game early with confirm ---
    await stay.page.getByRole("button", { name: "Triangle: Venus" }).click();
    await expect(stay.page.getByRole("heading", { name: "Nailed it!" })).toBeVisible({
      timeout: 8000,
    });
    await expect(hostPage.getByText("How the room split")).toBeVisible({ timeout: 8000 });

    await toolbar.getByRole("button", { name: "End Game" }).click();
    await expect(toolbar.getByRole("button", { name: "Yes, End" })).toBeVisible();
    await toolbar.getByRole("button", { name: "Yes, End" }).click();

    await expect(hostPage.getByText("Room Closed")).toBeVisible({ timeout: 8000 });
    await expect(hostPage.getByRole("link", { name: /Back to Crate/i })).toBeVisible();
    await expect(stay.page.getByRole("button", { name: /Back Home/i })).toBeVisible({
      timeout: 8000,
    });

    await kickme.context.close();
    await stay.context.close();
  });

  test("skip question with cancel + confirm jumps ahead to the next question", async ({
    page: hostPage,
    browser,
  }) => {
    test.setTimeout(75_000);

    const code = await createQuizAndHost(hostPage, "Skip Test Blast", [
      { text: "Skip me?", options: ["A1", "B1", "C1", "D1"] },
      { text: "Second question!", options: ["A2", "B2", "C2", "D2"] },
    ]);

    const player = await joinFromLanding(browser, code, "Skipper");
    await expect(player.page.getByText("You're in!")).toBeVisible();
    const toolbar = hostPage.getByRole("toolbar", { name: "Host controls" });

    await hostPage.getByRole("button", { name: /Start the Chaos/i }).click({ force: true });
    await expect(hostPage.getByRole("heading", { name: "Skip me?" })).toBeVisible({
      timeout: 9000,
    });

    // First open confirm and cancel
    await toolbar.getByRole("button", { name: "Skip Question" }).click();
    await expect(toolbar.getByRole("button", { name: "Yes, Skip" })).toBeVisible();
    await toolbar.getByRole("button", { name: "Cancel" }).click();
    await expect(toolbar.getByRole("button", { name: "Skip Question" })).toBeVisible();

    // Now confirm the skip
    await toolbar.getByRole("button", { name: "Skip Question" }).click();
    await toolbar.getByRole("button", { name: "Yes, Skip" }).click();

    await expect(hostPage.getByRole("heading", { name: "Second question!" })).toBeVisible({
      timeout: 10_000,
    });
    await expect(player.page.getByText("Second question!")).toBeVisible({ timeout: 10_000 });

    await player.context.close();
  });
});
