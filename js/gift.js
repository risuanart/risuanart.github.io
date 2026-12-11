(function () {
  const API_BASE = "https://risuan-checkout.vercel.app";

  const code = new URLSearchParams(window.location.search).get("code") || "";

  const loadingEl = document.getElementById("gift-loading");
  const invalidEl = document.getElementById("gift-invalid");
  const invalidMessageEl = document.getElementById("gift-invalid-message");
  const doneEl = document.getElementById("gift-done");
  const formEl = document.getElementById("gift-form");
  const titleEl = document.getElementById("gift-title");
  const subtitleEl = document.getElementById("gift-subtitle");
  const quotaEl = document.getElementById("gift-quota");
  const errorEl = document.getElementById("gift-error");
  const gridEl = document.getElementById("gift-grid");
  const submitBtn = document.getElementById("gift-submit");

  function showInvalid(message) {
    loadingEl.hidden = true;
    invalidEl.hidden = false;
    invalidMessageEl.textContent = message || "連結無效，請確認網址是否完整。";
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }
  function hideError() {
    errorEl.hidden = true;
  }

  let maxQty = 0;
  const picks = new Map(); // productKey -> qty

  function totalPicked() {
    let sum = 0;
    picks.forEach((qty) => { sum += qty; });
    return sum;
  }

  function updateQuota() {
    const total = totalPicked();
    quotaEl.textContent = `已選 ${total}／${maxQty} 份`;
    quotaEl.classList.toggle("is-full", total >= maxQty);
    gridEl.querySelectorAll("[data-plus]").forEach((btn) => {
      btn.disabled = total >= maxQty;
    });
    submitBtn.disabled = total <= 0;
  }

  function renderCatalog(catalog) {
    gridEl.innerHTML = "";
    catalog.forEach((item) => {
      const card = document.createElement("div");
      card.className = "gift-card";
      card.innerHTML = `
        <div class="gift-card__media">${item.image ? `<img src="${item.image}" alt="${item.name}">` : ""}</div>
        <p class="gift-card__name">${item.name}</p>
        <div class="gift-stepper">
          <button type="button" data-minus aria-label="減少${item.name}">−</button>
          <span class="gift-stepper__count" data-count>0</span>
          <button type="button" data-plus aria-label="增加${item.name}">＋</button>
        </div>
      `;
      const countEl = card.querySelector("[data-count]");
      const minusBtn = card.querySelector("[data-minus]");
      const plusBtn = card.querySelector("[data-plus]");
      function sync() {
        const qty = picks.get(item.productKey) || 0;
        countEl.textContent = String(qty);
        minusBtn.disabled = qty <= 0;
      }
      minusBtn.addEventListener("click", () => {
        const qty = Math.max(0, (picks.get(item.productKey) || 0) - 1);
        if (qty <= 0) picks.delete(item.productKey); else picks.set(item.productKey, qty);
        sync();
        updateQuota();
        hideError();
      });
      plusBtn.addEventListener("click", () => {
        if (totalPicked() >= maxQty) return;
        picks.set(item.productKey, (picks.get(item.productKey) || 0) + 1);
        sync();
        updateQuota();
        hideError();
      });
      sync();
      gridEl.appendChild(card);
    });
  }

  async function init() {
    if (!code) { showInvalid(); return; }
    try {
      const res = await fetch(`${API_BASE}/api/create-order?action=gift-invite-check&code=${encodeURIComponent(code)}`);
      const data = await res.json();
      if (!data.ok) { showInvalid(data.error); return; }
      maxQty = data.maxQty;
      titleEl.textContent = data.label ? `${data.label} 想送你材料包` : "有人想送你材料包";
      subtitleEl.textContent = `可以挑 ${maxQty} 份自己喜歡的款式，同一款也可以重複選，運費由畫室吸收。`;
      renderCatalog(data.catalog);
      updateQuota();
      loadingEl.hidden = true;
      formEl.hidden = false;
    } catch (err) {
      showInvalid("暫時無法確認連結，請稍後重新整理再試。");
    }
  }

  formEl.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideError();
    if (totalPicked() <= 0) { showError("請至少選一份款式"); return; }
    const name = document.getElementById("gift-name").value.trim();
    const phone = document.getElementById("gift-phone").value.trim();
    const email = document.getElementById("gift-email").value.trim();
    const zip = document.getElementById("gift-zip").value.trim();
    const address = document.getElementById("gift-address").value.trim();
    const note = document.getElementById("gift-note").value.trim();
    if (!name || !phone || !zip || !address) { showError("請填寫完整的收件資料"); return; }

    submitBtn.disabled = true;
    submitBtn.textContent = "送出中…";
    try {
      const res = await fetch(`${API_BASE}/api/create-order?action=gift-redeem`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code, name, phone, email, zip, address, note,
          items: Array.from(picks.entries()).map(([productKey, qty]) => ({ productKey, qty })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "送出失敗，請稍後再試");
      formEl.hidden = true;
      doneEl.hidden = false;
    } catch (err) {
      showError(err.message);
      submitBtn.disabled = false;
      submitBtn.textContent = "確認收下禮物";
    }
  });

  init();
})();
