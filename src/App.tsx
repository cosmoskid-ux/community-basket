import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useAuthActions, useAuthToken } from "@convex-dev/auth/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";

type View = "welcome" | "auth" | "dashboard" | "explore" | "basket" | "orders" | "account" | "seller";
type AuthMode = "signUp" | "signIn";
type Category = "Produce" | "Dairy & eggs" | "Pantry" | "Household" | "Other";
const categories: Category[] = ["Produce", "Dairy & eggs", "Pantry", "Household", "Other"];
const categoryEmoji: Record<string, string> = { Produce: "🥬", "Dairy & eggs": "🥚", Pantry: "🛍️", Household: "🧼", Other: "🧺" };

async function optimiseProductImage(file: File): Promise<Blob> {
  if (!("createImageBitmap" in window)) return file;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, width, height);
    const optimised = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.76)
    );
    return optimised ?? file;
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

export default function App() {
  const [view, setView] = useState<View>("welcome");
  const viewStack = useRef<View[]>([]);
  const [authMode, setAuthMode] = useState<AuthMode>("signUp");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("customer");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showListingForm, setShowListingForm] = useState(false);
  const [productTitle, setProductTitle] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const descriptionRef = useRef<HTMLTextAreaElement | null>(null);
  const [productPrice, setProductPrice] = useState("");
  const [productCategory, setProductCategory] = useState<Category>("Produce");
  const [productPhoto, setProductPhoto] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState("");
  const [photoUploadDiagnostic, setPhotoUploadDiagnostic] = useState("");
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [basketItems, setBasketItems] = useState<Record<string, number>>({});
  const basketCount = Object.values(basketItems).reduce((sum, quantity) => sum + quantity, 0);
  const addToBasket = (id: string) => setBasketItems((items) => ({ ...items, [id]: (items[id] ?? 0) + 1 }));
  const changeBasketQuantity = (id: string, quantity: number) => setBasketItems((items) => { const next = { ...items }; if (quantity <= 0) delete next[id]; else next[id] = quantity; return next; });
  const navigate = (nextView: View) => {
    if (nextView === view) return;
    viewStack.current.push(view);
    window.history.pushState({ communityBasket: true }, "");
    setView(nextView);
  };
  const { signIn, signOut } = useAuthActions();
  const { isAuthenticated, isLoading } = useConvexAuth();
  useEffect(() => {
    const handlePopState = () => {
      if (showListingForm) {
        setShowListingForm(false);
        return;
      }
      const previous = viewStack.current.pop();
      if (previous) setView(previous);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [showListingForm]);
  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(""), 3500);
    return () => window.clearTimeout(timeout);
  }, [message]);
  useEffect(() => {
    if (!productPhoto) { setPhotoPreviewUrl(""); return; }
    const url = URL.createObjectURL(productPhoto);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [productPhoto]);
  useEffect(() => {
    if (isAuthenticated && (view === "welcome" || view === "auth")) navigate("dashboard");
  }, [isAuthenticated, view]);
  const submitRoleRequest = useMutation(api.marketplace.requestRole);
  const products = useQuery(api.marketplace.listProducts, isAuthenticated ? {} : "skip");
  const account = useQuery(api.marketplace.currentAccount, isAuthenticated ? {} : "skip");
  const createProduct = useMutation(api.marketplace.createProduct);
  const uploadToken = useAuthToken();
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
    navigate("auth");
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
      navigate("dashboard");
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
    setPhotoUploadDiagnostic("");
    try {
      let imageStorageId: string | undefined;
      if (productPhoto) {
        let optimisedPhoto: Blob;
        try {
          optimisedPhoto = await optimiseProductImage(productPhoto);
        } catch {
          throw new Error("We couldn't prepare that photo. Please choose another image.");
        }

        const convexCloudUrl = import.meta.env.VITE_CONVEX_URL || "https://rightful-iguana-640.eu-west-1.convex.cloud";
        const uploadHost = new URL(convexCloudUrl).hostname.replace(/\.convex\.cloud$/, ".convex.site");
        const uploadUrl = `https://${uploadHost}/uploadProductImage`;
        if (!uploadToken) throw new Error("Your sign-in session needs refreshing. Please sign out and sign in again.");

        let upload: Response;
        try {
          upload = await fetch(uploadUrl, {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${uploadToken}`,
              "Content-Type": optimisedPhoto.type || productPhoto.type || "application/octet-stream"
            },
            body: optimisedPhoto
          });
        } catch (error) {
          const failure = error instanceof Error ? error : new Error(String(error));
          const diagnostic = [
            `Upload request failed: ${failure.name}: ${failure.message || "No browser error message"}`,
            `Destination host: ${uploadHost}`,
            `Page origin: ${window.location.origin}`,
            `Browser online flag: ${navigator.onLine ? "online" : "offline"}`,
            `Photo payload: ${optimisedPhoto.size} bytes (${optimisedPhoto.type || productPhoto.type || "unknown type"})`
          ].join(" · ");
          console.warn("[Community Basket] Photo upload diagnostic", {
            errorName: failure.name,
            errorMessage: failure.message,
            destinationHost: uploadHost,
            pageOrigin: window.location.origin,
            browserOnline: navigator.onLine,
            payloadBytes: optimisedPhoto.size,
            payloadType: optimisedPhoto.type || productPhoto.type || "unknown"
          });
          setPhotoUploadDiagnostic(diagnostic);
          throw new Error("Photo upload couldn't reach storage. Diagnostic details are shown below the photo picker.");
        }
        if (!upload.ok) {
          throw new Error(`Photo storage rejected the image (error ${upload.status}). Please try a smaller photo.`);
        }
        let result: { storageId?: string };
        try {
          result = await upload.json();
        } catch {
          throw new Error("Photo storage returned an invalid response. Please try again.");
        }
        if (!result.storageId) throw new Error("Photo storage didn't confirm the upload. Please try again.");
        imageStorageId = result.storageId;
      }
      await createProduct({ title: productTitle.trim(), description: productDescription.trim(), priceKsh: Number(productPrice), category: productCategory, ...(imageStorageId ? { imageStorageId: imageStorageId as any } : {}) });
      setProductTitle(""); setProductDescription(""); if (descriptionRef.current) descriptionRef.current.style.height = "78px"; setProductPrice(""); setProductCategory("Produce"); setProductPhoto(null); setShowListingForm(false);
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
      viewStack.current = []; setView("welcome"); window.history.replaceState({ communityBasket: true }, "");
      setMessage("You are logged out.");
    } catch {
      setMessage("We couldn't log you out. Please try again.");
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/community-basket/" onClick={(event) => { event.preventDefault(); navigate("welcome"); }} aria-label="Community Basket home">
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
              <button className="back-link" onClick={() => navigate("welcome")}>← Back to welcome</button>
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

        {(view === "dashboard" || view === "explore") && (
          <section className="dashboard">
            <div className="dashboard-heading">
              <div><p className="eyebrow">{view === "explore" ? "DISCOVER YOUR COMMUNITY" : "YOUR LOCAL MARKETPLACE"}</p><h2>{view === "explore" ? "Explore local finds" : <>Good things grow<span className="green-period">.</span></>}</h2><p className="muted">Fresh finds from the people around you.</p></div>
              <button className="avatar-button" onClick={() => navigate("account")} aria-label="Account">👤</button>
            </div>
            {view === "explore" && <div className="market-tools">
              <div className="search-bar"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tomatoes, eggs, greens..." aria-label="Search products" /><button type="button" onClick={() => setActiveCategory("All")}>Search</button></div>
            </div>}

            {view === "dashboard" && <div className="home-welcome-panel">
              <div><span className="home-panel-icon">🧺</span><p className="eyebrow">A MARKET THAT STARTS NEAR YOU</p><h3>What do you need today?</h3><p className="muted">Browse fresh finds from local sellers, then collect everything in your basket.</p></div>
              <button className="button button-primary" onClick={() => navigate("explore")}>Explore products →</button>
            </div>}

            {view === "explore" && <>
            <div className="section-heading"><div><p className="eyebrow">AROUND YOUR AREA</p><h3>Community listings</h3></div><span className="listing-count">{products?.length ?? 0} products</span></div>
            <div className="category-filters">
              {["All", ...categories].map((category) => <button key={category} className={activeCategory === category ? "category-chip selected" : "category-chip"} onClick={() => setActiveCategory(category)}>{category === "All" ? "Everything" : category}</button>)}
            </div>
            {products === undefined ? <div className="empty-market"><div className="empty-illustration">⏳</div><h3>Loading local listings…</h3></div> :
              visibleProducts.length > 0 ? (
                <div className="product-grid">
                  {visibleProducts.map((product: any) => (
                    <article className="product-card" key={product._id}>
                      <div className="product-image">{product.imageUrl ? <img src={product.imageUrl} alt={product.title} /> : <span>{categoryEmoji[product.category] ?? "🧺"}</span>}</div>
                      <div className="product-card-content">
                        <span className="product-category">{product.category}</span><h4>{product.title}</h4>
                        {product.description && <p>{product.description}</p>}
                        <div className="product-card-bottom"><strong>KSh {product.priceKsh.toLocaleString("en-KE")}</strong><small>by {product.sellerName}</small></div>
                        <button className="add-basket-button" onClick={() => addToBasket(product._id)}>＋ Add to basket</button>
                        {account?.subject === product.sellerId && <button className="remove-listing" onClick={() => removeProduct(product._id)}>Remove listing</button>}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-market"><div className="empty-illustration">🧺</div><h3>{search || activeCategory !== "All" ? "No matching products yet" : "Your marketplace is ready"}</h3><p>{search || activeCategory !== "All" ? "Try another search or category." : "Be among the first to add a product to your community marketplace."}</p><button className="text-button" onClick={() => setShowListingForm(true)}>Add the first product →</button></div>
              )}
            </>}
            {view === "dashboard" && <div className="home-recent-section">
              <div className="section-heading"><div><p className="eyebrow">FRESH FROM YOUR COMMUNITY</p><h3>Recently listed</h3></div><button className="text-button" onClick={() => navigate("explore")}>See all →</button></div>
              {products === undefined ? <div className="empty-market">Loading local finds…</div> : products.length ? <div className="product-grid">{products.slice(0,4).map((product: any) => <article className="product-card" key={product._id}><div className="product-image">{product.imageUrl ? <img src={product.imageUrl} alt={product.title}/> : <span>{categoryEmoji[product.category] ?? "🧺"}</span>}</div><div className="product-card-content"><span className="product-category">{product.category}</span><h4>{product.title}</h4><div className="product-card-bottom"><strong>KSh {product.priceKsh.toLocaleString("en-KE")}</strong><small>by {product.sellerName}</small></div><button className="add-basket-button" onClick={() => addToBasket(product._id)}>＋ Add to basket</button></div></article>)}</div> : <div className="empty-market"><div className="empty-illustration">🧺</div><h3>Your marketplace is ready</h3><p>Local products will appear here as sellers add them.</p><button className="text-button" onClick={() => navigate("explore")}>Explore marketplace →</button></div>}
            </div>}
            {view === "dashboard" && <>
            <div className="section-heading popular-heading"><div><p className="eyebrow">A LITTLE INSPIRATION</p><h3>Popular essentials</h3></div></div>
            <div className="essentials-grid">
              <div className="essential"><span>🍅</span><b>Tomatoes</b><small>Fresh & local</small></div>
              <div className="essential"><span>🥬</span><b>Leafy greens</b><small>Fresh & local</small></div>
              <div className="essential"><span>🥚</span><b>Eggs</b><small>Fresh & local</small></div>
              <div className="essential"><span>🧅</span><b>Onions</b><small>Fresh & local</small></div>
            </div>
            </>}
          </section>
        )}


        {view === "basket" && (
          <section className="dashboard simple-page">
            <p className="eyebrow">YOUR SHOPPING</p><h2 className="page-title">Your basket<span className="green-period">.</span></h2>
            <p className="muted">Products you've added while browsing this session.</p>
            {products === undefined ? <div className="empty-market">Loading your basket…</div> : Object.entries(basketItems).length === 0 ? <div className="empty-market"><div className="empty-illustration">🧺</div><h3>Your basket is waiting</h3><p>Explore local products and tap “Add to basket” to collect your favourites.</p><button className="text-button" onClick={() => navigate("explore")}>Explore products →</button></div> : <div className="basket-list">{Object.entries(basketItems).map(([id, quantity]) => { const product = products.find((item: any) => item._id === id); if (!product) return null; return <article className="basket-row" key={id}><div className="basket-item-image">{product.imageUrl ? <img src={product.imageUrl} alt="" /> : categoryEmoji[product.category] ?? "🧺"}</div><div className="basket-item-info"><b>{product.title}</b><small>KSh {product.priceKsh.toLocaleString("en-KE")} · {product.sellerName}</small><div className="quantity-controls"><button onClick={() => changeBasketQuantity(id, quantity - 1)}>−</button><span>{quantity}</span><button onClick={() => changeBasketQuantity(id, quantity + 1)}>＋</button></div></div><strong>KSh {(product.priceKsh * quantity).toLocaleString("en-KE")}</strong></article>; })}<div className="basket-total"><span>Estimated total</span><b>KSh {Object.entries(basketItems).reduce((sum,[id,q])=>{const p=products.find((item:any)=>item._id===id);return sum+(p?p.priceKsh*q:0)},0).toLocaleString("en-KE")}</b></div><p className="form-hint">Checkout and order placement will be added in a later update.</p></div>}
          </section>
        )}
        {view === "orders" && (
          <section className="dashboard simple-page"><p className="eyebrow">PURCHASES</p><h2 className="page-title">Your orders<span className="green-period">.</span></h2><div className="empty-market"><div className="empty-illustration">📦</div><h3>Order history is coming next</h3><p>Once checkout is available, your active and previous orders will appear here.</p><button className="text-button" onClick={() => navigate("explore")}>Continue exploring →</button></div></section>
        )}
        {view === "seller" && (
          <section className="dashboard simple-page">
            <button className="back-link" onClick={() => navigate("account")}>← Back to profile</button><p className="eyebrow">SELLER SPACE</p><h2 className="page-title">Seller dashboard<span className="green-period">.</span></h2><p className="muted">Manage the products you've listed on Community Basket.</p>
            {showListingForm && (
              <form className="listing-form" onSubmit={submitProduct}>
                <div className="listing-form-heading"><div><p className="eyebrow">SELL LOCALLY</p><h3>Add a product</h3></div><span>🧺</span></div>
                <label>Product name<input value={productTitle} onChange={(event) => setProductTitle(event.target.value)} placeholder="e.g. Fresh tomatoes" minLength={2} maxLength={70} required /></label>
                <div className="form-two-columns">
                  <label>Price (KSh)<input type="number" inputMode="decimal" min="1" max="10000000" step="1" value={productPrice} onChange={(event) => setProductPrice(event.target.value)} placeholder="e.g. 120" required /></label>
                  <label>Category<select value={productCategory} onChange={(event) => setProductCategory(event.target.value as Category)}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
                </div>
                <label>Description <span className="optional-label">Optional</span><textarea value={productDescription} ref={descriptionRef} onChange={(event) => { setProductDescription(event.target.value); event.target.style.height = "78px"; event.target.style.height = `${Math.min(event.target.scrollHeight, 240)}px`; }} placeholder="Tell buyers a little about this product…" maxLength={500} rows={1} /></label>
                <div className="photo-field">
                  <div className="photo-field-heading"><span>Product photo</span><span className="optional-label">Optional · JPG, PNG or WebP, up to 20 MB</span></div>
                  <label className={productPhoto ? "photo-preview has-photo" : "photo-preview"}>
                    {photoPreviewUrl ? <img src={photoPreviewUrl} alt="Selected product preview" /> : <span className="gallery-prompt"><span className="gallery-icon" aria-hidden="true">▧</span><b>Tap to upload image</b><small>Choose a photo from your gallery</small></span>}
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setProductPhoto(event.target.files?.[0] ?? null)} />
                  </label>
                  {productPhoto && <div className="photo-selected-row"><span>✓ {productPhoto.name}</span><button type="button" onClick={() => setProductPhoto(null)}>Remove photo</button></div>}
                  {photoUploadDiagnostic && <p className="form-hint" role="alert">{photoUploadDiagnostic}</p>}
                </div>
                <button className="button button-primary full-width" type="submit" disabled={busy || (productPhoto !== null && (!productPhoto.type.startsWith("image/") || productPhoto.size > 20 * 1024 * 1024))}>{busy ? "Publishing…" : "Publish product →"}</button>
                <p className="form-hint">Your listing will be visible to signed-in Community Basket members.</p>
              </form>
            )}
            <div className="seller-summary"><div><span>My listed products</span><b>{products?.filter((p: any) => p.sellerId === account?.subject).length ?? 0}</b></div><div><span>Your marketplace</span><b>Local community</b></div></div>
            <button className="button button-primary" onClick={() => setShowListingForm((open) => !open)}>{showListingForm ? "Close form" : "＋ Add a product"}</button>
            <div className="section-heading"><div><p className="eyebrow">YOUR SHOP</p><h3>My products</h3></div></div>
            {products === undefined ? <div className="empty-market">Loading your products…</div> : products.filter((p: any) => p.sellerId === account?.subject).length ? <div className="product-grid">{products.filter((p: any) => p.sellerId === account?.subject).map((product: any) => <article className="product-card" key={product._id}><div className="product-image">{product.imageUrl ? <img src={product.imageUrl} alt={product.title}/> : <span>{categoryEmoji[product.category] ?? "🧺"}</span>}</div><div className="product-card-content"><span className="product-category">{product.category}</span><h4>{product.title}</h4><div className="product-card-bottom"><strong>KSh {product.priceKsh.toLocaleString("en-KE")}</strong></div><button className="remove-listing" onClick={() => removeProduct(product._id)}>Remove listing</button></div></article>)}</div> : <div className="empty-market"><div className="empty-illustration">🧺</div><h3>Your shop is ready to grow</h3><p>Your products will appear here after you publish them.</p><button className="text-button" onClick={() => setShowListingForm(true)}>List your first product →</button></div>}
          </section>
        )}
        {view === "account" && (
          <section className="account-panel">
            <div className="auth-card account-card">
              <button className="back-link" onClick={() => navigate("dashboard")}>← Back to shops</button>
              <div className="auth-icon">👤</div><p className="eyebrow">YOUR ACCOUNT</p><h2>{account?.name || "Your Community Basket account"}</h2>
              <p className="muted">{account?.email || "Your sign-in is securely managed by Convex."}</p>
              <div className="account-status">Your marketplace tools and personal settings live here.</div>
              <button className="button button-primary full-width" onClick={() => navigate("seller")}>🧺 Open Seller Dashboard</button>
              <button className="button button-secondary full-width" onClick={logOut}>Log out</button>
            </div>
          </section>
        )}
        {isLoading && <p className="muted auth-loading">Connecting securely…</p>}
      </main>


      {isAuthenticated && !isLoading && !["welcome","auth"].includes(view) && <nav className="navigation-dock" aria-label="Main navigation">
        <button className={view === "dashboard" ? "dock-item active" : "dock-item"} onClick={() => navigate("dashboard")}><span>⌂</span><small>Home</small></button>
        <button className={view === "explore" ? "dock-item active" : "dock-item"} onClick={() => navigate("explore")}><span>⌕</span><small>Explore</small></button>
        <button className={view === "basket" ? "dock-item active" : "dock-item"} onClick={() => navigate("basket")}><span className="dock-icon-wrap">🧺{basketCount > 0 && <i>{basketCount}</i>}</span><small>Basket</small></button>
        <button className={view === "orders" ? "dock-item active" : "dock-item"} onClick={() => navigate("orders")}><span>▤</span><small>Orders</small></button>
        <button className={["account","seller"].includes(view) ? "dock-item active" : "dock-item"} onClick={() => navigate("account")}><span>♙</span><small>Profile</small></button>
      </nav>}
      <footer className="site-footer"><span>© {new Date().getFullYear()} Community Basket</span><span>Powered by Waynova Digital</span></footer>
      {message && view !== "auth" && <div className="toast" role="status">{message}</div>}
    </div>
  );
}