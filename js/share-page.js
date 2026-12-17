// 分享成品頁：登入 → 選自己買過的材料包 → 上傳照片與鼓勵或建議 → 得點數。
// 可分享次數、點數與驗證全部由後端（/api/account share-slots、share-submit）決定。
(function () {
  const $ = (id) => document.getElementById(id);
  const root = $("share-root");
  if (!root || !window.RisuanAccount) return;

  const views = ["share-loading", "share-login", "share-empty", "share-form", "share-done"];
  let giver = null; // 收禮人使用送禮人訂單名額時：{ name, email }

  function show(id) {
    views.forEach((v) => { $(v).hidden = v !== id; });
    // 登入後，沒有完成分享的畫面都提供「朋友送的」入口
    $("share-giver-card").hidden = !(id === "share-empty" || id === "share-form" || id === "share-done");
    $("share-giver-badge").hidden = !giver;
    $("share-gift-message-field").hidden = !giver;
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

  function renderSlots() {
    const select = $("share-slot");
    select.innerHTML = "";
    slots.filter((s) => s.remaining > 0).forEach((s) => {
      const option = document.createElement("option");
      option.value = `${s.orderId}|${s.slotKey}`;
      const date = s.createdAt ? s.createdAt.slice(5, 10).replace("-", "/") : "";
      option.textContent = `剩 ${s.remaining} 次｜${s.label}${s.schemeName ? `（${s.schemeName}）` : ""}｜${date} 訂單`;
      select.appendChild(option);
    });
  }

  async function load() {
    const customer = window.RisuanAccount.getCustomer();
    if (!customer) {
      try { sessionStorage.setItem("risuan-login-return-to", location.pathname); } catch (e) {}
      show("share-login");
      return;
    }
    show("share-loading");
    giver = null;
    loadFeed();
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
          $("share-done-text").textContent = "你目前買過的項目，分享次數都已經用完了。之後再買材料包，就會有新的分享次數。";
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
    setError("");
    const text = $("share-text").value.trim();
    if (!$("share-slot").value) return setError("請選擇要分享哪一款。");
    if (images.length < 1) return setError("請先上傳至少 1 張成品照片。");
    if (charCount(text) < rules.textMin) return setError(`鼓勵或建議至少要 ${rules.textMin} 個字。`);
    if (charCount(text) > rules.textMax) return setError(`鼓勵或建議最多 ${rules.textMax} 個字。`);
    if (!$("share-consent").checked) return setError("請先勾選同意公開展示。");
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
        ? `已經送給你 ${result.points} 點回饋點數，登入會員中心就能看到。如果你寫的內容特別用心，我們看過之後還會額外加點。`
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
    if (!giver) return load();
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
    const errorEl = $("share-giver-error");
    errorEl.hidden = true;
    const name = $("share-giver-name").value.trim();
    const email = $("share-giver-email").value.trim();
    if (!name || !email) {
      errorEl.textContent = "請填寫送禮人的姓名和 Email。";
      errorEl.hidden = false;
      return;
    }
    const button = $("share-giver-submit");
    button.disabled = true;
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
      errorEl.textContent = err.message || "查詢失敗，請稍後再試一次。";
      errorEl.hidden = false;
    } finally {
      button.disabled = false;
    }
  });

  $("share-giver-reset").addEventListener("click", load);
  window.addEventListener(window.RisuanAccount.CHANGE_EVENT, () => {
    const customer = window.RisuanAccount.getCustomer();
    const key = customer ? customer.email : "";
    if (key !== loadedFor) { loadedFor = key; load(); }
  });
  loadedFor = (window.RisuanAccount.getCustomer() || {}).email || "";
  load();
})();
