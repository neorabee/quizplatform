import { expect, test, type Browser, type Page } from "@playwright/test";

async function createQuizAndHost(page: Page): Promise<string> {
  await page.goto("/host/new");
  await expect(page.getByRole("heading", { name: "Quiz Builder" })).toBeVisible();
  await page.getByLabel("Quiz title").fill("History Heroes");

  await page.getByLabel("The big question").first().fill("Which planet is the hottest?");
  await page.getByLabel("Answer A text").first().fill("Venus");
  await page.getByLabel("Answer B text").first().fill("Mars");
  await page.getByLabel("Answer C text").first().fill("Earth");
  await page.getByLabel("Answer D text").first().fill("Neptune");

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
  if (!match?.[1]) throw new Error("Could not extract room code");
  await expect(page.getByText("Host Lobby")).toBeVisible();
  return match[1];
}

async function joinPlayer(browser: Browser, code: string, name: string) {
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

test.describe("Phase 11 - history & analytics", () => {
  test("persists finished game stats for host analytics and player history with Recharts", async ({
    page: hostPage,
    browser,
  }) => {
    test.setTimeout(140_000);

    const code = await createQuizAndHost(hostPage);
    const player = await joinPlayer(browser, code, "Sam");
    await expect(
      hostPage.getByRole("list", { name: "Lobby players" }).getByRole("listitem"),
    ).toHaveCount(1);

    await hostPage.getByRole("button", { name: /Start the Chaos/i }).click({ force: true });

    // Q1: Sam answers correctly
    await expect(
      hostPage.getByRole("heading", { name: "Which planet is the hottest?" }),
    ).toBeVisible({ timeout: 9000 });
    const q1Answer = player.page.getByRole("button", { name: "Triangle: Venus" });
    await expect(q1Answer).toBeVisible({ timeout: 8000 });
    await q1Answer.click();
    await expect(player.page.getByRole("heading", { name: "Nailed it!" })).toBeVisible({
      timeout: 8000,
    });

    await hostPage.getByRole("button", { name: /Show Leaderboard/i }).click();
    await expect(hostPage.getByRole("heading", { name: "The standings shuffle!" })).toBeVisible();
    await hostPage.getByRole("button", { name: /Next Question/i }).click();

    // Q2: Sam answers wrong
    await expect(hostPage.getByRole("heading", { name: "What is 2 + 2?" })).toBeVisible({
      timeout: 9000,
    });
    const q2Answer = player.page.getByRole("button", { name: "Triangle: 3" });
    await expect(q2Answer).toBeVisible({ timeout: 8000 });
    await q2Answer.click();
    await expect(player.page.getByRole("heading", { name: "Ouch. Next one." })).toBeVisible({
      timeout: 8000,
    });

    await hostPage.getByRole("button", { name: /Show Leaderboard/i }).click();
    await expect(hostPage.getByRole("heading", { name: "The standings shuffle!" })).toBeVisible();
    await hostPage.getByRole("button", { name: /To the Podium/i }).click();
    await expect(hostPage.getByText(/takes the crown!/)).toBeVisible({ timeout: 8000 });
    await hostPage.getByRole("button", { name: /Wrap It Up/i }).click();
    await expect(hostPage.getByText("Room Closed")).toBeVisible({ timeout: 8000 });

    // --- Player finishes: View History records local played game and shows stats ---
    await expect(player.page.getByRole("link", { name: /View History/i })).toBeVisible({
      timeout: 8000,
    });
    await player.page.getByRole("link", { name: /View History/i }).click();
    await player.page.waitForURL(/\/history$/, { timeout: 10_000 });
    await expect(player.page.getByRole("heading", { name: "Game History" })).toBeVisible();

    const playedTab = player.page.getByRole("tab", { name: /Games You Played/i });
    if ((await playedTab.getAttribute("aria-selected")) !== "true") {
      await playedTab.click();
    }
    await expect(player.page.getByText("History Heroes")).toBeVisible({ timeout: 10_000 });
    await expect(player.page.getByText("Your placement")).toBeVisible();
    await expect(player.page.getByText("#1").first()).toBeVisible();
    await expect(player.page.getByText("Accuracy")).toBeVisible();
    await expect(player.page.getByText("50%").first()).toBeVisible({ timeout: 10_000 });
    await expect(player.page.getByText("Correct")).toBeVisible();
    await expect(player.page.getByText("1/2").first()).toBeVisible();
    await expect(player.page.getByText(/Hardest question:/)).toBeVisible();
    await expect(player.page.getByText("What is 2 + 2?").first()).toBeVisible();

    // --- Host opens analytics from the podium screen ---
    await hostPage.getByRole("link", { name: /View History/i }).click();
    await hostPage.waitForURL(/\/history$/, { timeout: 10_000 });
    await expect(hostPage.getByRole("heading", { name: "Game History" })).toBeVisible();

    await expect(hostPage.getByText("History Heroes").first()).toBeVisible({ timeout: 10_000 });
    await expect(hostPage.getByText("Game Report")).toBeVisible({ timeout: 10_000 });
    await expect(hostPage.getByText("Final Scores")).toBeVisible();
    await expect(hostPage.getByText("Hardest Questions - Accuracy")).toBeVisible();
    await expect(hostPage.getByText("Per-Player Stats")).toBeVisible();

    // Recharts SVGs rendered for both charts
    await expect
      .poll(async () => hostPage.locator(".recharts-surface").count(), { timeout: 8000 })
      .toBeGreaterThanOrEqual(2);

    // Hardest questions ordered: Q2 (0%) first, Q1 (100%) second with prompts
    const hardestItems = hostPage.locator("ol li");
    await expect(hardestItems.first()).toContainText("What is 2 + 2?");
    await expect(hardestItems.first()).toContainText("0%");
    await expect(hardestItems.nth(1)).toContainText("Which planet is the hottest?");
    await expect(hardestItems.nth(1)).toContainText("100%");

    // Per-player stats row
    const samRow = hostPage.locator("tbody tr").filter({ hasText: "Sam" });
    await expect(samRow).toBeVisible();
    await expect(samRow).toContainText("#1");
    await expect(samRow).toContainText("50%");
    await expect(samRow).toContainText("1/2");

    // Summary stat cards
    await expect(hostPage.getByText("Avg accuracy", { exact: true })).toBeVisible();
    await expect(hostPage.getByText("Avg response", { exact: true })).toBeVisible();

    await player.context.close();
  });
});
