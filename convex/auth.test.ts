import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import authTest from "@convex-dev/auth/test";
import passwordTest from "@convex-dev/auth/components/password/test";
import usernameTest from "@convex-dev/auth/components/username/test";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/!(*.*.*)*.*s");

function createAuthTest() {
  const t = convexTest(schema, modules);
  authTest.registerCore(t);
  passwordTest.registerPassword(t);
  usernameTest.registerUsername(t);
  return t;
}

test("username/password signup, login, password change, and session revocation", async () => {
  const t = createAuthTest();
  const username = "basket-test-user";
  const originalPassword = "CommunityBasket-Test-Password-2026";
  const replacementPassword = "CommunityBasket-New-Password-2026";

  const signUp = await t.mutation(api.auth.signUpWithUsernamePassword, {
    username,
    password: originalPassword
  });

  expect(signUp.status).toBe("complete");
  if (signUp.status !== "complete") {
    throw new Error("Expected sign-up to complete.");
  }

  const firstSession = t.withIdentity(authTest.sessionIdentity(signUp.tokens));
  expect(await firstSession.query(api.auth.isAuthenticated, {})).toBe(true);

  const duplicateSignUp = await t.mutation(api.auth.signUpWithUsernamePassword, {
    username,
    password: originalPassword
  });
  expect(duplicateSignUp.status).toBe("error");
  if (duplicateSignUp.status === "error") {
    expect(duplicateSignUp.userError.error).toBe("USERNAME_TAKEN");
  }

  const secondSignIn = await t.mutation(api.auth.signInWithUsernamePassword, {
    username,
    password: originalPassword
  });
  expect(secondSignIn.status).toBe("complete");
  if (secondSignIn.status !== "complete") {
    throw new Error("Expected valid sign-in to complete.");
  }

  const secondSession = t.withIdentity(authTest.sessionIdentity(secondSignIn.tokens));
  expect(await secondSession.query(api.auth.isAuthenticated, {})).toBe(true);

  const wrongPassword = await t.mutation(api.auth.signInWithUsernamePassword, {
    username,
    password: "This-Is-Not-The-Password-2026"
  });
  expect(wrongPassword.status).toBe("error");
  if (wrongPassword.status === "error") {
    expect(wrongPassword.userError.error).toBe("INVALID_CREDENTIALS");
  }

  const changed = await firstSession.mutation(api.auth.changePassword, {
    currentPassword: originalPassword,
    newPassword: replacementPassword,
    signOutOtherSessions: true
  });
  expect(changed.success).toBe(true);

  expect(await firstSession.query(api.auth.isAuthenticated, {})).toBe(true);
  expect(await secondSession.query(api.auth.isAuthenticated, {})).toBe(false);

  const oldPasswordLogin = await t.mutation(api.auth.signInWithUsernamePassword, {
    username,
    password: originalPassword
  });
  expect(oldPasswordLogin.status).toBe("error");

  const newPasswordLogin = await t.mutation(api.auth.signInWithUsernamePassword, {
    username,
    password: replacementPassword
  });
  expect(newPasswordLogin.status).toBe("complete");
  if (newPasswordLogin.status !== "complete") {
    throw new Error("Expected sign-in with the new password to complete.");
  }

  const finalSession = t.withIdentity(authTest.sessionIdentity(newPasswordLogin.tokens));
  expect(await finalSession.query(api.auth.isAuthenticated, {})).toBe(true);

  await finalSession.mutation(api.auth.signOut, {
    refreshToken: newPasswordLogin.tokens.refreshToken
  });
  expect(await finalSession.query(api.auth.isAuthenticated, {})).toBe(false);
});
