import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";

const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=";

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
  await expect(page.getByText("You're in!")).toBeVisible();
  return { context, page };
}

async function hostStartAndWaitQuestion(page: Page, questionText: string) {
  await page.getByRole("button", { name: /Start the Chaos/i }).click({ force: true });
  await expect(page.getByRole("heading", { name: questionText })).toBeVisible({ timeout: 9000 });
}

async function advanceResultToLeaderboard(hostPage: Page) {
  await expect(hostPage.getByText("How the room split")).toBeVisible({ timeout: 8000 });
  await hostPage.getByRole("button", { name: /Show Leaderboard/i }).click();
  await expect(hostPage.getByRole("heading", { name: "The standings shuffle!" })).toBeVisible({
    timeout: 8000,
  });
}

test.describe("Phase 9 - more question formats", () => {
  test("creator + host + player handle True/False, multi-select, and uploaded image questions", async ({
    page: hostPage,
    browser,
  }) => {
    test.setTimeout(140_000);

    const pngPath = path.join(os.tmpdir(), `quizblast-test-${Date.now()}.png`);
    fs.writeFileSync(pngPath, Buffer.from(TINY_PNG_BASE64, "base64"));

    try {
      await hostPage.goto("/host/new");
      await expect(hostPage.getByRole("heading", { name: "Quiz Builder" })).toBeVisible();
      await hostPage.getByLabel("Quiz title").fill("Format Frenzy");

      // ---------------- Q1: True/False ----------------
      await hostPage
        .getByRole("group", { name: "Question 1 format" })
        .getByRole("button", { name: "True / False" })
        .click();
      await hostPage.getByLabel("The big question").first().fill("Sharks existed before trees.");
      await expect(hostPage.getByLabel("Answer A text").first()).toHaveValue("True");
      await expect(hostPage.getByLabel("Answer B text").first()).toHaveValue("False");
      // Mark False (option B) as the correct answer
      await hostPage.getByRole("button", { name: "Mark answer B as correct" }).first().click();

      // ---------------- Q2: Multi-select ----------------
      await hostPage.getByRole("button", { name: /Add Another Question/i }).click();
      await hostPage
        .getByRole("group", { name: "Question 2 format" })
        .getByRole("button", { name: "Multi-select" })
        .click();
      await hostPage.getByLabel("The big question").nth(1).fill("Pick the prime numbers.");
      await hostPage.getByLabel("Answer A text").last().fill("2");
      await hostPage.getByLabel("Answer B text").last().fill("4");
      await hostPage.getByLabel("Answer C text").last().fill("7");
      await hostPage.getByLabel("Answer D text").last().fill("9");
      // A is marked correct by default; add C as a second correct answer
      await hostPage.getByRole("button", { name: "Mark answer C as correct" }).click();

      // ---------------- Q3: Image ----------------
      await hostPage.getByRole("button", { name: /Add Another Question/i }).click();
      await hostPage
        .getByRole("group", { name: "Question 3 format" })
        .getByRole("button", { name: "Image", exact: true })
        .click();
      await hostPage.getByLabel("The big question").nth(2).fill("Which shape is shown?");
      await hostPage.getByLabel("Answer A text").last().fill("Circle");
      await hostPage.getByLabel("Answer B text").last().fill("Square");
      await hostPage.getByLabel("Answer C text").last().fill("Triangle");
      await hostPage.getByLabel("Answer D text").last().fill("Star");

      await hostPage.getByLabel("Upload question image").setInputFiles(pngPath);
      await expect(hostPage.getByAltText("Question preview").first()).toBeVisible({
        timeout: 10_000,
      });
      const uploadedSrc = await hostPage
        .getByAltText("Question preview")
        .first()
        .getAttribute("src");
      expect(uploadedSrc).toContain("/uploads/");

      // Launch room
      await hostPage.getByRole("button", { name: /Host This/i }).click();
      await hostPage.waitForURL(/\/host\/\d{6}$/, { timeout: 15_000 });
      const code = hostPage.url().match(/\/host\/(\d{6})$/)?.[1];
      if (!code) throw new Error("Could not extract room code");
      await expect(hostPage.getByText("Host Lobby")).toBeVisible();

      const player = await joinFromLanding(browser, code, "FormatFan");
      await expect(
        hostPage.getByRole("list", { name: "Lobby players" }).getByRole("listitem"),
      ).toHaveCount(1);

      // Start into Q1 (True/False)
      await hostStartAndWaitQuestion(hostPage, "Sharks existed before trees.");
      await expect(player.page.getByText("Sharks existed before trees.")).toBeVisible();
      await expect(player.page.getByRole("button", { name: "Triangle: True" })).toBeVisible();
      await expect(player.page.getByRole("button", { name: "Diamond: False" })).toBeVisible();

      // Answer False (correct) -> result -> leaderboard -> next question
      await player.page.getByRole("button", { name: "Diamond: False" }).click();
      await expect(player.page.getByRole("heading", { name: "Nailed it!" })).toBeVisible({
        timeout: 8000,
      });
      await advanceResultToLeaderboard(hostPage);
      await hostPage.getByRole("button", { name: /Next Question/i }).click();

      // ---------------- Q2: Multi-select ----------------
      await expect(hostPage.getByRole("heading", { name: "Pick the prime numbers." })).toBeVisible({
        timeout: 9000,
      });
      await expect(player.page.getByText("Pick the prime numbers.")).toBeVisible();
      await expect(player.page.getByRole("button", { name: "Lock It In" })).toBeDisabled();

      await player.page.getByRole("button", { name: "Triangle: 2" }).click();
      await player.page.getByRole("button", { name: "Circle: 7" }).click();
      await expect(player.page.getByRole("button", { name: "Lock It In" })).toBeEnabled();
      await player.page.getByRole("button", { name: "Lock It In" }).click();

      await expect(player.page.getByRole("heading", { name: "Nailed it!" })).toBeVisible({
        timeout: 8000,
      });
      await expect(player.page.getByText("Streak ×2")).toBeVisible();
      await advanceResultToLeaderboard(hostPage);
      await hostPage.getByRole("button", { name: /Next Question/i }).click();

      // ---------------- Q3: Image ----------------
      await expect(hostPage.getByRole("heading", { name: "Which shape is shown?" })).toBeVisible({
        timeout: 9000,
      });
      await expect(player.page.getByText("Which shape is shown?")).toBeVisible();

      const hostImg = hostPage.getByAltText("Question visual");
      const playerImg = player.page.getByAltText("Question visual");
      await expect(hostImg).toBeVisible({ timeout: 8000 });
      await expect(playerImg).toBeVisible({ timeout: 8000 });
      await expect
        .poll(async () => playerImg.evaluate((el) => (el as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
      await expect
        .poll(async () => hostImg.evaluate((el) => (el as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);

      await player.page.getByRole("button", { name: "Triangle: Circle" }).click();
      await expect(player.page.getByRole("heading", { name: "Nailed it!" })).toBeVisible({
        timeout: 8000,
      });
      await advanceResultToLeaderboard(hostPage);
      await hostPage.getByRole("button", { name: /To the Podium/i }).click();
      await expect(hostPage.getByText(/takes the crown!/)).toBeVisible({ timeout: 8000 });
      await hostPage.getByRole("button", { name: /Wrap It Up/i }).click();
      await expect(hostPage.getByText("Room Closed")).toBeVisible({ timeout: 8000 });

      await player.context.close();
    } finally {
      fs.rmSync(pngPath, { force: true });
    }
  });
});
