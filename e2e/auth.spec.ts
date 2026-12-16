import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";

test("signup, password visibility, session persistence, logout and login", async ({ page }) => {
  test.setTimeout(120_000);
  const username = `pw_${randomBytes(10).toString("hex")}`;
  const password = `${randomBytes(24).toString("base64url")}Aa1!`;
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("./");
  await expect(page.getByRole("heading", { name: /Your neighbourhood/i })).toBeVisible();

  await page.getByRole("button", { name: /Create account/ }).first().click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();

  await page.getByLabel("Your name").fill("Browser Test");
  await page.getByLabel("Username").fill(username);
  const passwordInput = page.locator('input[name="password"]');
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(passwordInput).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(passwordInput).toHaveAttribute("type", "password");
  await passwordInput.fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("heading", { name: /Good things grow/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Welcome, Browser Test.")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: /Good things grow/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Welcome, Browser Test.")).toBeVisible();

  await page.getByRole("button", { name: "Account" }).click();
  await expect(page.getByRole("heading", { name: "Browser Test" })).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: /Your neighbourhood/i })).toBeVisible();

  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.getByLabel("Username").fill(username);
  await page.locator('input[name="password"]').fill(`${password}wrong`);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator(".form-message")).toContainText("username or password is incorrect");

  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Log in →" }).click();
  await expect(page.getByRole("heading", { name: /Good things grow/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Welcome, Browser Test.")).toBeVisible();

  expect(pageErrors).toEqual([]);
});
