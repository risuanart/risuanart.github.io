// 分享成品頁：登入 → 選自己買過的材料包 → 上傳照片與鼓勵或建議 → 得點數。
// 可分享次數、點數與驗證全部由後端（/api/account share-slots、share-submit）決定。
(function () {
  const $ = (id) => document.getElementById(id);
  const root = $("share-root");
  if (!root || !window.RisuanAccount) return;

  const views = ["share-loading", "share-choose", "share-login", "share-empty", "share-form", "share-done"];
  // 預覽模式（?preview=畫面名稱）：不用登入就能看到每一個畫面，全部是示範資料，不會送出任何資料或點數。
  const preview = new URLSearchParams(location.search).get("preview");
  let previewLoggedIn = true; // 預覽時，哪些畫面算「已登入」（只影響是否顯示目前登入的帳號那一列）
  const PENDING_KEY = "risuan-share-pending";
  const PENDING_MS = 60 * 60 * 1000;

  // 登入或註冊會離開這一頁，回來之前先把「選了哪一種、送禮人資料」記起來（一小時內有效）
  function readPending() {
    try {
      const p = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
      if (p && Date.now() - p.at < PENDING_MS) return p;
    } catch (e) {}
    return null;
  }
  function writePending(data) {
    try { localStorage.setItem(PENDING_KEY, JSON.stringify({ ...data, at: Date.now() })); } catch (e) {}
  }
  function clearPending() {
    try { localStorage.removeItem(PENDING_KEY); } catch (e) {}
  }
  function goLogin() {
    try { sessionStorage.setItem("risuan-login-return-to", location.pathname); } catch (e) {}
    location.assign("../account/");
  }
  let giver = null; // 收禮人使用送禮人訂單名額時：{ name, email }
  const EMPTY_NOTE = $("share-empty").querySelector(".share-note").textContent;

  function show(id, opts = {}) {
    views.forEach((v) => { $(v).hidden = v !== id; });
    // 登入後，沒有完成分享的畫面都提供「朋友送的」入口；沒登入選「朋友送的」時也顯示
    const loggedIn = Boolean(window.RisuanAccount.getCustomer());
    // 「這是來自朋友的禮物嗎？」只屬於「朋友送我的」那條路：填送禮人資料、查不到時才顯示。
    // 走「我自己下單的」那條路時不再另外補入口，避免客人搞不清楚自己在哪一條路上。
    $("share-giver-card").hidden = !(opts.giverEntry || opts.giverCard);
    $("share-giver-hint").hidden = loggedIn;
    $("share-giver-back").hidden = !(opts.giverEntry || opts.giverCard);
    $("share-giver-back").textContent = "重新選擇";
    $("share-giver-submit").textContent = loggedIn ? "查詢他的訂單" : "下一步：登入並查詢";
    $("share-giver-badge").hidden = !giver;
    $("share-gift-message-field").hidden = !giver;
    updateAccountBar();
    keepStepInView();
  }

  // 換步驟時，如果新內容的頂端已經在畫面上方（客人原本捲到頁面下面按的按鈕），就自動捲回去，
  // 不用自己往上滑。剛打開頁面時內容本來就在上方，不會捲動。
  function keepStepInView() {
    requestAnimationFrame(() => {
      const target = Array.from(root.querySelectorAll(".share-card")).find(
        (el) => !el.hidden && !el.classList.contains("share-preview") && el.id !== "share-feed-card"
      );
      if (!target) return;
      const top = target.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.85) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  // 登入後每個畫面都顯示「目前登入哪個帳號」，點數會進這個帳號，也能直接換帳號
  function updateAccountBar() {
    const bar = $("share-account-bar");
    const customer = preview ? (previewLoggedIn ? { email: "demo@example.com" } : null) : window.RisuanAccount.getCustomer();
    bar.hidden = !customer;
    if (customer) $("share-account-email").textContent = customer.email;
    $("share-logout").hidden = Boolean(preview);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // 送禮人：看到收到禮物的朋友是誰、分享了哪一款、留了什麼話
  async function loadFeed() {
    try {
      const data = await window.RisuanAccount.apiFetch("/api/account", {
        method: "POST",
        body: JSON.stringify({ action: "share-gift-feed" }),
      });
      const list = data.responses || [];
      $("share-feed-card").hidden = list.length === 0;
      $("share-feed-list").innerHTML = list.map((r) => `<li>
        <div><span class="share-feed__who">${escapeHtml(r.nickname)}</span>（${escapeHtml(r.email)}）</div>
        <div class="share-feed__meta">${escapeHtml((r.createdAt || "").slice(0, 10))}　分享了「${escapeHtml(r.productName)}${r.schemeName ? `（${escapeHtml(r.schemeName)}）` : ""}」</div>
        ${r.message ? `<p class="share-feed__msg">${escapeHtml(r.message)}</p>` : ""}
      </li>`).join("");
    } catch (e) {
      $("share-feed-card").hidden = true;
    }
  }

  let rules = { basePoints: 10, textMin: 10, textMax: 300, maxImages: 3 };
  let slots = [];
  let images = [];
  let busy = 0;
  let loadedFor = null;

  function charCount(text) { return Array.from(text).length; }

  // 暱稱跟會員姓名、送禮人姓名一樣（或包含）時，送出前提醒一次，避免不小心公開真名
  function normalizeName(value) { return String(value || "").normalize("NFKC").replace(/\s+/g, "").toLowerCase(); }
  function nicknameLooksLikeName(nickname) {
    const nick = normalizeName(nickname);
    if (nick.length < 2) return false;
    const customer = window.RisuanAccount.getCustomer();
    const names = [customer && customer.name, giver && giver.name].map(normalizeName).filter((n) => n.length >= 2);
    return names.some((name) => nick === name || nick.includes(name) || name.includes(nick));
  }

  // 前端先把照片縮到最長邊 1280px、JPEG 約 380KB 以內，手機直接上傳原圖會太大。
  function shrink(file, cb) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        let q = 0.78;
        let url = canvas.toDataURL("image/jpeg", q);
        while (url.length > 380000 && q > 0.35) {
          q -= 0.1;
          url = canvas.toDataURL("image/jpeg", q);
        }
        cb(url);
      };
      img.onerror = () => cb("");
      img.src = reader.result;
    };
    reader.onerror = () => cb("");
    reader.readAsDataURL(file);
  }

  function setError(message) {
    const el = $("share-error");
    el.textContent = message || "";
    el.hidden = !message;
  }

  function updateSubmit() {
    const len = charCount($("share-text").value.trim());
    const counter = $("share-counter");
    counter.textContent = `${len} / ${rules.textMax}`;
    counter.classList.toggle("is-bad", len > 0 && len < rules.textMin);
    $("share-submit").disabled = busy > 0;
  }

  // 把每個可分享的品項畫成有商品圖的卡片，點選就是選擇；次數用完的也列出來但不能選
  const FREE_ICON = '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8l9-5 9 5v8l-9 5-9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg>';
  // 卡片下方的次數說明：材料包「共購買 N 份」，單買品項依金額算
  function slotMeta(s, available) {
    if (s.kind === "free") return available ? `單買品項每滿 NT$500 算 1 次，還可分享 ${s.remaining} 次` : "單買品項已分享完";
    return available ? `共購買 ${s.capacity} 份，還可分享 ${s.remaining} 次` : `共購買 ${s.capacity} 份，已分享完`;
  }
  function renderSlots() {
    const grid = $("share-slot-grid");
    const hidden = $("share-slot");
    grid.innerHTML = "";
    hidden.value = "";
    let firstAvailable = null;
    slots.forEach((s, index) => {
      const available = s.remaining > 0;
      const value = `${s.orderId}|${s.slotKey}`;
      const name = `${s.label}${s.schemeName ? `（${s.schemeName}）` : ""}`;
      const card = document.createElement("label");
      card.className = "share-slot" + (available ? "" : " is-disabled");
      card.innerHTML = `
        <input type="radio" name="share-slot-choice" value="${escapeHtml(value)}" ${available ? "" : "disabled"}>
        <span class="share-slot__img">${s.image ? `<img src="${escapeHtml(s.image)}" alt="" loading="lazy">` : FREE_ICON}</span>
        <span class="share-slot__name">${escapeHtml(name)}</span>
        <span class="share-slot__meta">${escapeHtml(slotMeta(s, available))}</span>`;
      const radio = card.querySelector("input");
      radio.addEventListener("change", () => { hidden.value = value; });
      grid.appendChild(card);
      if (available && !firstAvailable) firstAvailable = radio;
    });
    // 預設選第一個還有次數的品項，客人只有一種可選時就不用再點
    if (firstAvailable) {
      firstAvailable.checked = true;
      hidden.value = firstAvailable.value;
    }
  }

  // opts.own：客人在「我自己下單的」按鈕上按下去，直接載入自己的訂單
  async function load(opts = {}) {
    const customer = window.RisuanAccount.getCustomer();
    giver = null;
    if (!customer) {
      // 還沒登入：先讓他選是自己下單的、還是朋友送的，不要一進來就是登入畫面
      show("share-choose");
      return;
    }
    const pending = readPending();
    loadFeed();
    // 已登入，但還沒選要走哪一條路（也不是剛從登入回來）：先停在選擇畫面
    if (!opts.own && !pending) {
      show("share-choose");
      return;
    }
    show("share-loading");
    $("share-empty").querySelector(".share-note").textContent = EMPTY_NOTE;
    $("share-giver-error").hidden = true;
    // 剛從登入／註冊回來，而且登入前已經填好送禮人資料：直接幫他查
    clearPending();
    if (!opts.own && pending && pending.mode === "gift" && pending.giver) {
      $("share-giver-name").value = pending.giver.name;
      $("share-giver-email").value = pending.giver.email;
      await lookupGiver(pending.giver.name, pending.giver.email);
      return;
    }
    try {
      const data = await window.RisuanAccount.apiFetch("/api/account", {
        method: "POST",
        body: JSON.stringify({ action: "share-slots" }),
      });
      rules = data.rules || rules;
      slots = data.slots || [];
      if (!slots.some((s) => s.remaining > 0)) {
        show(slots.length ? "share-done" : "share-empty");
        if (slots.length) {
          $("share-done-text").textContent = "你目前買過的品項，分享次數都已經用完了。之後再買材料包，就會有新的分享次數。";
          $("share-again").hidden = true;
        }
        return;
      }
      renderSlots();
      images = [];
      $("share-previews").innerHTML = "";
      $("share-text").value = "";
      $("share-gift-message").value = "";
      $("share-consent").checked = false;
      setError("");
      updateSubmit();
      show("share-form");
    } catch (err) {
      show("share-empty");
      $("share-empty").querySelector(".share-note").textContent = err.message || "載入失敗，請重新整理後再試。";
    }
  }

  $("share-pick").addEventListener("click", () => $("share-files").click());
  $("share-files").addEventListener("change", (event) => {
    const files = Array.from(event.target.files || []).slice(0, rules.maxImages);
    const previews = $("share-previews");
    previews.innerHTML = "";
    images = [];
    busy = files.length;
    $("share-pick").textContent = files.length ? `已選 ${files.length} 張（點一下重選）` : "選擇照片";
    updateSubmit();
    files.forEach((file) => {
      shrink(file, (url) => {
        if (url) {
          images.push(url);
          const img = document.createElement("img");
          img.src = url;
          img.alt = "";
          previews.appendChild(img);
        }
        busy -= 1;
        updateSubmit();
      });
    });
  });
  $("share-text").addEventListener("input", updateSubmit);

  $("share-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (preview) return runPreview("done");
    setError("");
    const text = $("share-text").value.trim();
    if (!$("share-slot").value) return setError("請選擇要分享哪一款。");
    if (images.length < 1) return setError("請先上傳至少 1 張成品照片。");
    if (charCount(text) < rules.textMin) return setError(`鼓勵或建議至少要 ${rules.textMin} 個字。`);
    if (charCount(text) > rules.textMax) return setError(`鼓勵或建議最多 ${rules.textMax} 個字。`);
    if (!$("share-consent").checked) return setError("請先勾選同意公開展示。");
    const nickname = $("share-nickname").value.trim();
    if (nickname && nicknameLooksLikeName(nickname)) {
      if (!window.confirm(`你填的暱稱「${nickname}」和姓名一樣，公開展示時會顯示這個名字。\n\n確定要使用嗎？按「取消」可以回去修改。`)) {
        $("share-nickname").focus();
        return;
      }
    }
    const [orderId, slotKey] = $("share-slot").value.split("|");
    const button = $("share-submit");
    button.disabled = true;
    button.textContent = "送出中…";
    try {
      const result = await window.RisuanAccount.apiFetch("/api/account", {
        method: "POST",
        body: JSON.stringify({
          action: "share-submit",
          orderId,
          slotKey,
          text,
          nickname: $("share-nickname").value.trim(),
          images,
          consent: true,
          ...(giver ? { giverName: giver.name, giverEmail: giver.email, giftMessage: $("share-gift-message").value.trim() } : {}),
        }),
      });
      $("share-done-text").textContent = result.points > 0
        ? `${result.points} 點回饋點數已經存入，登入會員中心就能看到～\n寫的內容特別用心，我們看過之後還會驚喜加點！`
        : "我們收到你的分享了。";
      show("share-done");
      // 還有剩餘次數才顯示「再分享一則」
      try {
        const data = await window.RisuanAccount.apiFetch("/api/account", { method: "POST", body: JSON.stringify({ action: "share-slots", ...(giver ? { giverName: giver.name, giverEmail: giver.email } : {}) }) });
        slots = data.slots || [];
      } catch (e) {}
      $("share-again").hidden = !slots.some((s) => s.remaining > 0);
    } catch (err) {
      setError(err.message || "送出失敗，請稍後再試一次。");
    } finally {
      button.textContent = "送出分享";
      updateSubmit();
    }
  });

  $("share-again").addEventListener("click", async () => {
    if (!giver) return load({ own: true });
    // 繼續用同一位送禮人的名額，不用重填
    const saved = giver;
    try {
      const data = await window.RisuanAccount.apiFetch("/api/account", {
        method: "POST",
        body: JSON.stringify({ action: "share-slots", giverName: saved.name, giverEmail: saved.email }),
      });
      slots = data.slots || [];
      giver = saved;
      renderSlots();
      images = [];
      $("share-previews").innerHTML = "";
      $("share-text").value = "";
      $("share-gift-message").value = "";
      $("share-consent").checked = false;
      setError("");
      updateSubmit();
      show("share-form");
    } catch (err) {
      load();
    }
  });

  $("share-giver-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (preview) return runPreview("form-gift");
    const errorEl = $("share-giver-error");
    errorEl.hidden = true;
    const name = $("share-giver-name").value.trim();
    const email = $("share-giver-email").value.trim();
    if (!name || !email) {
      errorEl.textContent = "還差一點點，請填寫送禮人的姓名和 Email。";
      errorEl.hidden = false;
      return;
    }
    // 還沒登入：先記起來，去登入或註冊，回來後自動查詢
    if (!window.RisuanAccount.getCustomer()) {
      writePending({ mode: "gift", giver: { name, email } });
      goLogin();
      return;
    }
    const button = $("share-giver-submit");
    button.disabled = true;
    try {
      await lookupGiver(name, email);
    } finally {
      button.disabled = false;
    }
  });

  // 用送禮人的姓名與 Email 查詢，成功就顯示表單，失敗留在送禮人資料卡並顯示原因
  async function lookupGiver(name, email) {
    const errorEl = $("share-giver-error");
    errorEl.hidden = true;
    try {
      const data = await window.RisuanAccount.apiFetch("/api/account", {
        method: "POST",
        body: JSON.stringify({ action: "share-slots", giverName: name, giverEmail: email }),
      });
      rules = data.rules || rules;
      slots = data.slots || [];
      giver = { name, email };
      renderSlots();
      images = [];
      $("share-previews").innerHTML = "";
      $("share-text").value = "";
      $("share-gift-message").value = "";
      $("share-consent").checked = false;
      setError("");
      updateSubmit();
      show("share-form");
    } catch (err) {
      giver = null;
      show("share-none", { giverCard: true });
      errorEl.textContent = err.message || "咦，查詢好像出了一點問題，請稍後再試一次。";
      errorEl.hidden = false;
    }
  }

  // 沒登入時的選擇
  $("share-choose-own").addEventListener("click", () => {
    if (window.RisuanAccount.getCustomer()) return load({ own: true });
    writePending({ mode: "own" });
    try { sessionStorage.setItem("risuan-login-return-to", location.pathname); } catch (e) {}
    show("share-login");
  });
  $("share-choose-gift").addEventListener("click", () => show("share-none", { giverEntry: true }));
  $("share-login-back").addEventListener("click", () => show("share-choose"));
  $("share-giver-back").addEventListener("click", () => show("share-choose"));
  $("share-empty-back").addEventListener("click", () => show("share-choose"));

  $("share-giver-reset").addEventListener("click", () => {
    giver = null;
    show("share-choose");
  });
  $("share-logout").addEventListener("click", async () => {
    try { await window.RisuanAccount.logout(); } catch (err) { /* 登出失敗時保持原狀 */ }
  });

  const PREVIEW_STATES = [
    ["choose", "選擇身分"],
    ["login", "登入（自己下單）"],
    ["gift-entry", "朋友送的：填送禮人資料"],
    ["gift-error", "找不到送禮人"],
    ["empty", "沒有可分享的品項"],
    ["form", "上傳表單（自己下單）"],
    ["form-gift", "上傳表單（朋友送的）"],
    ["done", "送出後的感謝畫面"],
    ["used-up", "次數都用完了"],
    ["feed", "送禮人看到的朋友名單"],
  ];
  const MOCK_SLOTS = [
    { orderId: "RS-DEMO", slotKey: "kit:sand-art-fu", label: "春聯砂畫材料包・福星 Starry Fu", schemeName: "", image: "/assets/images/products/sand-art-fu/sand-art-fu-cutout.webp", createdAt: "2026-12-10T08:00:00Z", capacity: 2, used: 0, remaining: 2 },
    { orderId: "RS-DEMO", slotKey: "kit:fluid-art-light-red", label: "春聯流動畫材料包（經典紅）", schemeName: "", image: "/assets/images/products/fluid-art/fluid-art-light-cutout-red.webp", createdAt: "2026-12-10T08:00:00Z", capacity: 1, used: 1, remaining: 0 },
    { orderId: "RS-DEMO", slotKey: "free", label: "自由創作組合（底板、色沙等單買商品）", schemeName: "", image: "", createdAt: "2026-12-10T08:00:00Z", capacity: 1, used: 0, remaining: 1 },
  ];

  function runPreview(state) {
    // 預覽用的橫幅與切換連結
    let banner = $("share-preview-banner");
    if (!banner) {
      banner = document.createElement("article");
      banner.className = "share-card share-preview";
      banner.id = "share-preview-banner";
      banner.innerHTML = `<p class="share-note"><strong>預覽模式</strong>：這是示範畫面，不會送出任何資料，也不會給點數。</p>
        <p class="share-preview__links">${PREVIEW_STATES.map(([key, label]) => `<a href="?preview=${key}" data-preview="${key}">${label}</a>`).join("")}</p>`;
      root.insertBefore(banner, root.firstChild);
      banner.addEventListener("click", (event) => {
        const link = event.target.closest("a[data-preview]");
        if (!link) return;
        event.preventDefault();
        history.replaceState(null, "", `?preview=${link.dataset.preview}`);
        runPreview(link.dataset.preview);
      });
    }
    banner.querySelectorAll("a[data-preview]").forEach((a) => a.classList.toggle("is-current", a.dataset.preview === state));

    giver = null;
    previewLoggedIn = !["choose", "login", "gift-entry"].includes(state);
    $("share-giver-error").hidden = true;
    $("share-feed-card").hidden = true;
    rules = { basePoints: 10, textMin: 10, textMax: 300, maxImages: 3 };
    slots = MOCK_SLOTS;
    switch (state) {
      case "login": show("share-login"); break;
      case "gift-entry": show("share-none", { giverEntry: true }); break;
      case "gift-error":
        show("share-none", { giverCard: true });
        $("share-giver-error").textContent = "找不到這份訂單，是不是送禮人的姓名或 Email 輸入錯了呢？請確認和他下單時填的一樣，再試一次，送禮人的心意正在等你。如果這份訂單已經有人分享過了，也會查不到喔。";
        $("share-giver-error").hidden = false;
        break;
      case "empty": show("share-empty"); break;
      case "form": renderSlots(); updateSubmit(); show("share-form"); break;
      case "form-gift": giver = { name: "陳大明", email: "friend@example.com" }; renderSlots(); updateSubmit(); show("share-form"); break;
      case "done":
        $("share-done-text").textContent = "10 點回饋點數已經存入，登入會員中心就能看到～\n寫的內容特別用心，我們看過之後還會驚喜加點！";
        $("share-again").hidden = false;
        show("share-done");
        break;
      case "used-up":
        $("share-done-text").textContent = "你目前買過的品項，分享次數都已經用完了。之後再買材料包，就會有新的分享次數。";
        $("share-again").hidden = true;
        show("share-done");
        break;
      case "feed":
        $("share-feed-list").innerHTML = `<li>
          <div><span class="share-feed__who">阿美</span>（friend@example.com）</div>
          <div class="share-feed__meta">2026-12-18　分享了「春聯砂畫材料包・福星 Starry Fu」</div>
          <p class="share-feed__msg">謝謝你送我這份禮物，做的時候一直想到你。</p></li>`;
        $("share-feed-card").hidden = false;
        show("share-done");
        break;
      default: show("share-choose");
    }
  }

  if (preview) {
    runPreview(preview);
    return;
  }

  window.addEventListener(window.RisuanAccount.CHANGE_EVENT, () => {
    const customer = window.RisuanAccount.getCustomer();
    const key = customer ? customer.email : "";
    if (key !== loadedFor) { loadedFor = key; load(); }
  });
  loadedFor = (window.RisuanAccount.getCustomer() || {}).email || "";
  load();
})();
