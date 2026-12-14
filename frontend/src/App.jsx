import { useEffect, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  CloudSun,
  Heart,
  ImagePlus,
  LogOut,
  Menu,
  Mic2,
  Plus,
  PhoneCall,
  PhoneOff,
  Search,
  Shirt,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { API_ORIGIN, api, assistantChat, imageAsDataUrl, mediaObjectUrl, protectedAudioUrl, searchInspiration } from "./api.js";

const navigation = [
  ["Explore", "home"],
  ["Style me", "style"],
  ["Outfit check", "check"],
  ["Pinterest inspo", "inspo"],
  ["My wardrobe", "wardrobe"],
  ["Saved looks", "saved"],
];
const modes = ["Bestie", "Brutal", "Stylist"];
const occasions = ["Casual Hangout", "College / Class", "Wedding / Reception", "Date / Dinner", "Formal / Interview"];
const aesthetics = ["Soft tailoring", "Quiet luxury", "Indo-western", "Minimalist", "Street editorial", "Romantic"];
const retailers = ["Myntra", "Ajio", "Savana", "Zara", "H&M"];

function readSession() {
  try {
    return JSON.parse(localStorage.getItem("jarvis-session") || "null");
  } catch {
    return null;
  }
}

function speakWithBrowser(text) {
  if (!text || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-IN";
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
}

function App() {
  const [session, setSession] = useState(readSession);
  const [page, setPage] = useState("home");
  const [notice, setNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [userProfile, setUserProfile] = useState(null);
  const [profileVersion, setProfileVersion] = useState(0);
  const [uiCommand, setUiCommand] = useState(null);
  const [guideRequest, setGuideRequest] = useState(null);
  const [narrationEvent, setNarrationEvent] = useState(null);
  const eventSequence = useRef(0);

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const searchParams = new URLSearchParams(window.location.search);
    const token = hashParams.get("token") || searchParams.get("token");
    const error = hashParams.get("error") || searchParams.get("error");

    if (token) {
      const nextSession = { access_token: token, token_type: "bearer" };
      localStorage.setItem("jarvis-session", JSON.stringify(nextSession));
      setSession(nextSession);
      setPage("home");
    } else if (error) {
      setNotice(error.replace(/\+/g, " "));
    }

    if (token || error) {
      hashParams.delete("token");
      hashParams.delete("error");
      searchParams.delete("token");
      searchParams.delete("error");
      const nextHash = hashParams.toString();
      const nextSearch = searchParams.toString();
      window.history.replaceState(
        {},
        "",
        `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${nextHash ? `#${nextHash}` : ""}`,
      );
    }
  }, []);

  useEffect(() => {
    if (!session?.access_token) {
      setUserProfile(null);
      return;
    }
    api("/api/profile", { token: session.access_token }).then(setUserProfile).catch((reason) => setNotice(reason.message));
  }, [session?.access_token, profileVersion]);

  function signIn(nextSession) {
    localStorage.setItem("jarvis-session", JSON.stringify(nextSession));
    setSession(nextSession);
    setPage("home");
  }

  function signOut() {
    if (session?.access_token) api("/api/auth/logout", { method: "POST", token: session.access_token }).catch(() => {});
    localStorage.removeItem("jarvis-session");
    setSession(null);
    setUserProfile(null);
  }

  function nextEventId() {
    eventSequence.current += 1;
    return eventSequence.current;
  }

  function guideMe(prompt) {
    setGuideRequest({ id: nextEventId(), prompt });
  }

  async function applyAssistantAction(action, context = {}) {
    if (!action || action.type === "NONE") return;
    const params = action.params || {};
    if (action.type === "NAVIGATE") {
      if (navigation.some(([, target]) => target === action.target_tab) || action.target_tab === "profile") setPage(action.target_tab);
      return;
    }
    if (action.type === "AUTO_STYLE_ME") {
      setPage("style");
      setUiCommand({ id: nextEventId(), type: action.type, params });
      return;
    }
    if (action.type === "PROMPT_UPLOAD") {
      setPage("check");
      setUiCommand({ id: nextEventId(), type: action.type, params, image_base64: context.image_base64 });
      return;
    }
    if (action.type === "UPDATE_PROFILE") {
      const updates = {};
      if (params.location) updates.city = params.location;
      if (params.occasion) updates.preferred_occasion = params.occasion;
      if (params.aesthetic) updates.preferred_aesthetic = params.aesthetic;
      if (params.budget) updates.budget_inr = params.budget;
      if (!Object.keys(updates).length) return;
      const updatedProfile = await api("/api/profile", { method: "PUT", token: session.access_token, body: updates });
      setUserProfile(updatedProfile);
      setProfileVersion((version) => version + 1);
      setPage("profile");
      setNotice("Jessica updated your style file.");
    }
  }

  function narrateResult(result) {
    setNarrationEvent({ id: nextEventId(), result });
  }

  function markUiCommandHandled(id) {
    setUiCommand((current) => current?.id === id ? null : current);
  }

  if (!session?.access_token) {
    return <AuthScreen onSignIn={signIn} />;
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <button className="brand" onClick={() => setPage("home")} aria-label="JARVIS home">JARVIS<span>®</span></button>
        <nav className="desktop-nav" aria-label="Main navigation">
          {navigation.map(([label, target]) => (
            <button key={target} className={page === target ? "nav-link active" : "nav-link"} onClick={() => setPage(target)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <button className="header-icon" aria-label="Search styles" onClick={() => setPage("style")}><Search size={17} /></button>
          <button className="profile-button" onClick={() => setPage("profile")} aria-label="Open profile">{session.user?.email?.[0]?.toUpperCase() || "J"}</button>
          <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? "Close navigation" : "Open navigation"}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
        {menuOpen && <nav className="mobile-nav" aria-label="Mobile navigation">{[...navigation, ["Profile", "profile"]].map(([label, target]) => <button key={target} className={page === target ? "mobile-nav-link active" : "mobile-nav-link"} onClick={() => { setPage(target); setMenuOpen(false); }}>{label}<ArrowUpRight size={14} /></button>)}</nav>}
      </header>
      <main>
        {page === "home" && <HomeView go={setPage} token={session.access_token} onGuideMe={() => guideMe("Guide me through building an outfit one step at a time. Start by asking what occasion I am dressing for, and do not generate a look until I say I am ready.")} />}
        {page === "style" && <StyleView token={session.access_token} notify={setNotice} uiCommand={uiCommand?.type === "AUTO_STYLE_ME" ? uiCommand : null} onUiCommandHandled={markUiCommandHandled} onGuideMe={() => guideMe("Guide me through the Style Me process one decision at a time. Begin by asking what occasion I am dressing for, then help me choose an aesthetic and budget. Do not generate until I am ready.")} onNarrate={narrateResult} />}
        {page === "check" && <OutfitCheckView token={session.access_token} uiCommand={uiCommand?.type === "PROMPT_UPLOAD" ? uiCommand : null} onUiCommandHandled={markUiCommandHandled} />}
        {page === "inspo" && <InspirationView token={session.access_token} />}
        {page === "wardrobe" && <WardrobeView token={session.access_token} />}
        {page === "saved" && <SavedLooksView token={session.access_token} />}
        {page === "profile" && <ProfileView token={session.access_token} email={session.user?.email} profileVersion={profileVersion} onProfileSaved={setUserProfile} onSignOut={signOut} />}
      </main>
      <footer className="site-footer">
        <span>JARVIS® — DRESS LIKE YOU MEAN IT.</span>
        <span>Made for your real life, not the algorithm.</span>
        <button onClick={() => setPage("profile")}>Your profile <ArrowUpRight size={13} /></button>
      </footer>
      {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={14} /></button></div>}
      <JessicaConcierge token={session.access_token} currentTab={page} userProfile={userProfile} onAction={applyAssistantAction} guideRequest={guideRequest} narrationEvent={narrationEvent} />
    </div>
  );
}

function AuthScreen({ onSignIn }) {
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (register && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await api(register ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        body: { email: email.trim().toLowerCase(), password },
      });
      onSignIn(result);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-header"><span className="brand">JARVIS<span>®</span></span><span>YOUR PERSONAL STYLIST</span></header>
      <div className="auth-layout">
        <div className="auth-copy">
          <p className="eyebrow">STYLE, WITH A POINT OF VIEW</p>
          <h1>Wear what<br /><em>feels like you.</em></h1>
          <p>Your women's personal stylist, wardrobe archive, and shopping accomplice — all in one place.</p>
          <div className="auth-orbit"><div className="orbit-orb" /><div className="orbit-ring" /><span>THE JARVIS<br />STYLE UNIVERSE</span></div>
        </div>
        <form className="auth-card" onSubmit={submit}>
          <p className="eyebrow">{register ? "START YOUR STYLE FILE" : "WELCOME BACK"}</p>
          <h2>{register ? "Make it personal." : "Your style awaits."}</h2>
          <label>Email address<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
          <label>Password<input type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 8 : undefined} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder={register ? "At least 8 characters" : "Your password"} /></label>
          {register && <label>Confirm password<input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Re-enter your password" /></label>}
          {error && <p className="error-text" role="alert">{error}</p>}
          <button className="button button-primary full-width" type="submit" disabled={busy}>{busy ? "One moment…" : register ? "CREATE YOUR ACCOUNT" : "SIGN IN"} <ArrowRight size={15} /></button>
          <div className="auth-divider"><span>OR CONTINUE WITH</span></div>
          <button
            className="google-login-button full-width"
            type="button"
            onClick={() => { window.location.href = `${API_ORIGIN}/api/auth/google/login`; }}
          >
            Continue with Google
            <ArrowRight size={15} />
          </button>
          <p className="auth-switch">{register ? "Already have a style file?" : "New around here?"} <button type="button" onClick={() => { setRegister(!register); setConfirmPassword(""); setError(""); }}>{register ? "Sign in" : "Create an account"}</button></p>
          <p className="microcopy">Your profile and wardrobe are private to your account.</p>
        </form>
      </div>
      <p className="auth-footnote">JARVIS · STYLE IS PERSONAL. SO IS YOUR DATA.</p>
    </div>
  );
}

function HomeView({ go, token, onGuideMe }) {
  const [looks, setLooks] = useState([]);
  const [profile, setProfile] = useState(null);
  const carouselRef = useRef(null);
  useEffect(() => {
    api("/api/saved-looks", { token }).then((result) => setLooks(result.looks.slice(0, 3))).catch(() => {});
    api("/api/profile", { token }).then(setProfile).catch(() => {});
  }, [token]);
  return (
    <>
      <section className="hero-section">
        <div className="hero-topline"><span>THE PERSONAL STYLE STUDIO</span><span>ISSUE Nº 01 — {(profile?.city || "CHENNAI, IN").toUpperCase()}</span></div>
        <div className="hero-title-wrap">
          <h1 className="hero-title">YOUR STYLE,<br /><span>YOUR RULES.</span></h1>
          <p className="hero-side-note">A little instinct.<br />A lot of intention.<br /><b>Always you.</b></p>
        </div>
        <div className="hero-stage">
          <div className="hero-visual" aria-label="Illustrative editorial chrome fashion artwork">
            <div className="chrome-disc" /><div className="fashion-sculpture"><i /><i /><i /></div><div className="wine-petal" />
            <div className="visual-tag"><Sparkles size={12} /> CAMPAIGN ART · ILLUSTRATIVE</div>
          </div>
          <div className="hero-caption"><span>01 / DRESS FOR YOURSELF</span><span>NOT A TREND. A POINT OF VIEW.</span></div>
          <button className="hero-cta button button-primary" onClick={() => go("style")}>FIND YOUR NEXT LOOK <ArrowUpRight size={16} /></button>
        </div>
        <div className="hero-bottom">
          <p>Meet the stylist who gets your weather, your wallet, and your whole vibe.</p>
          <div className="hero-links"><button className="text-link" onClick={onGuideMe}>GUIDE ME THROUGH THIS <Mic2 size={15} /></button><button className="text-link" onClick={() => go("check")}>LET'S TALK OUTFITS <ArrowDownRight size={15} /></button></div>
        </div>
      </section>
      <section className="feature-band">
        <div className="feature-heading"><span className="eyebrow light">YOUR STYLE DESK</span><h2>NEW<br /><em>perspectives.</em></h2></div>
        <div className="feature-products" ref={carouselRef}>
          {looks.length ? looks.map((entry, index) => {
            const look = entry.look || {};
            return <article className="home-look-card" key={entry.id}>
              <img src={look.image_url} alt={look.title || look.name || entry.title} loading="lazy" />
              <div className="home-look-copy">
                <span className="feature-number">SAVED LOOK / {String(index + 1).padStart(2, "0")}</span>
                <h3>{entry.title || look.name}</h3>
                <strong>₹{Number(look.total_price_inr || 0).toLocaleString("en-IN")}</strong>
                <div className="home-look-items">{(look.items || []).map((item, itemIndex) => <div key={`${item.name}-${itemIndex}`}><span>{item.name}</span><b>₹{Number(item.price_inr || 0).toLocaleString("en-IN")}</b><nav>{retailers.map((shop) => <a key={shop} href={item.shopping_links?.[shop]} target="_blank" rel="noreferrer">{shop}</a>)}</nav></div>)}</div>
                <a className="home-look-link" href={look.source_url || `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(look.name || entry.title || "fashion outfit")}`} target="_blank" rel="noreferrer">VIEW ON PINTEREST / INSPO <ArrowUpRight size={12} /></a>
              </div>
            </article>;
          }) : [
            ["01", "The outfit check", "Honest notes. Helpful energy.", "check", "product-wine"],
            ["02", "The style edit", "Three looks. Your budget.", "style", "product-cream"],
            ["03", "The wardrobe file", "Your pieces, better together.", "wardrobe", "product-ink"],
            ["04", "The inspiration board", "Keep what moves you.", "inspo", "product-cream"],
            ["05", "Your saved looks", "A style file worth keeping.", "saved", "product-wine"],
          ].map(([number, title, caption, target, tone]) => (
            <button className="feature-product" key={number} onClick={() => go(target)}>
              <span className="feature-number">{number} / JARVIS STUDIO</span>
              <div className={`product-art ${tone}`}><div className="product-shape"><Shirt size={50} strokeWidth={0.75} /></div><ArrowUpRight size={17} className="product-arrow" /></div>
              <span className="feature-product-title">{title}</span><span className="feature-product-caption">{caption}</span>
            </button>
          ))}
        </div>
        <div className="carousel-arrows"><button aria-label="Previous features" onClick={() => carouselRef.current?.scrollBy({ left: -carouselRef.current.clientWidth / 3, behavior: "smooth" })}><ArrowLeft size={16} /></button><button aria-label="Next features" onClick={() => carouselRef.current?.scrollBy({ left: carouselRef.current.clientWidth / 3, behavior: "smooth" })}><ArrowRight size={16} /></button><span>01 — 05</span></div>
      </section>
      <section className="manifesto-section">
        <div className="manifesto-copy">
          <span className="eyebrow">A NOTE FROM YOUR STYLIST</span>
          <h2>Getting dressed<br />should feel like<br /><em>coming home.</em></h2>
          <p>No rules to memorise. No closet full of things you never wear. Just thoughtful, weather-aware outfit ideas that meet your actual life — and a best friend who'll tell you when the shoes are doing too much.</p>
          <button className="text-link" onClick={() => go("profile")}>MAKE IT PERSONAL <ArrowUpRight size={15} /></button>
        </div>
        <div className="manifesto-art" aria-label="Illustrative fashion collage">
          <div className="collage-card collage-tall"><span>THE SHAPE OF<br />A GOOD IDEA</span><div className="collage-silhouette" /></div>
          <div className="collage-card collage-small"><div className="collage-orbit" /><span>FORM / FEEL</span></div>
          <div className="collage-word">JARVIS</div>
          <span className="art-credit">EDITORIAL ARTWORK · VISUAL PLACEHOLDER</span>
        </div>
      </section>
      <section className="saved-strip">
        <div className="saved-strip-head"><div><span className="eyebrow">YOUR LITTLE BLACK BOOK</span><h2>Saved with <em>intention.</em></h2></div><button className="text-link" onClick={() => go("saved")}>VIEW ALL <ArrowUpRight size={15} /></button></div>
        {looks.length ? <div className="saved-mini-grid">{looks.map((entry) => <div className="saved-mini-card" key={entry.id}><span>{entry.title}</span><p>{entry.look?.aesthetic || entry.look?.name || "Your saved style moment"}</p></div>)}</div> : <div className="empty-inline"><Bookmark size={18} /><span>Your favourite looks will live here.</span><button onClick={() => go("style")}>Create your first look <ArrowRight size={14} /></button></div>}
      </section>
    </>
  );
}

function StyleView({ token, notify, uiCommand, onUiCommandHandled, onGuideMe, onNarrate }) {
  const [occasion, setOccasion] = useState(occasions[0]);
  const [aesthetic, setAesthetic] = useState(aesthetics[0]);
  const [budget, setBudget] = useState(2500);
  const [city, setCity] = useState("Chennai, IN");
  const [weather, setWeather] = useState("Hot & humid");
  const [preferences, setPreferences] = useState("");
  const [looks, setLooks] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const handledCommand = useRef(null);

  async function runGeneration(filters) {
    setBusy(true);
    setError("");
    setLooks([]);
    try {
      const request = {
        occasion: filters.occasion,
        aesthetic: filters.aesthetic,
        budget_inr: Number(filters.budget),
        city: filters.city,
        weather: filters.weather,
        preferences: filters.preferences || undefined,
      };
      const result = await api("/api/style-me", { method: "POST", token, body: request });
      setLooks(result.looks);
      onNarrate({ kind: "style", looks: result.looks, occasion: request.occasion, budget_inr: request.budget_inr });
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!uiCommand || handledCommand.current === uiCommand.id) return;
    handledCommand.current = uiCommand.id;
    const params = uiCommand.params || {};
    const filters = {
      occasion: params.occasion || occasion,
      aesthetic: params.aesthetic || aesthetic,
      budget: params.budget || budget,
      city: params.location || city,
      weather,
      preferences,
    };
    setOccasion(filters.occasion);
    setAesthetic(filters.aesthetic);
    setBudget(Number(filters.budget));
    setCity(filters.city);
    onUiCommandHandled(uiCommand.id);
    runGeneration(filters);
  }, [uiCommand?.id, token]);

  async function generate(event) {
    event.preventDefault();
    await runGeneration({ occasion, aesthetic, budget, city, weather, preferences });
  }

  async function save(look) {
    try {
      await api("/api/saved-looks", { method: "POST", token, body: { title: look.name, look } });
      notify("Look saved to your style file.");
    } catch (reason) {
      setError(reason.message);
    }
  }

  return (
    <section className="workspace-view">
      <PageIntro eyebrow="THE JARVIS STYLE DESK / 01" title={<>Let's find your<br /><em>next favourite.</em></>} description="A thoughtful edit for the moment you're dressing for — made for your weather, your taste, and the number you actually want to spend." />
      <button className="guide-button" onClick={onGuideMe}><Mic2 size={15} /> GUIDE ME THROUGH THIS <ArrowRight size={14} /></button>
      <div className="style-layout">
        <form className="style-form" onSubmit={generate}>
          <div className="form-section-title"><span>01</span><h3>Set the scene</h3></div>
          <label>THE OCCASION<select value={occasion} onChange={(event) => setOccasion(event.target.value)}>{!occasions.includes(occasion) && <option>{occasion}</option>}{occasions.map((value) => <option key={value}>{value}</option>)}</select><ChevronDown size={16} /></label>
          <label>YOUR AESTHETIC<select value={aesthetic} onChange={(event) => setAesthetic(event.target.value)}>{!aesthetics.includes(aesthetic) && <option>{aesthetic}</option>}{aesthetics.map((value) => <option key={value}>{value}</option>)}</select><ChevronDown size={16} /></label>
          <div className="form-section-title form-section-spaced"><span>02</span><h3>Set your budget</h3></div>
          <label className="budget-label">MAXIMUM SPEND <strong>₹{Number(budget).toLocaleString("en-IN")}</strong></label>
          <input className="range-input" aria-label="Maximum budget in rupees" type="range" min="500" max="50000" step="500" value={budget} onChange={(event) => setBudget(event.target.value)} />
          <div className="range-ends"><span>₹500</span><span>₹50,000</span></div>
          <div className="form-section-title form-section-spaced"><span>03</span><h3>Dress for your day</h3></div>
          <div className="inline-fields"><label>YOUR CITY<input value={city} onChange={(event) => setCity(event.target.value)} /></label><label>THE WEATHER<input value={weather} onChange={(event) => setWeather(event.target.value)} /></label></div>
          <label>FIT OR STYLE NOTES<input value={preferences} onChange={(event) => setPreferences(event.target.value)} placeholder="e.g. I love a defined waist…" /></label>
          {error && <p className="error-text" role="alert">{error}</p>}
          <button className="button button-primary full-width" type="submit" disabled={busy}>{busy ? "YOUR EDIT IS COMING TOGETHER…" : "BUILD MY THREE-LOOK EDIT"} {busy ? <span className="spinner" /> : <Sparkles size={16} />}</button>
          <p className="form-note"><CloudSun size={14} /> Prices are AI-generated estimates. Verify retailer price and availability.</p>
        </form>
        <div className="style-results">
          {looks.length ? looks.map((look, index) => <LookCard key={look.id} look={look} index={index} onSave={save} />) : <div className="results-empty"><div className="results-number">01—03</div><div className="results-art"><div className="results-orbit" /><Sparkles size={28} strokeWidth={1} /></div><h3>Your next outfit<br /><em>starts here.</em></h3><p>Tell us the plan. We'll bring the point of view.</p><span>YOUR AI-GENERATED LOOKS WILL APPEAR HERE</span></div>}
        </div>
      </div>
    </section>
  );
}

function PinterestCarousel({ items, searchUrl, label = "PINTEREST PICKS" }) {
  const carouselRef = useRef(null);
  return (
    <section className="pinterest-carousel" aria-label="Pinterest inspiration">
      <div className="pinterest-carousel-heading">
        <div><span className="eyebrow">{label}</span><span className="pinterest-carousel-count">{items.length ? `${items.length} PINS · TOP RANKED RESULTS` : "PINTEREST INSPIRATION"}</span></div>
        <div className="pinterest-carousel-controls">
          <button type="button" aria-label="Previous Pinterest pins" onClick={() => carouselRef.current?.scrollBy({ left: -220, behavior: "smooth" })}><ArrowLeft size={14} /></button>
          <button type="button" aria-label="Next Pinterest pins" onClick={() => carouselRef.current?.scrollBy({ left: 220, behavior: "smooth" })}><ArrowRight size={14} /></button>
        </div>
      </div>
      {items.length ? (
        <div className="pinterest-carousel-track" ref={carouselRef}>
          {items.map((pin, index) => (
            <a className="pinterest-carousel-card" href={pin.source_url} target="_blank" rel="noreferrer" key={`${pin.image_url}-${index}`}>
              <img src={pin.image_url} alt={pin.title} loading="lazy" onError={(event) => event.currentTarget.remove()} />
              <span className="pinterest-carousel-rank">#{index + 1} TOP MATCH</span>
              <span className="pinterest-carousel-title">{pin.title}</span>
              {Number.isFinite(pin.popularity_count) && <span className="pinterest-carousel-popularity"><Heart size={11} /> {pin.popularity_count.toLocaleString("en-IN")} SAVES</span>}
            </a>
          ))}
        </div>
      ) : (
        <div className="pinterest-carousel-empty">
          <span>Top Pinterest picks are temporarily unavailable.</span>
          <a href={searchUrl} target="_blank" rel="noreferrer">BROWSE THIS LOOK ON PINTEREST <ArrowUpRight size={12} /></a>
        </div>
      )}
    </section>
  );
}

function LookCard({ look, index, onSave }) {
  return (
    <article className={`look-card look-card-${index + 1}`}>
      <div className="look-card-top"><span>LOOK 0{index + 1} / {look.aesthetic || "THE EDIT"}</span><button onClick={() => onSave(look)} aria-label={`Save ${look.name}`}><Bookmark size={16} /></button></div>
      <div className="look-card-heading"><h3>{look.name}</h3><strong>₹{look.total_price_inr.toLocaleString("en-IN")}</strong></div>
      <PinterestCarousel items={look.inspirations || []} searchUrl={look.pinterest_search_url} />
      <div className="look-items">{look.items.map((item, itemIndex) => <div className="look-item" key={`${item.name}-${itemIndex}`}><div className="look-item-mark">{String(itemIndex + 1).padStart(2, "0")}</div><div className="look-item-info"><strong>{item.name}</strong><span>{item.category}</span><div className="item-shop-links">{retailers.map((shop) => <a key={shop} href={item.shopping_links?.[shop]} target="_blank" rel="noreferrer">{shop}<ArrowUpRight size={9} /></a>)}</div></div><b>₹{item.price_inr.toLocaleString("en-IN")}</b></div>)}</div>
      {look.styling_notes?.length > 0 && <p className="look-note"><Sparkles size={14} />{look.styling_notes.join(" ")}</p>}
      <button className="save-look-button" onClick={() => onSave(look)}><Heart size={14} /> SAVE THIS LOOK</button>
    </article>
  );
}

function OutfitCheckView({ token, uiCommand, onUiCommandHandled }) {
  const [file, setFile] = useState(null);
  const fileInputRef = useRef(null);
  const [preview, setPreview] = useState("");
  const [mode, setMode] = useState("Bestie");
  const [result, setResult] = useState(null);
  const [audioSrc, setAudioSrc] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadPrompt, setUploadPrompt] = useState(false);
  const [autoPlayAudio, setAutoPlayAudio] = useState(false);
  const handledCommand = useRef(null);
  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => () => { if (audioSrc) URL.revokeObjectURL(audioSrc); }, [audioSrc]);

  async function runCheck(selectedFile, selectedMode, narrate = false) {
    if (!selectedFile) { setError("Add an outfit photo to get your check."); return; }
    setBusy(true);
    setAutoPlayAudio(narrate);
    setError("");
    setUploadPrompt(false);
    setResult(null);
    if (audioSrc) URL.revokeObjectURL(audioSrc);
    setAudioSrc("");
    const body = new FormData();
    body.append("image", selectedFile);
    body.append("mode", selectedMode);
    try {
      const response = await api("/api/outfit-check", { method: "POST", token, body });
      setResult(response);
      if (response.audio_url) {
        setAudioSrc(await protectedAudioUrl(response.audio_url, token));
      } else {
        setAutoPlayAudio(narrate);
        if (narrate) speakWithBrowser(response.summary);
      }
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!uiCommand || handledCommand.current === uiCommand.id) return;
    handledCommand.current = uiCommand.id;
    if (uiCommand.image_base64) {
      try {
        const [header, encoded] = uiCommand.image_base64.split(",", 2);
        const mime = header.match(/^data:(.*?);base64$/)?.[1] || "image/jpeg";
        const binary = atob(encoded);
        const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
        const imageFile = new File([bytes], "jessica-outfit.jpg", { type: mime });
        setFile(imageFile);
          onUiCommandHandled(uiCommand.id);
        void runCheck(imageFile, mode, true);
      } catch {
          onUiCommandHandled(uiCommand.id);
        setError("Jessica couldn't open that image. Please choose or drop it again.");
      }
    } else {
        onUiCommandHandled(uiCommand.id);
      setUploadPrompt(true);
      window.setTimeout(() => fileInputRef.current?.focus(), 0);
    }
  }, [uiCommand?.id, token]);

  async function submit(event) {
    event.preventDefault();
    await runCheck(file, mode);
  }

  return (
    <section className="workspace-view outfit-view">
      <PageIntro eyebrow="THE JARVIS STYLE DESK / 02" title={<>Bestie, be<br /><em>honest with me.</em></>} description="Upload the outfit. Pick your energy. Get a proper second opinion — with five specific notes and Jessica in your ear." />
      {uploadPrompt && <p className="upload-prompt" role="status">Jessica's ready for a closer look. Drop a photo below or choose one from your device.</p>}
      <div className="check-layout">
        <form className="check-form" onSubmit={submit}>
          <div className={preview ? "upload-zone has-preview" : "upload-zone"} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const dropped = event.dataTransfer.files?.[0]; if (dropped) setFile(dropped); }}>
            <input id="outfit-upload" ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files?.[0] || null)} />
            <label htmlFor="outfit-upload">
              {preview ? <img src={preview} alt="Outfit selected for review" /> : <><div className="upload-icon"><Upload size={19} /></div><strong>DROP YOUR OUTFIT HERE</strong><span>or click to choose a photo · JPG, PNG, WEBP</span><small>MAX 10 MB · YOUR IMAGE ISN'T SAVED</small></>}
            </label>
            {preview && <button className="remove-preview" type="button" onClick={() => { setFile(null); setPreview(""); if (fileInputRef.current) fileInputRef.current.value = ""; }} aria-label="Remove photo"><X size={17} /></button>}
          </div>
          <div className="mode-selector"><span className="eyebrow">PICK YOUR STYLIST ENERGY</span><div>{modes.map((value) => <button key={value} type="button" className={mode === value ? "mode-chip selected" : "mode-chip"} onClick={() => setMode(value)}>{value}</button>)}</div><p>{mode === "Bestie" ? "Warm, honest, always on your side." : mode === "Brutal" ? "No sugar-coating. Still rooting for you." : "Thoughtful, polished, and detail-obsessed."}</p></div>
          {error && <p className="error-text" role="alert">{error}</p>}
          <button className="button button-primary full-width" type="submit" disabled={busy}>{busy ? "JARVIS IS TAKING A CLOSER LOOK…" : "GIVE ME THE HONEST EDIT"}{busy ? <span className="spinner" /> : <ArrowRight size={16} />}</button>
        </form>
        <div className="critique-panel">
          {result ? <>
            <div className="verdict-card"><span>JARVIS' VERDICT / {result.mode.toUpperCase()}</span><div className="verdict-score">{result.score}<small>/10</small></div><h2>{result.verdict}</h2><p>{result.summary}</p>{audioSrc ? <audio controls autoPlay={autoPlayAudio} src={audioSrc}>Audio playback is not supported by this browser.</audio> : <span className="audio-loading"><Mic2 size={14} /> Preparing Jessica's voice…</span>}</div>
            <div className="critique-list">{result.critique.map((item, index) => <div className="critique-row" key={`${item.category}-${index}`}><span>0{index + 1}</span><div><strong>{item.category}</strong><p>{item.observation}</p><small><b>TRY THIS</b> {item.suggestion}</small></div></div>)}</div>
          </> : <div className="critique-empty"><div className="empty-speech"><Mic2 size={26} strokeWidth={1} /></div><span>THE HONEST MIRROR</span><h3>Your kind,<br /><em>clear-eyed edit.</em></h3><p>Five useful details. One real verdict.<br />And Jessica, if you'd like to hear it.</p><div className="empty-rule" /></div>}
        </div>
      </div>
    </section>
  );
}

function InspirationView({ token }) {
  const [pins, setPins] = useState([]);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchUrl, setSearchUrl] = useState("");
  const [searchError, setSearchError] = useState("");
  const [searchBusy, setSearchBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [image, setImage] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    try { setPins((await api("/api/inspiration-pins", { token })).pins); } catch (reason) { setError(reason.message); }
  }
  useEffect(() => { refresh(); }, [token]);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const body = new FormData();
    body.append("title", title);
    body.append("source_url", sourceUrl);
    body.append("notes", notes);
    if (image) body.append("image", image);
    try {
      await api("/api/inspiration-pins", { method: "POST", token, body });
      setTitle(""); setSourceUrl(""); setNotes(""); setImage(null);
      event.target.reset();
      await refresh();
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }
  async function remove(id) {
    try { await api(`/api/inspiration-pins/${id}`, { method: "DELETE", token }); await refresh(); } catch (reason) { setError(reason.message); }
  }
  async function search(event) {
    event.preventDefault();
    if (query.trim().length < 2) {
      setSearchError("Enter at least two characters to search outfit inspiration.");
      return;
    }
    setSearchBusy(true);
    setSearchError("");
    try {
      const result = await searchInspiration(query.trim(), token);
      setSearchResults(result.results);
      setSearchUrl(result.search_url);
    } catch (reason) {
      setSearchError(reason.message);
    } finally {
      setSearchBusy(false);
    }
  }
  return (
    <section className="workspace-view">
      <PageIntro eyebrow="THE JARVIS STYLE DESK / 03" title={<>Keep the things<br /><em>that move you.</em></>} description="Save a Pinterest pin, a street-style moment, or a detail you can't stop thinking about. Your personal moodboard, without the rabbit hole." />
      <div className="archive-layout">
        <form className="archive-form" onSubmit={submit}><span className="eyebrow">ADD TO YOUR PINBOARD</span><h3>Collect a little<br /><em>inspiration.</em></h3><label>GIVE IT A NAME<input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Sunday in the city" /></label><label>PIN OR SOURCE URL<input type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://…" /></label><label>A NOTE TO FUTURE YOU<textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="What caught your eye?" rows={3} /></label><label className="file-picker"><ImagePlus size={16} />{image?.name || "ADD AN IMAGE"}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImage(event.target.files?.[0] || null)} /></label>{error && <p className="error-text">{error}</p>}<button className="button button-primary full-width" disabled={busy}>{busy ? "SAVING…" : "SAVE TO MY INSPIRATION"} <Plus size={16} /></button></form>
        <div className="pinboard">
          <div className="board-heading"><span>{String(pins.length).padStart(2, "0")} PINS / PRIVATE BOARD</span><span>COLLECTED BY YOU</span></div>
          <form className="inspo-search" onSubmit={search}><label htmlFor="inspo-query">FIND A LOOK THAT FEELS LIKE YOU</label><div><input id="inspo-query" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. Chennai linen dinner outfit" /><button className="button button-primary" disabled={searchBusy}>{searchBusy ? "SEARCHING…" : "SEARCH"} <Search size={14} /></button></div></form>
          {searchError && <p className="error-text" role="alert">{searchError}</p>}
          {pins.length ? <div className="pin-grid">{pins.map((pin, index) => <article className={`pin-card pin-${index % 3}`} key={pin.id}>
            {pin.image_id
              ? <MediaImage mediaId={pin.image_id} token={token} className="pin-image" />
              : pin.image_url
                ? <img className="pin-image" src={pin.image_url} alt={pin.title} loading="lazy" />
                : <div className="pin-image pin-empty-image"><Bookmark size={22} /><span>Pinterest inspiration</span></div>}
            <div className="pin-card-meta"><h3>{pin.title}</h3><button onClick={() => remove(pin.id)} aria-label={`Remove ${pin.title}`}><X size={15} /></button></div>{pin.notes && <p>{pin.notes}</p>}{pin.source_url && <a href={pin.source_url} target="_blank" rel="noreferrer">OPEN ORIGINAL <ArrowUpRight size={11} /></a>}</article>)}</div> : <div className="board-empty"><div className="empty-image-mark"><ImagePlus size={22} strokeWidth={1} /></div><h3>A blank canvas<br />is a lovely start.</h3><p>Your inspiration pins stay private, safe, and yours.</p><span>NO PINS YET · ADD ONE TO BEGIN</span></div>}
          {searchUrl && <PinterestCarousel items={searchResults} searchUrl={searchUrl} label={`PINTEREST PICKS · ${query}`} />}
        </div>
      </div>
    </section>
  );
}

function WardrobeView({ token }) {
  const [items, setItems] = useState([]);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Tops");
  const [color, setColor] = useState("");
  const [notes, setNotes] = useState("");
  const [image, setImage] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    try { setItems((await api("/api/wardrobe", { token })).items); } catch (reason) { setError(reason.message); }
  }
  useEffect(() => { refresh(); }, [token]);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const body = new FormData();
    body.append("name", name); body.append("category", category); body.append("color", color); body.append("notes", notes);
    if (image) body.append("image", image);
    try {
      await api("/api/wardrobe", { method: "POST", token, body });
      setName(""); setColor(""); setNotes(""); setImage(null); event.target.reset();
      await refresh();
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }
  async function remove(id) {
    try { await api(`/api/wardrobe/${id}`, { method: "DELETE", token }); await refresh(); } catch (reason) { setError(reason.message); }
  }
  return (
    <section className="workspace-view">
      <PageIntro eyebrow="THE JARVIS STYLE DESK / 04" title={<>Good clothes.<br /><em>Better memory.</em></>} description="Give the pieces you own a place in the conversation. Jarvis can style your real wardrobe — not just the imaginary one." />
      <div className="archive-layout">
        <form className="archive-form" onSubmit={submit}><span className="eyebrow">ADD A PIECE</span><h3>What lives in<br /><em>your closet?</em></h3><label>PIECE NAME<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Linen wide-leg trousers" /></label><div className="inline-fields"><label>CATEGORY<select value={category} onChange={(event) => setCategory(event.target.value)}>{["Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Bags", "Accessories", "Other"].map((item) => <option key={item}>{item}</option>)}</select></label><label>COLOUR<input value={color} onChange={(event) => setColor(event.target.value)} placeholder="e.g. Ecru" /></label></div><label>NOTES<textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Fit, fabric, the story behind it…" rows={3} /></label><label className="file-picker"><ImagePlus size={16} />{image?.name || "ADD A PHOTO"}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImage(event.target.files?.[0] || null)} /></label>{error && <p className="error-text">{error}</p>}<button className="button button-primary full-width" disabled={busy}>{busy ? "ADDING TO YOUR WARDROBE…" : "ADD TO MY WARDROBE"} <Plus size={16} /></button></form>
        <div className="wardrobe-board"><div className="board-heading"><span>{String(items.length).padStart(2, "0")} PIECES / YOUR WARDROBE</span><span>ALL YOURS</span></div>{items.length ? <div className="wardrobe-grid">{items.map((item, index) => <article className="wardrobe-card" key={item.id}><div className={`wardrobe-item-art art-tone-${index % 4}`}><MediaImage mediaId={item.image_id} token={token} className="wardrobe-photo" /><Shirt size={30} strokeWidth={0.8} /><button onClick={() => remove(item.id)} aria-label={`Remove ${item.name}`}><X size={14} /></button></div><div className="wardrobe-card-info"><span>{item.category}{item.color && ` · ${item.color}`}</span><h3>{item.name}</h3>{item.notes && <p>{item.notes}</p>}</div></article>)}</div> : <div className="board-empty"><div className="empty-image-mark"><Shirt size={22} strokeWidth={1} /></div><h3>The pieces you love<br />deserve a moment.</h3><p>Add a piece and we'll keep it in your style file.</p><span>YOUR WARDROBE · JUST FOR YOU</span></div>}</div>
      </div>
    </section>
  );
}

function SavedLooksView({ token }) {
  const [looks, setLooks] = useState([]);
  const [error, setError] = useState("");
  async function refresh() {
    try { setLooks((await api("/api/saved-looks", { token })).looks); } catch (reason) { setError(reason.message); }
  }
  useEffect(() => { refresh(); }, [token]);
  async function remove(id) {
    try { await api(`/api/saved-looks/${id}`, { method: "DELETE", token }); await refresh(); } catch (reason) { setError(reason.message); }
  }
  return (
    <section className="workspace-view">
      <PageIntro eyebrow="THE JARVIS STYLE DESK / 05" title={<>A good look<br /><em>stays with you.</em></>} description="Every look you save, right where you left it. A small archive of outfits that felt a little more like yourself." />
      {error && <p className="error-text">{error}</p>}
      {looks.length ? <div className="saved-looks-grid">{looks.map((entry, index) => <article className="saved-look-card" key={entry.id}><div className={`saved-look-art saved-tone-${index % 3}`}><span>JARVIS STYLE FILE / {String(index + 1).padStart(2, "0")}</span><div className="saved-look-mark"><Sparkles size={28} strokeWidth={1} /></div><button onClick={() => remove(entry.id)} aria-label={`Remove ${entry.title}`}><X size={15} /></button></div><div className="saved-look-info"><span>{entry.look?.aesthetic || entry.look?.name || "A LOOK TO KEEP"}</span><h3>{entry.title}</h3><p>{entry.look?.styling_notes?.[0] || "A style moment, saved for later."}</p><strong>₹{Number(entry.look?.total_price_inr || 0).toLocaleString("en-IN")}</strong></div></article>)}</div> : <div className="saved-empty"><Bookmark size={25} strokeWidth={1} /><h3>Nothing saved.<br /><em>Yet.</em></h3><p>When a look feels like you, save it here for later.</p></div>}
    </section>
  );
}

function ProfileView({ token, email, profileVersion, onProfileSaved, onSignOut }) {
  const [profile, setProfile] = useState(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    api("/api/profile", { token }).then(setProfile).catch((reason) => setError(reason.message));
  }, [token, profileVersion]);
  async function submit(event) {
    event.preventDefault();
    setSaved(false); setError("");
    try {
      const result = await api("/api/profile", { method: "PUT", token, body: profile });
      setProfile(result); onProfileSaved(result); setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } catch (reason) { setError(reason.message); }
  }
  if (!profile) return <section className="workspace-view"><p className={error ? "error-text" : "loading-text"}>{error || "Opening your style file…"}</p></section>;
  return (
    <section className="workspace-view">
      <PageIntro eyebrow="THE JARVIS STYLE DESK / YOUR PROFILE" title={<>The details that<br /><em>make it yours.</em></>} description="A few useful things for your stylist to know. Your profile is only visible to your account." />
      <form className="profile-form" onSubmit={submit}>
        <div className="profile-card-top"><div className="profile-avatar">{email?.[0]?.toUpperCase() || "J"}</div><div><span className="eyebrow">YOUR STYLE FILE</span><h3>{email}</h3></div><button className="signout-button" type="button" onClick={onSignOut}><LogOut size={15} /> SIGN OUT</button></div>
        <div className="profile-fields"><label>YOUR CITY<input value={profile.city || ""} onChange={(event) => setProfile({ ...profile, city: event.target.value })} /></label><label>LOCAL WEATHER<input value={profile.weather || ""} onChange={(event) => setProfile({ ...profile, weather: event.target.value })} /></label><label>FIT PREFERENCES<textarea rows={3} value={profile.fit_preferences || ""} onChange={(event) => setProfile({ ...profile, fit_preferences: event.target.value })} placeholder="What cuts and fits feel good?" /></label><label>YOUR STYLE NOTES<textarea rows={3} value={profile.style_preferences || ""} onChange={(event) => setProfile({ ...profile, style_preferences: event.target.value })} placeholder="Colours, moods, pieces you love…" /></label><label>USUAL OCCASION<input value={profile.preferred_occasion || ""} onChange={(event) => setProfile({ ...profile, preferred_occasion: event.target.value })} placeholder="e.g. dinners out" /></label><label>FAVOURITE AESTHETIC<input value={profile.preferred_aesthetic || ""} onChange={(event) => setProfile({ ...profile, preferred_aesthetic: event.target.value })} placeholder="e.g. quiet luxury" /></label><label>USUAL BUDGET (₹)<input type="number" min="500" max="50000" step="500" value={profile.budget_inr || 2500} onChange={(event) => setProfile({ ...profile, budget_inr: Number(event.target.value) })} /></label><label>SIZES (OPTIONAL)<input value={profile.sizes || ""} onChange={(event) => setProfile({ ...profile, sizes: event.target.value })} placeholder="Only share what you'd like" /></label></div>
        {error && <p className="error-text">{error}</p>}
        <div className="profile-form-footer"><p>{saved ? <><Check size={14} /> Your style file is up to date.</> : "Your wardrobe and style notes are private to your account."}</p><button className="button button-primary" type="submit">SAVE MY STYLE FILE <ArrowRight size={15} /></button></div>
      </form>
    </section>
  );
}

function JessicaConcierge({ token, currentTab, userProfile, onAction, guideRequest, narrationEvent }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { id: "welcome", role: "assistant", content: "Hi, love. I'm Jessica — your personal stylist and honest second opinion. Tell me what you're getting dressed for, or ask me to guide you through it." },
  ]);
  const [draft, setDraft] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [liveCall, setLiveCall] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [audioSrc, setAudioSrc] = useState("");
  const [error, setError] = useState("");
  const [playbackHelp, setPlaybackHelp] = useState(false);
  const fileInputRef = useRef(null);
  const audioRef = useRef(null);
  const scrollRef = useRef(null);
  const recognitionRef = useRef(null);
  const startRecognitionRef = useRef(null);
  const liveCallRef = useRef(false);
  const speakingRef = useRef(false);
  const waitingForAudioRef = useRef(false);
  const silenceTimerRef = useRef(null);
  const finalTranscriptRef = useRef("");
  const interimTranscriptRef = useRef("");
  const micStreamRef = useRef(null);
  const handledGuide = useRef(null);
  const handledNarration = useRef(null);
  const busyRef = useRef(false);
  const queueRef = useRef([]);
  const messagesRef = useRef(messages);
  const objectUrls = useRef(new Set());
  messagesRef.current = messages;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, liveTranscript, liveCall]);

  useEffect(() => {
    if (!guideRequest || handledGuide.current === guideRequest.id) return;
    handledGuide.current = guideRequest.id;
    setOpen(true);
    void sendMessage(guideRequest.prompt);
  }, [guideRequest?.id]);

  useEffect(() => {
    if (!narrationEvent || handledNarration.current === narrationEvent.id) return;
    handledNarration.current = narrationEvent.id;
    setOpen(true);
    void sendMessage("Jessica, please narrate these results to me in a few clear, useful sentences.", {
      quiet: true,
      narrate_only: true,
      result_context: narrationEvent.result,
    });
  }, [narrationEvent?.id]);

  useEffect(() => {
    if (!audioSrc || !audioRef.current) return;
    setPlaybackHelp(false);
    audioRef.current.play().catch(() => {
      setPlaybackHelp(true);
      speakingRef.current = false;
      setSpeaking(false);
      waitingForAudioRef.current = false;
      if (liveCallRef.current) startRecognitionRef.current?.();
    });
  }, [audioSrc]);

  useEffect(() => () => {
    window.clearTimeout(silenceTimerRef.current);
    recognitionRef.current?.stop();
    micStreamRef.current?.getTracks().forEach((track) => track.stop());
    micStreamRef.current = null;
    objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function stopRecognition() {
    window.clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = null;
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    setListening(false);
    if (recognition) {
      try { recognition.stop(); } catch { /* The browser may have already stopped it. */ }
    }
  }

  function startLiveRecognition() {
    if (!liveCallRef.current || speakingRef.current || waitingForAudioRef.current || busyRef.current || recognitionRef.current) return;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setError("Live voice calls aren't available in this browser. You can still type to Jessica.");
      liveCallRef.current = false;
      setLiveCall(false);
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "en-IN";
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.onresult = (event) => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const transcript = event.results[index][0]?.transcript?.trim();
        if (!transcript) continue;
        if (event.results[index].isFinal) finalTranscriptRef.current = `${finalTranscriptRef.current} ${transcript}`.trim();
        else interim += `${interim ? " " : ""}${transcript}`;
      }
      interimTranscriptRef.current = interim;
      const currentTranscript = `${finalTranscriptRef.current} ${interim}`.trim();
      if (!currentTranscript) return;
      setLiveTranscript(currentTranscript);
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = window.setTimeout(() => {
        const spokenText = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
        finalTranscriptRef.current = "";
        interimTranscriptRef.current = "";
        setLiveTranscript("");
        if (spokenText) void sendMessage(spokenText);
      }, 1500);
    };
    recognition.onerror = (event) => {
      if (event.error === "no-speech") return;
      if (event.error === "not-allowed" || event.error === "service-not-allowed" || event.error === "audio-capture") {
        liveCallRef.current = false;
        setLiveCall(false);
        stopRecognition();
        micStreamRef.current?.getTracks().forEach((track) => track.stop());
        micStreamRef.current = null;
        setError("Microphone access stopped. Check your browser permissions and try Live Call again.");
      } else {
        setError("I lost the microphone connection briefly. Jessica will keep trying to listen.");
      }
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
        setListening(false);
      }
      if (liveCallRef.current && !speakingRef.current && !waitingForAudioRef.current && !busyRef.current) {
        window.setTimeout(() => startRecognitionRef.current?.(), 200);
      }
    };
    recognitionRef.current = recognition;
    setError("");
    setListening(true);
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      liveCallRef.current = false;
      setLiveCall(false);
      micStreamRef.current?.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
      setError("Microphone access couldn't start. Check your browser permissions.");
    }
  }
  startRecognitionRef.current = startLiveRecognition;

  async function toggleLiveCall() {
    if (liveCallRef.current) {
      liveCallRef.current = false;
      waitingForAudioRef.current = false;
      setLiveCall(false);
      setLiveTranscript("");
      finalTranscriptRef.current = "";
      interimTranscriptRef.current = "";
      stopRecognition();
      micStreamRef.current?.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setError("Live voice calls aren't available in this browser. You can still type to Jessica.");
      return;
    }
    if (!window.isSecureContext) {
      setError("Live Call needs HTTPS or localhost. Open JARVIS over a secure connection.");
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("Microphone access isn't supported in this browser.");
        return;
      }
      micStreamRef.current?.getTracks().forEach((track) => track.stop());
      micStreamRef.current = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (reason) {
      const denied = reason?.name === "NotAllowedError" || reason?.name === "PermissionDeniedError";
      setError(denied
        ? "Microphone access was denied. Allow microphone access in your browser's site settings, then try again."
        : "Microphone couldn't start. Check that a microphone is connected and try again.");
      return;
    }
    liveCallRef.current = true;
    setLiveCall(true);
    setOpen(true);
    startRecognitionRef.current?.();
  }

  function handleAudioPlay() {
    speakingRef.current = true;
    waitingForAudioRef.current = false;
    finalTranscriptRef.current = "";
    interimTranscriptRef.current = "";
    setLiveTranscript("");
    stopRecognition();
    setSpeaking(true);
  }

  function handleAudioEnded() {
    speakingRef.current = false;
    waitingForAudioRef.current = false;
    setSpeaking(false);
    if (liveCallRef.current) window.setTimeout(() => startRecognitionRef.current?.(), 120);
  }

  function handleAudioPause() {
    speakingRef.current = false;
    setSpeaking(false);
    if (liveCallRef.current && !busyRef.current && !audioRef.current?.ended) {
      waitingForAudioRef.current = false;
      window.setTimeout(() => startRecognitionRef.current?.(), 120);
    }
  }

  async function sendMessage(text = draft, options = {}) {
    const attachedFile = options.imageFile || imageFile;
    const content = String(text || (attachedFile ? "Can you give this outfit an honest check?" : "")).trim();
    if (!content) return;
    if (busyRef.current) {
      queueRef.current.push({ text: content, options });
      return;
    }
    busyRef.current = true;
    waitingForAudioRef.current = liveCallRef.current;
    stopRecognition();
    if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
    setBusy(true);
    setError("");
    setPlaybackHelp(false);
    const userMessage = { id: `user-${Date.now()}-${Math.random()}`, role: "user", content, imageName: attachedFile?.name };
    if (!options.quiet) setMessages((current) => [...current, userMessage]);
    setDraft("");

    let audioReady = false;
    try {
      const imageBase64 = attachedFile ? String(await imageAsDataUrl(attachedFile)) : undefined;
      const history = [...messagesRef.current, ...(!options.quiet ? [userMessage] : [])]
        .slice(-12)
        .map(({ role, content: messageContent }) => ({ role, content: messageContent }));
      const response = await assistantChat({
        message: content,
        current_tab: currentTab,
        user_profile: userProfile || {},
        chat_history: history,
        image_base64: imageBase64,
        narrate_only: Boolean(options.narrate_only),
        result_context: options.result_context,
      }, token);
      const assistantId = `assistant-${Date.now()}-${Math.random()}`;
      setMessages((current) => [...current, {
        id: assistantId,
        role: "assistant",
        content: response.reply_text,
        quickReplies: response.quick_replies,
      }]);
      if (response.ui_action?.type && response.ui_action.type !== "NONE") {
        try {
          await onAction(response.ui_action, { image_base64: imageBase64 });
        } catch (reason) {
          setError(reason.message || "Jessica couldn't complete that style-file update.");
        }
      }
      if (response.audio_url) {
        const audioObjectUrl = await protectedAudioUrl(response.audio_url, token);
        objectUrls.current.add(audioObjectUrl);
        setMessages((current) => current.map((item) => item.id === assistantId ? { ...item, audioSrc: audioObjectUrl } : item));
        setAudioSrc(audioObjectUrl);
        audioReady = true;
      } else {
        if (liveCallRef.current || !options.narrate_only) speakWithBrowser(response.reply_text);
        audioReady = true;
      }
    } catch (reason) {
      setError(reason.message || "Jessica couldn't complete that just now.");
    } finally {
      if (!options.quiet) setImageFile(null);
      busyRef.current = false;
      setBusy(false);
      if (!audioReady && liveCallRef.current) {
        waitingForAudioRef.current = false;
        startRecognitionRef.current?.();
      }
      const queued = queueRef.current.shift();
      if (queued) window.setTimeout(() => sendMessage(queued.text, queued.options), 0);
    }
  }

  const lastAssistant = [...messages].reverse().find((item) => item.role === "assistant");
  return (
    <div className="jessica-concierge">
      {open && <section className="concierge-drawer" aria-label="Jessica AI Stylist Concierge">
        <header className="concierge-header">
          <div className="concierge-avatar">J</div>
          <div className="concierge-heading"><span>{liveCall ? "LIVE CALL CONNECTED" : "YOUR PERSONAL STYLIST"}</span><strong>Jessica's style desk</strong></div>
          <div className={`jessica-equalizer ${speaking ? "playing" : ""}`} aria-label={speaking ? "Jessica is speaking" : "Jessica is ready"}><i /><i /><i /><i /><i /></div>
          <button type="button" className="concierge-close" onClick={() => setOpen(false)} aria-label="Close Jessica chat"><X size={18} /></button>
        </header>
        <p className="concierge-intro">A good stylist asks the right question first. What's on your mind?</p>
        <div className="concierge-messages" ref={scrollRef} aria-live="polite">
          {messages.map((item) => <article className={`chat-message ${item.role}`} key={item.id}>
            <span className="chat-role">{item.role === "assistant" ? "JESSICA" : "YOU"}</span>
            <p>{item.content}</p>
            {item.imageName && <small className="chat-attachment"><ImagePlus size={12} /> {item.imageName}</small>}
            {item.audioSrc && <button className="chat-replay" type="button" onClick={() => setAudioSrc(item.audioSrc)}><Mic2 size={12} /> HEAR JESSICA AGAIN</button>}
          </article>)}
          {liveCall && <div className="live-caption" role="status" aria-live="polite"><span>LIVE CAPTIONS · {speaking ? "JESSICA SPEAKING" : listening ? "LISTENING" : busy ? "JESSICA IS THINKING" : "RECONNECTING"}</span><p>{liveTranscript || (speaking ? "Jessica is speaking. Your microphone will resume when she finishes." : listening ? "Listening for your next thought…" : "One moment, love…")}</p></div>}
          {busy && <div className="chat-typing" role="status"><span /><span /><span /> Jessica is thinking…</div>}
        </div>
        {lastAssistant?.quickReplies?.length > 0 && !busy && <div className="quick-replies">{lastAssistant.quickReplies.map((reply) => <button key={reply} type="button" onClick={() => sendMessage(reply)}>{reply}<ArrowUpRight size={11} /></button>)}</div>}
        {error && <p className="concierge-error" role="alert">{error}</p>}
        {audioSrc && <div className="concierge-audio-row"><audio ref={audioRef} controls src={audioSrc} onPlay={handleAudioPlay} onEnded={handleAudioEnded} onPause={handleAudioPause}>Audio playback is not supported by this browser.</audio>{playbackHelp && <span>Tap play to hear Jessica.</span>}</div>}
        <form className="concierge-compose" onSubmit={(event) => { event.preventDefault(); void sendMessage(); }}>
          <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={liveCall ? "Speak naturally — Jessica is listening…" : "Tell Jessica what you're thinking…"} rows={2} aria-label="Message Jessica" />
          <div className="compose-actions">
            <div className="compose-tools">
              <button type="button" className={`live-call-toggle ${liveCall ? "active" : ""}`} onClick={toggleLiveCall} aria-pressed={liveCall} aria-label={liveCall ? "End Live Call with Jessica" : "Start Live Call with Jessica"}><span className="live-call-indicator" />{liveCall ? <><PhoneOff size={14} /> END CALL</> : <><PhoneCall size={14} /> LIVE CALL WITH JESSICA</>}</button>
              <button type="button" className="compose-tool" onClick={() => fileInputRef.current?.click()} aria-label="Attach an outfit photo"><ImagePlus size={16} /></button>
              <input ref={fileInputRef} className="concierge-file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImageFile(event.target.files?.[0] || null)} />
              {imageFile && <span className="selected-image">{imageFile.name}<button type="button" onClick={() => { setImageFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }} aria-label="Remove attached image"><X size={11} /></button></span>}
            </div>
            <button type="submit" className="concierge-send" disabled={busy || (!draft.trim() && !imageFile)} aria-label="Send message"><ArrowUpRight size={18} /></button>
          </div>
        </form>
        <p className="concierge-privacy">Your style notes stay in your private style file.</p>
      </section>}
      <button type="button" className={`concierge-launch ${open ? "is-open" : ""}`} onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={open ? "Close Jessica concierge" : "Open Jessica AI Stylist Concierge"}>
        {liveCall && <span className="live-call-indicator" />}<span className={`jessica-equalizer ${speaking ? "playing" : ""}`}><i /><i /><i /><i /><i /></span><span>{liveCall ? "LIVE CALL WITH JESSICA" : speaking ? "JESSICA IS SPEAKING" : "ASK JESSICA"}</span><ArrowUpRight size={15} />
      </button>
    </div>
  );
}

function MediaImage({ mediaId, token, className = "" }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    if (mediaId) mediaObjectUrl(mediaId, token).then((url) => { objectUrl = url; if (active) setSrc(url); }).catch(() => {});
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [mediaId, token]);
  return src ? <img className={className} src={src} alt="" /> : null;
}

function PageIntro({ eyebrow, title, description }) {
  return <div className="page-intro"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p><div className="intro-index">J / 01</div></div>;
}

export default App;
