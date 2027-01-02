

(function () {
  const CHECKOUT_API_BASE = "https://risuan-checkout.vercel.app";
  const SHIPPING_FEES = { cvs: 65, home: 130 };
  const pointsInput = document.getElementById("points-to-redeem");
  const redeemAllPointsInput = document.getElementById("redeem-all-points");
  let availablePoints = 0;

  const cartEditView = document.getElementById("cart-edit-view");
  const confirmView = document.getElementById("order-confirm-view");
  if (!cartEditView || !confirmView) return;

  const checkoutBtn = document.querySelector("[data-checkout-cta]");
  const checkoutErrorEl = document.querySelector(".checkout-error");

  const cartCollapseBar = document.querySelector(".cart-collapse");
  const cartCollapseTotal = cartCollapseBar.querySelector(".cart-collapse__total");
  const shippingRefreshHintEl = document.getElementById("shipping-refresh-hint");
  function maxRedeemablePoints(order, method) {
    if (!order) return availablePoints;
    return Math.max(0, Math.min(availablePoints, Math.floor(order.itemsTotal - 1)));
  }
  function appliedPoints(order, method) {
    if (!order || !pointsInput) return 0;
    const requested = Math.max(0, Math.floor(Number(pointsInput.value) || 0));
    return Math.min(requested, maxRedeemablePoints(order, method));
  }

  const FREE_SHIPPING_THRESHOLDS = { cvs: 1300, home: 3000 };
  function renderFreeShipping(hint, netItemsTotal, method) {
    if (!method) {
      // 2026-12-25修正：購物車頁（還沒選送貨方式）原本不管金額多少都只顯示
      // 固定那句「商品折抵後，超商滿$1,300...」，即使商品已經早就超過兩種
      // 門檻的免運金額也不會變化，客人以為滿額免運沒生效（其實結帳頁算出
      // 的運費本身是對的，只有購物車頁這個提示文字沒有即時反映）。改成直接
      // 用目前金額分別判斷兩種送貨方式各自的免運狀態。
      const cvsRemaining = FREE_SHIPPING_THRESHOLDS.cvs - netItemsTotal;
      const homeRemaining = FREE_SHIPPING_THRESHOLDS.home - netItemsTotal;
      const cvsText = cvsRemaining > 0 ? `超商取貨還差 ${formatMoney(cvsRemaining)} 免運` : "超商取貨已達免運門檻";
      const homeText = homeRemaining > 0 ? `宅配還差 ${formatMoney(homeRemaining)} 免運` : "宅配已達免運門檻";
      hint.textContent = `${cvsText}；${homeText}。`;
      return;
    }
    const threshold = FREE_SHIPPING_THRESHOLDS[method];
    const remaining = threshold - netItemsTotal;
    hint.textContent = remaining > 0
      ? `折抵後滿 ${formatMoney(threshold)} 免運，目前還差 ${formatMoney(remaining)}。`
      : `已達 ${formatMoney(threshold)} 免運門檻。`;
  }

  function shippingFee(order, method) {
    if (!method) return 0;
    return order.itemsTotal - appliedPoints(order, method) >= FREE_SHIPPING_THRESHOLDS[method] ? 0 : SHIPPING_FEES[method];
  }
  function syncPointsLimit(order, method) {
    if (!pointsInput) return;
    const max = maxRedeemablePoints(order, method);
    pointsInput.max = String(max);
    if (redeemAllPointsInput?.checked) {
      pointsInput.value = String(max);
    } else if (pointsInput.value) {
      const requested = Math.max(0, Math.floor(Number(pointsInput.value) || 0));
      pointsInput.value = String(Math.min(requested, max));
    }
  }
  function updatePointsDiscountRow(order, method, row, amount) {
    const redeemed = appliedPoints(order, method);
    if (!row || redeemed <= 0) {
      if (row) row.hidden = true;
      return;
    }
    row.hidden = false;
    amount.textContent = `-${formatMoney(redeemed)}`;
  }
  function collapseCartEditView() {
    cartEditView.hidden = true;
    cartCollapseBar.hidden = false;
    updateOrderDock();
  }

  function updateCollapseBarTotal(order, method) {
    const fee = shippingFee(order, method);
    const total = formatMoney(order.itemsTotal + fee - appliedPoints(order, method));
    cartCollapseTotal.textContent = total;
    headerOrderTotal.textContent = total;
  }
  function earlyBirdSplit(order) {
    const totalDiscount = order.discountAmount || 0;
    const coupon = Math.max(0, Math.min(order.thresholdDiscount || 0, totalDiscount));
    return { earlyBird: totalDiscount - coupon, coupon };
  }

  function renderSubtotalRow(order, el) {
    const original = order.originalItemsTotal ?? order.itemsTotal;
    const { earlyBird } = earlyBirdSplit(order);
    const netBeforeCoupon = original - earlyBird;
    el.innerHTML = earlyBird
      ? `<s class="price-discount__original">${formatMoney(original)}</s> <span class="price-discount__final">${formatMoney(netBeforeCoupon)}</span>`
      : formatMoney(original);
  }

  function renderDiscountRows(order, earlyBirdRow, couponRow) {
    const { coupon } = earlyBirdSplit(order);
    earlyBirdRow.hidden = true;
    couponRow.hidden = coupon === 0;
    couponRow.querySelector("dd").textContent = coupon ? `-${formatMoney(coupon)}` : "";
  }

  function renderConfirmTotals(order, method) {
    const fee = shippingFee(order, method);
    const redeemed = appliedPoints(order, method);
    renderFreeShipping(document.getElementById("confirm-free-shipping"), order.itemsTotal - redeemed, method);
    renderSubtotalRow(order, document.getElementById("confirm-total-subtotal"));
    renderDiscountRows(
      order,
      document.getElementById("confirm-total-discount-row"),
      document.getElementById("confirm-total-coupon-row")
    );
    document.getElementById("confirm-total-shipping").textContent = method ? formatMoney(fee) : "選擇送貨方式後計算";
    updatePointsDiscountRow(
      order,
      method,
      document.getElementById("confirm-total-points-row"),
      document.getElementById("confirm-total-points")
    );
    document.getElementById("confirm-total-grand").textContent = formatMoney(order.itemsTotal + fee - redeemed);
    updateCollapseBarTotal(order, method);
  }
  function expandCartEditView() {
    cartEditView.hidden = false;
    cartCollapseBar.hidden = true;
    closeOrderSheet();
    updateOrderDock();
  }

  const siteHeader = document.querySelector(".site-header");
  const headerOrderBtn = document.querySelector(".site-header__order");
  const headerOrderTotal = document.querySelector(".site-header__order-total");

  const scroller = document.querySelector(".product-page");

  function updateOrderDock() {
    if (!siteHeader || !headerOrderBtn) return;

    if (cartCollapseBar.hidden) {
      siteHeader.classList.remove("is-order-docked");
      headerOrderBtn.hidden = true;
      headerOrderTotal.hidden = true;
      return;
    }
    const docked = cartCollapseBar.getBoundingClientRect().bottom < siteHeader.getBoundingClientRect().bottom;
    siteHeader.classList.toggle("is-order-docked", docked);
    headerOrderBtn.hidden = !docked;
    headerOrderTotal.hidden = !docked;
  }

  (scroller || window).addEventListener("scroll", updateOrderDock, { passive: true });
  window.addEventListener("resize", updateOrderDock);

  const orderSheet = document.querySelector(".order-sheet");
  const orderSheetItems = orderSheet.querySelector(".order-sheet__items");
  const orderSheetSubtotal = orderSheet.querySelector("[data-sheet-subtotal]");
  const orderSheetShipping = orderSheet.querySelector("[data-sheet-shipping]");
  const orderSheetGrand = orderSheet.querySelector("[data-sheet-grand]");
  const orderSheetDiscountRow = orderSheet.querySelector("[data-sheet-discount-row]");
  const orderSheetCouponRow = orderSheet.querySelector("[data-sheet-coupon-row]");
  const orderSheetPointsRow = orderSheet.querySelector("[data-sheet-points-row]");
  const orderSheetPoints = orderSheet.querySelector("[data-sheet-points]");

  function localCartLookup() {
    const map = new Map();
    if (!window.RisuanCart) return map;
    const { readCart, PRODUCTS, SCHEME_NAMES } = window.RisuanCart;
    readCart().forEach((item) => {
      const product = PRODUCTS[item.productKey];
      const key = `${product ? product.name : item.productKey}|${SCHEME_NAMES[item.scheme] || ""}`;
      map.set(key, item);
    });
    return map;
  }

  function renderOrderSheet(order, method) {
    const lookup = localCartLookup();
    orderSheetItems.innerHTML = "";
    order.items.forEach((item) => {
      const li = document.createElement("li");
      li.className = "order-sheet__item";
      const local = lookup.get(`${item.name}|${item.schemeName || ""}`);
      const catalog = window.RisuanCart;
      const productKey = item.productKey || (catalog && Object.keys(catalog.PRODUCTS).find(key => catalog.PRODUCTS[key].name === item.name));
      const scheme = catalog && Object.keys(catalog.SCHEME_NAMES).find(key => catalog.SCHEME_NAMES[key] === item.schemeName);
      const thumbnailItem = productKey ? { productKey, scheme: (local && local.scheme) || scheme } : local;

      const thumb =
        thumbnailItem && window.RisuanCart
          ? window.RisuanCart.thumbHTML(thumbnailItem, "order-sheet__thumb")
          : `<div class="order-sheet__thumb order-sheet__thumb--empty" aria-hidden="true"></div>`;
      li.innerHTML = `
        <div class="order-sheet__thumb-wrap">
          ${thumb}
          <span class="order-sheet__qty">${item.qty}</span>
        </div>
        <div class="order-sheet__item-body">
          <p class="order-sheet__item-name">${item.name}</p>
          ${item.schemeName ? `<p class="order-sheet__item-variant">${item.schemeName}</p>` : ""}
        </div>
        <p class="order-sheet__item-price price-text">${formatMoney(item.lineTotal)}</p>
      `;
      orderSheetItems.appendChild(li);
    });

    const fee = method ? shippingFee(order, method) : null;

    renderSubtotalRow(order, orderSheetSubtotal);
    renderDiscountRows(order, orderSheetDiscountRow, orderSheetCouponRow);
    orderSheetShipping.textContent = fee === null ? "選擇送貨方式後計算" : formatMoney(fee);
    const redeemed = appliedPoints(order, method);
    renderFreeShipping(orderSheet.querySelector("[data-sheet-free-shipping]"), order.itemsTotal - redeemed, method);
    updatePointsDiscountRow(order, method, orderSheetPointsRow, orderSheetPoints);
    orderSheetGrand.textContent = formatMoney(order.itemsTotal + (fee || 0) - redeemed);
  }

  function openOrderSheet() {
    if (!currentOrder) return;
    renderOrderSheet(currentOrder, currentShippingMethod);
    orderSheet.hidden = false;
    cartCollapseBar.setAttribute("aria-expanded", "true");
    if (headerOrderBtn) headerOrderBtn.setAttribute("aria-expanded", "true");
    orderSheet.querySelector(".order-sheet__close").focus();
  }

  function closeOrderSheet() {
    orderSheet.hidden = true;
    cartCollapseBar.setAttribute("aria-expanded", "false");
    if (headerOrderBtn) headerOrderBtn.setAttribute("aria-expanded", "false");
  }

  cartCollapseBar.addEventListener("click", openOrderSheet);
  if (headerOrderBtn) headerOrderBtn.addEventListener("click", openOrderSheet);
  orderSheet.querySelectorAll("[data-order-sheet-close]").forEach((el) => {
    el.addEventListener("click", closeOrderSheet);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !orderSheet.hidden) closeOrderSheet();
  });

  const loadingEl = document.getElementById("confirm-loading");
  const errorEl = document.getElementById("confirm-error");
  const contentEl = document.getElementById("confirm-content");
  const form = document.getElementById("confirm-form");
  const backToCartBtn = document.getElementById("confirm-back-to-cart");

  const customerSection = document.getElementById("customer-section");
  const shippingSection = document.getElementById("shipping-section");
  const shippingCvsLink = document.getElementById("shipping-cvs-link");
  const shippingHomeBtn = document.getElementById("shipping-home-btn");
  const confirmStoreEl = document.querySelector(".confirm-store");
  const receiverSection = document.getElementById("receiver-section");
  const homeAddressFields = document.getElementById("home-address-fields");
  const receiverZipcodeInput = document.getElementById("receiver-zipcode");

  const receiverCountySelect = document.getElementById("receiver-county");
  const receiverDistrictSelect = document.getElementById("receiver-district");
  const receiverAddressDetailInput = document.getElementById("receiver-address-detail");
  const receiverAddressHidden = document.getElementById("confirm-receiver-address");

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

  function syncReceiverAddress() {
    receiverAddressHidden.value = `${receiverCountySelect.value}${receiverDistrictSelect.value}${receiverAddressDetailInput.value.trim()}`;
  }

  receiverCountySelect.addEventListener("change", () => {
    const county = receiverCountySelect.value;
    receiverZipcodeInput.value = "";
    if (!county || !window.TW_POSTAL_CODES) {
      receiverDistrictSelect.disabled = true;
      resetDistrictSelect("請先選縣市");
      syncReceiverAddress();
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
    syncReceiverAddress();
  });

  receiverDistrictSelect.addEventListener("change", () => {
    const county = receiverCountySelect.value;
    const district = receiverDistrictSelect.value;
    receiverZipcodeInput.value =
      county && district && window.TW_POSTAL_CODES ? window.TW_POSTAL_CODES[county][district] || "" : "";
    syncReceiverAddress();
  });

  receiverAddressDetailInput.addEventListener("input", syncReceiverAddress);

  form.addEventListener("submit", syncReceiverAddress);

  const customerFirstNameInput = document.getElementById("customer-first-name");
  const customerLastNameInput = document.getElementById("customer-last-name");
  const customerNameHidden = document.getElementById("confirm-customer-name");
  const customerPhoneInput = document.querySelector('[name="customerPhone"]');
  const customerEmailInput = document.querySelector('[name="customerEmail"]');
  function syncCustomerName() {
    customerNameHidden.value = `${customerLastNameInput.value.trim()}${customerFirstNameInput.value.trim()}`;
  }
  customerFirstNameInput.addEventListener("input", syncCustomerName);
  customerLastNameInput.addEventListener("input", syncCustomerName);

  form.addEventListener("submit", syncCustomerName);

  const receiptWantedInput = document.getElementById("receipt-wanted");
  const receiptFields = document.getElementById("receipt-fields");
  const receiptTitleInput = document.getElementById("receipt-title");
  const receiptTaxIdInput = document.getElementById("receipt-tax-id");
  const receiptAddressInput = document.getElementById("receipt-address");
  function syncReceiptFieldsVisibility() {
    receiptFields.hidden = !receiptWantedInput.checked;
    receiptAddressInput.required = receiptWantedInput.checked;
  }
  receiptWantedInput.addEventListener("change", syncReceiptFieldsVisibility);
  syncReceiptFieldsVisibility();

  const marketingOptInInput = document.querySelector('[name="marketingOptIn"]');
  const DRAFT_STORAGE_KEY = "risuan-checkout-draft";

  const DRAFT_MAX_AGE_MS = 30 * 60 * 1000;
  const draftInputs = [
    customerFirstNameInput,
    customerLastNameInput,
    customerPhoneInput,
    customerEmailInput,
    marketingOptInInput,
    receiptWantedInput,
    receiptTitleInput,
    receiptTaxIdInput,
    receiptAddressInput,
  ];

  function saveDraft() {
    const draft = { savedAt: Date.now() };
    draftInputs.forEach((el) => {
      draft[el.id || el.name] = el.type === "checkbox" ? el.checked : el.value;
    });
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch (err) {

    }
  }

  function restoreDraft() {
    let draft;
    try {
      draft = JSON.parse(sessionStorage.getItem(DRAFT_STORAGE_KEY) || "null");
    } catch (err) {
      draft = null;
    }
    if (!draft) return;
    if (!draft.savedAt || Date.now() - draft.savedAt > DRAFT_MAX_AGE_MS) {
      try {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch (err) {

      }
      return;
    }
    draftInputs.forEach((el) => {
      const key = el.id || el.name;
      if (!(key in draft)) return;
      if (el.type === "checkbox") {
        el.checked = draft[key];
      } else if (!el.value) {
        el.value = draft[key];
      }
    });
    syncCustomerName();

    syncReceiptFieldsVisibility();
  }

  draftInputs.forEach((el) => {
    el.addEventListener(el.type === "checkbox" ? "change" : "input", saveDraft);
  });
  restoreDraft();

  const customerTokenInput = document.getElementById("confirm-customer-token");
  function syncCustomerToken() {
    customerTokenInput.value = window.RisuanAccount ? window.RisuanAccount.getToken() || "" : "";
  }
  form.addEventListener("submit", syncCustomerToken);
  syncCustomerToken();

  function fillIfEmpty(el, value) {
    if (!el || !value || el.value) return;
    el.value = value;
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  }

  if (window.RisuanAccount) {
    window.RisuanAccount.syncProfile().then((customer) => {
      if (!customer) return;
      document.getElementById("guest-points-hint").hidden = true;
      const contact = customer.lastContact;
      if (contact) {
        fillIfEmpty(customerLastNameInput, contact.lastName);
        fillIfEmpty(customerFirstNameInput, contact.firstName);
        fillIfEmpty(customerPhoneInput, contact.phone);
        fillIfEmpty(customerEmailInput, contact.email);
        syncCustomerName();
      }
      if (customer.lastShippingMethod === "home" && customer.lastHomeAddress) {
        const parsed = window.RisuanAccount.splitHomeAddress(customer.lastHomeAddress.receiverAddress);
        if (parsed) {
          fillIfEmpty(receiverCountySelect, parsed.county);
          fillIfEmpty(receiverDistrictSelect, parsed.district);
          fillIfEmpty(receiverAddressDetailInput, parsed.detail);
        }
      }

      availablePoints = Math.max(0, Math.floor(Number(customer.pointsBalance) || 0));
      const pointsSection = document.getElementById("points-redeem-section");
      if (customer.pointsReserved > 0) {
        document.getElementById("points-redeem-hint").textContent = `您目前有 ${availablePoints} 點可用；另有 ${customer.pointsReserved} 點正在付款流程中暫留，尚未扣除。`;
      } else {
        document.getElementById("points-redeem-hint").textContent = `您目前有 ${availablePoints} 點可以折抵`;
      }
      if (availablePoints > 0 || customer.pointsReserved > 0) {
        pointsSection.hidden = false;
        if (currentOrder && Number.isFinite(Number(currentOrder.pointsRedeemed))) {
          pointsInput.value = String(Math.max(0, Math.floor(Number(currentOrder.pointsRedeemed) || 0)));
          if (redeemAllPointsInput) redeemAllPointsInput.checked = false;
        }
        syncPointsLimit(currentOrder, currentShippingMethod);
        if (currentOrder) {
          renderConfirmTotals(currentOrder, currentShippingMethod);
          if (!orderSheet.hidden) renderOrderSheet(currentOrder, currentShippingMethod);
        }
      }
    });
  }

  if (pointsInput && redeemAllPointsInput) {
    pointsInput.addEventListener("input", () => {
      redeemAllPointsInput.checked = false;
      syncPointsLimit(currentOrder, currentShippingMethod);
      if (currentOrder) {
        renderConfirmTotals(currentOrder, currentShippingMethod);
        if (!orderSheet.hidden) renderOrderSheet(currentOrder, currentShippingMethod);
      }
    });
    redeemAllPointsInput.addEventListener("change", () => {
      if (redeemAllPointsInput.checked) {
        syncPointsLimit(currentOrder, currentShippingMethod);
      } else {
        pointsInput.value = "0";
      }
      if (currentOrder) {
        renderConfirmTotals(currentOrder, currentShippingMethod);
        if (!orderSheet.hidden) renderOrderSheet(currentOrder, currentShippingMethod);
      }
    });
  }

  const receiverSameCheckbox = document.getElementById("receiver-same-as-customer");
  const receiverNameInput = document.querySelector('[name="receiverName"]');
  const receiverPhoneInput = document.querySelector('[name="receiverPhone"]');
  const receiverEmailInput = document.querySelector('[name="receiverEmail"]');
  function syncReceiverSameAsCustomer() {
    const same = receiverSameCheckbox.checked;
    receiverNameInput.readOnly = same;
    receiverPhoneInput.readOnly = same;
    receiverEmailInput.readOnly = same;
    receiverNameInput.required = !same;
    receiverPhoneInput.required = !same;
    if (same) {
      receiverNameInput.value = customerNameHidden.value;
      receiverPhoneInput.value = customerPhoneInput.value;
      receiverEmailInput.value = customerEmailInput.value;
    }
  }

  function clearReceiverFields() {
    receiverNameInput.value = "";
    receiverPhoneInput.value = "";
    receiverEmailInput.value = "";
  }
  receiverSameCheckbox.addEventListener("change", () => {
    if (!receiverSameCheckbox.checked) clearReceiverFields();
    syncReceiverSameAsCustomer();
  });
  customerFirstNameInput.addEventListener("input", syncReceiverSameAsCustomer);
  customerLastNameInput.addEventListener("input", syncReceiverSameAsCustomer);
  customerPhoneInput.addEventListener("input", syncReceiverSameAsCustomer);
  customerEmailInput.addEventListener("input", syncReceiverSameAsCustomer);
  form.addEventListener("submit", (event) => {
    if (!currentShippingMethod) {
      event.preventDefault();
      showCheckoutError("請先選擇超商取貨門市，或填寫宅配地址，再送出訂單。");
      shippingSection.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (currentShippingMethod === "cvs") receiverSameCheckbox.checked = pickupModeSelf.checked;
    syncReceiverSameAsCustomer();
    const invalidPart = [customerLastNameInput, customerFirstNameInput].find(input => !/\p{L}/u.test(input.value));
    const field = invalidPart || (!window.validFullName(customerNameHidden.value) ? customerFirstNameInput :
      !receiverSameCheckbox.checked && !window.validFullName(receiverNameInput.value) ? receiverNameInput : null);
    if (!field) {
      const customer = customerNameHidden.value.trim();
      const receiver = receiverSameCheckbox.checked ? customer : receiverNameInput.value.trim();
      const message = window.nameRules.lengthIssue(receiver, currentShippingMethod);
      if (message) {
        event.preventDefault();
        const target = receiverSameCheckbox.checked ? customerFirstNameInput : receiverNameInput;
        target.setCustomValidity(message);
        target.reportValidity();
        target.setCustomValidity("");
        return;
      }
      if (!window.nameRules.confirmName(customer) || (customer !== receiver && !window.nameRules.confirmName(receiver))) {
        event.preventDefault();
        return;
      }
      document.getElementById("confirmed-customer-name").value = customer;
      document.getElementById("confirmed-receiver-name").value = receiver;
      return;
    }
    event.preventDefault();
    field.setCustomValidity("請填寫與證件相符的完整姓名，勿使用稱謂或暱稱。");
    field.reportValidity();
    field.setCustomValidity("");
  });
  syncReceiverSameAsCustomer();

  const pickupModePicker = document.getElementById("pickup-mode-picker");
  const receiverSameRow = document.getElementById("receiver-same-row");
  const pickupModeSelf = document.getElementById("pickup-mode-self");
  const pickupModeOther = document.getElementById("pickup-mode-other");
  function syncPickupModeControls(method) {
    const isCvs = method === "cvs";
    if (isCvs) {
      receiverSameCheckbox.checked = pickupModeSelf.checked;
      syncReceiverSameAsCustomer();
    }
    pickupModePicker.hidden = !isCvs;
    receiverSameRow.hidden = isCvs;
  }

  function updateReceiverSectionVisibility() {
    const skipForSelfPickup = currentShippingMethod === "cvs" && pickupModeSelf.checked;
    receiverSection.hidden = !currentShippingMethod || skipForSelfPickup;
  }
  pickupModeSelf.addEventListener("change", () => {
    receiverSameCheckbox.checked = true;
    syncReceiverSameAsCustomer();
    updateReceiverSectionVisibility();
  });
  pickupModeOther.addEventListener("change", () => {
    receiverSameCheckbox.checked = false;
    clearReceiverFields();
    syncReceiverSameAsCustomer();
    updateReceiverSectionVisibility();
  });

  function formatMoney(n) {
    return `$${n.toLocaleString()}`;
  }

  function showCartEditView() {
    confirmView.hidden = true;
    expandCartEditView();
    if (new URLSearchParams(window.location.search).has("orderId")) {

      history.pushState(null, "", window.location.pathname);
    }
  }

  function showConfirmView() {
    const wasHidden = confirmView.hidden;
    confirmView.hidden = false;
    return wasHidden;
  }

  function showConfirmError(message) {
    loadingEl.hidden = true;
    contentEl.hidden = true;
    errorEl.hidden = false;
    errorEl.querySelector("[data-placeholder]").textContent = message;
  }

  function renderShippingState(order, isHomeConfirmed) {
    const hasCvsStore = Boolean(order.cvsStore && order.cvsStore.CVSStoreID);
    let method = null;
    if (hasCvsStore && !isHomeConfirmed) {
      method = "cvs";
    } else if (isHomeConfirmed) {
      method = "home";
    }

    shippingCvsLink.setAttribute("aria-pressed", method === "cvs" ? "true" : "false");
    shippingHomeBtn.setAttribute("aria-pressed", method === "home" ? "true" : "false");

    confirmStoreEl.hidden = method !== "cvs";
    if (method === "cvs") {
      confirmStoreEl.querySelector(".confirm-store__name").textContent = order.cvsStore.CVSStoreName;
      confirmStoreEl.querySelector(".confirm-store__address").textContent = order.cvsStore.CVSAddress;
    }

    homeAddressFields.hidden = method !== "home";

    receiverCountySelect.required = method === "home";
    receiverDistrictSelect.required = method === "home";
    receiverAddressDetailInput.required = method === "home";

    syncPickupModeControls(method);
    currentShippingMethod = method;
    syncPointsLimit(order, method);

    updateReceiverSectionVisibility();

    if (!orderSheet.hidden) renderOrderSheet(order, method);

    if (method) document.getElementById("confirm-shipping-method").value = method;
    renderConfirmTotals(order, method);

    if (shippingRefreshHintEl) shippingRefreshHintEl.hidden = false;
  }

  function readOrderAccess(id) {
    try { return sessionStorage.getItem('risuan-order-access:' + id) || ''; } catch { return ''; }
  }
  let currentOrder = null;
  let isHomeConfirmed = false;

  let currentShippingMethod = null;

  function fillRetryDetails(order) {
    const contact = order.retryCustomer;
    if (!contact) return;
    const [lastName = "", ...firstName] = Array.from(contact.name || "");
    customerLastNameInput.value = lastName;
    customerFirstNameInput.value = firstName.join("");
    customerPhoneInput.value = contact.phone || "";
    customerEmailInput.value = contact.email || "";
    syncCustomerName();
    const address = order.retryAddress && window.RisuanAccount?.splitHomeAddress(order.retryAddress.receiverAddress);
    if (address) {
      receiverCountySelect.value = address.county;
      receiverCountySelect.dispatchEvent(new Event("change"));
      receiverDistrictSelect.value = address.district;
      receiverDistrictSelect.dispatchEvent(new Event("change"));
      receiverAddressDetailInput.value = address.detail;
      receiverAddressDetailInput.dispatchEvent(new Event("input"));
    }
    receiptWantedInput.checked = Boolean(order.retryWantsReceipt);
    receiptTitleInput.value = order.retryReceiptTitle || "";
    receiptTaxIdInput.value = order.retryReceiptTaxId || "";
    receiptAddressInput.value = order.retryReceiptAddress || "";
    syncReceiptFieldsVisibility();
    isHomeConfirmed = order.shippingMethod === "home";
  }

  async function loadAndShowConfirm(orderId) {
    const wasHidden = showConfirmView();
    loadingEl.hidden = false;
    errorEl.hidden = true;
    contentEl.hidden = true;

    let order;
    try {

      const accessToken = readOrderAccess(orderId);
      const memberToken = window.RisuanAccount?.getToken();
      const res = await fetch(`${CHECKOUT_API_BASE}/api/account?orderId=${encodeURIComponent(orderId)}`, {
        cache: 'no-store', headers: { ...(accessToken ? { 'X-Order-Access': accessToken } : {}), ...(memberToken ? { Authorization: 'Bearer '+memberToken } : {}) },
      });
      order = await res.json();
      if (!res.ok) throw new Error(order.error || "找不到這筆訂單");
    } catch (err) {
      showConfirmError(`讀取訂單失敗：${err.message}`);
      if (wasHidden) confirmView.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const paymentComplete = document.getElementById("payment-complete");
    const isPaid = ["paid", "shipment_created"].includes(order.status);
    paymentComplete.hidden = !isPaid;
    form.hidden = isPaid;
    if (isPaid) {
      currentOrder = order;
      loadingEl.hidden = true;
      contentEl.hidden = false;
      if (!order.retryOf) window.RisuanCart?.clearCart();
      collapseCartEditView();
      cartCollapseTotal.textContent = Number.isFinite(order.total) ? formatMoney(order.total) : '已完成付款';
      headerOrderTotal.textContent = cartCollapseTotal.textContent;
      paymentComplete.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (order.status === "payment_failed") {
      showConfirmError("付款未完成。你可以登入會員，在「我的訂單」查看付款狀態。");
      return;
    }

    if (!Array.isArray(order.items)) {
      showConfirmError('這筆結帳連線已過期，請返回購物車重新結帳；已付款訂單可使用相同 Email 登入會員查看。');
      return;
    }
    document.getElementById('confirm-order-access').value = readOrderAccess(order.orderId);
    document.getElementById("confirm-order-id").value = order.orderId;
    shippingCvsLink.href = `${CHECKOUT_API_BASE}/api/logistics-map?orderId=${encodeURIComponent(order.orderId)}`;
    form.action = `${CHECKOUT_API_BASE}/api/create-order`;

    currentOrder = order;

    if (pointsInput && Number.isFinite(Number(order.pointsRedeemed))) {
      pointsInput.value = String(Math.max(0, Math.floor(Number(order.pointsRedeemed) || 0)));
      if (redeemAllPointsInput) redeemAllPointsInput.checked = false;
    }

    if (order.retryOf) fillRetryDetails(order);
    else if (order.cvsStore && order.cvsStore.CVSStoreID) isHomeConfirmed = false;
    renderShippingState(currentOrder, isHomeConfirmed);

    loadingEl.hidden = true;
    contentEl.hidden = false;

    collapseCartEditView();

    if (wasHidden) customerSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  shippingHomeBtn.addEventListener("click", () => {
    isHomeConfirmed = true;
    renderShippingState(currentOrder, isHomeConfirmed);

    receiverCountySelect.focus();
  });

  shippingCvsLink.addEventListener("click", (event) => {
    event.preventDefault();
    if (!currentOrder) return;
    isHomeConfirmed = false;
    const mapForm = document.createElement('form'); mapForm.method = 'POST'; mapForm.action = CHECKOUT_API_BASE+'/api/logistics-map';
    const data = { orderId: currentOrder.orderId, orderAccessToken: readOrderAccess(currentOrder.orderId), customerToken: window.RisuanAccount?.getToken() || '' };
    Object.entries(data).forEach(([name,value]) => { const input=document.createElement('input');input.type='hidden';input.name=name;input.value=value;mapForm.appendChild(input); });
    document.body.appendChild(mapForm); mapForm.submit();
  });

  // 2026-12-25新增：客人反映選完超商門市、跳回結帳頁後沒有門市資訊
  // 也沒有付款按鈕（已知會發生，原因還沒完全確定，但不是特定瀏覽器
  // 造成的，也無法穩定重現）。這裡補一個不會整頁reload、只重新抓
  // 訂單資料並重畫送貨方式區塊的按鈕，客人已經打好但還沒送出的
  // 姓名/手機/Email欄位不會被清空（只有這支fetch+renderShippingState，
  // 不是loadAndShowConfirm整個流程）。
  async function refreshShippingState() {
    if (!currentOrder) return;
    try {
      const accessToken = readOrderAccess(currentOrder.orderId);
      const memberToken = window.RisuanAccount?.getToken();
      const res = await fetch(`${CHECKOUT_API_BASE}/api/account?orderId=${encodeURIComponent(currentOrder.orderId)}`, {
        cache: 'no-store', headers: { ...(accessToken ? { 'X-Order-Access': accessToken } : {}), ...(memberToken ? { Authorization: 'Bearer '+memberToken } : {}) },
      });
      const order = await res.json();
      if (!res.ok) throw new Error(order.error || "找不到這筆訂單");
      currentOrder = order;
      if (order.cvsStore && order.cvsStore.CVSStoreID) isHomeConfirmed = false;
      renderShippingState(currentOrder, isHomeConfirmed);
    } catch (err) {
      showCheckoutError(`重新整理訂單失敗：${err.message}`);
    }
  }
  document.getElementById("refresh-shipping-btn")?.addEventListener("click", refreshShippingState);

  function showCheckoutError(message) {
    if (!checkoutErrorEl) return;
    checkoutErrorEl.textContent = message;
    checkoutErrorEl.hidden = false;
  }

  function hideCheckoutError() {
    if (checkoutErrorEl) checkoutErrorEl.hidden = true;
  }

  async function runCheckout() {
    if (!window.RisuanCart) return;
    const cartItems = window.RisuanCart.getCheckoutPayload();
    if (!cartItems.length) {

      showCartEditView();
      return;
    }

    hideCheckoutError();

    try {
      const data = await requestCheckout(cartItems, couponInput?.value.trim() || "");

      if (data.orderAccessToken) {
        try { sessionStorage.setItem('risuan-order-access:'+data.orderId,data.orderAccessToken); }
        catch { throw new Error('瀏覽器無法保存結帳連線，請允許此網站的儲存空間後重試。'); }
      }
      history.pushState(null, "", `${window.location.pathname}?orderId=${encodeURIComponent(data.orderId)}`);
      await loadAndShowConfirm(data.orderId);
    } catch (err) {
      showCheckoutError(`結帳發生問題：${err.message}`);
    }
  }

  async function requestCheckout(cartItems, couponCode, quoteOnly = false) {
    const token=cartItems.some(i=>i.productKey==="sand-art-frame-20") && window.RisuanAccount?.getToken();
    const res = await fetch(`${CHECKOUT_API_BASE}/api/start-checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? {Authorization:"Bearer "+token} : {}) },
      body: JSON.stringify({ cartItems, couponCode, quoteOnly }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "請稍後再試一次");
    return data;
  }

  const springCoupon = document.getElementById("cart-spring-coupon");
  if (springCoupon && Date.now() >= Date.parse(springCoupon.dataset.expiresAt)) {
    springCoupon.remove();
  }

  const couponButton = document.querySelector(".cart-discount__apply");
  const couponInput = document.querySelector(".cart-discount__input");
  const couponResult = document.getElementById("cart-coupon-result");
  const freeShippingHint = document.getElementById("cart-free-shipping");
  let couponQuote = null;

  function renderCartOffer() {
    couponResult.hidden = !couponQuote;
    couponResult.textContent = couponQuote
      ? `優惠碼已套用，折抵 ${formatMoney(couponQuote.thresholdDiscount)}，折後小計 ${formatMoney(couponQuote.itemsTotal)}。`
      : "";
    renderFreeShipping(freeShippingHint, couponQuote?.itemsTotal ?? (window.RisuanCart.cartTotal() - (window.RisuanCart.thresholdInfo?.().discount || 0)));
  }

  function clearCouponQuote() {
    couponQuote = null;
    renderCartOffer();
  }

  if (couponButton && couponInput) {
    couponInput.addEventListener("input", clearCouponQuote);
    couponButton.addEventListener("click", async () => {
      const couponCode = couponInput.value.trim();
      if (!couponCode) {
        couponResult.hidden = false;
        couponResult.textContent = "請先輸入優惠碼。";
        return;
      }
      const cartItems = window.RisuanCart.getCheckoutPayload();
      const cartSnapshot = JSON.stringify(cartItems);
      const stillCurrent = () => couponInput.value.trim() === couponCode &&
        JSON.stringify(window.RisuanCart.getCheckoutPayload()) === cartSnapshot;
      hideCheckoutError();
      couponButton.disabled = true;
      try {
        const quote = await requestCheckout(cartItems, couponCode, true);
        if (!stillCurrent()) return;
        if (!(quote.thresholdDiscount > 0) || !Number.isFinite(quote.itemsTotal)) {
          throw new Error("暫時無法驗證優惠碼，請稍後再試。");
        }
        couponQuote = quote;
        renderCartOffer();
      } catch (err) {
        if (!stillCurrent()) return;
        clearCouponQuote();
        couponResult.hidden = false;
        couponResult.textContent = err.message;
      } finally {
        couponButton.disabled = false;
      }
    });
    couponInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); couponButton.click(); }
    });
  }

  let resyncTimer = null;
  function scheduleResync() {
    if (confirmView.hidden || currentOrder?.retryOf) return;
    if (resyncTimer) clearTimeout(resyncTimer);
    resyncTimer = setTimeout(runCheckout, 400);
  }

  function initCartEditView() {
    if (!checkoutBtn || !window.RisuanCart) return;

    const restock = document.createElement("button");
    restock.type = "button";
    restock.className = "work__cta work__cta--primary";
    restock.textContent = "春聯材料包預購結束・我有興趣";
    restock.hidden = true;
    restock.addEventListener("click", window.RisuanCart.openRestockSignup);
    checkoutBtn.insertAdjacentElement("afterend", restock);

    function updateButtonState() {
      const items = window.RisuanCart.readCart();
      const hasItems = items.length > 0;
      const soldOut = items.some(({ productKey }) => window.RisuanCart.springKitSoldOut(productKey));
      // 一般商品售完（例如相框）：不換成補貨登記，只擋下結帳並提醒先移除
      const itemSoldOut = items.some(item => window.RisuanCart.cartItemSoldOut?.(item) ?? window.RisuanCart.productSoldOut?.(item.productKey));
      checkoutBtn.disabled = !hasItems || soldOut || itemSoldOut;
      checkoutBtn.hidden = soldOut;
      restock.hidden = !soldOut;
      if (soldOut) showCheckoutError("請先移除已售完的材料包，再結帳購物車裡的其他商品。");
      else if (itemSoldOut) showCheckoutError("購物車裡有已售完的商品，請先移除後再結帳。");
      else if (checkoutErrorEl?.textContent.startsWith("請先移除已售完") || checkoutErrorEl?.textContent.startsWith("購物車裡有已售完")) hideCheckoutError();
      if (hasItems) renderCartOffer();
    }

    checkoutBtn.addEventListener("click", async () => {
      checkoutBtn.disabled = true;
      checkoutBtn.textContent = "處理中…";
      await runCheckout();
      checkoutBtn.textContent = "結帳";
      updateButtonState();
    });

    updateButtonState();
    document.addEventListener("cart:updated", (event) => {
      couponQuote = null;
      updateButtonState();
      if (event.detail?.edited === true) scheduleResync();
    });
    window.addEventListener("storage", () => {
      if (!couponQuote) return updateButtonState();
      clearCouponQuote();
      updateButtonState();
    });
  }

  if (backToCartBtn) {
    backToCartBtn.addEventListener("click", () => {

      window.location.href = window.location.pathname;
    });
  }

  function init() {
    initCartEditView();
    const orderId = new URLSearchParams(window.location.search).get("orderId");
    if (orderId) {
      // 2026-12-25修正：從綠界門市地圖跳回來時（網址帶著?orderId=），原本
      // 購物車清單（cart-edit-view）要等loadAndShowConfirm()裡的API fetch
      // 回來才會被collapseCartEditView()藏起來，手機網路慢的時候這中間會
      // 閃一下完整的購物車商品列表，客人回報「跳回時一直閃」就是這個。
      // 這裡在發API請求之前就先同步藏起來，不用等資料回來。
      cartEditView.hidden = true;
      loadAndShowConfirm(orderId);
    } else {
      showCartEditView();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
