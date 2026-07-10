/**
 * Fast sample game: lobby with 1 starting army + 3 bots → play through to ended.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = "/opt/cursor/artifacts/ui-test";
fs.mkdirSync(OUT, { recursive: true });

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
}

async function dismissTutorial(page) {
  for (let i = 0; i < 8; i++) {
    const skip = page.getByRole("button", { name: /^skip$/i });
    if (await skip.isVisible().catch(() => false)) {
      await skip.click();
      await page.waitForTimeout(250);
      continue;
    }
    break;
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newContext({ viewport: { width: 1400, height: 900 } }).then((c) => c.newPage());

  await page.goto(BASE);
  await page.getByRole("button", { name: "Start a game" }).click();
  await page.waitForURL(/\/game\//);
  await page.waitForTimeout(1500);

  if (await page.getByText("Set up your seat").isVisible().catch(() => false)) {
    await page.fill("#lobby-setup-callsign", "FastQA");
    await page.getByRole("button", { name: "Ready Up" }).click();
    await page.waitForTimeout(600);
  }

  // Lower starting armies for a short match
  const armies = page.getByLabel(/Starting armies/i).or(page.locator('input[type="number"]').first());
  // Find the starting armies input by nearby text
  const armyInput = page.locator("label", { hasText: /Starting armies/i }).locator("..").locator("input").first();
  if (await armyInput.isVisible().catch(() => false)) {
    await armyInput.fill("3");
    await page.waitForTimeout(500);
  } else {
    // fallback: all number inputs — first is captures, second is starting armies typically
    const nums = page.locator('input[type="number"]');
    const n = await nums.count();
    console.log("number inputs", n);
    if (n >= 2) {
      await nums.nth(1).fill("3");
      await page.waitForTimeout(500);
    }
  }

  // Enable threat indicators + missions for coverage
  const threat = page.getByRole("switch", { name: /threat/i }).or(page.getByText(/Show threat indicators/i));
  // click toggle near threat text
  const threatToggle = page.locator("button, [role='switch']").filter({ hasText: /Off|On/ }).nth(2);
  // Add 3 veteran bots
  await page.getByRole("radio", { name: /Veteran/i }).click();
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: /Add veteran bot/i }).click();
    await page.waitForTimeout(400);
  }
  await shot(page, "fast-lobby");

  await page.getByRole("button", { name: /Begin operation|Start game/i }).click();
  await page.waitForTimeout(1500);
  await dismissTutorial(page);
  await shot(page, "fast-started");

  const log = [];
  for (let t = 0; t < 120; t++) {
    await dismissTutorial(page);
    const info = await page.evaluate(() => {
      const body = document.body.innerText;
      return {
        phase: /SETUP: PLACE ARMIES/i.test(body)
          ? "setup"
          : /Reinforce|Attack|Fortify|spin/i.test(body)
            ? "playing"
            : /Game over|Mission complete/i.test(body)
              ? "ended"
              : "other",
        hasEndAttacks: /End attacks/i.test(body),
        hasEndTurn: /End turn/i.test(body),
        hasExecuteFortify: /Execute fortify/i.test(body),
        hasComing: /confirm in map \(coming\)/i.test(body),
        hasGameOver: /Game over|Mission complete/i.test(body),
        snippet: body.slice(0, 400),
      };
    });
    log.push({ t, ...info, snippet: undefined });

    if (info.hasComing) console.log("STALE COPY at", t);
    if (info.hasGameOver) {
      console.log("GAME OVER at tick", t);
      await shot(page, "fast-game-over");
      break;
    }

    const ids = await page.evaluate(() =>
      [...document.querySelectorAll("[data-territory-id]")].map((e) => e.getAttribute("data-territory-id"))
    );
    // click more aggressively
    for (const id of ids.slice(0, 12)) {
      await page.locator(`[data-territory-id="${id}"]`).first().click({ force: true }).catch(() => {});
    }
    await page.waitForTimeout(80);

    for (const name of ["Execute fortify", "End attacks", "End turn", "All", "Half", "Commit", "Confirm", "Spin", "Resolve"]) {
      const btn = page.getByRole("button", { name: new RegExp(name, "i") }).first();
      if (await btn.isVisible().catch(() => false)) {
        await btn.click().catch(() => {});
        await page.waitForTimeout(200);
      }
    }

    // turbo checkbox
    const turbo = page.getByLabel(/turbo/i);
    if (await turbo.isVisible().catch(() => false) && t === 5) await turbo.check().catch(() => {});

    if (t === 30) await shot(page, "fast-mid");
    if (t === 60) await shot(page, "fast-later");
    if (t === 90) await shot(page, "fast-late");
    await page.waitForTimeout(350);
  }

  await shot(page, "fast-end");
  fs.writeFileSync(path.join(OUT, "fast-log.json"), JSON.stringify(log, null, 2));
  const phases = [...new Set(log.map((l) => l.phase))];
  console.log("Phases seen:", phases);
  console.log("Had fortify UI:", log.some((l) => l.hasExecuteFortify || l.hasEndTurn));
  console.log("Had attack end:", log.some((l) => l.hasEndAttacks));
  console.log("Game over:", log.some((l) => l.hasGameOver));
  console.log("Stale fortify copy:", log.some((l) => l.hasComing));

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
