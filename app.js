import "./config.js";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.1";

const config = window.COMMUNITY_BASKET_CONFIG || {};
const hasSupabase = Boolean(config.supabaseUrl && config.supabasePublishableKey);
const supabase = hasSupabase ? createClient(config.supabaseUrl, config.supabasePublishableKey) : null;

const views = ["welcome-view", "auth-view", "dashboard-view", "account-view"];
const $ = (id) => document.getElementById(id);
let authMode = "signup";
let currentUser = null;

function showView(id) {
  views.forEach((view) => $(view).classList.toggle("hidden", view !== id));
  $("main").focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function toast(message) {
  const node = $("toast");
  node.textContent = message;
  node.classList.remove("hidden");
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => node.classList.add("hidden"), 3200);
}
function setAuthMode(mode) {
  authMode = mode;
  const signup = mode === "signup";
  $("auth-title").textContent = signup ? "Create your account" : "Welcome back";
  $("auth-subtitle").textContent = signup ? "A few details and you're ready to explore local shops." : "Log in to continue shopping with your neighbourhood.";
  $("name-field").classList.toggle("hidden", !signup);
  $("role-field").classList.toggle("hidden", !signup);
  $("auth-form").elements.password.autocomplete = signup ? "new-password" : "current-password";
  $("auth-submit").innerHTML = signup ? 'Create account <span aria-hidden="true">→</span>' : 'Log in <span aria-hidden="true">→</span>';
  $("auth-switch").innerHTML = signup ? 'Already have an account? <button type="button" data-action="login">Log in</button>' : 'New to Community Basket? <button type="button" data-action="signup">Create account</button>';
  $("form-message").textContent = hasSupabase ? "" : "Supabase is not connected yet. The welcome screen is ready; account creation will activate after the project is connected.";
  $("form-message").classList.toggle("hidden", hasSupabase);
  $("auth-form").reset();
  showView("auth-view");
}
async function loadAccount(user) {
  currentUser = user;
  // Create the user's public profile after a confirmed session exists.
  const fullName = user.user_metadata?.full_name || "";
  const { error: profileError } = await supabase.from("profiles").upsert(
    { id: user.id, full_name: fullName },
    { onConflict: "id", ignoreDuplicates: true }
  );
  if (profileError) {
    $("form-message").textContent = "Your login worked, but your profile could not be prepared: " + profileError.message;
  }
  // A requested role is only an application, never an authorization grant.
  const requestedRole = user.user_metadata?.requested_role;
  if (requestedRole === "seller" || requestedRole === "delivery_partner") {
    const { error: requestError } = await supabase.from("role_requests").upsert(
      { user_id: user.id, requested_role: requestedRole, status: "pending" },
      { onConflict: "user_id,requested_role", ignoreDuplicates: true }
    );
    if (requestError) $("form-message").textContent = "Your account is ready, but your role application needs attention: " + requestError.message;
  }
  $("account-name").textContent = fullName || "Your account";
  $("account-email").textContent = user.email || "";
  $("account-status").textContent = "Your account is securely managed by Supabase. Seller and delivery partner access requires verification.";
  showView("dashboard-view");
}
async function init() {
  $("year").textContent = new Date().getFullYear();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
  if (!supabase) return;
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user) await loadAccount(session.user);
  supabase.auth.onAuthStateChange((_event, sessionNow) => {
    // Defer Supabase queries until the auth callback releases its internal lock.
    if (sessionNow?.user) window.setTimeout(() => { void loadAccount(sessionNow.user); }, 0);
    else { currentUser = null; showView("welcome-view"); }
  });
}

document.addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (!action) return;
  if (action === "signup" || action === "login") setAuthMode(action);
  if (action === "welcome") showView("welcome-view");
  if (action === "dashboard") showView("dashboard-view");
  if (action === "account") {
    if (currentUser) {
      $("account-name").textContent = currentUser.user_metadata?.full_name || "Your account";
      $("account-email").textContent = currentUser.email || "";
      showView("account-view");
    } else setAuthMode("login");
  }
  if (action === "signout") supabase?.auth.signOut().then(({ error }) => error ? toast(error.message) : toast("You are logged out."));
});

$("auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabase) {
    $("form-message").textContent = "Supabase setup is still needed before accounts can be created.";
    return;
  }
  const form = new FormData(event.currentTarget);
  const email = String(form.get("email") || "").trim();
  const password = String(form.get("password") || "");
  const button = $("auth-submit");
  const message = $("form-message");
  button.disabled = true;
  button.textContent = authMode === "signup" ? "Creating account…" : "Logging in…";
  message.textContent = "";
  try {
    if (authMode === "signup") {
      const fullName = String(form.get("fullName") || "").trim();
      const requestedRole = String(form.get("role") || "customer");
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { full_name: fullName, requested_role: requestedRole } }
      });
      if (error) throw error;
      message.textContent = data.session ? "Account created. Welcome to Community Basket!" : "Check your email to confirm your account, then log in.";
      if (data.session) await loadAccount(data.user);
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.user) await loadAccount(data.user);
    }
  } catch (error) {
    message.textContent = error?.message || "Something went wrong. Please try again.";
  } finally {
    button.disabled = false;
    button.innerHTML = authMode === "signup" ? 'Create account <span aria-hidden="true">→</span>' : 'Log in <span aria-hidden="true">→</span>';
  }
});

init();