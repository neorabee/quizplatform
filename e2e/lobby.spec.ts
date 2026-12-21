import { expect, test, type Browser, type Page } from "@playwright/test";

async function createAndHostQuiz(page: Page): Promise<string> {
  await page.goto("/host/new");
  await expect(page.getByRole("heading", { name: "Quiz Builder" })).toBeVisible();

  await page.getByLabel("Quiz title").fill("Playwright Party Blast");

  // Question 1 (Option A is marked correct by default)
  await page.getByLabel("The big question").first().fill("Which planet is the hottest?");
  await page.getByLabel("Answer A text").first().fill("Venus");
  await page.getByLabel("Answer B text").first().fill("Mars");
  await page.getByLabel("Answer C text").first().fill("Earth");
  await page.getByLabel("Answer D text").first().fill("Neptune");

  // Add Question 2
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

async function joinAsPlayer(browser: Browser, code: string, name: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/");

  const pinInputs = page.getByLabel("PIN digit 1");
  await expect(pinInputs).toBeVisible();
  await pinInputs.click();
  await page.keyboard.type(code, { delay: 30 });

  await page.waitForURL(new RegExp(`/join/${code}$`), { timeout: 15_000 });
  await page.getByLabel("Your nickname").fill(name);
  await page.getByRole("button", { name: /Lock Me In/i }).click();
  await page.waitForURL(new RegExp(`/play/${code}$`), { timeout: 15_000 });
  await expect(page.getByText("You're in!")).toBeVisible();
  return { context, page };
}

test.describe("Phase 5 - join flow and live lobby", () => {
  test("host creates a quiz, players join live, duplicates rename, and refreshing rejoins seamlessly", async ({
    page: hostPage,
    browser,
  }) => {
    const code = await createAndHostQuiz(hostPage);

    await expect(hostPage.getByText("Host Lobby")).toBeVisible();
    await expect(hostPage.getByText("Waiting for the first victim…")).toBeVisible();

    // Player 1 joins via landing PIN -> join form -> play lobby
    const p1 = await joinAsPlayer(browser, code, "Sam");
    await expect(hostPage.getByRole("list", { name: "Lobby players" })).toBeVisible();
    await expect(hostPage.getByText("Sam", { exact: true })).toBeVisible();

    // Player 2 joins with duplicate name -> server renames to "Sam 2"
    const p2 = await joinAsPlayer(browser, code, "Sam");
    await expect(hostPage.getByText("Sam 2", { exact: true })).toBeVisible();
    const hostLobbyList = hostPage.getByRole("list", { name: "Lobby players" });
    await expect(hostLobbyList.getByRole("listitem")).toHaveCount(2);
    await expect(hostPage.getByRole("button", { name: /Start the Chaos/i })).toBeEnabled();

    // Refreshing player 1 rejoins seamlessly with stored tokens (no join form)
    await p1.page.reload();
    await expect(p1.page.getByText("You're in!")).toBeVisible();
    await expect(p1.page.getByText("Sam", { exact: true }).first()).toBeVisible();
    await expect(p1.page).toHaveURL(new RegExp(`/play/${code}$`));
    // Still exactly two players (rejoin swapped socket, didn't duplicate)
    await expect(hostLobbyList.getByRole("listitem")).toHaveCount(2);

    // Host settings toggle persists via server lobby:update
    const autoAdvance = hostPage.getByRole("switch", { name: "Auto-advance" });
    await expect(autoAdvance).toHaveAttribute("aria-checked", "false");
    await autoAdvance.click();
    await expect(autoAdvance).toHaveAttribute("aria-checked", "true");

    await p1.context.close();
    await p2.context.close();
  });

  test("landing rejects a dead room code with friendly shake error", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("PIN digit 1").click();
    await page.keyboard.type("000000", { delay: 25 });
    await expect(page.getByText("That code's not live")).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });
});
