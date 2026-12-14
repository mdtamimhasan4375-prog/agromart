/* AgroMart shared app logic — accounts, cart, wishlist, orders all persist in localStorage */
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => [...el.querySelectorAll(s)];
const store = {
  get(k, d){ try{ const v = localStorage.getItem("agromart_"+k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ localStorage.setItem("agromart_"+k, JSON.stringify(v)); }
};
const taka = n => "৳" + Number(n).toLocaleString("en-IN");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/* ---------- Theme ---------- */
function applyTheme(){ document.documentElement.dataset.theme = store.get("theme","light"); }
function toggleTheme(){
  const next = store.get("theme","light") === "dark" ? "light" : "dark";
  store.set("theme", next); applyTheme();
  const b = $("#themeBtn"); if(b) b.textContent = next === "dark" ? "☀️" : "🌙";
}
applyTheme();

/* ---------- Toast & modal ---------- */
function toast(msg, type=""){
  let box = $("#toasts");
  if(!box){ box = document.createElement("div"); box.id = "toasts"; document.body.appendChild(box); }
  const t = document.createElement("div");
  t.className = "toast " + type; t.textContent = msg; box.appendChild(t);
  setTimeout(() => { t.style.opacity = "0"; t.style.transition = ".4s"; setTimeout(() => t.remove(), 420); }, 3400);
}
function showModal(html){
  let veil = $("#modalVeil");
  if(!veil){
    veil = document.createElement("div"); veil.id = "modalVeil"; veil.className = "modal-veil";
    veil.innerHTML = '<div class="modal" id="modalBox"></div>';
    veil.addEventListener("click", e => { if(e.target === veil) closeModal(); });
    document.body.appendChild(veil);
  }
  $("#modalBox").innerHTML = html; veil.classList.add("open");
}
function closeModal(){ const v = $("#modalVeil"); if(v) v.classList.remove("open"); }

/* ---------- Accounts (browser-only, salted hash — never sent anywhere) ---------- */
async function hashPw(password, salt){
  const text = salt + "::" + password;
  if(window.crypto && crypto.subtle){
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2,"0")).join("");
  }
  let h = 5381; for(let i=0;i<text.length;i++) h = ((h<<5)+h+text.charCodeAt(i)) >>> 0;
  return "h" + h.toString(16);
}
const users = () => store.get("users", []);
const session = () => store.get("session", null);
const currentUser = () => users().find(u => u.email === session()) || null;
async function signup(name, email, phone, district, role, password){
  const list = users();
  if(list.some(u => u.email === email)) throw new Error("An account with this email already exists. Please log in.");
  const salt = Math.random().toString(36).slice(2, 12);
  const user = { name, email, phone, district, role, salt, pw: await hashPw(password, salt), joined: new Date().toISOString() };
  list.push(user); store.set("users", list); store.set("session", email);
  return user;
}
async function login(email, password){
  const user = users().find(u => u.email === email);
  if(!user) throw new Error("No account found with this email. Please sign up first.");
  if(await hashPw(password, user.salt) !== user.pw) throw new Error("Incorrect password. Please try again.");
  store.set("session", email); return user;
}
function logout(){ store.set("session", null); toast("You have been logged out. See you soon!"); setTimeout(() => location.href = "index.html", 600); }
function requireLogin(next){
  if(!currentUser()){
    toast("Please log in to continue.", "error");
    setTimeout(() => location.href = "login.html?next=" + encodeURIComponent(next || location.pathname.split("/").pop()), 700);
    return false;
  }
  return true;
}

/* ---------- Listings (catalogue + user-posted) ---------- */
const allListings = () => [...store.get("myListings", []), ...LISTINGS];
const findListing = id => allListings().find(l => l.id === id);
const catName = id => (CATEGORIES.find(c => c.id === id) || {}).name || id;

/* ---------- Cart & wishlist ---------- */
const cart = () => store.get("cart", []);
function saveCart(c){ store.set("cart", c); updateBadges(); }
function addToCart(id, qty){
  const item = findListing(id); if(!item) return;
  qty = Math.max(qty || item.minQty, item.minQty);
  const c = cart(); const line = c.find(l => l.id === id);
  if(line) line.qty += qty; else c.push({ id, qty });
  saveCart(c);
  toast(`Added ${qty} ${item.unit} of “${item.title.split("—")[0].trim()}” to your cart.`);
}
const wishlist = () => store.get("wishlist", []);
function toggleWish(id, btn){
  let w = wishlist();
  if(w.includes(id)){ w = w.filter(x => x !== id); toast("Removed from your wishlist."); }
  else { w.push(id); toast("Saved to your wishlist ❤️"); }
  store.set("wishlist", w); updateBadges();
  if(btn){ btn.classList.toggle("on", w.includes(id)); btn.textContent = w.includes(id) ? "♥" : "♡"; }
}
function updateBadges(){
  const cc = $("#cartCount"), wc = $("#wishCount");
  if(cc){ const n = cart().length; cc.textContent = n; cc.style.display = n ? "grid" : "none"; }
  if(wc){ const n = wishlist().length; wc.textContent = n; wc.style.display = n ? "grid" : "none"; }
}

/* ---------- Listing card ---------- */
function listingCard(l){
  const wished = wishlist().includes(l.id);
  return `<article class="card listing">
    <div class="ph">
      <a href="listing.html?id=${l.id}"><img src="${l.img}" alt="${esc(l.title)}" loading="lazy"></a>
      ${l.organic ? '<span class="badge green">Organic</span>' : `<span class="badge">${esc(l.grade)}</span>`}
      <button class="heart ${wished ? "on" : ""}" aria-label="Save to wishlist" onclick="toggleWish('${l.id}', this)">${wished ? "♥" : "♡"}</button>
    </div>
    <div class="bd">
      <div class="meta"><span>📍 ${esc(l.district)}</span><span>${esc(catName(l.cat))}</span><span class="stars">★ ${l.rating}</span></div>
      <h3><a href="listing.html?id=${l.id}">${esc(l.title)}</a></h3>
      <div class="meta"><span>🌾 ${esc(l.farm)}</span><span>Min. ${l.minQty} ${esc(l.unit)}</span></div>
      <div class="price-row">
        <div class="price">${taka(l.price)} <small>/ ${esc(l.unit)}</small></div>
        <button class="btn small" onclick="addToCart('${l.id}')">Add to Cart</button>
      </div>
    </div>
  </article>`;
}

/* ---------- Header / footer ---------- */
function renderChrome(active){
  const user = currentUser();
  const links = [["index.html","Home"],["marketplace.html","Marketplace"],["prices.html","Market Prices"],["sell.html","Sell on AgroMart"],["about.html","About"],["contact.html","Contact"]];
  const header = `
  <div class="topbar"><div class="wrap">
    <span>🌾 Bangladesh's farm-to-buyer marketplace — 64 districts covered</span>
    <span>Hotline: 16247 &nbsp;·&nbsp; support@agromart.com.bd</span>
  </div></div>
  <header class="site"><div class="wrap nav">
    <a class="logo" href="index.html"><span class="mark">🌿</span>AgroMart</a>
    <nav id="mainNav">${links.map(([href,label]) => `<a href="${href}" class="${active===href?"active":""}">${label}</a>`).join("")}</nav>
    <div class="nav-actions">
      <button class="icon-btn" id="themeBtn" aria-label="Toggle theme" onclick="toggleTheme()">${store.get("theme","light")==="dark"?"☀️":"🌙"}</button>
      <a class="icon-btn" href="dashboard.html?tab=wishlist" aria-label="Wishlist">♡<span class="count" id="wishCount">0</span></a>
      <a class="icon-btn" href="cart.html" aria-label="Cart">🛒<span class="count" id="cartCount">0</span></a>
      ${user
        ? `<a class="btn small" href="dashboard.html">👤 ${esc(user.name.split(" ")[0])}</a>`
        : `<a class="btn small ghost" href="login.html">Log In</a><a class="btn small" href="signup.html">Sign Up</a>`}
      <button class="icon-btn burger" aria-label="Menu" onclick="document.getElementById('mainNav').classList.toggle('open')">☰</button>
    </div>
  </div></header>`;
  const footer = `
  <footer class="site"><div class="wrap">
    <div class="cols">
      <div>
        <a class="logo" href="index.html" style="color:#fff;margin-bottom:14px"><span class="mark">🌿</span>AgroMart</a>
        <p style="color:#cfe0c2;max-width:320px">Connecting Bangladesh's farmers directly with buyers — fair prices at the farm gate, fresh produce in the city, no unnecessary middlemen.</p>
        <p style="margin-top:16px">📍 AgroMart Bhaban, Karwan Bazar,<br>Dhaka 1215, Bangladesh</p>
      </div>
      <div><h4>Marketplace</h4>
        <a href="marketplace.html">Browse Listings</a><a href="prices.html">Market Prices</a>
        <a href="sell.html">Sell Your Produce</a><a href="cart.html">Your Cart</a>
      </div>
      <div><h4>Company</h4>
        <a href="about.html">About Us</a><a href="contact.html">Contact</a>
        <a href="faq.html">FAQ & Help</a><a href="dashboard.html">My Account</a>
      </div>
      <div><h4>Daily Price Bulletin</h4>
        <p style="color:#cfe0c2;margin-bottom:14px">Wholesale rates from 12 major haats, in your inbox every morning at 7 AM.</p>
        <form class="news" onsubmit="return subscribeNews(event)">
          <input type="email" required placeholder="Your email address" aria-label="Email for price bulletin">
          <button class="btn amber small" type="submit">Join</button>
        </form>
      </div>
    </div>
    <div class="base"><span>© 2026 AgroMart Ltd. All rights reserved.</span><span>Trade Licence: TRAD/DNCC/018472/2024</span></div>
  </div></footer>`;
  document.body.insertAdjacentHTML("afterbegin", header);
  document.body.insertAdjacentHTML("beforeend", footer);
  updateBadges();
}
function subscribeNews(e){
  e.preventDefault();
  const email = e.target.querySelector("input").value.trim();
  const subs = store.get("newsletter", []);
  if(subs.includes(email)){ toast("You are already subscribed to the price bulletin."); return false; }
  subs.push(email); store.set("newsletter", subs);
  toast("Subscribed! Your first price bulletin arrives tomorrow at 7 AM. 🌅");
  e.target.reset(); return false;
}

/* ---------- Price ticker ---------- */
function renderTicker(el){
  const items = PRICES.map(p => {
    const prev = p.history[p.history.length - 2];
    const diff = ((p.today - prev) / prev * 100).toFixed(1);
    const cls = p.today >= prev ? "up" : "down";
    const arrow = p.today >= prev ? "▲" : "▼";
    return `<span>${esc(p.crop)} (${esc(p.market)}): ${taka(p.today)}/${esc(p.unit)} <span class="${cls}">${arrow} ${Math.abs(diff)}%</span></span>`;
  }).join("");
  el.innerHTML = `<div class="ticker-track">${items}${items}</div>`;
}

/* ---------- Form helpers ---------- */
function fieldError(input, msg){
  const err = input.parentElement.querySelector(".err");
  if(err){ err.textContent = msg || ""; err.style.display = msg ? "block" : "none"; }
  input.style.borderColor = msg ? "var(--red)" : "";
  return !msg;
}
const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const validPhone = v => /^(\+880|0)1[3-9]\d{8}$/.test(v.replace(/[\s-]/g, ""));
