import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";

type View = "welcome" | "auth" | "dashboard" | "account";
type AuthMode = "signUp" | "signIn";
type Category = "Produce" | "Dairy & eggs" | "Pantry" | "Household" | "Other";
const categories: Category[] = ["Produce", "Dairy & eggs", "Pantry", "Household", "Other"];
const categoryEmoji: Record<string, string> = { Produce: "🥬", "Dairy & eggs": "🥚", Pantry: "🛍️", Household: "🧼", Other: "🧺" };

export default function App() {
  const [view, setView] = useState<View>("welcome");
  const [authMode, setAuthMode] = useState<AuthMode>("signUp");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("customer");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showListingForm, setShowListingForm] = useState(false);
  const [productTitle, setProductTitle] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productCategory, setProductCategory] = useState<Category>("Produce");
  const [productPhoto, setProductPhoto] = useState<File | null>(null);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const { signIn, signOut } = useAuthActions();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const submitRoleRequest = useMutation(api.marketplace.requestRole);
  const products = useQuery(api.marketplace.listProducts, isAuthenticated ? {} : "skip");
  const account = useQuery(api.marketplace.currentAccount, isAuthenticated ? {} : "skip");
  const createProduct = useMutation(api.marketplace.createProduct);
  const generateUploadUrl = useMutation(api.marketplace.generateProductUploadUrl);
  const deleteProduct = useMutation(api.marketplace.deleteProduct);
  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (products ?? []).filter((product: any) => {
      const textMatches = !term || product.title.toLowerCase().includes(term) || product.description.toLowerCase().includes(term) || product.category.toLowerCase().includes(term);
      return textMatches && (activeCategory === "All" || product.category === activeCategory);
    });
  }, [products, search, activeCategory]);

  const openAuth = (mode: AuthMode) => {
    setAuthMode(mode);
    setMessage("");
    setView("auth");
  };

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const formData = new FormData(event.currentTarget);
    formData.set("flow", authMode);
    if (authMode === "signUp") formData.set("name", fullName);
    try {
      await signIn("password", formData);
      if (authMode === "signUp" && role !== "customer") {
        await submitRoleRequest({ requestedRole: role as "seller" | "delivery_partner" });
      }
      setMessage(authMode === "signUp" ? "Your account has been created." : "Welcome back.");
      setView("dashboard");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We couldn't complete that request. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      let imageStorageId: string | undefined;
      if (productPhoto) {
        const uploadUrl = await generateUploadUrl({});
        const upload = await fetch(uploadUrl, { method: "POST", headers: { "Content-Type": productPhoto.type }, body: productPhoto });
        if (!upload.ok) throw new Error("The photo upload failed. Please try again.");
        const result = await upload.json();
        imageStorageId = result.storageId;
      }
      await createProduct({ title: productTitle.trim(), description: productDescription.trim(), priceKsh: Number(productPrice), category: productCategory, ...(imageStorageId ? { imageStorageId: imageStorageId as any } : {}) });
      setProductTitle(""); setProductDescription(""); setProductPrice(""); setProductCategory("Produce"); setProductPhoto(null); setShowListingForm(false);
      setMessage("Your product is now listed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We couldn't publish that listing.");
    } finally { setBusy(false); }
  }

  async function removeProduct(productId: any) {
    if (!window.confirm("Remove this product listing?")) return;
    try { await deleteProduct({ productId }); setMessage("Your listing has been removed."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "We couldn't remove that listing."); }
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

  if (isAuthenticated && (view === "welcome" || view === "auth")) {
    setView("dashboard");
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/community-basket/" onClick={(event) => { event.preventDefault(); setView("welcome"); }} aria-label="Community Basket home">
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
              <p className="auth-subtitle">{authMode === "signUp" ? "A few details and you're ready to explore local shops." : "Log in to continue shopping with your neighbourhood."}</p>
              <form onSubmit={submitAuth}>
                {authMode === "signUp" && <label>Your name<input name="name" autoComplete="name" placeholder="e.g. Alex Kamau" required value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>}
                <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required /></label>
                <label>Password<input name="password" type="password" autoComplete={authMode === "signUp" ? "new-password" : "current-password"} minLength={8} placeholder="At least 8 characters" required /></label>
                {authMode === "signUp" && <label>I want to join as<select name="requestedRole" value={role} onChange={(event) => setRole(event.target.value)}><option value="customer">Customer</option><option value="seller">Seller — apply to open a shop</option><option value="delivery_partner">Delivery partner — apply to deliver</option></select></label>}
                <button className="button button-primary full-width" type="submit" disabled={busy}>{busy ? "Please wait…" : authMode === "signUp" ? "Create account →" : "Log in →"}</button>
              </form>
              <p className="auth-switch">{authMode === "signUp" ? "Already have an account?" : "New to Community Basket?"} <button onClick={() => openAuth(authMode === "signUp" ? "signIn" : "signUp")}>{authMode === "signUp" ? "Log in" : "Create account"}</button></p>
              <p className="form-message" role="status">{message}</p>
            </div>
          </section>
        )}

        {view === "dashboard" && (
          <section className="dashboard">
            <div className="dashboard-heading">
              <div><p className="eyebrow">YOUR LOCAL MARKETPLACE</p><h2>Good things grow<span className="green-period">.</span></h2><p className="muted">Fresh finds from the people around you.</p></div>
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
              <div className="auth-icon">👤</div><p className="eyebrow">YOUR ACCOUNT</p><h2>Your Community Basket account</h2>
              <p className="muted">Your sign-in is securely managed by Convex.</p>
              <div className="account-status">Seller and delivery partner access requires verification.</div>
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