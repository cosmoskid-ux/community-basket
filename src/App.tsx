import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword
} from "@convex-dev/auth/methods/username-password/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";

type View = "welcome" | "auth" | "forgot" | "dashboard" | "account";
type AuthMode = "signUp" | "signIn";

function authError(error: string): string {
  switch (error) {
    case "USERNAME_TAKEN": return "That username is already taken. Please choose another.";
    case "USERNAME_TOO_SHORT": return "That username is too short.";
    case "USERNAME_TOO_LONG": return "That username is too long.";
    case "USERNAME_HAS_INVALID_CHARACTERS": return "Use letters, numbers and supported username characters only.";
    case "USERNAME_HAS_SURROUNDING_WHITESPACE": return "Your username can't begin or end with spaces.";
    case "USER_NOT_FOUND":
    case "INVALID_CREDENTIALS": return "The username or password is incorrect.";
    case "PASSWORD_TOO_SHORT": return "Use a longer password. It must contain at least 10 characters.";
    case "PASSWORD_TOO_LONG": return "That password is too long.";
    case "PASSWORD_HAS_SURROUNDING_WHITESPACE": return "Your password can't begin or end with spaces.";
    case "PASSWORD_TOO_COMMON": return "Please choose a less common password.";
    case "RATE_LIMITED": return "Too many attempts. Please wait a little and try again.";
    default: return "We couldn't complete that request. Please try again.";
  }
}

export default function App() {
  const [view, setView] = useState<View>("welcome");
  const [authMode, setAuthMode] = useState<AuthMode>("signUp");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("customer");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { signOut } = useAuthActions();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(api.auth);
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(api.auth);
  const updateProfile = useMutation(api.marketplace.updateProfile);
  const submitRoleRequest = useMutation(api.marketplace.requestRole);
  const account = useQuery(api.marketplace.currentAccount);

  useEffect(() => {
    if (isAuthenticated && (view === "welcome" || view === "auth" || view === "forgot")) {
      setView("dashboard");
    }
  }, [isAuthenticated, view]);

  const openAuth = (mode: AuthMode) => {
    setAuthMode(mode);
    setShowPassword(false);
    setMessage("");
    setView("auth");
  };

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const formData = new FormData(event.currentTarget);
    const username = String(formData.get("username") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    try {
      if (authMode === "signUp") {
        const result = await signUp({ username, password });
        if (result.status !== "complete") {
          setMessage(authError(result.userError.error));
          return;
        }
        try {
          await updateProfile({ name: fullName.trim() });
          if (role !== "customer") {
            await submitRoleRequest({ requestedRole: role as "seller" | "delivery_partner" });
          }
        } catch {
          setMessage("Your login was created, but we couldn't finish saving your profile. Please try again from your account.");
          setView("dashboard");
          return;
        }
        setMessage("Your account has been created. Welcome to Community Basket!");
        setView("dashboard");
      } else {
        const result = await signIn({ username, password });
        if (result.status !== "complete") {
          setMessage(authError(result.userError.error));
          return;
        }
        setMessage("Welcome back.");
        setView("dashboard");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We couldn't complete that request. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function logOut() {
    try {
      await signOut();
      setView("welcome");
      setMessage("You are logged out.");
    } catch {
      setMessage("We couldn't log you out. Please try again.");
    }
  }

  const pending = busy || signingUp || signingIn;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/community-basket/" onClick={(event) => { event.preventDefault(); setView(isAuthenticated ? "dashboard" : "welcome"); }} aria-label="Community Basket home">
          <span className="brand-mark" aria-hidden="true">🥬</span>
          <span>Community <b>Basket</b></span>
        </a>
        <span className="powered">Powered by Waynova Digital</span>
      </header>

      <main id="main" tabIndex={-1}>
        {view === "welcome" && (
          <section className="welcome-layout">
            <div className="welcome-copy">
              <div className="eyebrow"><span className="eyebrow-dot" /> GOOD THINGS GROW LOCALLY</div>
              <h1>Your neighbourhood,<br /><em>in one basket.</em></h1>
              <p className="lead">Shop from local sellers. Combine your favourites. Get everything delivered.</p>
              <div className="welcome-actions">
                <button className="button button-primary" onClick={() => openAuth("signUp")}>Create account <span aria-hidden="true">→</span></button>
                <button className="button button-secondary" onClick={() => openAuth("signIn")}>Log in</button>
              </div>
              <div className="trust-note"><span aria-hidden="true">✓</span> Local shops · Clear prices · One easy checkout</div>
            </div>
            <div className="hero-art" aria-label="Fresh groceries in a natural basket">
              <div className="sun-disc" />
              <div className="hero-leaf leaf-one">✦</div>
              <div className="produce-card produce-tomato"><span>🍅</span></div>
              <div className="produce-card produce-greens"><span>🥬</span></div>
              <div className="produce-card produce-carrot"><span>🥕</span></div>
              <div className="woven-basket"><div className="basket-rim" /><div className="basket-produce">🥬 🍅 🥕 🧅</div></div>
              <div className="hero-caption"><span className="caption-dot" /> Fresh finds, close to home</div>
            </div>
          </section>
        )}

        {view === "auth" && (
          <section className="auth-view">
            <div className="auth-card">
              <button className="back-link" onClick={() => setView("welcome")}>← Back to welcome</button>
              <div className="auth-icon">🧺</div>
              <p className="eyebrow">WELCOME TO YOUR NEIGHBOURHOOD MARKET</p>
              <h2>{authMode === "signUp" ? "Create your account" : "Welcome back"}</h2>
              <p className="auth-subtitle">{authMode === "signUp" ? "Choose a username and password to get started." : "Log in with your Community Basket username and password."}</p>
              <form onSubmit={submitAuth}>
                {authMode === "signUp" && <label>Your name<input name="name" autoComplete="name" placeholder="e.g. Alex Kamau" required value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>}
                <label>Username<input name="username" type="text" autoComplete="username" placeholder="Choose a username" minLength={3} maxLength={32} required /></label>
                <label>Password<span className="password-field"><input name="password" type={showPassword ? "text" : "password"} autoComplete={authMode === "signUp" ? "new-password" : "current-password"} minLength={10} placeholder={authMode === "signUp" ? "At least 10 characters" : "Your password"} required /><button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} title={showPassword ? "Hide password" : "Show password"}><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{showPassword ? <><path d="M3 3l18 18" /><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.2-2.4 3.3" /><path d="M6.2 6.2C4.3 7.4 3 9.4 2.5 12c.8 2.1 4.2 7 9.5 7 1.2 0 2.3-.3 3.3-.8" /></> : <><path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="3" /></>}</svg></button></span></label>
                {authMode === "signUp" && <label>I want to join as<select name="requestedRole" value={role} onChange={(event) => setRole(event.target.value)}><option value="customer">Customer</option><option value="seller">Seller — apply to open a shop</option><option value="delivery_partner">Delivery partner — apply to deliver</option></select></label>}
                <button className="button button-primary full-width" type="submit" disabled={pending}>{pending ? "Please wait…" : authMode === "signUp" ? "Create account →" : "Log in →"}</button>
              </form>
              <button className="forgot-link" onClick={() => { setMessage(""); setView("forgot"); }}>Forgot password?</button>
              <p className="auth-switch">{authMode === "signUp" ? "Already have an account?" : "New to Community Basket?"} <button onClick={() => openAuth(authMode === "signUp" ? "signIn" : "signUp")}>{authMode === "signUp" ? "Log in" : "Create account"}</button></p>
              <p className="form-message" role="status">{message}</p>
            </div>
          </section>
        )}

        {view === "forgot" && (
          <section className="auth-view">
            <div className="auth-card">
              <button className="back-link" onClick={() => openAuth("signIn")}>← Back to log in</button>
              <div className="auth-icon">🔐</div>
              <p className="eyebrow">ACCOUNT RECOVERY</p>
              <h2>Forgot your password?</h2>
              <p className="auth-subtitle">Community Basket will use your one-time recovery code to verify that the account belongs to you, then let you choose a new password.</p>
              <div className="account-status">The username-and-password foundation is being prepared. Recovery-code verification and password reset are not active yet, so we won't pretend this form can recover an account until the secure backend is finished and tested.</div>
              <p className="muted">Never share a recovery code with another person or enter it on a page you don't trust.</p>
            </div>
          </section>
        )}

        {view === "dashboard" && (
          <section className="dashboard">
            <div className="dashboard-heading">
              <div><p className="eyebrow">YOUR LOCAL MARKETPLACE</p><h2>Good things grow<span className="green-period">.</span></h2><p className="muted">{account?.name ? `Welcome, ${account.name}.` : "Fresh finds from the people around you."}</p></div>
              <button className="avatar-button" onClick={() => setView("account")} aria-label="Account">👤</button>
            </div>
            <div className="search-bar"><span aria-hidden="true">⌕</span><input id="product-search" placeholder="Search tomatoes, eggs, greens..." /><button type="button">Search</button></div>
            <div className="quick-actions">
              <button className="quick-action active"><span>⌕</span><b>Find sellers</b></button>
              <button className="quick-action"><span>🧺</span><b>My basket</b></button>
              <button className="quick-action"><span>🛵</span><b>Track order</b></button>
            </div>
            <div className="section-heading"><div><p className="eyebrow">AROUND YOUR AREA</p><h3>Shops near you</h3></div><button className="text-button">See all →</button></div>
            <div className="empty-market"><div className="empty-illustration">🏡</div><h3>Your local shops are on their way</h3><p>Once nearby sellers join Community Basket, you'll see their shops and fresh products here.</p></div>
            <div className="section-heading popular-heading"><div><p className="eyebrow">A LITTLE INSPIRATION</p><h3>Popular essentials</h3></div></div>
            <div className="essentials-grid">
              <div className="essential"><span>🍅</span><b>Tomatoes</b><small>Fresh & local</small></div>
              <div className="essential"><span>🥬</span><b>Leafy greens</b><small>Fresh & local</small></div>
              <div className="essential"><span>🥚</span><b>Eggs</b><small>Fresh & local</small></div>
              <div className="essential"><span>🧅</span><b>Onions</b><small>Fresh & local</small></div>
            </div>
          </section>
        )}

        {view === "account" && (
          <section className="account-panel">
            <div className="auth-card account-card">
              <button className="back-link" onClick={() => setView("dashboard")}>← Back to shops</button>
              <div className="auth-icon">👤</div><p className="eyebrow">YOUR ACCOUNT</p><h2>{account?.name || "Your account"}</h2>
              <p className="muted">Username: {account?.username || "Loading…"}</p>
              <div className="account-status">Seller and delivery partner access requires verification. Recovery-code setup will be shown here when enabled.</div>
              <button className="button button-secondary full-width" onClick={logOut}>Log out</button>
            </div>
          </section>
        )}
        {isLoading && <p className="muted auth-loading">Connecting securely…</p>}
      </main>

      <footer className="site-footer"><span>© {new Date().getFullYear()} Community Basket</span><span>Powered by Waynova Digital</span></footer>
      {message && view !== "auth" && <div className="toast" role="status">{message}</div>}
    </div>
  );
}
