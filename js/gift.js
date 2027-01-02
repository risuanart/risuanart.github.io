(function () {
  const API_BASE = "https://risuan-checkout.vercel.app";

  const params = new URLSearchParams(window.location.search);
  const code = params.get("code") || "";
  let orderId = params.get("orderId") || "";

  const loadingEl = document.getElementById("gift-loading");
  const invalidEl = document.getElementById("gift-invalid");
  const invalidMessageEl = document.getElementById("gift-invalid-message");
  const doneEl = document.getElementById("gift-done");
  const formEl = document.getElementById("gift-form");
  const greetingEl = document.getElementById("gift-greeting");
  const subtitleEl = document.getElementById("gift-subtitle");
  const quotaEl = document.getElementById("gift-quota");
  const errorEl = document.getElementById("gift-error");
  const gridEl = document.getElementById("gift-grid");
  const submitBtn = document.getElementById("gift-submit");

  const nameInput = document.getElementById("gift-name");
  const phoneInput = document.getElementById("gift-phone");
  const emailInput = document.getElementById("gift-email");
  const noteInput = document.getElementById("gift-note");

  const shippingCvsLink = document.getElementById("gift-shipping-cvs-link");
  const shippingHomeBtn = document.getElementById("gift-shipping-home-btn");
  const confirmStoreEl = document.getElementById("gift-confirm-store");
  const homeAddressFields = document.getElementById("gift-home-address-fields");
  const receiverCountySelect = document.getElementById("gift-receiver-county");
  const receiverDistrictSelect = document.getElementById("gift-receiver-district");
  const receiverZipcodeInput = document.getElementById("gift-receiver-zipcode");
  const receiverAddressDetailInput = document.getElementById("gift-receiver-address-detail");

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

  function orderAccessKey(id) {
    return "risuan-gift-access:" + id;
  }
  function saveOrderAccess(id, token) {
    try { sessionStorage.setItem(orderAccessKey(id), token); } catch {}
  }
  function readOrderAccess(id) {
    try { return sessionStorage.getItem(orderAccessKey(id)) || ""; } catch { return ""; }
  }

  // 收件人填到一半如果點「超商取貨」，整頁會跳轉去綠界選門市再跳回來，
  // DOM 會重新載入、已經填的姓名/電話/Email/留言會不見——比照
  // js/checkout.js 的 DRAFT_STORAGE_KEY 作法，送出前先存 sessionStorage，
  // 回來後自動帶回。
  const DRAFT_KEY = "risuan-gift-draft";
  const draftInputs = [nameInput, phoneInput, emailInput, noteInput];
  function saveDraft() {
    const draft = {};
    draftInputs.forEach((el) => { draft[el.id] = el.value; });
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch {}
  }
  function restoreDraft() {
    let draft;
    try { draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null"); } catch { draft = null; }
    if (!draft) return;
    draftInputs.forEach((el) => {
      if (draft[el.id] && !el.value) el.value = draft[el.id];
    });
  }
  draftInputs.forEach((el) => el.addEventListener("input", saveDraft));

  let maxQty = 0;
  const picks = new Map(); // productKey -> qty
  let itemsLocked = false; // true 之後（已經建立草稿訂單）不能再改款式／份數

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
      btn.disabled = itemsLocked || total >= maxQty;
    });
    gridEl.querySelectorAll("[data-minus]").forEach((btn) => {
      if (itemsLocked) btn.disabled = true;
    });
  }

  function lockItems() {
    itemsLocked = true;
    gridEl.querySelectorAll(".gift-stepper").forEach((el) => el.setAttribute("data-locked", ""));
    updateQuota();
  }

  // 羊Diss舞蹈實際是20cm，其餘春聯款式都是15cm（跟js/cart.js的
  // PRODUCTS.sizeCm一致，後端的贈禮目錄沒有存這個欄位，直接在前端寫
  // 死這張小對照表）。比照js/products-overview.js既有的縮放作法：
  // 用padding把縮圖往內縮，尺寸越小的款式縮圖留白越多，20cm的款式
  // 縮圖才會明顯比15cm的大一點，而不是每款都硬塞滿整個格子。
  const GIFT_SIZE_CM = {
    "sand-art-artist-sheep-red": 20,
    "sand-art-artist-sheep-blue": 20,
  };
  const DEFAULT_SIZE_CM = 15;
  const MAX_FILL_RATIO = 0.82;
  function sizeScalePadding(sizeCm, maxSizeCm) {
    if (!sizeCm || !maxSizeCm) return 0;
    const ratio = (sizeCm / maxSizeCm) * MAX_FILL_RATIO;
    const paddingPercent = ((1 - ratio) / 2) * 100;
    return paddingPercent > 0.05 ? paddingPercent : 0;
  }

  function renderCatalog(catalog) {
    gridEl.innerHTML = "";
    const maxSizeCm = catalog.reduce((max, item) => {
      const sizeCm = GIFT_SIZE_CM[item.productKey] || DEFAULT_SIZE_CM;
      return sizeCm > max ? sizeCm : max;
    }, 0);
    catalog.forEach((item) => {
      const sizeCm = GIFT_SIZE_CM[item.productKey] || DEFAULT_SIZE_CM;
      const inset = sizeScalePadding(sizeCm, maxSizeCm);
      const mediaStyle = inset ? ` style="padding:${inset.toFixed(2)}%"` : "";
      const card = document.createElement("div");
      card.className = "gift-card";
      card.innerHTML = `
        <div class="gift-card__media"${mediaStyle}>${item.image ? `<img src="${item.image}" alt="${item.name}">` : ""}</div>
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
        minusBtn.disabled = itemsLocked || qty <= 0;
      }
      minusBtn.addEventListener("click", () => {
        if (itemsLocked) return;
        const qty = Math.max(0, (picks.get(item.productKey) || 0) - 1);
        if (qty <= 0) picks.delete(item.productKey); else picks.set(item.productKey, qty);
        sync();
        updateQuota();
        hideError();
      });
      plusBtn.addEventListener("click", () => {
        if (itemsLocked || totalPicked() >= maxQty) return;
        picks.set(item.productKey, (picks.get(item.productKey) || 0) + 1);
        sync();
        updateQuota();
        hideError();
      });
      sync();
      gridEl.appendChild(card);
    });
  }

  function renderItemsSummary(items) {
    gridEl.innerHTML = "";
    const list = document.createElement("ul");
    list.className = "gift-items-summary";
    items.forEach((item) => {
      const li = document.createElement("li");
      li.textContent = `${item.name} × ${item.qty}`;
      list.appendChild(li);
    });
    gridEl.appendChild(list);
  }

  // --- 縣市／鄉鎮市區自動帶出郵遞區號（比照 js/checkout.js 同一段邏輯） ---
  if (window.TW_POSTAL_CODES) {
    Object.keys(window.TW_POSTAL_CODES).forEach((county) => {
      const opt = document.createElement("option");
      opt.value = county;
      opt.textContent = county;
      receiverCountySelect.appendChild(opt);
    });
  }
  function resetDistrictSelect(placeholder) {
    receiverDistrictSelect.innerHTML = "";
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = placeholder;
    receiverDistrictSelect.appendChild(opt);
  }
  resetDistrictSelect("請先選縣市");
  receiverCountySelect.addEventListener("change", () => {
    const county = receiverCountySelect.value;
    receiverZipcodeInput.value = "";
    if (!county || !window.TW_POSTAL_CODES) {
      receiverDistrictSelect.disabled = true;
      resetDistrictSelect("請先選縣市");
      updateSubmitEnabled();
      return;
    }
    receiverDistrictSelect.disabled = false;
    resetDistrictSelect("請選擇");
    Object.keys(window.TW_POSTAL_CODES[county]).forEach((district) => {
      const opt = document.createElement("option");
      opt.value = district;
      opt.textContent = district;
      receiverDistrictSelect.appendChild(opt);
    });
    updateSubmitEnabled();
  });
  receiverDistrictSelect.addEventListener("change", () => {
    const county = receiverCountySelect.value;
    const district = receiverDistrictSelect.value;
    receiverZipcodeInput.value =
      county && district && window.TW_POSTAL_CODES ? window.TW_POSTAL_CODES[county][district] || "" : "";
    updateSubmitEnabled();
  });
  receiverAddressDetailInput.addEventListener("input", updateSubmitEnabled);

  let currentShippingMethod = null;
  let giftCountry = "";
  const internationalFields = document.getElementById("gift-international-fields");
  const internationalAddressInputs = ["street", "city", "region"].map(
    field => document.getElementById(`gift-international-${field}`)
  );
  const internationalZip = document.getElementById("gift-international-zip");

  function applyGiftCountry(country) {
    if (!country) return;
    giftCountry = country;
    currentShippingMethod = "international";
    document.getElementById("gift-shipping-picker").hidden = true;
    internationalFields.hidden = false;
    document.getElementById("gift-international-country").textContent =
      country === "AU" ? "寄送至澳洲 Australia" : "寄送至加拿大 Canada";
    phoneInput.maxLength = 25;
    const phoneCode = document.getElementById("gift-phone-code");
    phoneCode.textContent = country === "AU" ? "澳洲 +61" : "加拿大 +1";
    phoneCode.hidden = false;
    phoneInput.placeholder = country === "AU" ? "412 345 678" : "416 555 0123";
    nameInput.placeholder = "Full name in English";
  }
  let currentCvsStore = null;

  function renderShippingState() {
    shippingCvsLink.setAttribute("aria-pressed", currentShippingMethod === "cvs" ? "true" : "false");
    shippingHomeBtn.setAttribute("aria-pressed", currentShippingMethod === "home" ? "true" : "false");

    confirmStoreEl.hidden = !(currentShippingMethod === "cvs" && currentCvsStore);
    if (currentShippingMethod === "cvs" && currentCvsStore) {
      confirmStoreEl.querySelector(".confirm-store__name").textContent = currentCvsStore.CVSStoreName;
      confirmStoreEl.querySelector(".confirm-store__address").textContent = currentCvsStore.CVSAddress;
    }

    homeAddressFields.hidden = currentShippingMethod !== "home";
    updateSubmitEnabled();
  }

  function updateSubmitEnabled() {
    if (!submitBtn) return;
    const phone = phoneInput.value.trim();
    const international = currentShippingMethod === "international";
    const digits = phone.replace(/\D/g, "");
    const phoneOk = international
      ? /^[\d ()-]+$/.test(phone) &&
        (giftCountry === "AU" ? /^(?:0)?[2-478]\d{8}$/.test(digits) : /^[2-9]\d{9}$/.test(digits))
      : /^09\d{8}$/.test(phone);
    const name = nameInput.value.trim();
    const contactOk = (international ? /^[A-Za-z][A-Za-z .'-]*$/.test(name) : Boolean(name)) && phoneOk;
    const shippingOk = international
      ? internationalAddressInputs.every(input => /^[ -~]+$/.test(input.value.trim()) && /[A-Za-z]/.test(input.value)) &&
        (giftCountry === "AU" ? /^\d{4}$/ : /^[A-Z]\d[A-Z] ?\d[A-Z]\d$/i).test(internationalZip.value.trim())
      : currentShippingMethod === "cvs"
      ? Boolean(currentCvsStore && currentCvsStore.CVSStoreID)
      : currentShippingMethod === "home"
        ? Boolean(receiverZipcodeInput.value.trim() && receiverAddressDetailInput.value.trim())
        : false;
    submitBtn.disabled = !(contactOk && shippingOk);
  }
  [nameInput, phoneInput, ...internationalAddressInputs, internationalZip].forEach((el) => el.addEventListener("input", updateSubmitEnabled));

  shippingHomeBtn.addEventListener("click", () => {
    currentShippingMethod = "home";
    currentCvsStore = null;
    renderShippingState();
    receiverCountySelect.focus();
  });

  // 選款式／填聯絡資料／選送貨方式全部放同一頁（2026-12-11 使用者反映分
  // 步驟的「下一步」按鈕沒反應，加上這是要給朋友的贈禮連結，不需要太嚴謹
  // 的分段流程，改成一頁show完，只在真的需要 orderId 的時候（要去綠界
  // 選超商門市、或是送出送出）才在背景建立草稿訂單，使用者感覺不到這個
  // 步驟存在。
  async function ensureDraftOrder() {
    if (orderId) return true;
    if (totalPicked() <= 0) {
      showError("請先選擇想要的款式");
      return false;
    }
    hideError();
    try {
      const res = await fetch(`${API_BASE}/api/create-order?action=gift-order-start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          items: Array.from(picks.entries()).map(([productKey, qty]) => ({ productKey, qty })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "建立失敗，請稍後再試");
      orderId = data.orderId;
      saveOrderAccess(orderId, data.orderAccessToken);
      history.replaceState(null, "", `?orderId=${encodeURIComponent(orderId)}`);
      lockItems();
      return true;
    } catch (err) {
      showError(err.message);
      return false;
    }
  }

  shippingCvsLink.addEventListener("click", async (event) => {
    event.preventDefault();
    const ok = await ensureDraftOrder();
    if (!ok) return;
    saveDraft();
    const mapForm = document.createElement("form");
    mapForm.method = "POST";
    mapForm.action = `${API_BASE}/api/logistics-map`;
    const data = { orderId, orderAccessToken: readOrderAccess(orderId) };
    Object.entries(data).forEach(([name, value]) => {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = value;
      mapForm.appendChild(input);
    });
    document.body.appendChild(mapForm);
    mapForm.submit();
  });

  function applyRecipientGreeting(instagram) {
    greetingEl.textContent = instagram ? `嗨～親愛的 @${instagram}` : "嗨～親愛的你";
  }

  async function initFromCode() {
    try {
      const res = await fetch(`${API_BASE}/api/create-order?action=gift-invite-check&code=${encodeURIComponent(code)}`);
      const data = await res.json();
      if (!data.ok) { showInvalid(data.error); return; }
      maxQty = data.maxQty;
      applyRecipientGreeting(data.instagram);
      applyGiftCountry(data.country);
      subtitleEl.textContent = `新的一年，想親手挑一份春聯材料包送給你！可以挑 ${maxQty} 份自己喜歡的款式，寄給你呦！`;
      renderCatalog(data.catalog);
      updateQuota();
      restoreDraft();
      renderShippingState();
      loadingEl.hidden = true;
      formEl.hidden = false;
    } catch (err) {
      showInvalid("暫時無法確認連結，請稍後重新整理再試。");
    }
  }

  async function initFromOrderId() {
    try {
      const token = readOrderAccess(orderId);
      const res = await fetch(`${API_BASE}/api/account?orderId=${encodeURIComponent(orderId)}`, {
        headers: token ? { "X-Order-Access": token } : {},
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "找不到這筆贈禮");
      if (data.status === "paid") { showInvalid("這組連結已經使用過了"); return; }
      if (data.status !== "draft" || !Array.isArray(data.items)) {
        showInvalid("連結已遺失，請從原本收到的贈禮連結重新打開。");
        return;
      }
      applyRecipientGreeting(data.giftInstagram);
      applyGiftCountry(data.giftCountry);
      subtitleEl.textContent = "請完成收件資料，確認後就會送出。";
      quotaEl.hidden = true;
      renderItemsSummary(data.items);
      itemsLocked = true;
      if (data.shippingMethod === "cvs" && data.cvsStore) {
        currentShippingMethod = "cvs";
        currentCvsStore = data.cvsStore;
      }
      restoreDraft();
      renderShippingState();
      loadingEl.hidden = true;
      formEl.hidden = false;
    } catch (err) {
      showInvalid("暫時無法確認連結，請稍後重新整理再試。");
    }
  }

  formEl.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideError();
    const name = nameInput.value.trim();
    const phone = phoneInput.value.trim();
    const email = emailInput.value.trim();
    const note = noteInput.value.trim();
    if (!window.validFullName(name)) { showError("請填寫與證件相符的收件人完整姓名，勿使用稱謂或暱稱。"); nameInput.focus(); return; }
    const nameError = window.nameRules.lengthIssue(name,currentShippingMethod);
    if (nameError) { showError(nameError); nameInput.focus(); return; }
    if (!window.nameRules.confirmName(name)) { nameInput.focus(); return; }
    if (!name || !phone || !email) { showError("請填寫收件人姓名、手機與 Email"); return; }
    if (!currentShippingMethod) { showError("請選擇送貨方式"); return; }

    submitBtn.disabled = true;
    submitBtn.textContent = "送出中…";

    const ok = await ensureDraftOrder();
    if (!ok) {
      submitBtn.disabled = false;
      submitBtn.textContent = "確認收下禮物";
      return;
    }

    const payload = { confirmedReceiverName:name, orderId, orderAccessToken: readOrderAccess(orderId), name, phone, email, note, shippingMethod: currentShippingMethod };
    if (currentShippingMethod === "international") {
      payload.zip = internationalZip.value.trim();
      payload.address = internationalAddressInputs.map(input => input.value.trim()).join(", ");
    } else if (currentShippingMethod === "home") {
      const address = `${receiverCountySelect.value}${receiverDistrictSelect.value}${receiverAddressDetailInput.value.trim()}`;
      if (!receiverZipcodeInput.value.trim() || !receiverAddressDetailInput.value.trim()) {
        showError("請填寫完整的宅配地址");
        submitBtn.disabled = false;
        submitBtn.textContent = "確認收下禮物";
        return;
      }
      payload.zip = receiverZipcodeInput.value.trim();
      payload.address = address;
    }

    try {
      const res = await fetch(`${API_BASE}/api/create-order?action=gift-redeem`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "送出失敗，請稍後再試");
      try { sessionStorage.removeItem(DRAFT_KEY); } catch {}
      formEl.hidden = true;
      doneEl.hidden = false;
    } catch (err) {
      showError(err.message);
      submitBtn.disabled = false;
      submitBtn.textContent = "確認收下禮物";
    }
  });

  if (orderId) initFromOrderId();
  else if (code) initFromCode();
  else showInvalid();
})();
