/**
 * Focused UI retest after #9/#10/#11 fixes: quickmatch must start, bots show
 * Bot badge, fortify copy clean, spectator not "You".
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = "/opt/cursor/artifacts/ui-test";
fs.mkdirSync(OUT, { recursive: true });

const findings = [];
function find(id, severity, title, details = {}) {
  findings.push({ id, severity, title, details, at: new Date().toISOString() });
  console.log(`[${severity}] ${id}: ${title}`);
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
}

async function dismissTutorial(page) {
  for (let i = 0; i < 10; i++) {
    const skip = page.getByRole("button", { name: /^skip$/i });
    const next = page.getByRole("button", { name: /^next$/i });
    const close = page.locator('[aria-label*="close" i], button').filter({ hasText: /^×$|^x$/i });
    const xBtn = page.locator('button').filter({ has: page.locator("svg") });
    if (await page.getByText(/Plant your flag|Field manual|Setup · Claim/i).first().isVisible().catch(() => false)) {
      if (await skip.isVisible().catch(() => false)) {
        await skip.click();
        await page.waitForTimeout(300);
        continue;
      }
      // click X in tutorial
      const dialog = page.locator('[role="dialog"]').filter({ hasText: /Plant your flag|Setup/i });
      const xb = dialog.locator("button").first();
      if (await xb.isVisible().catch(() => false)) {
        await xb.click().catch(() => {});
      }
      await page.waitForTimeout(300);
    } else break;
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    permissions: ["clipboard-read", "clipboard-write"],
  });

  // --- Quickmatch must auto-start with 4 seats ---
  const page = await context.newPage();
  await page.goto(BASE);
  await page.getByRole("button", { name: /Quickmatch vs 3 bots/i }).click();
  await page.waitForURL(/quickmatch=bots/);

  let started = false;
  for (let i = 0; i < 50; i++) {
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => ({
      body: document.body.innerText.slice(0, 2500),
      territories: document.querySelectorAll("[data-territory-id]").length,
      botBadges: [...document.querySelectorAll("body *")]
        .filter((el) => el.childElementCount === 0 && /^bot$/i.test(el.textContent?.trim() || ""))
        .length,
    }));
    if (info.territories > 0) {
      started = true;
      console.log("Quickmatch started at tick", i, "territories", info.territories);
      // Count BOT labels in roster before match if still lobby — after start check in-game
      break;
    }
    // If still lobby, check bot count in text
    const botMentions = (info.body.match(/Bot ·|CPU Alpha|CPU Bravo|Iron Vasquez|Cmdr/gi) || []).length;
    if (i === 15) {
      console.log("mid-wait lobby snippet:", info.body.slice(0, 600));
      console.log("botMentions", botMentions);
      await shot(page, "retest-quickmatch-mid");
    }
  }

  if (!started) {
    find("QM-01", "critical", "Quickmatch still did not start after isBot fix");
    await shot(page, "retest-quickmatch-fail");
  } else {
    await dismissTutorial(page);
    await shot(page, "retest-quickmatch-started");

    // Play a few claim clicks
    const ids = await page.evaluate(() =>
      [...document.querySelectorAll("[data-territory-id]")].slice(0, 8).map((e) => e.getAttribute("data-territory-id"))
    );
    for (const id of ids) {
      await page.locator(`[data-territory-id="${id}"]`).first().click({ force: true }).catch(() => {});
      await page.waitForTimeout(250);
      await dismissTutorial(page);
    }
    await shot(page, "retest-after-claims");

    // Advance through more turns waiting for bots + human actions
    for (let t = 0; t < 60; t++) {
      await dismissTutorial(page);
      const text = await page.evaluate(() => document.body.innerText);
      if (/confirm in map \(coming\)/i.test(text)) {
        find("G-HUD-FORTIFY", "medium", "Stale fortify copy still present");
      }
      if (/Game over|Mission complete/i.test(text)) {
        await shot(page, "retest-game-over");
        break;
      }
      const ids2 = await page.evaluate(() =>
        [...document.querySelectorAll("[data-territory-id]")].slice(0, 5).map((e) => e.getAttribute("data-territory-id"))
      );
      for (const id of ids2) {
        await page.locator(`[data-territory-id="${id}"]`).first().click({ force: true }).catch(() => {});
        await page.waitForTimeout(120);
      }
      for (const name of ["End attacks", "End turn", "Execute fortify", "Commit", "Confirm", "All", "Half"]) {
        const btn = page.getByRole("button", { name: new RegExp(`^${name}$`, "i") });
        if (await btn.isVisible().catch(() => false)) {
          if (name === "End attacks" && t % 6 !== 0) continue;
          if (name === "End turn" && t % 7 !== 0) continue;
          await btn.click().catch(() => {});
          await page.waitForTimeout(300);
        }
      }
      await page.waitForTimeout(500);
      if (t === 20) await shot(page, "retest-mid-game");
      if (t === 40) await shot(page, "retest-later-game");
    }
    await shot(page, "retest-sample-end");
  }

  // --- Lobby bot badge check (manual add) ---
  const lobby = await context.newPage();
  await lobby.goto(BASE);
  await lobby.getByRole("button", { name: "Start a game" }).click();
  await lobby.waitForURL(/\/game\//);
  await lobby.waitForTimeout(1500);
  if (await lobby.getByText("Set up your seat").isVisible().catch(() => false)) {
    await lobby.fill("#lobby-setup-callsign", "BadgeCheck");
    await lobby.getByRole("button", { name: "Ready Up" }).click();
    await lobby.waitForTimeout(600);
  }
  await lobby.getByRole("button", { name: /Add recruit bot/i }).click();
  await lobby.waitForTimeout(800);
  await shot(lobby, "retest-bot-badge");
  const lobbyText = await lobby.evaluate(() => document.body.innerText);
  if (!/Bot · recruit/i.test(lobbyText) && !/\bBot\b/.test(lobbyText)) {
    find("L-BOT-BADGE", "high", "Bot badge/difficulty still missing in lobby roster");
  } else {
    console.log("Bot badge OK");
  }

  // --- Spectator should not show You on a seat ---
  const roomUrl = lobby.url();
  // Start a 2p with bot so we can spectate in-match
  await lobby.getByRole("button", { name: /Begin operation/i }).click();
  await lobby.waitForTimeout(2000);
  await dismissTutorial(lobby);

  const spec = await context.newPage();
  const u = new URL(roomUrl);
  u.searchParams.set("spectator", "1");
  await spec.goto(u.toString());
  await spec.waitForTimeout(2000);
  await shot(spec, "retest-spectator");
  const specText = await spec.evaluate(() => document.body.innerText);
  if (!/Spectator mode/i.test(specText)) {
    find("L-30", "medium", "Spectator banner missing");
  }
  // Should not claim You on BadgeCheck if we're pure spectator — allow if no You at all
  const youOnSeat = /You · this browser/i.test(specText);
  const tutorialOpen = /Plant your flag/i.test(specText);
  if (youOnSeat) find("SPEC-YOU", "medium", "Spectator still shows You · this browser on a seat");
  if (tutorialOpen) find("SPEC-TUT", "medium", "Spectator still auto-opened first-run tutorial");
  if (!youOnSeat && !tutorialOpen) console.log("Spectator identity OK");

  fs.writeFileSync(path.join(OUT, "retest-findings.json"), JSON.stringify({ findings }, null, 2));
  console.log("\n=== RETEST SUMMARY ===");
  console.log("Findings:", findings.length);
  for (const f of findings) console.log(` - [${f.severity}] ${f.id}: ${f.title}`);

  await browser.close();
  process.exit(findings.some((f) => f.severity === "critical" || f.severity === "high") ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
