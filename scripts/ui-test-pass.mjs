/**
 * Conqr UI exploratory test pass — Path A (quickmatch) + Path B spot checks.
 * Writes findings JSON + screenshots under /opt/cursor/artifacts/ui-test/
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = "/opt/cursor/artifacts/ui-test";
fs.mkdirSync(OUT, { recursive: true });

const findings = [];
const consoleErrors = [];
const pageErrors = [];

function find(id, severity, title, details, evidence = {}) {
  findings.push({ id, severity, title, details, evidence, at: new Date().toISOString() });
  console.log(`[${severity}] ${id}: ${title}`);
}

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}

async function waitForText(page, text, timeout = 15000) {
  await page.getByText(text, { exact: false }).first().waitFor({ timeout });
}

async function dismissTutorialIfOpen(page) {
  for (let i = 0; i < 6; i++) {
    const close = page.getByRole("button", { name: /close tutorial/i });
    if (await close.isVisible().catch(() => false)) {
      await close.click();
      await page.waitForTimeout(300);
      return;
    }
    const skip = page.getByRole("button", { name: /^skip$/i });
    if (await skip.isVisible().catch(() => false)) {
      await skip.click();
      await page.waitForTimeout(300);
      return;
    }
    const take = page.getByRole("button", { name: /take the field|got it|done|finish/i });
    if (await take.isVisible().catch(() => false)) {
      await take.click();
      await page.waitForTimeout(300);
      return;
    }
    break;
  }
}

async function clickTerritory(page, territoryId) {
  const el = page.locator(`[data-territory-id="${territoryId}"]`).first();
  await el.waitFor({ state: "visible", timeout: 10000 });
  await el.click({ force: true });
}

async function getPhaseInfo(page) {
  return page.evaluate(() => {
    const body = document.body.innerText;
    return {
      url: location.href,
      bodySnippet: body.slice(0, 2000),
      hasReadyUp: /Ready Up/i.test(body),
      hasBegin: /Begin operation|Start game/i.test(body),
      hasEndAttacks: /End attacks/i.test(body),
      hasEndTurn: /End turn/i.test(body),
      hasExecuteFortify: /Execute fortify/i.test(body),
      hasGameOver: /Game over|Mission complete/i.test(body),
      hasComing: /confirm in map \(coming\)/i.test(body),
      hasSpectator: /Spectator mode/i.test(body),
      hasClaim: /claim|Claim|setup/i.test(body),
      hasReinforce: /Reinforce|reinforcement/i.test(body),
      hasAttack: /Attack|attacker/i.test(body),
      hasFortify: /Fortify|fortify/i.test(body),
      hasSpin: /spin|Spin/i.test(body),
      territoryCount: document.querySelectorAll("[data-territory-id]").length,
    };
  });
}

async function attachLogging(page, label) {
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push({ label, text: msg.text(), loc: msg.location() });
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push({ label, message: err.message, stack: err.stack });
  });
}

async function runHomeChecks(page) {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await shot(page, "01-home");
  const title = await page.locator("h1").first().innerText();
  if (title !== "Conqr.net") find("H-01", "high", "Home brand title missing/wrong", `Got: ${title}`);
  const start = page.getByRole("button", { name: "Start a game" });
  const qm = page.getByRole("button", { name: /Quickmatch vs 3 bots/i });
  if (!(await start.isVisible())) find("H-02", "high", "Start a game CTA missing", "");
  if (!(await qm.isVisible())) find("H-03", "high", "Quickmatch CTA missing", "");
  // Brand test: brand should be hero-level
  const brandSize = await page.locator("h1").first().evaluate((el) => getComputedStyle(el).fontSize);
  console.log("Home brand font-size:", brandSize);

  // Field Ops: no feature pill clutter on home
  const fairRolls = await page.getByText("Fair rolls").isVisible().catch(() => false);
  if (fairRolls) find("H-04", "medium", "Home still shows feature pill clutter", "Fair rolls chip visible");

  // Theme toggle present
  const themeBtn = page.getByRole("button", { name: /Switch to dark mode|Switch to light mode|Dark|Light/i });
  if (!(await themeBtn.first().isVisible().catch(() => false))) {
    find("H-05", "high", "Light/dark theme toggle missing on home", "");
  } else {
    const before = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    await themeBtn.first().click();
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    await shot(page, "01b-home-dark");
    if (before === after) find("H-06", "high", "Theme toggle did not change data-theme", { before, after });
    // restore light for rest of run
    if (after === "dark") await themeBtn.first().click();
  }

  return { start, qm };
}

async function runLobbyManual(page) {
  await page.goto(BASE);
  await page.getByRole("button", { name: "Start a game" }).click();
  await page.waitForURL(/\/game\//, { timeout: 15000 });
  await page.waitForTimeout(2000);
  await shot(page, "02-lobby-setup-modal");

  // Setup modal
  const setupTitle = page.getByText("Set up your seat");
  if (!(await setupTitle.isVisible({ timeout: 10000 }).catch(() => false))) {
    find("L-01", "high", "Lobby setup modal did not appear", await page.content().then((c) => c.slice(0, 500)));
  } else {
    await page.fill("#lobby-setup-callsign", "TesterA");
    await page.getByRole("button", { name: "Ready Up" }).click();
    await page.waitForTimeout(1000);
  }
  await shot(page, "03-lobby-ready");

  // Copy invite
  const copyInvite = page.getByRole("button", { name: /Copy invite link/i });
  if (await copyInvite.isVisible()) {
    await copyInvite.click();
    await page.waitForTimeout(500);
    const copied = await page.getByText(/Copied( to clipboard)?/i).isVisible().catch(() => false);
    if (!copied) find("H-09", "medium", "Copy invite did not show confirmation", "");
  } else {
    find("H-09", "high", "Copy invite link button missing", "");
  }

  // Spectator link
  const copySpec = page.getByRole("button", { name: /Copy spectator link/i });
  if (!(await copySpec.isVisible())) {
    find("L-29", "medium", "Copy spectator link missing in lobby", "");
  }

  // Host settings panel
  const settings = page.getByText(/Match settings|Game settings|Bonus|Cards|Missions|Rules|House rules/i).first();
  if (!(await settings.isVisible({ timeout: 3000 }).catch(() => false))) {
    find("L-11", "medium", "Host settings panel not visible", "");
  }

  // Launch panel should be blocked with 1 player
  const begin = page.getByRole("button", { name: /Begin operation|Start game/i });
  if (await begin.isVisible({ timeout: 2000 }).catch(() => false)) {
    const disabled = await begin.isDisabled();
    if (!disabled) find("L-10", "high", "Start game enabled with single player", "");
  }

  // Bot panel
  const addBot = page.getByRole("button", { name: /Recruit|Veteran|General|Add bot|bot/i }).first();
  if (await addBot.isVisible({ timeout: 3000 }).catch(() => false)) {
    await addBot.click();
    await page.waitForTimeout(800);
    await shot(page, "04-lobby-with-bot");
  } else {
    find("L-22", "medium", "Could not find add-bot control", "");
  }

  return page.url();
}

async function runQuickmatchSample(page) {
  await page.goto(BASE);
  await page.getByRole("button", { name: /Quickmatch vs 3 bots/i }).click();
  await page.waitForURL(/quickmatch=bots/, { timeout: 15000 });
  await shot(page, "05-quickmatch-loading");

  // Wait for game to leave lobby
  let leftLobby = false;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(500);
    const info = await getPhaseInfo(page);
    if (info.territoryCount > 0 && !info.hasBegin) {
      leftLobby = true;
      break;
    }
    // Dismiss setup if stuck
    if (info.hasReadyUp) {
      const ready = page.getByRole("button", { name: "Ready Up" });
      if (await ready.isVisible().catch(() => false)) await ready.click();
    }
  }
  if (!leftLobby) {
    find("QM-01", "critical", "Quickmatch did not start match", await getPhaseInfo(page));
    await shot(page, "05-quickmatch-stuck");
    return;
  }
  await shot(page, "06-match-started");
  await dismissTutorialIfOpen(page);
  await shot(page, "07-after-tutorial");

  // Play through setup claim / deploy by clicking territories
  const playLog = [];
  for (let turn = 0; turn < 80; turn++) {
    await dismissTutorialIfOpen(page);
    const info = await getPhaseInfo(page);
    playLog.push({ turn, ...info, bodySnippet: undefined });

    if (info.hasGameOver) {
      await shot(page, "20-game-over");
      break;
    }

    // Check stale fortify copy
    if (info.hasComing) {
      find(
        "G-HUD-FORTIFY",
        "medium",
        "Stale fortify help copy says confirm in map (coming)",
        "GameHUD fortify hint still references unimplemented map confirm while Execute fortify exists"
      );
    }

    // Prefer phase action buttons when available
    const endAttacks = page.getByRole("button", { name: /^End attacks$/i });
    const endTurn = page.getByRole("button", { name: /^End turn$/i });
    const executeFortify = page.getByRole("button", { name: /Execute fortify/i });
    const resolveSpin = page.getByRole("button", { name: /spin|resolve|tap to spin|Spin/i });

    if (await resolveSpin.isVisible().catch(() => false)) {
      await resolveSpin.first().click().catch(() => {});
      await page.waitForTimeout(1200);
      continue;
    }

    // Click a few territories each iteration to progress claim/deploy/reinforce/attack
    const ids = await page.evaluate(() =>
      [...document.querySelectorAll("[data-territory-id]")].map((el) => el.getAttribute("data-territory-id"))
    );
    if (ids.length === 0) {
      find("MAP-01", "critical", "No territories rendered on map", info);
      break;
    }

    // Prefer highlighted / acceptable territories if marked
    const preferred = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll("[data-territory-id]")];
      return nodes
        .filter((n) => {
          const cls = n.getAttribute("class") || "";
          const opacity = getComputedStyle(n).opacity;
          const cursor = getComputedStyle(n).cursor;
          return cursor === "pointer" || /acceptable|highlight|ring|pulse/i.test(cls);
        })
        .map((n) => n.getAttribute("data-territory-id"));
    });

    const targets = (preferred.length ? preferred : ids).slice(0, 6);
    for (const id of targets) {
      await clickTerritory(page, id).catch(() => {});
      await page.waitForTimeout(180);
    }

    // Capture / troop dialogs
    const commit = page.getByRole("button", { name: /Commit|Confirm|Move|Send|Place|Deploy|All|Half/i });
    if (await commit.first().isVisible().catch(() => false)) {
      await commit.first().click().catch(() => {});
      await page.waitForTimeout(400);
    }

    if (await executeFortify.isVisible().catch(() => false)) {
      await executeFortify.click().catch(() => {});
      await page.waitForTimeout(400);
    } else if (await endAttacks.isVisible().catch(() => false) && turn > 5 && turn % 4 === 0) {
      // Occasionally end attacks to exercise fortify
      await endAttacks.click().catch(() => {});
      await page.waitForTimeout(400);
    } else if (await endTurn.isVisible().catch(() => false) && turn % 5 === 0) {
      await endTurn.click().catch(() => {});
      await page.waitForTimeout(600);
    }

    if (turn === 10) await shot(page, "08-mid-setup-or-play");
    if (turn === 30) await shot(page, "09-mid-game");
    if (turn === 50) await shot(page, "10-later-game");

    // If waiting for bots, just wait
    if (/waiting|bot|their turn|not your turn/i.test(info.bodySnippet || "")) {
      await page.waitForTimeout(900);
    }
  }

  fs.writeFileSync(path.join(OUT, "play-log.json"), JSON.stringify(playLog, null, 2));
  await shot(page, "11-sample-end-state");

  // Emote button
  const emote = page.getByRole("button", { name: /emote|react|taunt/i }).or(page.locator('[aria-label*="emote" i]'));
  if (!(await emote.first().isVisible().catch(() => false))) {
    // try icon-only
    const maybe = page.locator("button").filter({ hasText: /😀|😂|🔥|👍|💀/ });
    if (!(await maybe.first().isVisible().catch(() => false))) {
      find("X-01", "low", "Emote control not found during match", "");
    }
  }

  // Theme toggle
  const theme = page.getByRole("button", { name: /theme|parchment|command|dark|light/i });
  if (await theme.first().isVisible().catch(() => false)) {
    await theme.first().click();
    await page.waitForTimeout(400);
    await shot(page, "12-theme-toggled");
  }

  return playLog;
}

async function runSpectatorCheck(context, roomUrl) {
  const page = await context.newPage();
  await attachLogging(page, "spectator");
  const u = new URL(roomUrl);
  u.searchParams.set("spectator", "1");
  u.searchParams.delete("quickmatch");
  await page.goto(u.toString(), { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  await shot(page, "13-spectator");
  const info = await getPhaseInfo(page);
  if (!info.hasSpectator && !/spectat|observer|watch/i.test(info.bodySnippet)) {
    find("L-30", "medium", "Spectator banner/mode not obvious", info);
  }
  // Should not see Ready Up as actionable seat setup for spectator joining mid-lobby
  await page.close();
}

async function runMobileViewport(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE);
  await page.getByRole("button", { name: /Quickmatch vs 3 bots/i }).click();
  await page.waitForURL(/quickmatch=bots/);
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(500);
    const info = await getPhaseInfo(page);
    if (info.territoryCount > 0 && !info.hasBegin) break;
    if (info.hasReadyUp) {
      const ready = page.getByRole("button", { name: "Ready Up" });
      if (await ready.isVisible().catch(() => false)) await ready.click();
    }
  }
  await dismissTutorialIfOpen(page);
  await shot(page, "14-mobile-match");

  // Check for mobile dock / tap targets
  const buttons = page.locator("button:visible");
  const count = await buttons.count();
  let smallTargets = 0;
  for (let i = 0; i < Math.min(count, 40); i++) {
    const box = await buttons.nth(i).boundingBox();
    if (box && (box.height < 40 || box.width < 40)) {
      const label = await buttons.nth(i).innerText().catch(() => "");
      if (label.trim()) smallTargets++;
    }
  }
  if (smallTargets > 5) {
    find("M-TAP", "low", "Several visible buttons under ~40px tap target", { smallTargets });
  }

  // Horizontal map scroll container
  const scroll = await page.evaluate(() => {
    const el = document.querySelector("[data-territory-id]")?.closest("[class*='overflow']");
    if (!el) return null;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  console.log("Mobile map scroll:", scroll);
}

async function runTwoClientJoin(context) {
  const host = await context.newPage();
  await attachLogging(host, "host");
  await host.goto(BASE);
  await host.getByRole("button", { name: "Start a game" }).click();
  await host.waitForURL(/\/game\//);
  await host.waitForTimeout(1500);
  const roomUrl = host.url();

  // Host ready
  if (await host.getByText("Set up your seat").isVisible({ timeout: 8000 }).catch(() => false)) {
    await host.fill("#lobby-setup-callsign", "HostPlayer");
    await host.getByRole("button", { name: "Ready Up" }).click();
    await host.waitForTimeout(800);
  }

  const guest = await context.newPage();
  await attachLogging(guest, "guest");
  await guest.goto(roomUrl);
  await guest.waitForTimeout(2000);
  await shot(guest, "15-guest-join");

  if (await guest.getByText("Set up your seat").isVisible({ timeout: 8000 }).catch(() => false)) {
    await guest.fill("#lobby-setup-callsign", "GuestPlayer");
    // pick a different color if possible
    const colorBtns = guest.locator('[aria-label*="color" i], button').filter({ hasText: /crimson|azure|emerald|gold|violet|obsidian/i });
    // click second color swatch if present
    const swatches = guest.locator("#lobby-setup-callsign").locator("xpath=ancestor::div[@role='dialog']//button");
    const sc = await swatches.count();
    if (sc > 2) await swatches.nth(2).click().catch(() => {});
    await guest.getByRole("button", { name: "Ready Up" }).click();
    await guest.waitForTimeout(800);
  } else {
    find("L-04", "high", "Guest did not get setup modal on join via URL", { roomUrl });
  }

  await shot(host, "16-host-two-ready");
  const begin = host.getByRole("button", { name: /Begin operation|Start game/i });
  if (await begin.isVisible() && !(await begin.isDisabled())) {
    await begin.click();
    await host.waitForTimeout(2000);
    await shot(host, "17-two-player-started");
  } else {
    find("L-26", "medium", "Could not start 2-player game after both ready", {
      hostText: (await getPhaseInfo(host)).bodySnippet?.slice(0, 400),
      guestText: (await getPhaseInfo(guest)).bodySnippet?.slice(0, 400),
    });
  }

  // Turn protection: guest tries to act when not their turn
  await guest.waitForTimeout(1000);
  const ids = await guest.evaluate(() =>
    [...document.querySelectorAll("[data-territory-id]")].slice(0, 3).map((el) => el.getAttribute("data-territory-id"))
  );
  for (const id of ids) {
    await guest.locator(`[data-territory-id="${id}"]`).first().click({ force: true }).catch(() => {});
  }
  await guest.waitForTimeout(800);
  const hint = await guest.getByText(/Not your turn|action rejected|wait/i).first().isVisible().catch(() => false);
  console.log("Turn protection toast visible:", hint);

  await runSpectatorCheck(context, roomUrl);

  await host.close();
  await guest.close();
  return roomUrl;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  await attachLogging(page, "main");

  try {
    console.log("=== HOME ===");
    await runHomeChecks(page);

    console.log("=== LOBBY MANUAL ===");
    await runLobbyManual(page);

    console.log("=== QUICKMATCH SAMPLE GAME ===");
    await runQuickmatchSample(page);

    console.log("=== TWO CLIENT JOIN ===");
    await runTwoClientJoin(context);

    console.log("=== MOBILE ===");
    const mobile = await context.newPage();
    await attachLogging(mobile, "mobile");
    await runMobileViewport(mobile);
    await mobile.close();
  } catch (err) {
    find("RUNNER", "critical", "Test runner crashed", { message: err.message, stack: err.stack });
    await shot(page, "99-crash").catch(() => {});
    console.error(err);
  }

  // Deduplicate findings by id
  const unique = [];
  const seen = new Set();
  for (const f of findings) {
    if (seen.has(f.id)) continue;
    seen.add(f.id);
    unique.push(f);
  }

  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE,
    findings: unique,
    consoleErrors: consoleErrors.slice(0, 50),
    pageErrors: pageErrors.slice(0, 50),
    screenshotDir: OUT,
  };
  fs.writeFileSync(path.join(OUT, "findings.json"), JSON.stringify(report, null, 2));
  console.log("\n=== SUMMARY ===");
  console.log(`Findings: ${unique.length}`);
  console.log(`Console errors: ${consoleErrors.length}`);
  console.log(`Page errors: ${pageErrors.length}`);
  for (const f of unique) console.log(` - [${f.severity}] ${f.id}: ${f.title}`);

  await browser.close();
  process.exit(0);
}

main();
