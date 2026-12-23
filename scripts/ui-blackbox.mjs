/**
 * Full UI black-box pass for Conqr (Field Ops).
 * Covers: home light/dark, lobby, bots, 2-client join, short match,
 * spectator, mobile. Writes screenshots + findings under /opt/cursor/artifacts/ui-test/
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

function find(id, severity, title, details = "", evidence = {}) {
  findings.push({ id, severity, title, details, evidence, at: new Date().toISOString() });
  console.log(`[${severity}] ${id}: ${title}`);
}

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}

async function dismissTutorial(page) {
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
    const take = page.getByRole("button", { name: /take the field/i });
    if (await take.isVisible().catch(() => false)) {
      await take.click();
      await page.waitForTimeout(300);
      return;
    }
    break;
  }
}

function attachLogging(page, label) {
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push({ label, text: msg.text() });
  });
  page.on("pageerror", (err) => pageErrors.push({ label, message: err.message }));
}

async function bodyInfo(page) {
  return page.evaluate(() => {
    const body = document.body.innerText;
    const theme = document.documentElement.getAttribute("data-theme");
    const bg = getComputedStyle(document.body).backgroundColor;
    return {
      url: location.href,
      theme,
      bg,
      bodySnippet: body.slice(0, 1800),
      territoryCount: document.querySelectorAll("[data-territory-id]").length,
      hasReadyUp: /Ready Up/i.test(body),
      hasStartGame: /Start game|Begin operation/i.test(body),
      hasCopied: /Copied/i.test(body),
      hasConnected: /Connected/i.test(body),
      hasYourTurn: /Your turn/i.test(body),
      hasGameOver: /Game over|Mission complete|Results|Debrief/i.test(body),
      hasSpectator: /spectator/i.test(body),
      hasMissingHost: /NEXT_PUBLIC_PARTYKIT_HOST/i.test(body),
      hasTutorial: /Plant your flag|Take the field|Field manual/i.test(body),
    };
  });
}

async function fillSeat(page, name) {
  const visible = await page.getByText("Set up your seat").isVisible({ timeout: 8000 }).catch(() => false);
  if (!visible) return false;
  await page.fill("#lobby-setup-callsign", name);
  await page.getByRole("button", { name: "Ready Up" }).click();
  await page.waitForTimeout(700);
  return true;
}

async function setStartingArmies(page, n) {
  // Settings live in a <details> panel — open it if collapsed (common on mobile).
  const summary = page.locator("#match-settings-panel > summary");
  const details = page.locator("#match-settings-panel");
  if (await details.count()) {
    const open = await details.evaluate((el) => el.open).catch(() => true);
    if (!open && (await summary.isVisible().catch(() => false))) {
      await summary.click();
      await page.waitForTimeout(300);
    }
  }
  const armyInput = page.locator("#starting-armies");
  if (await armyInput.count()) {
    try {
      await armyInput.scrollIntoViewIfNeeded();
      await armyInput.fill(String(n), { timeout: 5000 });
      await page.waitForTimeout(400);
      return true;
    } catch {
      /* fall through */
    }
  }
  return false;
}

async function addBots(page, count) {
  const radio = page.getByRole("radio", { name: /Recruit/i });
  if (await radio.isVisible().catch(() => false)) await radio.click();
  for (let i = 0; i < count; i++) {
    const add = page.getByRole("button", { name: /Add recruit bot|Add veteran bot|Add general bot|Add bot/i }).first();
    if (!(await add.isVisible().catch(() => false))) {
      find("L-22", "medium", "Add bot control missing", await bodyInfo(page));
      return i;
    }
    await add.click();
    await page.waitForTimeout(450);
  }
  return count;
}

async function playShortMatch(page, maxTicks = 90) {
  await dismissTutorial(page);
  let sawTurn = false;
  let sawMap = false;
  for (let t = 0; t < maxTicks; t++) {
    await dismissTutorial(page);
    const info = await bodyInfo(page);
    if (info.territoryCount > 0) sawMap = true;
    if (info.hasYourTurn) sawTurn = true;
    if (info.hasGameOver) {
      await shot(page, "bb-game-over");
      return { ended: true, ticks: t, sawTurn, sawMap };
    }

    const ids = await page.evaluate(() =>
      [...document.querySelectorAll("[data-territory-id]")].map((e) => e.getAttribute("data-territory-id"))
    );
    for (const id of ids.slice(0, 10)) {
      await page.locator(`[data-territory-id="${id}"]`).first().click({ force: true }).catch(() => {});
    }
    await page.waitForTimeout(60);

    for (const name of [
      "Execute fortify",
      "End attacks",
      "End turn",
      "All",
      "Half",
      "Commit",
      "Confirm",
      "Spin",
      "Resolve",
      "Tap to spin",
    ]) {
      const btn = page.getByRole("button", { name: new RegExp(`^${name}$`, "i") }).first();
      if (await btn.isVisible().catch(() => false)) {
        await btn.click().catch(() => {});
        await page.waitForTimeout(180);
      }
    }

    if (t === 15) await shot(page, "bb-mid-match");
    if (/waiting|bot|their turn|not your turn/i.test(info.bodySnippet)) {
      await page.waitForTimeout(500);
    } else {
      await page.waitForTimeout(120);
    }
  }
  await shot(page, "bb-match-timeout");
  return { ended: false, ticks: maxTicks, sawTurn, sawMap };
}

async function runHome(page) {
  console.log("=== HOME ===");
  await page.goto(BASE, { waitUntil: "networkidle" });
  await shot(page, "bb-01-home-light");

  const h1 = await page.locator("h1").first().innerText();
  if (h1 !== "Conqr.net") find("H-01", "high", "Home brand title wrong", h1);
  if (!(await page.getByRole("button", { name: "Start a game" }).isVisible())) {
    find("H-02", "critical", "Start a game missing", "");
  }
  if (!(await page.getByRole("button", { name: /Quickmatch vs 3 bots/i }).isVisible())) {
    find("H-03", "high", "Quickmatch CTA missing", "");
  }
  if (await page.getByText("Fair rolls").isVisible().catch(() => false)) {
    find("H-04", "medium", "Home still shows feature pill clutter", "");
  }

  const themeBtn = page.getByRole("button", { name: /Switch to dark mode|Dark/i }).first();
  if (!(await themeBtn.isVisible())) {
    find("H-05", "high", "Dark mode toggle missing", "");
  } else {
    const before = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    await themeBtn.click();
    await page.waitForTimeout(350);
    const after = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    await shot(page, "bb-01-home-dark");
    if (after !== "dark") find("H-06", "high", "Theme did not switch to dark", { before, after });

    // Header should not stay light-surface on dark
    const headerBg = await page.locator("header").first().evaluate((el) => getComputedStyle(el).backgroundColor);
    console.log("Dark header bg:", headerBg);

    const lightBtn = page.getByRole("button", { name: /Switch to light mode|Light/i }).first();
    await lightBtn.click();
    await page.waitForTimeout(250);
  }
}

async function runLobbyAndShortMatch(page) {
  console.log("=== LOBBY + SHORT MATCH ===");
  await page.goto(BASE);
  await page.getByRole("button", { name: "Start a game" }).click();
  await page.waitForURL(/\/game\//, { timeout: 15000 });
  await page.waitForTimeout(1200);
  await shot(page, "bb-02-setup-modal");

  const info0 = await bodyInfo(page);
  if (info0.hasMissingHost) {
    find("ENV-01", "critical", "PartyKit host env missing — game room blocked", info0);
    return null;
  }

  if (!(await fillSeat(page, "BlackBox"))) {
    find("L-01", "high", "Lobby setup modal did not appear", info0);
  }
  await shot(page, "bb-03-lobby-ready");

  const copy = page.getByRole("button", { name: /Copy invite link/i });
  if (!(await copy.isVisible())) find("H-09", "high", "Copy invite missing", "");
  else {
    await copy.click();
    await page.waitForTimeout(400);
    if (!(await page.getByText(/Copied/i).isVisible().catch(() => false))) {
      find("H-09b", "medium", "Copy invite no confirmation", "");
    }
  }
  if (!(await page.getByRole("button", { name: /Copy spectator link/i }).isVisible())) {
    find("L-29", "medium", "Spectator link missing", "");
  }
  if (!(await page.getByText(/Match settings|House rules|Rules|Starting armies/i).first().isVisible().catch(() => false))) {
    find("L-11", "medium", "Host settings not visible", "");
  }

  const startBtn = page.getByRole("button", { name: /Start game|Begin operation/i });
  if (await startBtn.isVisible()) {
    if (!(await startBtn.isDisabled())) find("L-10", "high", "Start game enabled with 1 player", "");
  }

  await setStartingArmies(page, 1);
  const bots = await addBots(page, 3);
  await shot(page, "bb-04-lobby-bots");
  if (bots < 2) return null;

  const start = page.getByRole("button", { name: /Start game|Begin operation/i });
  await start.waitFor({ state: "visible", timeout: 8000 });
  if (await start.isDisabled()) {
    find("L-26", "high", "Start game still disabled after bots ready", await bodyInfo(page));
    return null;
  }
  await start.click();
  await page.waitForTimeout(1500);
  await dismissTutorial(page);
  await shot(page, "bb-05-match-started");

  const afterStart = await bodyInfo(page);
  if (afterStart.territoryCount === 0) {
    find("MAP-01", "critical", "No territories after start", afterStart);
    return null;
  }
  if (afterStart.hasTutorial) {
    find("TUT-01", "medium", "Tutorial still visible after dismiss attempt", "");
    await dismissTutorial(page);
  }

  const result = await playShortMatch(page, 100);
  if (!result.sawMap) find("MAP-02", "high", "Map never interactive during play", result);
  if (!result.sawTurn && !result.ended) find("G-01", "medium", "Never saw Your turn banner", result);
  if (!result.ended) find("G-02", "low", "Short match did not reach game over within tick budget", result);
  await shot(page, "bb-06-match-end-state");
  return page.url();
}

async function runTwoClient(context) {
  console.log("=== TWO CLIENT ===");
  const host = await context.newPage();
  attachLogging(host, "host");
  await host.goto(BASE);
  await host.getByRole("button", { name: "Start a game" }).click();
  await host.waitForURL(/\/game\//);
  await host.waitForTimeout(1000);
  const roomUrl = host.url();
  await fillSeat(host, "HostQA");

  const guest = await context.newPage();
  attachLogging(guest, "guest");
  await guest.goto(roomUrl);
  await guest.waitForTimeout(1500);
  await shot(guest, "bb-07-guest-join");
  if (!(await fillSeat(guest, "GuestQA"))) {
    find("L-04", "high", "Guest setup modal missing", { roomUrl });
  }
  await shot(host, "bb-08-two-ready");

  const start = host.getByRole("button", { name: /Start game|Begin operation/i });
  if (await start.isVisible() && !(await start.isDisabled())) {
    await start.click();
    await host.waitForTimeout(1500);
    await dismissTutorial(host);
    await dismissTutorial(guest);
    await shot(host, "bb-09-two-started");
  } else {
    find("L-26b", "medium", "Could not start 2-player match", await bodyInfo(host));
  }

  // Spectator
  const spec = await context.newPage();
  attachLogging(spec, "spectator");
  const u = new URL(roomUrl);
  u.searchParams.set("spectator", "1");
  await spec.goto(u.toString());
  await spec.waitForTimeout(1500);
  await shot(spec, "bb-10-spectator");
  const sInfo = await bodyInfo(spec);
  if (!sInfo.hasSpectator && !/spectat|observer|watch/i.test(sInfo.bodySnippet)) {
    find("L-30", "medium", "Spectator mode not obvious", sInfo);
  }

  await host.close();
  await guest.close();
  await spec.close();
}

async function runMobile(context) {
  console.log("=== MOBILE ===");
  const page = await context.newPage();
  attachLogging(page, "mobile");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE);
  await shot(page, "bb-11-mobile-home");

  // Tap targets on home CTAs
  for (const name of ["Start a game", /Quickmatch vs 3 bots/i]) {
    const btn = page.getByRole("button", { name });
    const box = await btn.boundingBox();
    if (box && box.height < 40) find("M-TAP-HOME", "medium", `Home CTA under 40px: ${name}`, box);
  }

  await page.getByRole("button", { name: "Start a game" }).click();
  await page.waitForURL(/\/game\//);
  await page.waitForTimeout(1000);
  await fillSeat(page, "MobileQA");
  await setStartingArmies(page, 1);
  await addBots(page, 2);
  await shot(page, "bb-12-mobile-lobby");

  const start = page.getByRole("button", { name: /Start game|Begin operation/i });
  if (await start.isVisible() && !(await start.isDisabled())) {
    await start.click();
    await page.waitForTimeout(1200);
    await dismissTutorial(page);
    await shot(page, "bb-13-mobile-match");

    const buttons = page.locator("button:visible");
    const count = await buttons.count();
    let small = 0;
    for (let i = 0; i < Math.min(count, 35); i++) {
      const box = await buttons.nth(i).boundingBox();
      const label = (await buttons.nth(i).innerText().catch(() => "")).trim();
      if (box && label && (box.height < 40 || box.width < 40)) small++;
    }
    if (small > 6) find("M-TAP", "low", "Several labeled buttons under ~40px on mobile", { small });
  }
  await page.close();
}

async function runQuickmatchSmoke(page) {
  console.log("=== QUICKMATCH SMOKE ===");
  await page.goto(BASE);
  await page.getByRole("button", { name: /Quickmatch vs 3 bots/i }).click();
  await page.waitForURL(/quickmatch=bots/, { timeout: 15000 });
  let ok = false;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(400);
    const info = await bodyInfo(page);
    if (info.hasReadyUp) {
      const ready = page.getByRole("button", { name: "Ready Up" });
      if (await ready.isVisible().catch(() => false)) await ready.click();
    }
    if (info.territoryCount > 0 && !info.hasStartGame) {
      ok = true;
      break;
    }
  }
  await dismissTutorial(page);
  await shot(page, "bb-14-quickmatch");
  if (!ok) find("QM-01", "critical", "Quickmatch did not start match", await bodyInfo(page));
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  attachLogging(page, "main");

  try {
    await runHome(page);
    await runLobbyAndShortMatch(page);
    await runQuickmatchSmoke(page);
    await runTwoClient(context);
    await runMobile(context);
  } catch (err) {
    find("RUNNER", "critical", "Test runner crashed", { message: err.message, stack: err.stack });
    await shot(page, "bb-99-crash").catch(() => {});
    console.error(err);
  }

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
    consoleErrors: consoleErrors.slice(0, 40),
    pageErrors: pageErrors.slice(0, 40),
    screenshotDir: OUT,
  };
  fs.writeFileSync(path.join(OUT, "findings.json"), JSON.stringify(report, null, 2));
  console.log("\n=== SUMMARY ===");
  console.log(`Findings: ${unique.length}`);
  console.log(`Console errors: ${consoleErrors.length}`);
  console.log(`Page errors: ${pageErrors.length}`);
  for (const f of unique) console.log(` - [${f.severity}] ${f.id}: ${f.title}`);

  await browser.close();
  const critical = unique.filter((f) => f.severity === "critical" || f.severity === "high");
  process.exit(critical.length ? 1 : 0);
}

main();
