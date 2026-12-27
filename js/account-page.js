





(function () {
  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  const ORDER_STATUS_LABEL = {
    awaiting_payment: "待付款",
    paid: "已付款",
    payment_failed: "付款失敗",
    payment_expired: "繳費期限已過",
    cancelled: "已取消",
    shipment_created: "已出貨",
  };

  function formatDate(iso) {
    if (!iso) return "";
    return iso.slice(0, 10);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const guestSection = document.getElementById("account-guest");
    const memberSection = document.getElementById("account-member");
    const googleBtnContainer = document.getElementById("account-page-google-btn");
    const logoutButton = document.getElementById("account-page-logout");
    const logoutAllButton = document.getElementById("account-page-logout-all");
    if (logoutAllButton) window.RisuanAccount.getAuthConfig().then(config => { logoutAllButton.hidden = !config.logoutAll; });

    const profileForm = document.getElementById("account-profile-form");
    const lastNameInput = document.getElementById("account-last-name");
    const firstNameInput = document.getElementById("account-first-name");
    const emailInput = document.getElementById("account-email");
    const phoneInput = document.getElementById("account-phone");
    const countySelect = document.getElementById("account-county");
    const districtSelect = document.getElementById("account-district");
    const zipcodeInput = document.getElementById("account-zipcode");
    const addressDetailInput = document.getElementById("account-address-detail");
    const profileHint = document.getElementById("account-profile-hint");
    const profileView = document.getElementById("account-profile-view");
    const profileEditBtn = document.getElementById("account-profile-edit-btn");
    const profileCancelBtn = document.getElementById("account-profile-cancel-btn");
    const profileViewName = document.getElementById("account-profile-view-name");
    const profileViewEmail = document.getElementById("account-profile-view-email");
    const profileViewPhone = document.getElementById("account-profile-view-phone");
    const profileViewAddress = document.getElementById("account-profile-view-address");
    let lastCustomerData = null;

    function showProfileView() {
      profileView.hidden = false;
      profileForm.hidden = true;
    }

    function showProfileEdit() {
      profileView.hidden = true;
      profileForm.hidden = false;
      lastNameInput.focus();
    }

    profileEditBtn.addEventListener("click", showProfileEdit);
    profileCancelBtn.addEventListener("click", () => {
      if (lastCustomerData) fillProfileForm(lastCustomerData);
      profileHint.hidden = true;
      showProfileView();
    });

    const orderListEl = document.getElementById("account-order-list");
    const bookingListEl = document.getElementById("account-booking-list");
    const guideListEl = document.getElementById("account-guide-list");
    const pointsBalanceEl = document.getElementById("account-points-balance");
    const pointsReservationEl = document.getElementById("account-points-reservation");
    const pointsListEl = document.getElementById("account-points-list");
    const cvsStoreEl = document.getElementById("account-cvs-store");
    const cvsLinkEl = document.getElementById("account-cvs-link");
    cvsLinkEl.addEventListener('click', event => {
      event.preventDefault();
      const token=window.RisuanAccount.getToken(); if(!token) return;
      const form=document.createElement('form');form.method='POST';form.action=window.RisuanAccount.API_BASE+'/api/logistics-map';
      Object.entries({mode:'profile',token}).forEach(([name,value])=>{const input=document.createElement('input');input.type='hidden';input.name=name;input.value=value;form.appendChild(input)});
      document.body.appendChild(form);form.submit();
    });






    const navItems = document.querySelectorAll(".account-page__nav-item");
    navItems.forEach((btn) => {
      btn.addEventListener("click", () => {
        navItems.forEach((b) => {
          b.classList.toggle("is-active", b === btn);
          if (b === btn) b.setAttribute("aria-current", "page");
          else b.removeAttribute("aria-current");
        });
        document.querySelectorAll(".account-page__pane").forEach((pane) => {
          pane.hidden = pane.id !== `account-pane-${btn.dataset.panel}`;
        });
      });
    });





    if (window.TW_POSTAL_CODES) {
      Object.keys(window.TW_POSTAL_CODES).forEach((county) => {
        const opt = document.createElement("option");
        opt.value = county;
        opt.textContent = county;
        countySelect.appendChild(opt);
      });
    }
    function resetDistrictSelect(placeholder) {
      districtSelect.innerHTML = "";
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = placeholder;
      districtSelect.appendChild(opt);
    }
    resetDistrictSelect("請先選縣市");
    countySelect.addEventListener("change", () => {
      const county = countySelect.value;
      zipcodeInput.value = "";
      if (!county || !window.TW_POSTAL_CODES) {
        districtSelect.disabled = true;
        resetDistrictSelect("請先選縣市");
        return;
      }
      districtSelect.disabled = false;
      resetDistrictSelect("請選擇");
      Object.keys(window.TW_POSTAL_CODES[county]).forEach((district) => {
        const opt = document.createElement("option");
        opt.value = district;
        opt.textContent = district;
        districtSelect.appendChild(opt);
      });
    });
    districtSelect.addEventListener("change", () => {
      const county = countySelect.value;
      const district = districtSelect.value;
      zipcodeInput.value = county && district && window.TW_POSTAL_CODES ? window.TW_POSTAL_CODES[county][district] || "" : "";
    });

    function fillAddress(homeAddress) {
      if (!homeAddress || !homeAddress.receiverAddress) return;
      const parsed = window.RisuanAccount.splitHomeAddress(homeAddress.receiverAddress);
      if (!parsed) return;
      countySelect.value = parsed.county;
      countySelect.dispatchEvent(new Event("change"));
      districtSelect.value = parsed.district;
      districtSelect.dispatchEvent(new Event("change"));
      addressDetailInput.value = parsed.detail;
    }


    function fillProfileForm(customer) {
      lastCustomerData = customer;
      emailInput.value = customer.email;
      const contact = customer.lastContact;
      if (contact) {
        lastNameInput.value = contact.lastName || "";
        firstNameInput.value = contact.firstName || "";
        phoneInput.value = contact.phone || "";
      } else {
        lastNameInput.value = "";
        firstNameInput.value = "";
        phoneInput.value = "";
      }
      fillAddress(customer.lastHomeAddress);
      renderCvsStore(customer.lastCvsStore);
      renderProfileView(customer);
    }

    function renderProfileView(customer) {
      const contact = customer.lastContact;
      const name = contact && (contact.lastName || contact.firstName) ? `${contact.lastName || ""}${contact.firstName || ""}` : "尚未填寫";
      profileViewName.textContent = name;
      profileViewEmail.textContent = customer.email;
      profileViewPhone.textContent = (contact && contact.phone) || "尚未填寫";
      const home = customer.lastHomeAddress;
      profileViewAddress.textContent = home && home.receiverAddress ? `${home.receiverZipCode || ""} ${home.receiverAddress}`.trim() : "尚未填寫";
    }





    function renderCvsStore(cvsStore) {
      if (cvsStore && cvsStore.CVSStoreName) {
        cvsStoreEl.textContent = `${cvsStore.CVSStoreName}（${cvsStore.CVSAddress || ""}）`;
        cvsLinkEl.textContent = "更改門市";
      } else {
        cvsStoreEl.textContent = "尚未設定";
        cvsLinkEl.textContent = "選擇門市";
      }
      const token = window.RisuanAccount.getToken();
      cvsLinkEl.href = '#';
    }






    const saveBtn = profileForm.querySelector(".account-page__save-btn");
    const saveBtnDefaultText = saveBtn.textContent;
    let resetBtnTimer = null;




    function clearStaleSaveHint() {
      if (!profileHint.hidden && profileHint.classList.contains("is-ok")) {
        profileHint.hidden = true;
      }
    }
    [lastNameInput, firstNameInput, phoneInput, countySelect, districtSelect, addressDetailInput].forEach((el) => {
      el.addEventListener("input", clearStaleSaveHint);
      el.addEventListener("change", clearStaleSaveHint);
    });

    profileForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      profileHint.hidden = true;
      clearTimeout(resetBtnTimer);
      saveBtn.disabled = true;
      saveBtn.textContent = "儲存中…";
      const receiverAddress = countySelect.value && districtSelect.value
        ? `${countySelect.value}${districtSelect.value}${addressDetailInput.value.trim()}`
        : "";
      try {
        const data = await window.RisuanAccount.apiFetch("/api/account", {
          method: "POST",
          body: JSON.stringify({
            action: "update-profile",
            lastName: lastNameInput.value.trim(),
            firstName: firstNameInput.value.trim(),
            phone: phoneInput.value.trim(),
            receiverZipCode: zipcodeInput.value,
            receiverAddress,
          }),
        });
        fillProfileForm(data.customer);
        profileHint.textContent = "已儲存";
        profileHint.className = "account-page__save-hint is-ok";
        profileHint.hidden = false;
        saveBtn.textContent = "已儲存";




        resetBtnTimer = setTimeout(() => {
          saveBtn.textContent = saveBtnDefaultText;
          profileHint.hidden = true;
          showProfileView();
        }, 1600);
      } catch (err) {
        profileHint.textContent = err.message;
        profileHint.className = "account-page__save-hint is-error";
        profileHint.hidden = false;
        saveBtn.textContent = saveBtnDefaultText;
      } finally {
        saveBtn.disabled = false;
      }
    });


    async function loadOrders() {
      try {
        const data = await window.RisuanAccount.apiFetch("/api/account?action=orders");


        const visibleOrders = data.orders.filter((order) => !["draft", "payment_attempt"].includes(order.status));
        if (visibleOrders.length === 0) {
          orderListEl.innerHTML = `<li class="account-page__empty">目前沒有訂單紀錄</li>`;
          return;
        }
        orderListEl.innerHTML = visibleOrders
          .map(
            (o) => `
          <li class="account-order-item" data-order-id="${escapeHtml(o.orderId)}">
            <button type="button" class="account-order-item__summary">
              <span class="account-order-item__date">${escapeHtml(formatDate(o.createdAt))}</span>
              <span class="account-order-item__id">${escapeHtml(o.orderId)}</span>
              <span class="account-order-item__total">$${Number(o.total || 0).toLocaleString()}</span>
              <span class="account-order-item__status">${o.appendTo ? "加購・" : ""}${escapeHtml(ORDER_STATUS_LABEL[o.status] || o.status)}</span>
            </button>
            <div class="account-order-item__detail" hidden></div>
          </li>`
          )
          .join("");
      } catch (err) {
        orderListEl.innerHTML = `<li class="account-page__empty">訂單載入失敗：${escapeHtml(err.message)}</li>`;
      }
    }

    async function loadGuides() {
      try {
        const data = await window.RisuanAccount.apiFetch("/api/account?action=my-guides");
        if (!data.guides || data.guides.length === 0) {
          guideListEl.innerHTML = `<li class="account-page__empty">目前購買的商品沒有對應的製作指南</li>`;
          return;
        }
        guideListEl.innerHTML = data.guides
          .map(
            (g) => `
          <li class="account-guide-item">
            <span class="account-guide-item__name">${escapeHtml(g.name)}</span>
            <a class="account-guide-item__link" href="${escapeHtml(g.guideUrl)}" target="_blank" rel="noopener">查看製作指南</a>
          </li>`
          )
          .join("");
      } catch (err) {
        guideListEl.innerHTML = `<li class="account-page__empty">指南載入失敗：${escapeHtml(err.message)}</li>`;
      }
    }

    function renderOrderDetail(container, order) {
      const itemsHtml = (order.items || [])
        .map((i) => `<li>${escapeHtml(i.name)}${i.schemeName ? `（${escapeHtml(i.schemeName)}）` : ""} × ${i.qty}</li>`)
        .join("");
      const shipping = order.shippingMethod === "cvs" ? "超商取貨" : order.shippingMethod === "home" ? "宅配到府" : "尚未選擇";
      const paymentType = String(order.paymentType || "");
      const paymentLabel = paymentType.startsWith("ATM") ? "ATM 虛擬帳號" : paymentType.startsWith("CVS") ? "超商代碼" : paymentType.startsWith("BARCODE") ? "超商條碼" : "";
      const paymentValue = order.paymentNo
        ? `<p>${paymentLabel || "繳費資料"}：<strong>${escapeHtml(order.paymentNo)}</strong>${order.bankCode ? `（銀行代碼 ${escapeHtml(order.bankCode)}）` : ""}</p>`
        : Array.isArray(order.barcode) && order.barcode.length
          ? `<p>超商條碼：<strong>${order.barcode.map(escapeHtml).join(" ")}</strong></p>`
          : "";
      container.innerHTML = `
        <ul class="account-order-item__items">${itemsHtml}</ul>
        <p>送貨方式：${escapeHtml(shipping)}</p>
        ${order.status === "awaiting_payment" ? `<p>付款狀態：待付款${order.paymentExpireAt ? `，請於 ${escapeHtml(order.paymentExpireAt)} 前完成繳費` : ""}</p>${paymentValue}` : ""}
        ${order.shippingStatus ? `<p>物流狀態：${escapeHtml(order.shippingStatus)}</p>` : ""}
        ${order.appendTo ? `<p>併寄原單：${escapeHtml(order.appendTo)}</p>` : ""}
        ${order.appendEligible ? `<button type="button" class="work__cta account-page__save" data-append-start>加購並一起出貨</button>
          <div data-append-panel role="region" aria-label="訂單加購" hidden></div>` : ""}
      `;

      if (order.retryAvailable !== true) return;
      const retryPanel = document.createElement("div");
      retryPanel.innerHTML = `
        <label>優惠碼（選填） <input type="text" maxlength="64" autocomplete="off"></label>
        <button type="button" class="work__cta account-page__save">重新付款</button>
        <p role="status"></p>
      `;
      container.append(retryPanel);
      const retryButton = retryPanel.querySelector("button");
      retryButton.addEventListener("click", async () => {
        const status = retryPanel.querySelector("[role='status']");
        retryButton.disabled = true;
        status.textContent = "正在載入結帳資料…";
        try {
          const couponCode = retryPanel.querySelector("input").value.trim();
          const result = await window.RisuanAccount.apiFetch("/api/start-checkout", {
            method: "POST",
            body: JSON.stringify({ retryOrderId: order.orderId, couponCode }),
          });
          window.location.assign("/cart/?orderId=" + encodeURIComponent(result.orderId));
        } catch (error) {
          status.textContent = error.message;
          retryButton.disabled = false;
        }
      });
    }

    async function openAppend(button, orderId) {
      const panel = button.parentElement.querySelector("[data-append-panel]");
      if (!panel.hidden) { panel.hidden = true; return; }
      panel.hidden = false;
      if (panel.dataset.loaded) return;
      button.disabled = true;
      panel.textContent = "載入可加購的商品…";
      try {
        const account = window.RisuanAccount;
        const data = await account.apiFetch(`/api/account?action=order-append&orderId=${encodeURIComponent(orderId)}`);
        panel.innerHTML = `
          <p>沿用原訂單的${data.shippingMethod === "home" ? "宅配地址" : "超商取貨門市"}。本次加購運費 NT$0，使用信用卡支付追加款。</p>
          <form data-append-items>
            <div data-append-rows></div>
            <button type="button" class="text-link" data-append-add>再加一項商品</button>
            <button type="submit" class="work__cta account-page__save">確認加購金額</button>
          </form>
          <p role="status" data-append-status></p>
          <button type="button" class="work__cta account-page__save" data-append-pay hidden>前往刷卡付款</button>`;
        const form = panel.querySelector("[data-append-items]");
        const rows = panel.querySelector("[data-append-rows]");
        const add = panel.querySelector("[data-append-add]");
        const pay = panel.querySelector("[data-append-pay]");
        const status = panel.querySelector("[data-append-status]");
        let approved = null;
        const options = data.products.map((product) =>
          `<option value="${escapeHtml(product.productKey)}">${escapeHtml(product.name)}・NT$${Number(product.price)}</option>`
        ).join("");
        function resetQuote() {
          approved = null;
          status.textContent = "";
          pay.hidden = true;
        }
        function addRow() {
          resetQuote();
          const row = document.createElement("p");
          row.innerHTML = `<label>商品 <select name="product" required><option value="">請選商品</option>${options}</select></label>
            <label>數量 <input name="qty" type="number" inputmode="numeric" min="1" max="99" value="1" required></label>
            <button type="button" class="text-link" data-append-remove>移除</button>`;
          row.querySelector("[data-append-remove]").addEventListener("click", () => {
            row.remove();
            resetQuote();
            add.disabled = false;
            if (!rows.children.length) addRow();
          });
          rows.appendChild(row);
          add.disabled = rows.children.length >= data.products.length;
        }
        addRow();
        add.addEventListener("click", () => {
          addRow();
          rows.lastElementChild.querySelector("select").focus();
        });
        form.addEventListener("input", resetQuote);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          resetQuote();
          const items = [...rows.children].map((row) => ({
            productKey: row.querySelector("select").value,
            qty: Number(row.querySelector("input").value),
          }));
          [...form.elements].forEach((element) => { element.disabled = true; });
          status.textContent = "正在確認金額…";
          try {
            const quote = await account.apiFetch("/api/account", {
              method: "POST",
              body: JSON.stringify({ action: "order-append-quote", orderId, items }),
            });
            approved = { items, total: quote.total };
            status.textContent = `追加商品金額 NT$${Number(quote.total).toLocaleString()}，併寄運費 NT$0。`;
            pay.hidden = false;
          } catch (error) {
            status.textContent = error.message;
          } finally {
            [...form.elements].forEach((element) => { element.disabled = false; });
            add.disabled = rows.children.length >= data.products.length;
          }
        });
        pay.addEventListener("click", () => {
          const token = account.getToken();
          if (!approved || !token) {
            status.textContent = "請重新登入並確認加購金額。";
            pay.hidden = true;
            return;
          }
          pay.disabled = true;
          const payment = document.createElement("form");
          payment.method = "POST";
          payment.action = `${account.API_BASE}/api/account`;
          const fields = { action: "order-append-pay", orderId, customerToken: token,
            items: JSON.stringify(approved.items), quotedTotal: String(approved.total) };
          for (const [name, value] of Object.entries(fields)) {
            const input = document.createElement("input");
            input.type = "hidden";
            input.name = name;
            input.value = value;
            payment.appendChild(input);
          }
          document.body.appendChild(payment);
          payment.submit();
        });
        panel.dataset.loaded = "1";
        rows.querySelector("select").focus();
      } catch (error) {
        panel.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    }

    orderListEl.addEventListener("click", async (e) => {
      const append = e.target.closest("[data-append-start]");
      if (append) {
        await openAppend(append, append.closest("[data-order-id]").dataset.orderId);
        return;
      }
      const btn = e.target.closest(".account-order-item__summary");
      if (!btn) return;
      const li = btn.closest(".account-order-item");
      const detail = li.querySelector(".account-order-item__detail");
      if (!detail.hidden) {
        detail.hidden = true;
        return;
      }
      if (!detail.dataset.loaded) {
        detail.innerHTML = "載入中…";
        detail.hidden = false;
        try {
          const data = await window.RisuanAccount.apiFetch(`/api/account?action=order-detail&orderId=${encodeURIComponent(li.dataset.orderId)}`);
          renderOrderDetail(detail, data.order);
          detail.dataset.loaded = "1";
        } catch (err) {
          detail.innerHTML = `明細載入失敗：${escapeHtml(err.message)}`;
        }
        return;
      }
      detail.hidden = false;
    });







    const { bookingStatusText, renderBookingDetailStatic, renderBookingDetail } = window.BookingDetailUI;

    async function loadBookings() {
      try {
        const data = await window.RisuanAccount.apiFetch("/api/account?action=bookings");
        if (data.bookings.length === 0) {
          bookingListEl.innerHTML = `<li class="account-page__empty">目前沒有課程預約紀錄</li>`;
          return;
        }
        bookingListEl.innerHTML = data.bookings
          .map(
            (b) => `
          <li class="account-booking-item" data-booking-id="${escapeHtml(b.bookingId)}">
            <button type="button" class="account-booking-item__summary">
              <span class="account-booking-item__date">${escapeHtml(b.date)} ${escapeHtml(b.time)}</span>
              <span class="account-booking-item__courses">${escapeHtml((b.courses || []).join("、"))}</span>
              <span class="account-booking-item__status">${escapeHtml(bookingStatusText(b))}</span>
            </button>
            <div class="account-booking-item__detail" hidden></div>
          </li>`
          )
          .join("");



        bookingListEl.querySelectorAll(".account-booking-item").forEach((li, i) => {
          li.__bookingSummary = data.bookings[i];
        });
      } catch (err) {
        bookingListEl.innerHTML = `<li class="account-page__empty">課程紀錄載入失敗：${escapeHtml(err.message)}</li>`;
      }
    }


    bookingListEl.addEventListener("click", async (e) => {
      const summaryBtn = e.target.closest(".account-booking-item__summary");
      const rescheduleConfirmBtn = e.target.closest(".account-booking-item__reschedule-confirm");
      const courseChangeConfirmBtn = e.target.closest(".account-booking-item__course-change-confirm");
      const cancelToggleBtn = e.target.closest(".account-booking-item__cancel-toggle");
      const cancelSubmitBtn = e.target.closest(".account-booking-item__cancel-submit");

      if (summaryBtn) {
        const li = summaryBtn.closest(".account-booking-item");
        const detail = li.querySelector(".account-booking-item__detail");
        if (!detail.hidden) {
          detail.hidden = true;
          return;
        }
        detail.hidden = false;
        if (detail.dataset.loaded) return;



        const bookingId = li.dataset.bookingId;
        const summary = li.__bookingSummary;
        if (renderBookingDetailStatic(detail, summary)) {
          detail.dataset.loaded = "1";
          return;
        }
        detail.innerHTML = "載入中…";
        try {
          const [data, courseChangeData] = await Promise.all([
            window.RisuanAccount.apiFetch(`/api/account?action=booking-reschedule-options&bookingId=${encodeURIComponent(bookingId)}`),
            window.RisuanAccount.apiFetch(`/api/account?action=course-change-options&bookingId=${encodeURIComponent(bookingId)}`),
          ]);
          renderBookingDetail(detail, summary, data, courseChangeData);
          detail.dataset.loaded = "1";
        } catch (err) {
          detail.innerHTML = `<p class="account-booking-item__msg is-error">載入失敗：${escapeHtml(err.message)}</p>`;
        }
        return;
      }

      if (rescheduleConfirmBtn) {
        const li = rescheduleConfirmBtn.closest(".account-booking-item");
        const detail = li.querySelector(".account-booking-item__detail");
        const msgEl = detail.querySelector(".account-booking-item__msg");
        const picked = detail.querySelector("input[type=radio]:checked");
        if (!picked) return;
        rescheduleConfirmBtn.disabled = true;
        rescheduleConfirmBtn.textContent = "處理中…";
        try {
          const data = await window.RisuanAccount.apiFetch("/api/account", {
            method: "POST",
            body: JSON.stringify({ action: "booking-reschedule", bookingId: li.dataset.bookingId, newSlotId: picked.value }),
          });



          await loadBookings();
        } catch (err) {
          msgEl.textContent = err.message;
          msgEl.className = "account-booking-item__msg is-error";
          msgEl.hidden = false;
          rescheduleConfirmBtn.disabled = false;
          rescheduleConfirmBtn.textContent = "確認改期";
        }
        return;
      }

      if (courseChangeConfirmBtn) {
        const li = courseChangeConfirmBtn.closest(".account-booking-item");
        const detail = li.querySelector(".account-booking-item__detail");
        const msgEl = detail.querySelector(".account-booking-item__msg");
        // 同一筆預約一次只能換一位的課程項目（後端也只接受一筆），比對
        // 每個下拉選單目前的值跟原本的值，只有剛好一個不一樣才送出。
        const selects = Array.from(detail.querySelectorAll(".account-booking-item__course-select"));
        const changed = selects.filter((sel) => sel.value !== sel.dataset.originalValue);
        if (changed.length === 0) {
          msgEl.textContent = "請先選擇想更換成的課程項目";
          msgEl.className = "account-booking-item__msg is-error";
          msgEl.hidden = false;
          return;
        }
        if (changed.length > 1) {
          msgEl.textContent = "每次只能更換一位的課程項目，請確認只改一個下拉選單";
          msgEl.className = "account-booking-item__msg is-error";
          msgEl.hidden = false;
          return;
        }
        const select = changed[0];
        courseChangeConfirmBtn.disabled = true;
        courseChangeConfirmBtn.textContent = "處理中…";
        try {
          await window.RisuanAccount.apiFetch("/api/account", {
            method: "POST",
            body: JSON.stringify({
              action: "course-change",
              bookingId: li.dataset.bookingId,
              attendeeIndex: Number(select.dataset.attendeeIndex),
              newCourse: select.value,
            }),
          });
          await loadBookings();
        } catch (err) {
          msgEl.textContent = err.message;
          msgEl.className = "account-booking-item__msg is-error";
          msgEl.hidden = false;
          courseChangeConfirmBtn.disabled = false;
          courseChangeConfirmBtn.textContent = "確認更換課程項目";
        }
        return;
      }

      if (cancelToggleBtn) {
        const form = cancelToggleBtn.closest(".account-booking-item__detail").querySelector(".account-booking-item__cancel-form");
        form.hidden = !form.hidden;
        return;
      }

      if (cancelSubmitBtn) {
        const li = cancelSubmitBtn.closest(".account-booking-item");
        const detail = li.querySelector(".account-booking-item__detail");
        const note = detail.querySelector(".account-booking-item__cancel-note").value.trim();
        const msgEl = detail.querySelector(".account-booking-item__msg");
        cancelSubmitBtn.disabled = true;
        cancelSubmitBtn.textContent = "送出中…";
        try {
          await window.RisuanAccount.apiFetch("/api/account", {
            method: "POST",
            body: JSON.stringify({ action: "booking-cancel-request", bookingId: li.dataset.bookingId, note }),
          });
          await loadBookings();
          window.dispatchEvent(new Event("risuan:plan-refresh"));
        } catch (err) {
          msgEl.textContent = err.message;
          msgEl.className = "account-booking-item__msg is-error";
          msgEl.hidden = false;
          cancelSubmitBtn.disabled = false;
          cancelSubmitBtn.textContent = "送出取消申請";
        }
      }
    });


    const POINTS_TYPE_LABEL = { signup: "新會員禮", earn: "購物回饋", redeem: "結帳折抵", refund: "訂單取消，點數調整", share: "分享成品，謝謝你", "share-bonus": "分享精選獎勵", "share-reverse": "訂單取消，分享點數調整" };
    async function loadPoints() {
      try {
        const data = await window.RisuanAccount.apiFetch("/api/account?action=points");
        pointsBalanceEl.textContent = data.balance;
        const negativeEl = document.getElementById("account-points-negative");
        if (negativeEl) {
          negativeEl.hidden = !(data.balance < 0);
          negativeEl.textContent = data.balance < 0
            ? `目前顯示 ${data.balance} 點，是因為有訂單已取消退款，該訂單賺到的回饋點數已被使用，需要扣回。之後獲得的點數會先抵掉這 ${Math.abs(data.balance)} 點，不是系統錯誤。`
            : "";
        }
        if (data.reservedPoints > 0) {
          pointsReservationEl.hidden = false;
          pointsReservationEl.textContent = `有 ${data.reservedPoints} 點正在付款流程中暫留，尚未扣除；付款完成後才會列入已使用。您目前可用 ${data.availableBalance} 點。`;
        } else {
          pointsReservationEl.hidden = true;
          pointsReservationEl.textContent = "";
        }
        if (data.ledger.length === 0) {
          pointsListEl.innerHTML = `<li class="account-page__empty">目前沒有點數異動紀錄</li>`;
          return;
        }
        pointsListEl.innerHTML = data.ledger
          .map((entry) => {
            const sign = entry.amount > 0 ? "+" : "";
            return `
          <li class="account-points-item">
            <span class="account-points-item__date">${escapeHtml(formatDate(entry.createdAt))}</span>
            <span class="account-points-item__type">${escapeHtml(POINTS_TYPE_LABEL[entry.type] || entry.type)}${entry.type === "refund" ? `<small style="display:block;opacity:.7;">${entry.earnedReversed ? `扣回該訂單回饋 ${entry.earnedReversed} 點` : ""}${entry.earnedReversed && entry.redeemedReturned ? "，" : ""}${entry.redeemedReturned ? `退還折抵 ${entry.redeemedReturned} 點` : ""}</small>` : ""}</span>
            <span class="account-points-item__amount">${sign}${entry.amount}</span>
          </li>`;
          })
          .join("");
      } catch (err) {
        pointsListEl.innerHTML = `<li class="account-page__empty">點數載入失敗：${escapeHtml(err.message)}</li>`;
      }
    }


    function showGuest() {
      guestSection.hidden = false;
      memberSection.hidden = true;
      window.RisuanAccount.mountGoogleButton(googleBtnContainer, {
        width: Math.max(200, Math.min(400, Math.floor(googleBtnContainer.getBoundingClientRect().width))),
        size: "large", text: "continue_with",
        onLogin: (customer, isNewUser) => window.dispatchEvent(new CustomEvent("risuan:login-success", { detail: { customer, isNewUser } })),
      });
    }

    const appendResult = new URLSearchParams(location.search).get("appendResult");
    let checkingAppend = false;
    async function showAppendResult() {
      if (!appendResult || checkingAppend) return;
      checkingAppend = true;
      document.querySelector('[data-panel="orders"]').click();
      const message = document.getElementById("account-append-result");
      message.hidden = false;
      message.textContent = "正在確認加購付款結果…";
      try {
        for (let attempt = 0; attempt < 6; attempt++) {
          const { order } = await window.RisuanAccount.apiFetch(
            `/api/account?action=order-detail&orderId=${encodeURIComponent(appendResult)}`
          );
          if (order.appendTo && order.status === "paid") {
            message.textContent = order.appendReview
              ? "已收到加購款，工作室將確認原單的出貨進度。"
              : "加購付款成功，將與原訂單一起出貨。";
            loadOrders();
            return;
          }
          if (order.status === "payment_failed") {
            message.textContent = "加購付款未完成，可以從原訂單重新加購。";
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        message.textContent = "付款結果尚在確認。請稍後查看我的訂單，避免重複付款。";
      } catch {
        message.textContent = "暫時無法確認付款結果。請稍後查看我的訂單，避免重複付款。";
      } finally {
        history.replaceState(null, "", location.pathname);
      }
    }

    function showMember(customer) {
      guestSection.hidden = true;
      memberSection.hidden = false;
      fillProfileForm(customer);
      loadOrders();
      showAppendResult();
      loadGuides();
      loadBookings();
      loadPoints();
    }

    async function signOut(all) {
      logoutButton.disabled = true;
      if (logoutAllButton) logoutAllButton.disabled = true;
      try { await window.RisuanAccount.logout({ all }); }
      catch { window.alert('未能確認登出成功，請檢查網路後重試。'); }
      finally { logoutButton.disabled = false; if (logoutAllButton) logoutAllButton.disabled = false; }
    }
    logoutButton.addEventListener("click", () => signOut(false));
    if (logoutAllButton) logoutAllButton.addEventListener("click", () => signOut(true));

    window.addEventListener(window.RisuanAccount.CHANGE_EVENT, () => {
      const customer = window.RisuanAccount.getCustomer();
      if (customer) showMember(customer);
      else showGuest();
    });

    const cached = window.RisuanAccount.getCustomer();
    if (cached) showMember(cached);
    else showGuest();
    window.RisuanAccount.syncProfile();





    if (new URLSearchParams(location.search).get("storePicked") === "1") {
      document.getElementById("account-store-picked-banner").hidden = false;
      history.replaceState(null, "", location.pathname);
    }
  });
})();
