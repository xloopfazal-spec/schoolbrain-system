import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  await mkdir("test-results/auth", { recursive: true });
  for (const [width, height] of [
    [375, 812],
    [768, 1024],
    [1366, 768],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("http://localhost:3000/login");
    await page.getByRole("heading", { name: "Welcome back" }).waitFor();
    await page.locator('img[src="/academy.svg"]').evaluate((img) => img.decode());
    for (const tab of ["Login", "New account"]) {
      await page.getByRole("tab", { name: tab, exact: true }).click();
      await page.waitForTimeout(300);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      await page.screenshot({
        path: "test-results/auth/" + width + "-" + tab.replace(" ", "-") + ".png",
        fullPage: true,
      });
    }
    await page.getByRole("tab", { name: "New account" }).press("ArrowLeft");
    assert.equal(
      await page
        .getByRole("tab", { name: "Login", exact: true })
        .getAttribute("aria-selected"),
      "true",
    );
  }
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.locator("#login-panel [role=alert]").waitFor();
  const panel=page.locator("#login-panel");
  await panel.evaluate(el=>{
    const start=new Touch({identifier:1,target:el,clientX:220,clientY:100});
    const end=new Touch({identifier:1,target:el,clientX:45,clientY:105});
    el.dispatchEvent(new TouchEvent("touchstart",{bubbles:true,touches:[start]}));
    el.dispatchEvent(new TouchEvent("touchend",{bubbles:true,changedTouches:[end]}));
  });
  assert.equal(await page.getByRole("tab",{name:"New account"}).getAttribute("aria-selected"),"true");
  assert.deepEqual(errors, []);
  console.log("Four viewport checks passed. Screenshots in test-results/auth.");
} finally {
  await browser.close();
}
