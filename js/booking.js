function normalizeInstagram(value) {
  let text = String(value || '').trim();
  if (!text) return '';
  if (/^(https?:\/\/|(?:www\.)?instagram\.com\/)/i.test(text)) {
    let url; try { url = new URL(/^https?:/i.test(text) ? text : 'https://' + text); } catch { throw new Error('請貼上 Instagram 個人檔案連結'); }
    const parts = url.pathname.split('/').filter(Boolean);
    if (!['instagram.com','www.instagram.com'].includes(url.hostname.toLowerCase()) || parts.length !== 1 || ['p','reel','reels','stories','explore','accounts','direct','share'].includes(parts[0].toLowerCase())) throw new Error('請貼上個人檔案連結，不是貼文或 Reels 連結');
    text = parts[0];
  }
  text = text.replace(/^@+/, '').toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(text)) throw new Error('請輸入有效的 IG 帳號或個人檔案連結');
  return text;
}

(function () {
  const API_BASE = "https://risuan-checkout.vercel.app";

  const PAGE_CONFIG = window.BOOKING_PAGE_CONFIG || {};
  const SLOT_LABEL_FILTER = PAGE_CONFIG.slotLabelFilter || null;
  const COURSE_CATALOG_OVERRIDE = Array.isArray(PAGE_CONFIG.courseCatalog) ? PAGE_CONFIG.courseCatalog : null;
  const GROUP_PRICE_TIERS_OVERRIDE = PAGE_CONFIG.groupPriceTiers || null;
  const SPRING_COURSE_DESIGNS = {
    "流動畫春聯限定班（45分鐘）": [
      { name: "經典紅", image: "../assets/images/products/fluid-art/fluid-art-light-main-red.jpg" },
      { name: "迎春粉", image: "../assets/images/products/fluid-art/fluid-art-light-main-pink.jpg" },
      { name: "珍珠光", image: "../assets/images/products/fluid-art/fluid-art-light-main-pearl.jpg" },
      { name: "極光紅", image: "../assets/images/products/fluid-art/fluid-art-light-main-frost.jpg" },
    ],
    "沙畫春聯限定班（1.5小時）": [
      { name: "福星 Starry Fu", image: "../assets/images/products/sand-art-fu/sand-art-fu-combo-1.png" },
      { name: "春結 Chun Tied", image: "../assets/images/products/sand-art-chun/sand-art-chun-combo-1.png" },
      { name: "花財 Cai in Bloom", image: "../assets/images/products/sand-art-cai/sand-art-cai-combo-1.png" },
      { name: "格裡迎春 Checked in Chun", image: "../assets/images/products/sand-art-ying-chun/sand-art-ying-chun-combo-1.png" },
      { name: "格裡納福 Checked in Na Fu", image: "../assets/images/products/sand-art-na-fu/sand-art-na-fu-combo-1.png" },
      { name: "燈上迎春 Lit in Chun", image: "../assets/images/products/sand-art-ying-chun-lantern/sand-art-ying-chun-lantern-combo-1.png" },
      { name: "燈上納福 Lit in Na Fu", image: "../assets/images/products/sand-art-na-fu-lantern/sand-art-na-fu-lantern-combo-1.png" },
    ],
    "羊Diss春聯限定班（3小時）": [
      { name: "羊Diss舞蹈／紅", image: "../assets/images/products/sand-art-artist/sand-art-artist-red-main.jpg" },
      { name: "羊Diss舞蹈／藍", image: "../assets/images/products/sand-art-artist/sand-art-artist-blue-main.jpg" },
    ],
  };
  const SPRING_ADDON_CHOICES = {
    "流動畫春聯限定班（45分鐘）": { label: "流動畫春聯限定班（加購第二幅）", price: 680 },
    "沙畫春聯限定班（1.5小時）": { label: "沙畫春聯限定班（加購第二幅）", price: 680 },
  };
  const COURSE_DESIGNS_OVERRIDE = PAGE_CONFIG.courseDesigns || SPRING_COURSE_DESIGNS;
  const ADDON_CHOICES_OVERRIDE = PAGE_CONFIG.addonChoices || SPRING_ADDON_CHOICES;

  const formView = document.getElementById("booking-form-view");
  if (!formView) return;

  const resultView = document.getElementById("booking-result");
  const form = document.getElementById("booking-form");
  const payForm = document.getElementById("pay-form");
  const payFormBookingId = document.getElementById("pay-form-booking-id");
  const checkoutErrorEl = form.querySelector(".checkout-error");
  const submitBtn = document.getElementById("booking-submit");
  const totalPriceEl = document.getElementById("booking-total-price");
  const totalDepositEl = document.getElementById("booking-total-deposit");
  const totalBalanceEl = document.getElementById("booking-total-balance");
  const agreeNoticeCheckbox = document.getElementById("booking-agree-notice");
  const kidConfirmWrap = document.getElementById("kid-confirm-wrap");
  const kidConfirmCheckbox = document.getElementById("booking-kid-confirm");

  const platformBtns = Array.from(document.querySelectorAll(".contact-platform__btn"));
  const igInput = document.getElementById("booking-ig");
  let currentPlatform = "IG";
  igInput.addEventListener('input',()=>{igInput.setCustomValidity('');saveContactDraft();updateSubmitState();});
  igInput.addEventListener('change',()=>{if(currentPlatform!=='IG')return;try{igInput.value=normalizeInstagram(igInput.value);igInput.setCustomValidity('');}catch(error){igInput.setCustomValidity(error.message);igInput.reportValidity();}});
  const PLATFORM_PLACEHOLDER = { IG: "輸入 IG 帳號，或貼上個人檔案連結", FB: "您的 Facebook 名稱" };
  platformBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      currentPlatform = btn.dataset.platform;
      igInput.setCustomValidity('');
      platformBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", active ? "true" : "false");
      });
      igInput.placeholder = PLATFORM_PLACEHOLDER[currentPlatform] || "";
      saveContactDraft();
    });
  });

  // 聯絡資訊草稿：很多學生是從 IG 內嵌瀏覽器打開預約連結，填到一半想切去 IG
  // 複製自己的個人檔案連結時，內嵌瀏覽器常常會被系統關掉、填到一半的資料就不見了。
  // 這裡只存「聯絡資訊」這幾欄（不含日期時段、課程款式選擇），因為那些選擇可能
  // 因為時段被約走、價格異動而過期，貿然還原反而可能跟實際狀況兜不起來；
  // 聯絡資訊幾乎不會過期，重新填寫的成本也最高（尤其是 IG 帳號這欄），優先救回這塊。
  const CONTACT_DRAFT_KEY = "risuan-booking-contact-draft:" + window.location.pathname;
  const CONTACT_DRAFT_MAX_AGE_MS = 48 * 60 * 60 * 1000;
  function saveContactDraft() {
    try {
      window.localStorage.setItem(CONTACT_DRAFT_KEY, JSON.stringify({
        savedAt: Date.now(),
        name: document.getElementById("booking-name").value,
        contact: document.getElementById("booking-contact").value,
        email: document.getElementById("booking-email").value,
        note: document.getElementById("booking-note").value,
        ig: igInput.value,
        platform: currentPlatform,
        companionValues,
      }));
    } catch {
      // 私人瀏覽模式或儲存空間已滿時，草稿功能靜默失效，不影響正常填寫。
    }
  }
  function clearContactDraft() {
    try { window.localStorage.removeItem(CONTACT_DRAFT_KEY); } catch {}
  }
  function restoreContactDraft() {
    let draft;
    try {
      const raw = window.localStorage.getItem(CONTACT_DRAFT_KEY);
      draft = raw ? JSON.parse(raw) : null;
    } catch { draft = null; }
    if (!draft || typeof draft !== "object" || Date.now() - Number(draft.savedAt || 0) > CONTACT_DRAFT_MAX_AGE_MS) return;
    // 舊生／KOL 邀請流程的姓名、電話欄位會被 setupKolInvite() 停用、改走邀請碼自己的資料來源，
    // 這裡不還原這兩欄，避免填進一個使用者看不到、也不會被用到的值。
    if (!kolRequest) {
      if (draft.name) document.getElementById("booking-name").value = draft.name;
      if (draft.contact) document.getElementById("booking-contact").value = draft.contact;
    }
    if (draft.email) document.getElementById("booking-email").value = draft.email;
    if (draft.note) document.getElementById("booking-note").value = draft.note;
    if (draft.ig) igInput.value = draft.ig;
    if (draft.platform === "FB" || draft.platform === "IG") {
      const btn = platformBtns.find((b) => b.dataset.platform === draft.platform);
      if (btn) btn.click();
    }
    if (Array.isArray(draft.companionValues) && draft.companionValues.length) {
      companionValues = draft.companionValues.slice(0, 3);
      renderCompanionEmails(true);
    }
  }
  ["booking-name", "booking-contact", "booking-email", "booking-note"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", saveContactDraft);
  });
  const companionHost = document.getElementById("booking-companion-emails");
  if (companionHost) companionHost.addEventListener("input", saveContactDraft);

  const noticeTabs = Array.from(document.querySelectorAll(".booking-notice__tab"));
  const noticePanels = Array.from(document.querySelectorAll(".booking-notice__panel"));
  noticeTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      noticeTabs.forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
      noticePanels.forEach((panel) => {
        panel.hidden = panel.dataset.panel !== tab.dataset.tab;
      });
    });
  });
  agreeNoticeCheckbox.addEventListener("change", updateSubmitState);
  if (kidConfirmCheckbox) kidConfirmCheckbox.addEventListener("change", updateSubmitState);

  const COURSE_CATALOG = COURSE_CATALOG_OVERRIDE || [
    { label: "自選主題油畫", price: 1600 },
    { label: "石英砂肌理畫", price: 1600 },
    { label: "刮刀油畫", price: 1600 },
    { label: "寵物油畫－大寵", price: 1600 },
    { label: "寵物油畫－小寵", price: 1400 },
    { label: "流動畫－33*24cm", price: 1200 },
    { label: "流動畫－20*20cm×2", price: 1400 },
    { label: "串珠課程－項鍊", price: 1280 },
    { label: "串珠課程－手鍊", price: 850 },
    { label: "抽象畫", price: 1800 },
    { label: "流動畫春聯限定班（45分鐘）", price: 980 },
    { label: "沙畫春聯限定班（1.5小時）", price: 980 },
    { label: "羊Diss春聯限定班（3小時）", price: 1580 },
  ];
  const COURSE_PRICE = Object.fromEntries(COURSE_CATALOG.map((c) => [c.label, c.price]));
  if (ADDON_CHOICES_OVERRIDE) Object.values(ADDON_CHOICES_OVERRIDE).forEach((a) => { COURSE_PRICE[a.label] = a.price; });
  const BASE_GROUP_PRICE_TIERS = {
    "流動畫春聯限定班（45分鐘）": { 1: 980, 2: 900, 4: 850 },
    "沙畫春聯限定班（1.5小時）": { 1: 980, 2: 900, 4: 850 },
    "羊Diss春聯限定班（3小時）": { 1: 1580, 2: 1450, 4: 1370 },
  };
  function tieredPrice(label, qty) {
    const tiers = (GROUP_PRICE_TIERS_OVERRIDE && GROUP_PRICE_TIERS_OVERRIDE[label]) || BASE_GROUP_PRICE_TIERS[label];
    if (!tiers) return COURSE_PRICE[label] || 0;
    const qtyNum = Number(qty) || 1;
    if (qtyNum >= 4) return tiers[4];
    if (qtyNum >= 2) return tiers[2];
    return tiers[1];
  }

  const DEPOSIT_AMOUNT = 500;

  function formatMoney(n) {
    return `$${n.toLocaleString()}`;
  }

  const coursePickerSheet = document.getElementById("course-picker-sheet");
  const coursePickerList = document.getElementById("course-picker-list");
  let activeAttendeeIndex = null;

  function closeCoursePickerSheet() {
    coursePickerSheet.hidden = true;
    activeAttendeeIndex = null;
  }
  coursePickerSheet.querySelectorAll("[data-order-sheet-close]").forEach((el) => {
    el.addEventListener("click", closeCoursePickerSheet);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !coursePickerSheet.hidden) closeCoursePickerSheet();
  });

  function isSpringCampaignLabel(label) {
    return String(label || "").includes("春聯");
  }

  function coursePickerOptions() {
    if (groupMode) {
      return COURSE_CATALOG.filter(({ label }) => groupType === "adult"
        ? GROUP_ADULT_COURSES.includes(label) : label === GROUP_COURSE);
    }
    if (kolType === "standard") {
      return COURSE_CATALOG.filter(({ label }) => [KOL_SAND_COURSE, KOL_FLUID_COURSE].includes(label));
    }
    if (kolType === "family") return COURSE_CATALOG.filter(({ label }) => label === GROUP_COURSE);
    if (!selectedTime && SLOT_LABEL_FILTER) return COURSE_CATALOG;
    return COURSE_CATALOG.filter(({ label }) => isSpringCampaignLabel(label) === isSpringCampaignLabel(selectedSlotLabel));
  }

  function hasSharedSpringCourse() {
    return SLOT_LABEL_FILTER === "春聯" && !groupMode;
  }

  function openCoursePickerSheet(attendeeIndex) {
    activeAttendeeIndex = attendeeIndex;
    const currentValue = attendeeGroups[attendeeIndex].primary.course;
    coursePickerList.innerHTML = "";
    const options = coursePickerOptions();
    options.forEach((c) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "booking-course-picker-option";
      btn.setAttribute("aria-pressed", c.label === currentValue ? "true" : "false");
      btn.innerHTML = `<span>${c.label}</span><span class="price-text">${formatMoney(c.price)}</span>`;
      btn.addEventListener("click", () => {
        const idx = activeAttendeeIndex;
        const shared = hasSharedSpringCourse();
        const targets = shared ? attendeeGroups.keys() : [idx];
        for (const i of targets) {
          const g = attendeeGroups[i];
          if (shared && g.primary.course === c.label) continue;
          if (g.primary.course !== c.label) {
            attendeeExtras[i] = 0;
            g.addon = null;
            if (shared) g.alumniWorks = [];
          }
          g.primary = { course: c.label, design: null };
        }
        closeCoursePickerSheet();
        if (shared) renderAttendeeCourses();
        if (COURSE_DESIGNS_OVERRIDE && COURSE_DESIGNS_OVERRIDE[c.label]) {
          openDesignPickerSheet(idx, "primary", c.label);
        } else if (!shared) {
          renderAttendeeCourses();
        }
      });
      li.appendChild(btn);
      coursePickerList.appendChild(li);
    });
    coursePickerSheet.hidden = false;
  }

  const designPickerSheet = document.getElementById("design-picker-sheet");
  const designPickerList = document.getElementById("design-picker-list");
  let activeDesignTarget = null;

  function closeDesignPickerSheet() {
    if (designPickerSheet) designPickerSheet.hidden = true;
    activeDesignTarget = null;
  }
  if (designPickerSheet) {
    designPickerSheet.querySelectorAll("[data-order-sheet-close]").forEach((el) => {
      el.addEventListener("click", closeDesignPickerSheet);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !designPickerSheet.hidden) closeDesignPickerSheet();
    });
  }

  function findDesignImage(courseLabel, designName) {
    const designs = COURSE_DESIGNS_OVERRIDE && COURSE_DESIGNS_OVERRIDE[courseLabel];
    if (!designs || !designName) return null;
    const match = designs.find((d) => d.name === designName);
    return match ? match.image : null;
  }

  function openDesignPickerSheet(attendeeIndex, slotKey, courseLabel) {
    const designs = COURSE_DESIGNS_OVERRIDE && COURSE_DESIGNS_OVERRIDE[courseLabel];
    if (!designPickerSheet || !designs) return;
    const group = attendeeGroups[attendeeIndex];
    activeDesignTarget = slotKey === "primary" ? group.primary
      : slotKey === "addon" ? group.addon : group.alumniWorks?.[slotKey];
    if (!activeDesignTarget) return;
    designPickerList.innerHTML = "";
    const current = activeDesignTarget.design;
    designs.forEach((d) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "shop-product-card";
      btn.setAttribute("aria-pressed", d.name === current ? "true" : "false");
      btn.innerHTML = `<div class="shop-product-card__media"><img src="${d.image}" alt="${d.name}款式圖樣參考"></div><p class="shop-product-card__name">${d.name}</p>`;
      btn.addEventListener("click", () => {
        if (activeDesignTarget) activeDesignTarget.design = d.name;
        closeDesignPickerSheet();
        renderAttendeeCourses();
      });
      li.appendChild(btn);
      designPickerList.appendChild(li);
    });
    designPickerSheet.hidden = false;
  }

  function showError(message) {
    checkoutErrorEl.textContent = message;
    checkoutErrorEl.hidden = false;
  }
  function hideError() {
    checkoutErrorEl.hidden = true;
  }

  const qtyInput = document.getElementById("booking-qty");

  const NORMAL_MAX_QTY = 4;
  const GROUP_QTY = 6;
  const GROUP_COURSE = "沙畫春聯限定班（1.5小時）";
  let groupMode = false;
  let groupType = null;
  const GROUP_ADULT_COURSES = ["流動畫春聯限定班（45分鐘）", "沙畫春聯限定班（1.5小時）", "羊Diss春聯限定班（3小時）"];
  const isKidGroup = () => groupMode && groupType === "kid";
  const isAdultGroup = () => groupMode && groupType === "adult";
  let groupAdultCourse = null;
  let groupCourseChoiceOpen = false;
  function maxQty() { return groupMode ? GROUP_QTY : kolMaxGuests || NORMAL_MAX_QTY; }
  function maxPieces() { return groupMode ? GROUP_QTY * 2 : NORMAL_MAX_QTY; }

  let lockedCourse = null;
  function courseForSlotLabel(label) {
    if (groupMode) return groupType === "kid" ? GROUP_COURSE : groupAdultCourse;
    const l = String(label || "");
    if (kolType === "family" || isKidClassLabel(l)) return GROUP_COURSE;
    if (!l) return null;
    const hit = COURSE_CATALOG.find((c) => l === c.label || (isSpringCampaignLabel(c.label) && l.includes(c.label.split("（")[0])));
    return hit ? hit.label : null;
  }
  function applySlotCourseLock() {
    const next = courseForSlotLabel(selectedSlotLabel);
    if (next === lockedCourse) {
      if (kolType === "alumni") renderAttendeeCourses();
      return;
    }
    lockedCourse = next;
    attendeeGroups.forEach((g) => {
      if (g.primary.course === next) return;
      g.primary = { course: next || "", design: null };
      g.addon = null;
      g.alumniWorks = [];
    });
    renderAttendeeCourses();
  }
  const MAX_QTY = NORMAL_MAX_QTY;

  function currentQty() {
    if (groupMode) return GROUP_QTY;
    const n = Number(qtyInput.value);
    if (!Number.isInteger(n) || n < 1) return 1;
    if (n > maxQty()) return maxQty();
    return n;
  }

  const attendeeCoursesEl = document.getElementById("attendee-courses");

  let attendeeGroups = [];
  let attendeeExtras = [];
  let activePetAddonIndex = null;

  function flattenCourses() {
    const out = [];
    attendeeGroups.forEach((g) => {
      if (g.primary.course) out.push(g.primary.course);
      if (g.addon && g.addon.course) out.push(g.addon.course);
      (g.alumniWorks || []).forEach((work) => out.push(work.course));
    });
    return out;
  }

  function flattenPetExtras() {
    const out = [];
    attendeeGroups.forEach((g, i) => {
      if (g.primary.course) out.push(String(g.primary.course).startsWith("寵物油畫") ? Number(attendeeExtras[i] || 0) : 0);
      if (g.addon && g.addon.course) out.push(0);
      (g.alumniWorks || []).forEach(() => out.push(0));
    });
    return out;
  }

  function flattenDesignNotes() {
    const notes = [];
    attendeeGroups.forEach((g, i) => {
      if (g.primary.design) notes.push(`第${i + 1}位首幅款式：${g.primary.design}`);
      if (g.addon && g.addon.design) notes.push(`第${i + 1}位加購款式：${g.addon.design}`);
      (g.alumniWorks || []).forEach((work, index) => {
        if (work.design) notes.push(`第${i + 1}位第${index + 2}幅款式：${work.design}`);
      });
    });
    return notes.join("；");
  }

  let presetCourse = null;

  function designPickerCardHtml(img, name, kind, hasAddon, title) {
    const label = title || (kind === "addon" ? (kolCode ? "加做作品款式" : "第二幅（加購）款式") : (hasAddon ? "第一幅款式" : "款式圖案"));
    const arrow = '<svg viewBox="0 0 10 6" width="10" height="6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>';
    if (!name) {
      return `<span class="design-picker-card__thumb design-picker-card__thumb--empty" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span>
        <span class="design-picker-card__text"><span class="design-picker-card__label">${label}</span><span class="design-picker-card__name">${kind === "addon" ? (kolCode ? "請選擇加做的款式" : "請選擇加購款式圖案") : "請選擇款式圖案"}</span></span>
        <span class="design-picker-card__action">選擇${arrow}</span>`;
    }
    const idx = name.indexOf(" ");
    const zh = idx === -1 ? name : name.slice(0, idx);
    const en = idx === -1 ? "" : name.slice(idx + 1);
    return `<span class="design-picker-card__thumb">${img ? `<img src="${img}" alt="" aria-hidden="true">` : ""}</span>
        <span class="design-picker-card__text"><span class="design-picker-card__label">${label}</span><span class="design-picker-card__name">${zh}${en ? ` <small>${en}</small>` : ""}</span></span>
        <span class="design-picker-card__action">更換${arrow}</span>`;
  }

  function renderAttendeeCourseRow(i, g) {
    const row = document.createElement("div");
    row.className = "attendee-course-row";
    const existing = g.primary.course;
    const picked = COURSE_CATALOG.find((c) => c.label === existing);
    const shared = hasSharedSpringCourse();
    if (lockedCourse || (shared && i > 0)) {
      row.innerHTML = `<span class="attendee-course-row__label">${isKidGroup() ? "作品 " + (i + 1) : "第" + (i + 1) + "位"}</span>`;
    } else {
      row.innerHTML = `
      <span class="attendee-course-row__label">${shared ? "本次預約的課程" : "第" + (i + 1) + "位：課程"}</span>
      <button type="button" class="attendee-course-picker" data-attendee-index="${i}">
        <span class="attendee-course-picker__name">${existing || "請選擇課程"}</span>
        ${picked ? (groupMode ? `<span class="attendee-course-picker__price price-text"><s class="price-discount__original">${formatMoney(picked.price)}</s> <span class="price-discount__final">${formatMoney(tieredPrice(existing, GROUP_QTY))}</span></span>` : `<span class="attendee-course-picker__price price-text">${formatMoney(picked.price)}</span>`) : ""}
        <svg class="confirm-field__chevron" viewBox="0 0 10 6" width="10" height="6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>
      </button>
    `;
      row.querySelector(".attendee-course-picker").addEventListener("click", () => openCoursePickerSheet(i));
      if (shared && existing && currentQty() > 1) {
        const label = document.createElement("span");
        label.className = "attendee-course-row__label";
        label.textContent = "第1位";
        row.appendChild(label);
      }
    }

    const designs = existing && COURSE_DESIGNS_OVERRIDE && COURSE_DESIGNS_OVERRIDE[existing];
    if (designs) {
      const designRow = document.createElement("button");
      designRow.type = "button";
      designRow.className = "design-picker-card" + (g.primary.design ? "" : " is-empty");
      const designImg = findDesignImage(existing, g.primary.design);
      designRow.innerHTML = designPickerCardHtml(designImg, g.primary.design, "primary", Boolean(g.addon));
      designRow.addEventListener("click", () => openDesignPickerSheet(i, "primary", existing));
      row.append(designRow);
    }

    const addonChoice = existing && ADDON_CHOICES_OVERRIDE && ADDON_CHOICES_OVERRIDE[existing];
    if (kolType === "alumni") {
      if (addonChoice && designs && lockedCourse && selectedTime) renderAlumniWorks(row, i, g, addonChoice);
      return row;
    }
    if (addonChoice) {
      const label = document.createElement("label");
      label.className = "confirm-checkbox attendee-addon-toggle";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(g.addon);
      const atLimit = !g.addon && flattenCourses().length >= maxPieces();
      checkbox.disabled = atLimit;
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          g.addon = { course: addonChoice.label, design: null };
          renderAttendeeCourses();
          if (COURSE_DESIGNS_OVERRIDE && COURSE_DESIGNS_OVERRIDE[existing]) openDesignPickerSheet(i, "addon", existing);
        } else {
          g.addon = null;
          renderAttendeeCourses();
        }
      });
      const addonLabel = kolCode
        ? `加做一幅（同一位製作）＋${formatMoney(addonChoice.price)}`
        : `現場加購第二幅（同一人）＋${formatMoney(addonChoice.price)}`;
      label.append(checkbox, document.createTextNode(addonLabel));
      if (atLimit) {
        const limitNote = document.createElement("small");
        limitNote.textContent = `已達單筆預約上限${maxPieces()}${isKidGroup() ? "幅" : "份"}作品`;
        label.append(limitNote);
      }
      row.append(label);
      if (g.addon) {
        if (designs) {
          const addonDesignRow = document.createElement("button");
          addonDesignRow.type = "button";
          addonDesignRow.className = "design-picker-card design-picker-card--addon" + (g.addon.design ? "" : " is-empty");
          const addonDesignImg = findDesignImage(existing, g.addon.design);
          addonDesignRow.innerHTML = designPickerCardHtml(addonDesignImg, g.addon.design, "addon");
          addonDesignRow.addEventListener("click", () => openDesignPickerSheet(i, "addon", existing));
          row.append(addonDesignRow);
        }
      }
    }

    if(existing==='寵物油畫－大寵'||existing==='寵物油畫－小寵') {
      const label=document.createElement('label');label.className='confirm-field booking-pet-addon';
      const price=existing==='寵物油畫－大寵'?700:500;
      label.append(document.createTextNode(`第${i+1}位追加隻數（每隻 $${price}，最多追加2隻）`));
      const control=document.createElement('span');control.className='confirm-field__control';const input=document.createElement('input');input.type='number';input.min='0';input.max='2';input.step='1';input.value=String(Number(attendeeExtras[i]||0));input.setAttribute('aria-label',`第${i+1}位追加隻數`);input.addEventListener('input',()=>{activePetAddonIndex=i;attendeeExtras[i]=Number(input.value||0);updateAddonPrice();updateTotal();});const addonPrice=document.createElement('span');addonPrice.className='price-text booking-addon-price';addonPrice.setAttribute('aria-live','polite');
      function updateAddonPrice(){const n=Number(input.value||0);addonPrice.textContent=n>0?`加購 +${formatMoney(n*price)}`:'加購 $0';}
      updateAddonPrice();control.append(input,addonPrice);label.append(control);row.append(label);
    }
    return row;
  }

  let companionValues = [];
  function companionMax() { return Math.max(0, Math.min(currentQty() - 1, 3)); }
  function renderCompanionEmails(skipSync){
    const host=document.getElementById('booking-companion-emails');if(!host)return;
    if(!skipSync){const inputs=Array.from(host.querySelectorAll('input[name="companionEmail"]'));if(inputs.length)companionValues=inputs.map(e=>e.value);}
    companionValues=companionValues.slice(0,companionMax());
    host.replaceChildren();
    companionValues.forEach((value,i)=>{
      const label=document.createElement('label');label.className='confirm-field';
      const text=document.createElement('span');text.textContent=`第${i+2}位同行者 Email（選填）`;
      const control=document.createElement('div');control.className='confirm-field__control';
      const input=document.createElement('input');input.type='email';input.name='companionEmail';input.maxLength=254;input.placeholder='接收預約確認與課前說明';input.value=value;
      const remove=document.createElement('button');remove.type='button';remove.className='companion-remove';remove.setAttribute('aria-label',`移除第${i+2}位同行者 Email`);
      remove.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      remove.addEventListener('click',()=>{companionValues=Array.from(host.querySelectorAll('input[name="companionEmail"]')).map(e=>e.value);companionValues.splice(i,1);renderCompanionEmails(true);});
      control.append(input,remove);label.append(text,control);host.append(label);
    });
    if(companionValues.length<companionMax()){
      const add=document.createElement('button');add.type='button';add.className='companion-add';
      add.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>新增同行者 Email（選填）</span><small>讓同行的人也收到預約確認與課前通知</small>';
      add.addEventListener('click',()=>{companionValues=Array.from(host.querySelectorAll('input[name="companionEmail"]')).map(e=>e.value);companionValues.push('');renderCompanionEmails(true);const last=host.querySelectorAll('input[name="companionEmail"]');if(last.length)last[last.length-1].focus();});
      host.append(add);
    }
  }
  let stepIntroOriginal = null;
  function stepIntroEl() {
    let el = attendeeCoursesEl.previousElementSibling;
    if (el && el.id === "course-lock-summary") el = el.previousElementSibling;
    return el && el.tagName === "P" ? el : null;
  }
  function alumniWorkLimit() {
    const slot = (slotsByDate.get(selectedDate) || []).find((item) => item.time === selectedTime);
    return Math.min(maxPieces(), slot?.remaining ?? 0);
  }

  function renderAlumniWorks(row, index, group, addonChoice) {
    const works = group.alumniWorks ||= [];
    const total = currentQty() + attendeeGroups.slice(0, currentQty())
      .reduce((sum, attendee) => sum + (attendee.alumniWorks?.length || 0), 0);
    works.forEach((work, workIndex) => {
      const wrap = document.createElement("div");
      wrap.className = "alumni-work";
      const picker = document.createElement("button");
      picker.type = "button";
      picker.className = "design-picker-card" + (work.design ? "" : " is-empty");
      picker.innerHTML = designPickerCardHtml(findDesignImage(group.primary.course, work.design),
        work.design, "primary", false, `第 ${workIndex + 2} 幅款式`);
      picker.addEventListener("click", () => openDesignPickerSheet(index, workIndex, group.primary.course));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-link";
      remove.textContent = `移除第 ${workIndex + 2} 幅`;
      remove.addEventListener("click", () => {
        works.splice(workIndex, 1);
        renderAttendeeCourses();
      });
      wrap.append(picker, remove);
      row.append(wrap);
    });
    const limit = alumniWorkLimit();
    if (total < limit) {
      const add = document.createElement("button");
      add.type = "button";
      add.className = "text-link alumni-work-add";
      add.textContent = "＋ 再做一幅";
      add.addEventListener("click", () => {
        works.push({ course: addonChoice.label, design: null });
        renderAttendeeCourses();
        openDesignPickerSheet(index, works.length - 1, group.primary.course);
      });
      row.append(add);
    } else if (total > limit) {
      const warning = document.createElement("p");
      warning.className = "chapter__intro";
      warning.textContent = `這個時段目前可預約 ${limit} 幅。請減少作品或換一個場次。`;
      row.append(warning);
    }
  }

  function updateCourseLockSummary() {
    const stepIntro = stepIntroEl();
    if (stepIntro && stepIntroOriginal === null) stepIntroOriginal = stepIntro.textContent;
    let el = document.getElementById("course-lock-summary");
    if (!lockedCourse) {
      if (el) el.remove();
      if (stepIntro && stepIntroOriginal !== null) stepIntro.textContent = isAdultGroup() ? "大人班揪團整團只做同一種課程，請先在上方選好，再為每一位選款式。" : stepIntroOriginal;
      return;
    }
    if (!el) {
      el = document.createElement("div");
      el.id = "course-lock-summary";
      el.className = "group-course-summary";
      attendeeCoursesEl.before(el);
    }
    const headcount = currentQty();
    const base = COURSE_PRICE[lockedCourse] || 0;
    const paid = invitePrice(lockedCourse, headcount);
    const name = isKidGroup() ? "親子班・春聯沙畫班（揪團）" : (!groupMode && (kolType === "family" || isKidClassLabel(selectedSlotLabel)) ? "親子班・春聯沙畫班（1.5小時）" : lockedCourse);
    const priceHtml = paid < base
      ? `<s class="price-discount__original">${formatMoney(base)}</s> <span class="price-discount__final">${formatMoney(paid)}</span>`
      : formatMoney(paid);
    el.innerHTML = `<strong></strong><span class="price-text">${priceHtml}／${isKidGroup() ? "幅" : "人"}</span>`;
    el.querySelector("strong").textContent = name;
    if (stepIntro) {
      if (kolCode && kolType !== "alumni") {
        stepIntro.textContent = "請為每幅作品選好款式。想加做一幅，可在該位參加者下方選擇，費用會列在預約明細。";
        return;
      }
      const addonOk = ADDON_CHOICES_OVERRIDE && ADDON_CHOICES_OVERRIDE[lockedCourse];
      if (kolType === "alumni") {
        stepIntro.textContent = "請為每一幅作品選款式。";
        return;
      }
      stepIntro.textContent = groupMode
        ? (isKidGroup() ? "請為每一幅作品選好想做的款式。" : "請為每一位選好想做的款式。") + (addonOk ? `想現場多做一幅，也可以在${isKidGroup() ? "作品" : "每一位"}下方勾選「加購第二幅」（限同一人）。` : "")
        : `${kolType === "family" ? "親子場固定為春聯沙畫班，請選好想做的款式。" : "這個時段的課程已經固定，請為每一位選好想做的款式。"}${addonOk ? "想現場多做一幅，也可以在下方勾選「加購第二幅」（限同一人）。" : ""}`;
    }
  }

  function renderAttendeeCourses() {
    renderCompanionEmails();
    const qty = currentQty();
    const sharedNotice=document.getElementById('pet-addon-notice');
    if(sharedNotice)attendeeCoursesEl.after(sharedNotice);
    attendeeCoursesEl.innerHTML = "";
    const next = [];
    const waitingGroupCourse = isAdultGroup() && !lockedCourse;
    if (waitingGroupCourse) {
      const hint = document.createElement("p");
      hint.className = "group-course-hint";
      hint.textContent = "請先在上方選好這次揪團要做的課程，再為每一位選款式。";
      attendeeCoursesEl.appendChild(hint);
    }
    const sharedCourse = hasSharedSpringCourse() ? attendeeGroups[0]?.primary.course || presetCourse : "";
    for (let i = 0; i < (waitingGroupCourse ? 0 : qty); i++) {
      const g = attendeeGroups[i] || { primary: { course: lockedCourse || sharedCourse || (i === 0 && presetCourse ? presetCourse : ""), design: null }, addon: null };
      next.push(g);
      attendeeCoursesEl.appendChild(renderAttendeeCourseRow(i, g));
    }
    attendeeGroups = next;attendeeExtras.length=qty;
    updateCourseLockSummary();
    updateTotal();
    updateSubmitState();
  }

  document.getElementById('booking-notice-link').addEventListener('click',event=>{
    event.preventDefault();event.stopPropagation();
    const target=document.querySelector('#pre-class-notice h2');
    target.setAttribute('tabindex','-1');target.focus({preventScroll:true});
    target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
  });
  const petConsent=document.getElementById('pet-addon-consent');petConsent.addEventListener('change',()=>{const message=document.getElementById('pet-consent-error');if(message)message.hidden=true;updateTotal();});
  function remindPetConsent(){
    const label=document.getElementById('pet-addon-consent-label');
    let message=document.getElementById('pet-consent-error');
    if(!message){message=document.createElement('p');message.id='pet-consent-error';message.className='pet-consent-error';message.setAttribute('role','alert');label.after(message);petConsent.setAttribute('aria-describedby',message.id);}
    message.textContent='請先確認追加寵物注意事項，再前往付款。';message.hidden=false;
    petConsent.focus({preventScroll:true});label.scrollIntoView({block:'center',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  submitBtn.addEventListener('click',event=>{if(petConsent.required&&!petConsent.checked){event.preventDefault();remindPetConsent();}});
  petConsent.addEventListener('invalid',event=>{event.preventDefault();remindPetConsent();});
  function attendeeCourseAt(i){return attendeeGroups[i]?attendeeGroups[i].primary.course:'';}
  function petExtraTotals(){return attendeeGroups.reduce((result,g,i)=>{const c=g.primary.course;if(c==='寵物油畫－大寵')result.big+=Number(attendeeExtras[i]||0);if(c==='寵物油畫－小寵')result.small+=Number(attendeeExtras[i]||0);return result;},{big:0,small:0});}
  const kolBadge = document.getElementById("spring-hero-badge");
  const inviteParams = new URLSearchParams(window.location.search);
  const alumniRequest = inviteParams.get("alumni")?.trim();
  const kolRequest = kolBadge ? (alumniRequest || inviteParams.get("kol") || "").trim() : "";
  let kolCode = "";
  let kolMaxGuests = 0;
  let kolType = "";
  let alumniPrices = null;
  const KOL_SAND_COURSE = "沙畫春聯限定班（1.5小時）";
  const KOL_FLUID_COURSE = "流動畫春聯限定班（45分鐘）";

  function isKolFreeCourse(course) {
    return Boolean(kolCode) && (course === KOL_SAND_COURSE ||
      (kolType === "standard" && course === KOL_FLUID_COURSE));
  }

  function invitePrice(course, headcount) {
    if (alumniPrices) {
      const baseCourse = Object.keys(alumniPrices).find((name) =>
        course === name || ADDON_CHOICES_OVERRIDE?.[name]?.label === course);
      if (baseCourse) return alumniPrices[baseCourse];
    }
    return isKolFreeCourse(course) ? 0 : tieredPrice(course, headcount);
  }

  function kolSlotAllowed(label) {
    if (!label.includes("春聯") || label.includes("揪團")) return false;
    if (kolType === "alumni") return isKidClassLabel(label) ||
      /流動畫春聯|沙畫春聯|羊Diss春聯/.test(label);
    if (kolType === "family") return isKidClassLabel(label);
    return !isKidClassLabel(label) && (label.includes("沙畫春聯") ||
      (kolType === "standard" && label.includes("流動畫春聯")));
  }
  let activePlan=null;
  const planBox=document.createElement("div");
  planBox.style.cssText="margin:0 0 1rem;padding:1rem;background:#edf3e9;color:#324b37;border-radius:12px;line-height:1.7";
  planBox.hidden=true;
  planBox.innerHTML='<strong></strong><label style="display:block"><input type="checkbox" style="width:auto;appearance:auto"> 使用 1 堂，免付訂金</label><p></p>';
  const usePlan=planBox.querySelector("input");
  const totalBox=document.getElementById("booking-total");

  usePlan.addEventListener("change",updateTotal);
  window.addEventListener("risuan:plan",event=>{
    if(kolRequest) return;
    activePlan=event.detail;
    usePlan.checked=false;
    updateTotal();
  });
  function showPlanChoice(eligible) {
    if(kolRequest || !totalBox) return;
    if(activePlan && !planBox.isConnected) totalBox.before(planBox);
    if(!activePlan) planBox.remove();
    planBox.hidden=!activePlan;
    const left=activePlan?.remaining||0;
    usePlan.disabled=!eligible || !left;
    if(usePlan.disabled) usePlan.checked=false;
    planBox.querySelector("strong").textContent="我的多堂課程 · 可預約 "+left+" 堂";
    planBox.querySelector("label").style.display=usePlan.disabled?"none":"block";
    planBox.querySelector("p").textContent=!left?"目前沒有可用堂數，請依一般流程支付預約金。":
      !eligible?"限本人單人、單堂 $1,600 以內，無加購。自由創作可選自選主題油畫，媒材請私訊討論。":
      usePlan.checked?"已選擇方案，送出後保留 1 堂，現場免補款。請使用登入的會員信箱。":"未勾選將按一般單堂價格付款。";
    totalBox.style.display=usePlan.checked?"none":"";
    const notes=document.querySelector(".booking-payment-note");
    if(notes) notes.style.display=usePlan.checked?"none":"";
    if(!submitBtn.disabled || submitBtn.querySelector("span").textContent!=="處理中…")
      submitBtn.querySelector("span").textContent=usePlan.checked?"確認預約並保留 1 堂":"確認並前往付款";
  }

  function updateTotal() {
    const hasPet=attendeeExtras.some((n,i)=>Number(n)>0&&String(attendeeCourseAt(i)||'').startsWith('寵物油畫'));
    const notice=document.getElementById('pet-addon-notice');notice.hidden=!hasPet;notice.style.display=hasPet?'block':'none';
    const eligible=i=>Number(attendeeExtras[i])>1 && String(attendeeCourseAt(i)||'').startsWith('寵物油畫');
    const thirdIndex=attendeeExtras.findIndex((n,i)=>eligible(i));
    const noticeIndex=activePetAddonIndex!==null&&eligible(activePetAddonIndex)?activePetAddonIndex:thirdIndex>=0?thirdIndex:activePetAddonIndex!==null&&Number(attendeeExtras[activePetAddonIndex])>0?activePetAddonIndex:attendeeExtras.findIndex(n=>Number(n)>0);
    const row=noticeIndex>=0?attendeeCoursesEl.children[noticeIndex]:null;
    if(row)row.append(notice);else attendeeCoursesEl.after(notice);
    const needs=attendeeExtras.some((n,i)=>Number(n)>1 && String(attendeeCourseAt(i)||'').startsWith('寵物油畫'));
    notice.querySelectorAll('.pet-third-note').forEach(el=>{el.hidden=!needs;el.style.display=needs?'list-item':'none';});
    const consentLabel=document.getElementById('pet-addon-consent-label');consentLabel.hidden=!needs;consentLabel.style.display=needs?'flex':'none';petConsent.required=needs;consentLabel.classList.toggle('is-required',needs&&!petConsent.checked);petConsent.setAttribute('aria-invalid',String(needs&&!petConsent.checked));

    petConsent.setCustomValidity(needs&&!petConsent.checked?'追加至第3隻前，請閱讀注意事項並勾選確認。':'');
    const totals=petExtraTotals();
    const pieces = flattenCourses();
    const headcount = currentQty();
    const petSum = totals.big*700+totals.small*500;
    const lineItems = pieces.map((course) => {
      const paid = invitePrice(course, headcount);
      let original = tieredPrice(course, 1);
      const baseCourse = ADDON_CHOICES_OVERRIDE && Object.keys(ADDON_CHOICES_OVERRIDE).find((k) => ADDON_CHOICES_OVERRIDE[k].label === course);
      if (baseCourse) original = COURSE_PRICE[baseCourse] || original;
      const isGroupAddon = groupMode && ADDON_CHOICES_OVERRIDE && Object.values(ADDON_CHOICES_OVERRIDE).some((a) => a.label === course);
      const name = kolCode && kolType !== "alumni" && baseCourse
        ? course.replace("加購第二幅", "加做作品")
        : isKidGroup() ? (isGroupAddon ? "親子班・春聯沙畫班（加購第二幅）" : "親子班・春聯沙畫班（揪團）") : course;
      return { name, paid, original };
    });
    const sum = petSum + lineItems.reduce((total, item) => total + item.paid, 0);
    const originalSum = petSum + lineItems.reduce((total, it) => total + it.original, 0);
    const savedTotal = originalSum - sum;
    let linesEl = document.getElementById('booking-total-lines');
    if (!linesEl) {
      linesEl = document.createElement('div');
      linesEl.id = 'booking-total-lines';
      linesEl.className = 'booking-total__lines';
      const box = document.getElementById('booking-total');
      if (box) box.insertBefore(linesEl, box.firstChild);
    }
    linesEl.innerHTML = '';
    function addLine(name, paid, original, extraClass) {
      const row = document.createElement('p');
      row.className = 'booking-total__row booking-total__row--line' + (extraClass ? ' ' + extraClass : '');
      const label = document.createElement('span');
      label.textContent = name;
      const price = document.createElement('span');
      price.className = 'price-text';
      if (original > paid) {
        const was = document.createElement('s');
        was.className = 'price-discount__original';
        was.textContent = formatMoney(original);
        const now = document.createElement('span');
        now.className = 'price-discount__final';
        now.textContent = formatMoney(paid);
        price.append(was, ' ', now);
      } else {
        price.textContent = formatMoney(paid);
      }
      row.append(label, price);
      linesEl.appendChild(row);
    }
    if (lineItems.length) {
      if (groupMode) {
        const merged = new Map();
        lineItems.forEach((it) => {
          const m = merged.get(it.name) || { count: 0, paid: 0, original: 0 };
          m.count += 1; m.paid += it.paid; m.original += it.original;
          merged.set(it.name, m);
        });
        merged.forEach((m, name) => addLine(`${name} × ${m.count}`, m.paid, m.original));
      } else {
        lineItems.forEach((it) => addLine(it.name, it.paid, it.original));
      }
      if (petSum > 0) addLine('寵物油畫加購', petSum, petSum);
      if (savedTotal > 0) addLine('共省下', 0, 0, 'booking-total__row--saved');
      const savedRow = linesEl.querySelector('.booking-total__row--saved .price-text');
      if (savedRow) savedRow.textContent = '-' + formatMoney(savedTotal);
    }
    showPlanChoice(!groupMode && headcount===1 && pieces.length===1 && !petSum && sum>0 && sum<=1600);
    const deposit = kolCode ? sum : Math.min(DEPOSIT_AMOUNT * pieces.length, sum);
    document.body.classList.toggle('is-kol-free', Boolean(kolCode) && sum === 0);
    if (kolCode && kolType !== "alumni") { const label = submitBtn.querySelector('span'); if (label && label.textContent !== '處理中…') label.textContent = sum === 0 ? '確認預約（免付款）' : '確認預約並支付加做費'; }
    if (originalSum > sum) {
      totalPriceEl.innerHTML = `<s class="price-discount__original">${formatMoney(originalSum)}</s> <span class="price-discount__final">${formatMoney(sum)}</span>`;
    } else {
      totalPriceEl.textContent = formatMoney(sum);
    }
    totalDepositEl.textContent = formatMoney(deposit);
    if (window.RisuanBookingPoints) window.RisuanBookingPoints.setDeposit(kolCode || usePlan.checked ? 0 : deposit);
    totalBalanceEl.textContent = formatMoney(sum - deposit);
    const piecesEl = document.getElementById('booking-total-pieces');
    if (piecesEl) {
      if (pieces.length !== headcount) {
        piecesEl.textContent = `共 ${pieces.length} ${isKidGroup() ? "幅" : "份"}作品`;
        piecesEl.hidden = false;
      } else {
        piecesEl.hidden = true;
      }
    }
  }

  qtyInput.addEventListener("input", () => {
    renderAttendeeCourses();
    onQtyChanged();
    syncQtyButtons();
  });

  const qtyMinusBtn = document.getElementById("booking-qty-minus");
  const qtyPlusBtn = document.getElementById("booking-qty-plus");
  function syncQtyButtons() {
    const n = currentQty();
    if (qtyMinusBtn) qtyMinusBtn.disabled = n <= 1;
    if (qtyPlusBtn) qtyPlusBtn.disabled = n >= maxQty();
  }
  function stepQty(delta) {
    qtyInput.value = String(Math.min(maxQty(), Math.max(1, currentQty() + delta)));
    qtyInput.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (qtyMinusBtn) qtyMinusBtn.addEventListener("click", () => stepQty(-1));
  if (qtyPlusBtn) qtyPlusBtn.addEventListener("click", () => stepQty(1));
  syncQtyButtons();

  const calendarMonthEl = document.getElementById("calendar-month");
  const calendarGridEl = document.getElementById("calendar-grid");
  const calendarPrevBtn = document.getElementById("calendar-prev");
  const calendarNextBtn = document.getElementById("calendar-next");
  const selectedSlotEl = document.getElementById("selected-slot");
  const selectedSlotTextEl = document.getElementById("selected-slot-text");
  const slotIdInput = document.getElementById("booking-slot-id");
  const timeslotsInlineEl = document.getElementById("timeslots-inline");
  const timeslotsEmptyHintEl = document.getElementById("timeslots-empty-hint");

  let slotsByDate = new Map();
  let todayStr = "";
  let selectedDate = null;
  let selectedTime = null;
  let selectedSlotLabel = "";

  function periodOf(time) {
    const hour = Number((time || "").split(":")[0]);
    if (hour < 12) return "morning";
    if (hour < 18) return "afternoon";
    return "evening";
  }

  const DEFAULT_SLOT_DURATION_HOURS = 3;

  function isKidClassLabel(label) {
    const l = String(label || "");
    return l.includes("小孩") || l.includes("親子班");
  }

  function slotDurationHours(label) {
    const match = String(label || "").match(/([\d.]+)\s*小時/);
    const parsed = match ? Number(match[1]) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    const minMatch = String(label || "").match(/([\d.]+)\s*分鐘/);
    const minParsed = minMatch ? Number(minMatch[1]) / 60 : NaN;
    if (Number.isFinite(minParsed) && minParsed > 0) return minParsed;
    if (isKidClassLabel(label) || String(label || "").includes("揪團")) return 1.5;
    return DEFAULT_SLOT_DURATION_HOURS;
  }

  function formatSlotEndTime(time, durationHours) {
    const [hour, minute] = (time || "").split(":").map(Number);
    if (Number.isNaN(hour) || Number.isNaN(minute)) return "";
    const totalMinutes = hour * 60 + minute + Math.round(durationHours * 60);
    const endHour = Math.floor(totalMinutes / 60) % 24;
    const endMinute = totalMinutes % 60;
    return `${String(endHour).padStart(2, "0")}:${String(endMinute).padStart(2, "0")}`;
  }

  function updateSelectedSlotSummary() {
    applySlotCourseLock();
    if (selectedDate && selectedTime) {
      const duration = isAdultGroup() && lockedCourse ? slotDurationHours(lockedCourse) : slotDurationHours(selectedSlotLabel);
      selectedSlotTextEl.textContent = isAdultGroup() && !lockedCourse
        ? `${selectedDate}　${selectedTime} 起（依所選課程約 1.5～3 小時）`
        : `${selectedDate}　${selectedTime} - ${formatSlotEndTime(selectedTime, duration)}`;
      selectedSlotEl.hidden = false;
    } else {
      selectedSlotEl.hidden = true;
    }
  }

  let monthCursor = 0;
  const MAX_MONTH_CURSOR = 2;

  function pad2(n) {
    return String(n).padStart(2, "0");
  }
  function dateStr(y, m, d) {
    return `${y}-${pad2(m + 1)}-${pad2(d)}`;
  }

  function renderCalendar() {
    const qty = currentQty();
    const base = new Date();
    base.setDate(1);
    base.setMonth(base.getMonth() + monthCursor);
    const year = base.getFullYear();
    const month = base.getMonth();

    calendarMonthEl.textContent = `${year}年${month + 1}月`;
    calendarPrevBtn.disabled = monthCursor <= 0;
    calendarNextBtn.disabled = monthCursor >= MAX_MONTH_CURSOR;

    const firstWeekdaySundayBased = new Date(year, month, 1).getDay();
    const firstWeekday = (firstWeekdaySundayBased + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    calendarGridEl.innerHTML = "";
    for (let i = 0; i < firstWeekday; i++) {
      const empty = document.createElement("span");
      empty.className = "booking-calendar__day booking-calendar__day--empty";
      calendarGridEl.appendChild(empty);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = dateStr(year, month, d);
      const daySlots = slotsByDate.get(ds) || [];

      const hasAvailability = daySlots.some((s) => s.remaining >= qty);
      const isPast = ds < todayStr;
      const hasThemed = daySlots.some((s) => s.label);

      const isFull = !isPast && daySlots.length > 0 && daySlots.every((s) => s.remaining === 0);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "booking-calendar__day" + (isFull ? " booking-calendar__day--full" : hasAvailability && !isPast ? " booking-calendar__day--available" : "") + (hasThemed && !isPast ? " booking-calendar__day--themed" : "");
      btn.disabled = isPast || !hasAvailability;
      btn.setAttribute("aria-pressed", ds === selectedDate ? "true" : "false");
      const hasKid = daySlots.some((s) => isKidClassLabel(s.label));
      const kidIcon = '<span class="booking-calendar__day-kid" aria-label="親子場"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5.5" r="2.5"/><path d="M3.5 20v-4.5a4.5 4.5 0 0 1 9 0V20"/><circle cx="18" cy="11" r="2"/><path d="M15 20v-3a3 3 0 0 1 6 0v3"/></svg></span>';
      btn.innerHTML = isFull
        ? `<span>${d}</span><span class="booking-calendar__day-label">額滿</span>`
        : `<span>${d}</span>${hasKid && !isPast ? kidIcon : '<span class="booking-calendar__day-dot" aria-hidden="true"></span>'}`;
      btn.addEventListener("click", () => selectDate(ds));
      calendarGridEl.appendChild(btn);
    }
  }

  function selectDate(ds, chooseSingleSlot = true) {
    const availableSlots = chooseSingleSlot && SLOT_LABEL_FILTER === "春聯" && ds >= todayStr
      ? (slotsByDate.get(ds) || []).filter((slot) => slot.remaining >= currentQty())
      : [];
    const onlySlot = availableSlots.length === 1 ? availableSlots[0] : null;
    selectedDate = ds;
    selectedTime = onlySlot?.time || null;
    selectedSlotLabel = onlySlot?.label || "";
    slotIdInput.value = onlySlot ? `${ds}|${onlySlot.time}` : "";
    renderCalendar();
    renderTimeslotsForDate(ds);
    updateSelectedSlotSummary();
    updateSubmitState();
  }

  function renderTimeslotsForDate(ds) {
    if (!ds) {
      timeslotsInlineEl.hidden = true;
      timeslotsEmptyHintEl.hidden = false;
      return;
    }
    timeslotsInlineEl.hidden = false;
    timeslotsEmptyHintEl.hidden = true;

    const qty = currentQty();
    const daySlots = (slotsByDate.get(ds) || []).slice().sort((a, b) => a.time.localeCompare(b.time));
    const buckets = { morning: [], afternoon: [], evening: [] };
    daySlots.forEach((s) => buckets[periodOf(s.time)].push(s));

    ["morning", "afternoon", "evening"].forEach((period) => {
      const listEl = timeslotsInlineEl.querySelector(`[data-period="${period}"]`);
      listEl.innerHTML = "";
      if (buckets[period].length === 0) {
        const span = document.createElement("span");
        span.className = "booking-timeslots-inline__empty";
        span.textContent = "－";
        listEl.appendChild(span);
        return;
      }
      buckets[period].forEach((s) => {
        const enough = s.remaining >= qty;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "booking-timeslot-inline" + (s.label ? " booking-timeslot-inline--themed" : "");
        btn.disabled = !enough;
        btn.setAttribute("aria-pressed", ds === selectedDate && s.time === selectedTime ? "true" : "false");

        const remainingLabel = s.remaining === 0 ? "額滿" : enough ? `剩 ${s.remaining} 位` : `不足${qty}人`;
        const tagHtml = s.label ? `<span class="booking-timeslot-inline__tag"></span>` : "";
        btn.innerHTML = `<span class="booking-timeslot-inline__time">${s.time}</span>${tagHtml}<span class="booking-timeslot-inline__remaining">${remainingLabel}</span>`;
        if (s.label) {
          const tagEl = btn.querySelector(".booking-timeslot-inline__tag");
          if (isKidClassLabel(s.label)) {
            const icon = document.createElement("span");
            icon.className = "booking-timeslot-inline__tag-icon";
            icon.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5.5" r="2.5"/><path d="M3.5 20v-4.5a4.5 4.5 0 0 1 9 0V20"/><circle cx="18" cy="11" r="2"/><path d="M15 20v-3a3 3 0 0 1 6 0v3"/></svg>';
            tagEl.appendChild(icon);
          }
          tagEl.appendChild(document.createTextNode(s.label));
        }
        btn.addEventListener("click", () => {
          const wasCampaign = isSpringCampaignLabel(selectedSlotLabel);
          selectedDate = ds;
          selectedTime = s.time;
          selectedSlotLabel = s.label || "";
          if (!groupMode && !courseForSlotLabel(selectedSlotLabel) && isSpringCampaignLabel(selectedSlotLabel) !== wasCampaign) {
            attendeeGroups.forEach((g) => { g.primary = { course: "", design: null }; g.addon = null; g.alumniWorks = []; });
            renderAttendeeCourses();
          }
          slotIdInput.value = `${ds}|${s.time}`;
          renderCalendar();
          renderTimeslotsForDate(ds);
          updateSelectedSlotSummary();
          updateSubmitState();
        });
        listEl.appendChild(btn);
      });
    });
  }

  function onQtyChanged() {
    renderCalendar();
    if (selectedDate) {
      const qty = currentQty();
      const daySlots = slotsByDate.get(selectedDate) || [];
      const dateStillOk = daySlots.some((s) => s.remaining >= qty);
      if (!dateStillOk) {
        selectedDate = null;
        selectedTime = null;
        selectedSlotLabel = "";
        slotIdInput.value = "";
      } else {
        const current = daySlots.find((s) => s.time === selectedTime);
        if (!current || current.remaining < qty) {
          selectedTime = null;
          selectedSlotLabel = "";
          slotIdInput.value = "";
        }
      }
      renderTimeslotsForDate(selectedDate);
    }
    updateSelectedSlotSummary();
    updateSubmitState();
  }

  function autoSelectFirstAvailableDate() {
    const qty = currentQty();
    const candidates = Array.from(slotsByDate.keys())
      .filter((ds) => ds >= todayStr && (slotsByDate.get(ds) || []).some((s) => s.remaining >= qty))
      .sort();
    if (candidates.length > 0) selectDate(candidates[0], false);
    else renderTimeslotsForDate(null);
  }

  calendarPrevBtn.addEventListener("click", () => {
    if (monthCursor > 0) {
      monthCursor -= 1;
      renderCalendar();
    }
  });
  calendarNextBtn.addEventListener("click", () => {
    if (monthCursor < MAX_MONTH_CURSOR) {
      monthCursor += 1;
      renderCalendar();
    }
  });

  const IS_LOCAL_PREVIEW = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname) && new URLSearchParams(window.location.search).get("preview") === "1";
  function previewSlots() {
    const mk = (date, time, label, remaining) => ({ date, time, label, remaining, capacity: 8 });
    return [
      mk("2026-12-27", "10:00", "流動畫春聯限定班（45分鐘）", 4),
      mk("2027-01-02", "14:00", "親子班・春聯沙畫班（1.5小時）", 4),
      mk("2027-01-10", "14:00", "流動畫春聯限定班（45分鐘）", 0),
      mk("2027-01-17", "14:00", "羊Diss春聯限定班（3小時）", 4),
      mk("2027-01-23", "10:00", "沙畫春聯限定班（1.5小時）", 4),
      mk("2027-01-24", "14:00", "親子班・春聯沙畫班（1.5小時）", 4),
      mk("2027-01-30", "14:00", "沙畫春聯限定班（1.5小時）", 4),
      mk("2027-01-31", "10:00", "流動畫春聯限定班（45分鐘）", 4),
      mk("2027-01-05", "10:00", "", 4),
      mk("2027-01-05", "14:00", "", 4),
    ];
  }
  function previewGroupOptions() {
    return { label: "親子班・春聯沙畫班（自行揪團，6份開班）", qty: 6, course: "沙畫春聯限定班（1.5小時）",
      slots: [{ date: "2027-01-05", time: "10:00" }, { date: "2027-01-05", time: "14:00" }, { date: "2027-01-06", time: "10:00" }, { date: "2027-01-09", time: "14:00" }] };
  }

  async function loadAvailability() {
    try {
      let data;
      if (IS_LOCAL_PREVIEW) { data = { slots: previewSlots() }; }
      else {
        const res = await fetch(`${API_BASE}/api/course-booking?action=availability`);
        data = await res.json();
        if (!res.ok) throw new Error(data.error || "載入可預約時段失敗");
      }
      slotsByDate = new Map();
      (data.slots || []).forEach((s) => {
        const label = String(s.label || "");
        if (SLOT_LABEL_FILTER && !label.includes(SLOT_LABEL_FILTER)) return;
        if (kolCode && !kolSlotAllowed(label)) return;
        if (!slotsByDate.has(s.date)) slotsByDate.set(s.date, []);
        slotsByDate.get(s.date).push(s);
      });
      renderCalendar();
      autoSelectFirstAvailableDate();
      updateThemeCourseBanner();
      renderCourseSlotChips();
    } catch (err) {
      showError(`載入可預約時段失敗：${err.message}`);
    }
  }

  function renderCourseSlotChips() {
    const holders = document.querySelectorAll("[data-course-slots]");
    if (!holders.length) return;
    const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
    const all = [];
    slotsByDate.forEach((list) => list.forEach((sl) => all.push(sl)));
    all.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    holders.forEach((holder) => {
      const key = holder.getAttribute("data-course-slots");
      holder.innerHTML = "";
      const matches = all.filter((sl) => sl.date >= todayStr && key.split("|").some((k) => String(sl.label || "").includes(k)));
      if (!matches.length) {
        const empty = document.createElement("p");
        empty.className = "course-slot-chips__empty";
        empty.textContent = "目前沒有開放預約的場次";
        holder.appendChild(empty);
        return;
      }
      matches.forEach((sl) => {
        const parts = sl.date.split("-").map(Number);
        const dow = weekdays[new Date(parts[0], parts[1] - 1, parts[2]).getDay()];
        const full = sl.remaining <= 0;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "course-slot-chip";
        btn.disabled = full;
        const dateEl = document.createElement("span");
        dateEl.className = "course-slot-chip__date";
        dateEl.textContent = `${parts[1]}/${parts[2]}（${dow}）${sl.time}～${formatSlotEndTime(sl.time, slotDurationHours(sl.label))}`;
        const remEl = document.createElement("span");
        remEl.className = "course-slot-chip__remaining";
        remEl.textContent = full ? "額滿" : `剩 ${sl.remaining} 位`;
        btn.append(dateEl, remEl);
        btn.addEventListener("click", () => chooseSlotFromChip(sl));
        holder.appendChild(btn);
      });
    });
  }

  function chooseSlotFromChip(sl) {
    const t = todayStr.split("-").map(Number);
    const d = sl.date.split("-").map(Number);
    monthCursor = Math.max(0, Math.min(MAX_MONTH_CURSOR, (d[0] - t[0]) * 12 + (d[1] - t[1])));
    selectedDate = sl.date;
    selectedTime = sl.time;
    selectedSlotLabel = sl.label || "";
    slotIdInput.value = `${sl.date}|${sl.time}`;
    renderCalendar();
    renderTimeslotsForDate(sl.date);
    updateSelectedSlotSummary();
    updateSubmitState();
    const target = document.getElementById("booking-form-view") || form;
    if (target && target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function updateThemeCourseBanner() {
    const banner = document.getElementById("theme-course-banner");
    if (!banner || SLOT_LABEL_FILTER) return;
    let hasThemed = false;
    for (const slots of slotsByDate.values()) {
      if (slots.some((s) => s.label)) { hasThemed = true; break; }
    }
    banner.hidden = !hasThemed;
  }

  function groupComplete(g) {
    if (!g.primary.course) return false;
    const designs = COURSE_DESIGNS_OVERRIDE && COURSE_DESIGNS_OVERRIDE[g.primary.course];
    if (designs && (!g.primary.design || g.alumniWorks?.some((work) => !work.design))) return false;
    if (g.addon) {
      if (!g.addon.course) return false;
      if (designs && !g.addon.design) return false;
    }
    return true;
  }

  function kidConfirmNeeded() { return isKidGroup() || (!groupMode && isKidClassLabel(selectedSlotLabel)); }
  function kidConfirmOk() { return !kidConfirmNeeded() || !kidConfirmCheckbox || kidConfirmCheckbox.checked; }
  function syncKidConfirm() {
    if (!kidConfirmWrap) return;
    const need = kidConfirmNeeded();
    kidConfirmWrap.hidden = !need;
    if (!need && kidConfirmCheckbox) kidConfirmCheckbox.checked = false;
  }
  // 這幾款課程事前需要跟客人私訊討論圖片（寵物照片、客製相片主題、刮刀與石英砂的
  // 構圖參考），電話/Email 常常聯絡不上人，IG/FB 是實際上唯一可靠的聯絡管道，所以
  // 這幾款課程把這欄改成必填；流動畫、串珠等不需要討論圖片的課程維持選填，避免沒有
  // 社群帳號的客人被擋在預約門外。
  const PHOTO_DISCUSSION_COURSES = new Set(["自選主題油畫", "寵物油畫－大寵", "寵物油畫－小寵", "刮刀油畫", "石英砂肌理畫"]);
  function igRequired() {
    return flattenCourses().some((c) => PHOTO_DISCUSSION_COURSES.has(c));
  }
  function syncIgRequirement() {
    if (kolRequest) return; // 舊生／KOL 邀請流程自己管這欄的必填狀態與文案，這裡不要插手
    const required = igRequired();
    igInput.required = required;
    const label = document.getElementById("booking-social-label");
    if (label) label.textContent = required
      ? "聯絡帳號（這堂課需要跟您討論圖片，請務必填寫）"
      : "聯絡帳號（選填，方便我們比對您私訊時的身分）";
  }
  function updateSubmitState() {
    syncKidConfirm();
    syncIgRequirement();
    const qty = currentQty();
    const allCoursesPicked = attendeeGroups.length === qty && attendeeGroups.every(groupComplete);
    const fitsSlot = kolType !== "alumni" || flattenCourses().length <= alumniWorkLimit();
    const igOk = !igRequired() || Boolean(igInput.value.trim());
    submitBtn.disabled = !fitsSlot || Boolean(kolRequest && !kolCode) || !(allCoursesPicked && Boolean(slotIdInput.value) && agreeNoticeCheckbox.checked && kidConfirmOk() && igOk);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (kolRequest && !kolCode) return;
    hideError();
    const fullName = document.getElementById("booking-name");
    if (!kolCode && !window.validFullName(fullName.value)) {
      showError("請填寫真實完整姓名，勿使用稱謂、暱稱、數字或特殊符號。");
      fullName.focus();
      return;
    }

    const qty = currentQty();
    if (!slotIdInput.value) {
      showError("請選擇上課日期與時段");
      return;
    }
    if (attendeeGroups.length !== qty || attendeeGroups.some((g) => !g.primary.course)) {
      showError("請幫每一位參加者選擇課程");
      return;
    }
    const missingDesignIndex = attendeeGroups.findIndex((g) => !groupComplete(g));
    if (missingDesignIndex !== -1) {
      showError(`請幫第${missingDesignIndex + 1}位選擇想做的款式圖案`);
      return;
    }
    if (!kidConfirmOk()) {
      showError("請先勾選確認：每位小學 4 年級（含）以下的小朋友，都會有一位大人全程陪同");
      return;
    }
    if (!agreeNoticeCheckbox.checked) {
      showError("請先閱讀並勾選同意課前預約須知");
      return;
    }
    if (igRequired() && !igInput.value.trim()) {
      showError("這堂課需要跟您討論圖片，請填寫聯絡帳號（IG 或 FB）");
      return;
    }

    const pieces = flattenCourses();
    if (kolType === "alumni" && pieces.length > alumniWorkLimit()) {
      showError("這個時段的名額不足，請減少作品或換一個場次");
      return;
    }
    const designNotes = flattenDesignNotes();
    const rawNote = document.getElementById("booking-note").value.trim();
    if (kolType === "family" && !rawNote) {
      showError("請填寫到場人數（例如：2 大 1 小）");
      return;
    }
    const contactNote = kolType === "family" ? `到場人數：${rawNote}` : rawNote;
    const combinedNote = [designNotes, contactNote].filter(Boolean).join("　｜　");

    if (!kolCode && !window.nameRules.confirmName(fullName.value.trim())) { fullName.focus(); return; }
    const payload = {
      confirmedCustomerName: fullName.value.trim(),
      companionEmails:Array.from(document.querySelectorAll('[name="companionEmail"]')).map(e=>e.value.trim()).filter(Boolean),
      slotId: slotIdInput.value,
      courses: pieces,
      extraPets:petExtraTotals().big,
      extraSmallPets:petExtraTotals().small,
      attendeeExtras:flattenPetExtras(),
      petAddonConsent:!petConsent.required||petConsent.checked,
      qty: pieces.length,
      headcount: qty,
      name: document.getElementById("booking-name").value.trim(),
      contact: document.getElementById("booking-contact").value.trim(),
      email: document.getElementById("booking-email").value.trim(),
      ig: document.getElementById("booking-ig").value.trim(),
      platform: currentPlatform,
      note: combinedNote,
    };
    if (groupMode) { payload.groupClass = true; payload.groupType = groupType; }
    if (kolCode) payload.inviteCode = kolCode;
    // 登入會員折抵預約金的點數（後端會再驗證可用點數與上限）
    const pointsToUse = window.RisuanBookingPoints ? window.RisuanBookingPoints.getPointsToUse() : 0;
    const accountToken = (usePlan.checked || pointsToUse > 0) && window.RisuanAccount ? window.RisuanAccount.getToken() : null;
    if(usePlan.checked) {
      if(!accountToken || !activePlan) return showError("請重新登入會員後預約");
      payload.usePackage=true;
    } else if (pointsToUse > 0 && accountToken) payload.pointsToUse = pointsToUse;

    submitBtn.disabled = true;
    submitBtn.querySelector("span").textContent = "處理中…";

    try {
      const res = await fetch(`${API_BASE}/api/course-booking?action=create`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(payload.usePackage || payload.pointsToUse ? { Authorization: "Bearer " + accountToken } : {}) },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "建立預約失敗，請稍後再試一次");
      clearContactDraft();

      if (payload.usePackage && !data.packageReserved) throw Error("未能確認扣堂，請先查看會員中心。");
      if (data.packageReserved) {
        formView.hidden=true;
        resultView.hidden=false;
        resultView.replaceChildren();
        const title=document.createElement("h2"),message=document.createElement("p"),link=document.createElement("a");
        title.textContent="預約成功";
        message.textContent=data.date+" "+data.time+" · "+pieces.join("、")+"，已保留 1 堂，免付訂金。";
        link.href="/account/";
        link.textContent="查看我的多堂課程 →";
        resultView.append(title,message,link);
        resultView.scrollIntoView();
        return;
      }
      if (data.free) {
        window.location.href = `${window.location.origin}/booking/?bookingId=${encodeURIComponent(data.bookingId)}`;
        return;
      }
      payFormBookingId.value = data.bookingId;
      payForm.action = `${API_BASE}/api/course-booking?action=pay`;
      payForm.submit();
    } catch (err) {
      showError(`預約發生問題：${err.message}`);
      submitBtn.disabled = false;
      submitBtn.querySelector("span").textContent = usePlan.checked ? "確認預約並保留 1 堂" : kolCode && kolType !== "alumni" ? (document.body.classList.contains("is-kol-free") ? "確認預約（免付款）" : "確認預約並支付加做費") : "確認並前往付款";
    }
  });

  function describeAttendeeCourses(courses) {
    const counts = new Map();
    (courses || []).forEach((c) => counts.set(c, (counts.get(c) || 0) + 1));
    return Array.from(counts.entries())
      .map(([course, count]) => `${course} x${count}`)
      .join("、");
  }

  let dmText = "";
  function renderDmCard(data) {
    const dmCard = document.getElementById("booking-dm-card");
    if (!dmCard) return;
    const m = /^(IG|FB):(.*)$/.exec(data.ig || "");
    const platformLabel = m ? (m[1] === "FB" ? "Facebook" : "Instagram") : "Instagram";
    const handle = m ? m[2] : data.ig || "";
    dmText = [
      `您好，我是 ${data.name || ""}`,
      `已完成預約：${data.date} ${data.time} - ${formatSlotEndTime(data.time)}`,
      describeAttendeeCourses(data.courses) ? `課程：${describeAttendeeCourses(data.courses)}` : "",
      handle ? `聯絡帳號（${platformLabel}）：${handle}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    document.getElementById("booking-dm-text").textContent = dmText;
    dmCard.hidden = false;
  }

  const dmCopyBtn = document.getElementById("booking-dm-copy");
  if (dmCopyBtn) {
    dmCopyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(dmText);
        const label = dmCopyBtn.querySelector("span");
        const original = label.textContent;
        label.textContent = "已複製！";
        setTimeout(() => {
          label.textContent = original;
        }, 1800);
      } catch (err) {

        const range = document.createRange();
        range.selectNodeContents(document.getElementById("booking-dm-text"));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
    });
  }

  async function pollBookingStatus(bookingId, attempt) {
    const resultChecking = document.getElementById("result-checking");
    const resultConfirmed = document.getElementById("result-confirmed");
    const resultPending = document.getElementById("result-pending");
    const resultFailed = document.getElementById("result-failed");

    try {
      const res = await fetch(`${API_BASE}/api/course-booking?action=status&bookingId=${encodeURIComponent(bookingId)}`);
      const data = await res.json();

      if (data.status === "confirmed") {
        resultChecking.hidden = true;
        resultConfirmed.hidden = false;

        if (data.free) {
          document.getElementById("result-confirmed-text").textContent = `${data.date} ${data.time} - ${formatSlotEndTime(data.time)}，${describeAttendeeCourses(data.courses)}，互惠邀請不需付款。期待與您見面！`;
          renderDmCard(data);
          return;
        }
        const balanceText = data.balanceDue > 0 ? `，尾款 ${formatMoney(data.balanceDue)} 請於上課當天以現金或轉帳支付` : "";
        document.getElementById("result-confirmed-text").textContent = `${data.date} ${data.time} - ${formatSlotEndTime(data.time)}，${describeAttendeeCourses(
          data.courses
        )}，${data.paidInFull ? "已付清" : "已付預約金"} ${formatMoney(data.depositAmount)}${balanceText}。期待與您見面！`;
        renderDmCard(data);
        const memberCard = document.getElementById("booking-member-card");
        if (memberCard) {
          let isMember = false;
          try { isMember = !!(window.RisuanAccount && window.RisuanAccount.getCustomer && window.RisuanAccount.getCustomer()); } catch (e) { isMember = false; }
          memberCard.hidden = isMember;
        }
        return;
      }
      if (data.status === "pending" && attempt < 6) {
        setTimeout(() => pollBookingStatus(bookingId, attempt + 1), 2000);
        return;
      }
      if (data.status === "pending") {
        resultChecking.hidden = true;
        resultPending.hidden = false;
        return;
      }

      resultChecking.hidden = true;
      resultFailed.hidden = false;
    } catch (err) {
      resultChecking.hidden = true;
      resultPending.hidden = false;
    }
  }

  const COURSE_SLUG_DEFAULT = {
    "custom-photo-oil": "自選主題油畫",
    "sand-texture": "石英砂肌理畫",
    "palette-knife-oil": "刮刀油畫",
    "pet-portrait": "寵物油畫－大寵",
    "fluid-art": "流動畫－33*24cm",
    beading: "串珠課程－項鍊",
  };

  async function setupKolInvite() {
    kolBadge.textContent = alumniRequest ? "舊生專屬邀請" : "KOL 互惠專屬邀請";
    kolBadge.classList.remove("ent-hero__eyebrow--badge");
    document.body.classList.add("spring-invitation");
    document.body.classList.toggle("spring-invitation--alumni", Boolean(alumniRequest));
    if (!alumniRequest) document.body.classList.add("is-kol-invite");
    form.hidden = true;
    document.querySelectorAll("[data-regular-booking]").forEach((link) => { link.hidden = true; });
    document.querySelectorAll("[data-group-start]").forEach((button) => { button.hidden = true; });

    document.getElementById("kol-welcome").hidden = false;
    const status = document.getElementById("kol-welcome-status");
    const offer = document.getElementById("kol-welcome-offer");
    const bookLink = document.getElementById("kol-welcome-book");
    qtyInput.readOnly = true;
    qtyInput.inputMode = "none";

    try {
      const res = await fetch(`${API_BASE}/api/course-booking?action=invite-check&code=${encodeURIComponent(kolRequest)}`);
      if (!res.ok) throw new Error("Invite check failed");
      const data = await res.json();
      if (!data.ok) {
        status.textContent = data.error || "邀請碼無法使用，請聯絡我們";
        return;
      }
      const igField = document.getElementById("booking-ig");
      document.getElementById("booking-name").disabled = true;
      document.getElementById("booking-contact").disabled = true;
      document.getElementById("booking-social-label").textContent = "Instagram 帳號（必填）";
      igField.setAttribute("aria-labelledby", "booking-social-label");
      igField.required = true;
      if (data.instagram) {
        igField.value = data.instagram;
        igField.readOnly = true;
      }
      kolCode = kolRequest;
      kolType = data.type;
      const family = kolType === "family";
      if (family) document.querySelector(".spring-schedule").hidden = true;
      const alumni = kolType === "alumni";
      if (!alumni && data.instagram) {
        document.getElementById("kol-welcome-title").textContent = `@${data.instagram}，謝謝你接受日宣繪畫室的邀請！`;
      }
      document.body.classList.toggle("spring-invitation--alumni", alumni);
      if (alumni) {
        alumniPrices = data.prices;
        kolBadge.textContent = "舊生專屬邀請";
        document.body.classList.remove("is-kol-invite");
        document.getElementById("kol-welcome-title").textContent = data.instagram
          ? `@${data.instagram}，歡迎回來日宣繪畫室！`
          : "歡迎回來日宣繪畫室！";
        document.getElementById("group-offer").hidden = true;
        const fullPayCopy = {
          "alumni-payment-policy": "付款方式：舊生價於線上預約時一次付清，上課當天無須再付尾款。",
          "alumni-cancel-policy": "7 天前（含）取消：若尚未使用免費改期，實付金額會退回原付款方式。",
          "alumni-cancel-late": "7 天內取消：若尚未使用免費改期，可選擇一次免費改期；取消不予退費。",
          "alumni-reschedule": "免費改期：每筆可免費改期一次。請於原訂上課日 3 天前（含）線上改期，未滿 3 天請私訊畫室評估。改期後，已付費用會保留到新時段，無法再免費改期或申請退費。",
          "alumni-no-show": "課程開始後取消或未到場，已付費用不予退還。",
          "alumni-payment-label": "線上全額付款",
          "alumni-card-note": "線上付款接受信用卡及國內銀行發行的簽帳金融卡。",
        };
        for (const [id, text] of Object.entries(fullPayCopy)) document.getElementById(id).textContent = text;
        totalBalanceEl.closest("p").hidden = true;
        document.getElementById("alumni-balance-note").hidden = true;
        document.querySelectorAll("[data-alumni-course]").forEach((price) => {
          const amount = alumniPrices[price.dataset.alumniCourse];
          price.previousElementSibling.textContent = "舊生價";
          price.textContent = formatMoney(amount) + (price.closest("#spring-parent") ? "／幅" : "");
        });
      }
      const visibleTopics = new Set(alumni ? ["fluid", "sand", "sheep", "parent"] : family ? ["parent"] : kolType === "standard" ? ["sand", "fluid"] : ["sand"]);
      document.querySelectorAll("[data-spring-topic]").forEach((element) => {
        element.hidden = !visibleTopics.has(element.dataset.springTopic);
      });
      document.getElementById("kol-welcome-intro").textContent = alumni
        ? "這次特別留了親友價給受邀的舊生。用材料包的早鳥價，回畫室跟老師一起做春聯。"
        : family
        ? "邀請你和孩子一起來畫室做沙畫春聯。此連結適用親子場。"
        : "邀請你來畫室跟老師一起做春聯，流動畫和沙畫都可以選。";
      kolMaxGuests = data.maxGuests === 2 ? 2 : 1;
      offer.textContent = alumni
        ? "歡迎帶一位朋友一起來，都享親友價。每條連結限預約一次，線上付清。"
        : family
        ? "這次親子邀請包含最多 2 幅春聯作品。請選擇你們要完成的作品份數。若同一位想再做一幅，可以在預約時選款式並支付加做費。"
        : kolMaxGuests === 2
        ? "這次邀請可帶一位朋友同行，每位各做 1 幅春聯。若同一位想再做一幅，可以在預約時選款式並支付加做費。"
        : "這次邀請包含 1 幅沙畫春聯。想再做一幅，可以在預約時選款式並支付加做費。";
      status.hidden = true;
      offer.hidden = false;
      bookLink.hidden = false;
      if (family) {
        const noteField = document.getElementById("booking-note");
        document.getElementById("booking-note-label").textContent = "到場人數（幾大幾小）";
        noteField.placeholder = "例如：2 大 1 小";
        noteField.required = true;
        document.getElementById("booking-qty-label").textContent = "作品份數";
        document.getElementById("booking-qty-minus").setAttribute("aria-label", "減少作品份數");
        document.getElementById("booking-qty-plus").setAttribute("aria-label", "增加作品份數");
        bookLink.textContent = "選擇作品份數與場次 ↓";
      }
      const qtyIntro = document.querySelector("#qty-section .chapter__intro");
      qtyInput.max = String(kolMaxGuests);
      qtyInput.value = String(currentQty());
      if (alumni) {
        qtyIntro.hidden = true;
      } else {
        qtyIntro.textContent = family
          ? "請選擇這次要做 1 幅或 2 幅。小學 4 年級（含）以下須由一位家長陪同完成 1 幅。"
          : kolMaxGuests === 2
          ? "每組可預約 1～2 位，請用 ＋／－ 選擇實際到場人數。"
          : "本次邀請適用 1 人。";
      }
      syncQtyButtons();
      form.hidden = false;
      applySlotCourseLock();
      renderAttendeeCourses();
      await loadAvailability();
    } catch {
      status.textContent = "暫時無法確認邀請碼，請稍後重新整理再試。";
    }
  }

  function init() {
    const bookingId = new URLSearchParams(window.location.search).get("bookingId");
    if (bookingId) {
      formView.hidden = true;
      resultView.hidden = false;
      clearContactDraft();
      pollBookingStatus(bookingId, 0);
      return;
    }

    const courseSlug = new URLSearchParams(window.location.search).get("course");
    presetCourse = (courseSlug && COURSE_SLUG_DEFAULT[courseSlug]) || null;

    todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
    restoreContactDraft();
    if (kolRequest) {
      setupKolInvite();
      return;
    }
    renderAttendeeCourses();
    loadAvailability();
    bindGroupModeButtons();
  }

  async function loadGroupAvailability() {
    try {
      let data;
      if (IS_LOCAL_PREVIEW) { data = previewGroupOptions(); }
      else {
        const res = await fetch(`${API_BASE}/api/course-booking?action=group-options`);
        data = await res.json();
        if (!res.ok) throw new Error(data.error || "載入揪團時段失敗");
      }
      slotsByDate = new Map();
      (data.slots || []).forEach((s) => {
        const slot = { date: s.date, time: s.time, remaining: GROUP_QTY, capacity: GROUP_QTY, label: groupType === "adult" ? "春聯班・揪團" : "親子班・揪團" };
        if (!slotsByDate.has(s.date)) slotsByDate.set(s.date, []);
        slotsByDate.get(s.date).push(slot);
      });
      selectedDate = null; selectedTime = null; selectedSlotLabel = ""; slotIdInput.value = "";
      renderCalendar();
      autoSelectFirstAvailableDate();
      const hint = document.getElementById("group-mode-empty");
      if (hint) hint.hidden = slotsByDate.size > 0;
    } catch (err) {
      showError(`載入揪團時段失敗：${err.message}`);
    }
  }

  function renderGroupCourseChoice() {
    const banner = document.getElementById("group-mode-banner");
    if (!banner) return;
    let box = document.getElementById("group-course-choice");
    if (!box) {
      box = document.createElement("div");
      box.id = "group-course-choice";
      box.className = "group-course-choice";
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", "選擇這次揪團要做的課程");
      const exit = document.getElementById("group-mode-exit");
      banner.insertBefore(box, exit);
    }
    box.innerHTML = "";
    if (groupAdultCourse && !groupCourseChoiceOpen) {
      box.className = "group-course-chosen";
      const info = document.createElement("p");
      info.className = "group-course-chosen__info";
      const dur = (groupAdultCourse.match(/（([^）]+)）/) || [, ""])[1].replace("小時", " 小時");
      info.textContent = `已選課程：${groupAdultCourse.split("春聯")[0]}・${dur}・${formatMoney(tieredPrice(groupAdultCourse, GROUP_QTY))}／位`;
      const change = document.createElement("button");
      change.type = "button";
      change.className = "group-course-chosen__change";
      change.textContent = "更換課程";
      change.addEventListener("click", () => {
        groupCourseChoiceOpen = true;
        renderGroupCourseChoice();
      });
      box.append(info, change);
      return;
    }
    box.className = "group-course-choice";
    GROUP_ADULT_COURSES.forEach((label) => {
      const btn = buildCourseChoiceButton(label, label === groupAdultCourse);
      btn.addEventListener("click", () => {
        groupAdultCourse = label;
        groupCourseChoiceOpen = false;
        applySlotCourseLock();
        updateSelectedSlotSummary();
        renderGroupCourseChoice();
      });
      box.appendChild(btn);
    });
  }

  function buildCourseChoiceButton(label, pressed) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "group-course-choice__btn";
    btn.setAttribute("aria-pressed", pressed ? "true" : "false");
    const name = document.createElement("span");
    name.className = "group-course-choice__name";
    name.textContent = label.split("春聯")[0];
    const dur = document.createElement("span");
    dur.className = "group-course-choice__dur";
    dur.textContent = (label.match(/（([^）]+)）/) || [, ""])[1].replace("小時", " 小時");
    const price = document.createElement("span");
    price.className = "group-course-choice__price price-text";
    price.textContent = `${formatMoney(tieredPrice(label, GROUP_QTY))}／位`;
    btn.append(name, dur, price);
    return btn;
  }

  function toggleAdultCoursePicker(startBtn) {
    let panel = document.getElementById("group-adult-picker");
    if (panel) {
      panel.hidden = !panel.hidden;
      startBtn.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
      return;
    }
    panel = document.createElement("div");
    panel.id = "group-adult-picker";
    panel.className = "group-adult-picker";
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", "選擇這次揪團要做的課程");
    const title = document.createElement("p");
    title.className = "group-adult-picker__title";
    title.textContent = "請先選整團要做的課程";
    const hint = document.createElement("p");
    hint.className = "group-adult-picker__hint";
    hint.textContent = "整團只做同一種課程，點選後會帶你往下選日期與時段。";
    const grid = document.createElement("div");
    grid.className = "group-course-choice";
    GROUP_ADULT_COURSES.forEach((label) => {
      const btn = buildCourseChoiceButton(label, false);
      btn.addEventListener("click", () => {
        panel.hidden = true;
        startBtn.setAttribute("aria-expanded", "false");
        enterGroupMode("adult", label);
      });
      grid.appendChild(btn);
    });
    panel.append(title, hint, grid);
    const options = startBtn.closest(".group-start-block__options");
    (options || startBtn.parentNode).after(panel);
    startBtn.setAttribute("aria-expanded", "true");
    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function scrollToBookingForm() {
    const target = document.getElementById("pre-class-notice") || document.getElementById("booking-form-view") || form;
    if (!target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const headerOffset = () => {
      const header = document.querySelector(".site-header");
      return (header ? header.getBoundingClientRect().height : 0) + 16;
    };
    const go = (behavior) => {
      target.style.scrollMarginTop = headerOffset() + "px";
      target.scrollIntoView({ behavior, block: "start" });
    };
    go(reduce ? "auto" : "smooth");
    window.setTimeout(() => {
      if (Math.abs(target.getBoundingClientRect().top - headerOffset()) > 8) go("auto");
    }, 1100);
  }

  function enterGroupMode(type, presetCourse) {
    if (groupMode) {
      scrollToBookingForm();
      return;
    }
    groupMode = true;
    groupType = type === "adult" ? "adult" : "kid";
    attendeeGroups = [];
    attendeeExtras = [];
    lockedCourse = groupType === "kid" ? GROUP_COURSE : null;
    groupAdultCourse = null;
    groupCourseChoiceOpen = false;
    qtyInput.max = String(GROUP_QTY);
    qtyInput.min = String(GROUP_QTY);
    qtyInput.value = String(GROUP_QTY);
    const qtyField = document.querySelector(".booking-qty-field");
    if (qtyField) {
      qtyField.hidden = true;
      const qtyIntro = qtyField.previousElementSibling;
      if (qtyIntro && qtyIntro.tagName === "P") qtyIntro.textContent = groupType === "adult" ? "大人班揪團固定為 6 位，已經幫你確認好，不用另外選人數。" : "親子班揪團固定為 6 幅作品，已經幫你確認好，不用另外選人數。";
    }
    const banner = document.getElementById("group-mode-banner");
    if (banner) {
      banner.hidden = false;
      const title = banner.querySelector(".group-mode-banner__title");
      const text = banner.querySelector(".group-mode-banner__text");
      if (groupType === "adult") {
        if (title) title.textContent = "大人班自行揪團預約";
        if (text) text.textContent = "整團 6 位一起預約，整團只做同一種課程（一個時段只處理一種材料）；每位再選自己的款式，流動畫與沙畫的同一人可以加購第二幅（NT$680）。參加者須為高中（含）以上，不開放親友陪同、無法攜帶孩童入場。下方日曆只會顯示可以揪團的日期與時段，付款成功後該時段就會留給你們這一團。";
      } else {
        if (title) title.textContent = "親子班自行揪團預約";
        if (text) text.textContent = "整團要做 6 幅作品，課程為沙畫春聯班、每幅 NT$850，請為每一幅選好款式（小學 4 年級（含）以下的小朋友一定要有 1 位大人陪同，陪同的大人不另外算）。同一人也可以加購第二幅（NT$680）。下方日曆只會顯示可以揪團的日期與時段，付款成功後該時段就會留給你們這一團。";
      }
    }
    if (groupType === "adult") renderGroupCourseChoice();
    selectedSlotLabel = "";
    if (groupType === "adult" && presetCourse && GROUP_ADULT_COURSES.indexOf(presetCourse) >= 0) {
      groupAdultCourse = presetCourse;
      renderGroupCourseChoice();
    }
    renderAttendeeCourses();
    if (groupAdultCourse) {
      applySlotCourseLock();
      updateSelectedSlotSummary();
    }
    loadGroupAvailability();
    scrollToBookingForm();
  }

  function bindGroupModeButtons() {
    document.querySelectorAll("[data-group-start]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const type = btn.getAttribute("data-group-start");
        if (type === "adult" && !groupMode) toggleAdultCoursePicker(btn);
        else enterGroupMode(type);
      });
    });
    const exitBtn = document.getElementById("group-mode-exit");
    if (exitBtn) exitBtn.addEventListener("click", () => { window.location.href = window.location.pathname + "#booking-form-view"; window.location.reload(); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
