import { randomBytes } from "node:crypto";
import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";

const deploymentUrl = process.env.VITE_CONVEX_URL ?? process.env.CONVEX_CLOUD_URL;
if (!deploymentUrl) {
  throw new Error("The development Convex URL is missing.");
}

const api = anyApi.auth;
const username = `ci_${randomBytes(12).toString("hex")}`;
const originalPassword = `${randomBytes(32).toString("base64url")}Aa1!`;
const replacementPassword = `${randomBytes(32).toString("base64url")}Bb2!`;

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function requireComplete(result, label) {
  requireCondition(result?.status === "complete", `${label} did not complete.`);
  requireCondition(Boolean(result.tokens?.accessToken && result.tokens?.refreshToken), `${label} did not return a session.`);
  return result.tokens;
}

const publicClient = new ConvexHttpClient(deploymentUrl, { logger: false });
const firstClient = new ConvexHttpClient(deploymentUrl, { logger: false });
const secondClient = new ConvexHttpClient(deploymentUrl, { logger: false });

const signUp = await publicClient.mutation(api.signUpWithUsernamePassword, {
  username,
  password: originalPassword
});
const firstTokens = requireComplete(signUp, "Sign-up");
firstClient.setAuth(firstTokens.accessToken);
requireCondition(await firstClient.query(api.isAuthenticated, {}), "The new account did not establish an authenticated session.");
console.log("PASS: account creation and initial session");

const duplicate = await publicClient.mutation(api.signUpWithUsernamePassword, {
  username,
  password: originalPassword
});
requireCondition(duplicate?.status === "error" && duplicate.userError?.error === "USERNAME_TAKEN", "Duplicate usernames were not rejected.");
console.log("PASS: duplicate username rejection");

const secondSignIn = await publicClient.mutation(api.signInWithUsernamePassword, {
  username,
  password: originalPassword
});
const secondTokens = requireComplete(secondSignIn, "Second sign-in");
secondClient.setAuth(secondTokens.accessToken);
requireCondition(await secondClient.query(api.isAuthenticated, {}), "A valid password did not establish a second session.");
console.log("PASS: valid username/password login");

const wrongPassword = await publicClient.mutation(api.signInWithUsernamePassword, {
  username,
  password: `${randomBytes(32).toString("base64url")}Cc3!`
});
requireCondition(wrongPassword?.status === "error", "An incorrect password was accepted.");
console.log("PASS: incorrect password rejected");

const changed = await firstClient.mutation(api.changePassword, {
  currentPassword: originalPassword,
  newPassword: replacementPassword,
  signOutOtherSessions: true
});
requireCondition(changed?.success === true, "Password change did not succeed.");
requireCondition(await firstClient.query(api.isAuthenticated, {}), "Changing the password unexpectedly ended the current session.");
requireCondition(!(await secondClient.query(api.isAuthenticated, {})), "Changing the password did not revoke the other session.");
console.log("PASS: password change and other-session revocation");

const oldPasswordLogin = await publicClient.mutation(api.signInWithUsernamePassword, {
  username,
  password: originalPassword
});
requireCondition(oldPasswordLogin?.status === "error", "The old password still works after a password change.");

const newPasswordLogin = await publicClient.mutation(api.signInWithUsernamePassword, {
  username,
  password: replacementPassword
});
const finalTokens = requireComplete(newPasswordLogin, "Sign-in with the replacement password");
console.log("PASS: new password accepted and old password rejected");

const finalClient = new ConvexHttpClient(deploymentUrl, { logger: false });
finalClient.setAuth(finalTokens.accessToken);
requireCondition(await finalClient.query(api.isAuthenticated, {}), "The replacement-password session is not authenticated.");
await finalClient.mutation(api.signOut, { refreshToken: finalTokens.refreshToken });
requireCondition(!(await finalClient.query(api.isAuthenticated, {})), "Sign-out did not revoke the session.");
console.log("PASS: sign-out revokes the session");

console.log("All live development authentication checks passed. The test account uses a random username and password generated only for this run.");
