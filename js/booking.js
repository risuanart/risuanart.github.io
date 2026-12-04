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

  // 頁面層級的可選設定（2026-12-03新增，給春聯檔期推廣頁用）：通用
  // booking/ 頁面完全不設定 window.BOOKING_PAGE_CONFIG，下面三個變數
  // 都會是 null/undefined，這支script的行為跟改動前完全一樣。想做
  // 「只顯示特定檔期時段、只能選特定課程」的專屬頁面，在載入這支
  // script之前用一段inline <script>設定window.BOOKING_PAGE_CONFIG即可，
  // 不用複製整份booking.js另外維護一份。
  const PAGE_CONFIG = window.BOOKING_PAGE_CONFIG || {};
  const SLOT_LABEL_FILTER = PAGE_CONFIG.slotLabelFilter || null;
  const COURSE_CATALOG_OVERRIDE = Array.isArray(PAGE_CONFIG.courseCatalog) ? PAGE_CONFIG.courseCatalog : null;
  const GROUP_PRICE_TIERS_OVERRIDE = PAGE_CONFIG.groupPriceTiers || null;
  // 同一人現場加購第二幅（2026-12-03新增）：courseDesigns給每款課程
  // 列出可點擊的款式縮圖（{全額label: [{name, image}, ...]}），
  // addonChoices給每款課程列出對應的加購選項（{全額label: {label,
  // price}}）。通用booking/頁面兩個都是null，完全不會出現縮圖彈窗或
  // 加購勾選框，行為跟改動前一模一樣。
  // 春聯限定班的款式縮圖與加購第二幅（2026-12-04新增預設值）：通用
  // booking/頁面選到春聯時段時，原本因為這兩個設定只存在於春聯專屬頁
  // 的PAGE_CONFIG，選完課程不會跳出款式選擇、也沒有加購勾選框，跟
  // spring-couplet/頁面體驗不一致。這裡把同一份資料放成預設值，春聯頁
  // 自己的PAGE_CONFIG仍然優先；key都是春聯課程的label，常態課程查不到
  // 就不會出現款式彈窗，行為不變。資料要跟spring-couplet/index.html
  // 內嵌的PAGE_CONFIG保持一致。
  const SPRING_COURSE_DESIGNS = {
    "流動畫春聯限定班（1.5小時）": [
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
    "流動畫春聯限定班（1.5小時）": { label: "流動畫春聯限定班（加購第二幅）", price: 680 },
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
  // 親子班（含揪團）送出前要多勾一個「小學4年級（含）以下一定要有大人陪同」確認
  // （2026-12-04新增）：只有選到親子班時段或進入揪團模式才顯示，一般課程不受影響。
  const kidConfirmWrap = document.getElementById("kid-confirm-wrap");
  const kidConfirmCheckbox = document.getElementById("booking-kid-confirm");







  const platformBtns = Array.from(document.querySelectorAll(".contact-platform__btn"));
  const igInput = document.getElementById("booking-ig");
  let currentPlatform = "IG";
  igInput.addEventListener('input',()=>igInput.setCustomValidity(''));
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
    });
  });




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
    // 春聯限定班（2026-12-04新增）：通用booking/頁面的時段日曆本來就
    // 沒有用SLOT_LABEL_FILTER過濾，春聯檔期的時段一樣會顯示在這裡
    // （搭配下方theme-course-banner導購去專屬頁），但課程選單原本
    // 只有上面10款常態課程，選了春聯時段還是只能選到常態課程，送出
    // 會被後端validateSpringCampaignMatch擋下，體驗上卡住又看不懂
    // 為什麼。這裡補上3款春聯課程（不含加購，加購流程需要
    // ADDON_CHOICES_OVERRIDE的勾選框機制，通用頁沒有這套，不在這裡
    // 開放選加購），實際會不會出現在選單裡由openCoursePickerSheet()
    // 依選到的時段label是否含「春聯」二字決定，不是每個時段都看得到。
    { label: "流動畫春聯限定班（1.5小時）", price: 980 },
    { label: "沙畫春聯限定班（1.5小時）", price: 980 },
    { label: "羊Diss春聯限定班（3小時）", price: 1580 },
  ];
  const COURSE_PRICE = Object.fromEntries(COURSE_CATALOG.map((c) => [c.label, c.price]));
  // 加購選項的label/price本來就不在COURSE_CATALOG裡（不是「首選」可以
  // 選的課程），但算總價時flattenCourses()吐出來的份數陣列會包含加購
  // label，COURSE_PRICE要查得到才能算錢，這裡補進去。
  if (ADDON_CHOICES_OVERRIDE) Object.values(ADDON_CHOICES_OVERRIDE).forEach((a) => { COURSE_PRICE[a.label] = a.price; });
  // 春聯限定班的N人同行級距（2026-12-04新增）：這3款課程無論在通用
  // booking/頁面還是春聯頁spring-couplet都適用同一套級距（跟後端
  // lib/course-catalog.js的GROUP_PRICE_TIERS保持一致），獨立於
  // GROUP_PRICE_TIERS_OVERRIDE機制之外，這樣通用頁面也補上這3款課程
  // 選項後，算出來的價格才會跟後端priceForAttendees()一致，不會前台
  // 顯示980、後端卻收900/850。
  const BASE_GROUP_PRICE_TIERS = {
    "流動畫春聯限定班（1.5小時）": { 1: 980, 2: 900, 4: 850 },
    "沙畫春聯限定班（1.5小時）": { 1: 980, 2: 900, 4: 850 },
    "羊Diss春聯限定班（3小時）": { 1: 1580, 2: 1450, 4: 1370 },
  };
  // N人同行團體優惠（2026-12-03新增，見後端lib/course-catalog.js
  // tieredCoursePrice()同款邏輯）：春聯頁的PAGE_CONFIG會帶
  // groupPriceTiers（優先套用），通用頁GROUP_PRICE_TIERS_OVERRIDE是
  // null時退回BASE_GROUP_PRICE_TIERS，兩邊這3款課程的級距都一樣，
  // 不是只有春聯頁才算得出優惠價。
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

  // 選到的時段是不是春聯限定班（2026-12-04新增）：用時段label是否
  // 含「春聯」二字判斷，跟後端validateSpringCampaignMatch()用同一個
  // 關鍵字，課程選單才不會讓使用者選出一個送出後一定會被後端擋下的
  // 組合（春聯時段配常態課程、或常態時段配春聯課程）。
  function isSpringCampaignLabel(label) {
    return String(label || "").includes("春聯");
  }

  function openCoursePickerSheet(attendeeIndex) {
    activeAttendeeIndex = attendeeIndex;
    const currentValue = attendeeGroups[attendeeIndex].primary.course;
    coursePickerList.innerHTML = "";
    const slotIsCampaign = isSpringCampaignLabel(selectedSlotLabel);
    const options = groupMode
      ? COURSE_CATALOG.filter((c) => (groupType === "adult" ? GROUP_ADULT_COURSES.includes(c.label) : c.label === GROUP_COURSE))
      : COURSE_CATALOG.filter((c) => isSpringCampaignLabel(c.label) === slotIsCampaign);
    options.forEach((c) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "booking-course-picker-option";
      btn.setAttribute("aria-pressed", c.label === currentValue ? "true" : "false");
      btn.innerHTML = `<span>${c.label}</span><span class="price-text">${formatMoney(c.price)}</span>`;
      btn.addEventListener("click", () => {
        // 先存起來再呼叫closeCoursePickerSheet()——它會把activeAttendeeIndex
        // 重設成null，晚一步讀就會變成undefined index（2026-12-03踩過
        // 一次：openDesignPickerSheet(activeAttendeeIndex,...)在close之後
        // 才讀到，直接整支script炸掉）。
        const idx = activeAttendeeIndex;
        const g = attendeeGroups[idx];
        if (g.primary.course !== c.label) {
          attendeeExtras[idx] = 0;
          g.addon = null; // 換課程時，之前選的加購（如果有）跟著清掉，避免殘留不相關的加購選項。
        }
        g.primary = { course: c.label, design: null };
        closeCoursePickerSheet();
        // 首幅選完課程後，如果這款課有款式縮圖可以選，立刻接著跳出來選
        // （2026-12-03新增，滿足「首幅預約時就要能選款式」的要求）；
        // 沒有款式縮圖（通用頁、或這款課本來就沒有款式區分）就直接重畫，
        // 行為跟改動前一樣。
        if (COURSE_DESIGNS_OVERRIDE && COURSE_DESIGNS_OVERRIDE[c.label]) {
          openDesignPickerSheet(idx, "primary", c.label);
        } else {
          renderAttendeeCourses();
        }
      });
      li.appendChild(btn);
      coursePickerList.appendChild(li);
    });
    coursePickerSheet.hidden = false;
  }

  // 款式縮圖選擇彈窗（2026-12-03新增）。design-picker-sheet的DOM可能
  // 不存在（舊頁面還沒補這段HTML），所有引用都要先判斷一下，不要讓
  // 整支script因為找不到元素而直接掛掉。
  const designPickerSheet = document.getElementById("design-picker-sheet");
  const designPickerList = document.getElementById("design-picker-list");
  let activeDesignTarget = null; // { attendeeIndex, slotKey }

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

  // 依課程名稱＋已選款式名稱，查出對應的縮圖路徑（2026-12-04新增）：
  // 「已選款式：OO（點擊更換）」原本只有文字，使用者反映看不出選了
  // 什麼圖案，這裡讓文字連結旁邊能帶上一張小縮圖。查不到就回傳null，
  // 呼叫端就不插入img，不會顯示破圖。
  function findDesignImage(courseLabel, designName) {
    const designs = COURSE_DESIGNS_OVERRIDE && COURSE_DESIGNS_OVERRIDE[courseLabel];
    if (!designs || !designName) return null;
    const match = designs.find((d) => d.name === designName);
    return match ? match.image : null;
  }

  // slotKey: "primary"（首幅）或 "addon"（加購第二幅）。courseLabel固定
  // 用全額課程名稱查款式清單，加購的款式跟首幅共用同一份縮圖清單
  // （同一門課、同一套圖樣，不用為加購另外維護一份）。
  function openDesignPickerSheet(attendeeIndex, slotKey, courseLabel) {
    const designs = COURSE_DESIGNS_OVERRIDE && COURSE_DESIGNS_OVERRIDE[courseLabel];
    if (!designPickerSheet || !designs) return;
    activeDesignTarget = { attendeeIndex, slotKey };
    designPickerList.innerHTML = "";
    const g = attendeeGroups[attendeeIndex];
    const current = slotKey === "primary" ? g.primary.design : g.addon && g.addon.design;
    designs.forEach((d) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "shop-product-card";
      btn.setAttribute("aria-pressed", d.name === current ? "true" : "false");
      btn.innerHTML = `<div class="shop-product-card__media"><img src="${d.image}" alt="${d.name}款式圖樣參考"></div><p class="shop-product-card__name">${d.name}</p>`;
      btn.addEventListener("click", () => {
        if (activeDesignTarget.slotKey === "primary") {
          attendeeGroups[activeDesignTarget.attendeeIndex].primary.design = d.name;
        } else if (attendeeGroups[activeDesignTarget.attendeeIndex].addon) {
          attendeeGroups[activeDesignTarget.attendeeIndex].addon.design = d.name;
        }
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


  // 親子班「自行揪團開班」模式（2026-12-04新增）：整團固定6份、課程固定
  // 沙畫春聯限定班、時段只能選後台回報「可揪團」的空時段，一般預約維持
  // 1～4人。進入／離開由春聯頁的按鈕觸發（見enterGroupMode()）。
  const NORMAL_MAX_QTY = 4;
  const GROUP_QTY = 6;
  const GROUP_COURSE = "沙畫春聯限定班（1.5小時）";
  let groupMode = false;
  // 揪團類型：kid＝親子班（固定沙畫春聯班、6份、需大人陪同）；adult＝大人班（6位高中含以上，
  // 每人可選流動畫或沙畫春聯班）。兩種共用同一批可揪團時段與同一套預約流程。
  let groupType = null;
  const GROUP_ADULT_COURSES = ["流動畫春聯限定班（1.5小時）", "沙畫春聯限定班（1.5小時）", "羊Diss春聯限定班（3小時）"];
  const isKidGroup = () => groupMode && groupType === "kid";
  const isAdultGroup = () => groupMode && groupType === "adult";
  // 大人班揪團「整團選一種課程」：一個時段只處理一種材料，所以不能每位各選各的，
  // 先在上方選定課程，所有人都鎖定這一種，每位只選自己的款式。
  let groupAdultCourse = null;
  function maxQty() { return groupMode ? GROUP_QTY : NORMAL_MAX_QTY; }
  // 單筆預約的總份數上限：一般4份；揪團6位出席、每人最多再加購1幅＝12份。
  function maxPieces() { return groupMode ? GROUP_QTY * 2 : NORMAL_MAX_QTY; }

  // 時段已經固定課程（2026-12-04新增）：春聯檔期每個時段排好是哪一款課
  // （例如12/27 10:00就是流動畫春聯班），客人選了時段之後課程就跟著固定，
  // 不能再自己選別款，只選款式。時段名稱對不到課程（一般課程時段）就不鎖，
  // 維持原本自己選課程。揪團模式永遠鎖定沙畫春聯班。
  let lockedCourse = null;
  function courseForSlotLabel(label) {
    if (groupMode) return groupType === "kid" ? GROUP_COURSE : groupAdultCourse; // 大人班用上方選好的那一種
    const l = String(label || "");
    if (!l) return null;
    if (isKidClassLabel(l)) return GROUP_COURSE; // 親子班用的是沙畫春聯課程
    const hit = COURSE_CATALOG.find((c) => l === c.label || (isSpringCampaignLabel(c.label) && l.includes(c.label.split("（")[0])));
    return hit ? hit.label : null;
  }
  function applySlotCourseLock() {
    const next = courseForSlotLabel(selectedSlotLabel);
    if (next === lockedCourse) return;
    lockedCourse = next;
    attendeeGroups.forEach((g) => { g.primary = { course: next || "", design: null }; g.addon = null; });
    renderAttendeeCourses();
  }
  const MAX_QTY = NORMAL_MAX_QTY; // 保留給註解／舊引用，實際請用maxQty()

  function currentQty() {
    if (groupMode) return GROUP_QTY;
    const n = Number(qtyInput.value);
    if (!Number.isInteger(n) || n < 1) return 1;
    if (n > maxQty()) return maxQty();
    return n;
  }


  const attendeeCoursesEl = document.getElementById("attendee-courses");


  // 每個headcount（實際出席人數）一筆（2026-12-03重構，取代原本
  // attendeeSelections/attendeeAddonStyles兩個平行陣列）：primary是
  // 這個人首幅做的課程＋款式，addon是null（沒加購）或{course,design}
  // （同一人現場加購第二幅）。通用booking/頁面因為COURSE_DESIGNS_OVERRIDE／
  // ADDON_CHOICES_OVERRIDE都是null，addon永遠不會被設定，flattenCourses()
  // 壓平結果會跟改動前的attendeeSelections一模一樣，零行為差異。
  let attendeeGroups = [];
  let attendeeExtras = [];
  let activePetAddonIndex = null;

  // 把attendeeGroups壓平成courses陣列（legacy格式：每份作品一筆，
  // 後端handleCreate()、前端tieredPrice()都吃這種格式）。
  function flattenCourses() {
    const out = [];
    attendeeGroups.forEach((g) => {
      if (g.primary.course) out.push(g.primary.course);
      if (g.addon && g.addon.course) out.push(g.addon.course);
    });
    return out;
  }

  // 跟flattenCourses()用一樣的順序壓平寵物追加隻數（寵物課程只會是
  // 首幅，不會是加購的第二幅，所以加購位置一律補0），確保跟courses
  // 陣列一一對應——不能直接用attendeeExtras（它是按attendee index，
  // 不是按piece index，一旦有人加購，兩個陣列長度就會對不上）。
  function flattenPetExtras() {
    const out = [];
    attendeeGroups.forEach((g, i) => {
      if (g.primary.course) out.push(String(g.primary.course).startsWith("寵物油畫") ? Number(attendeeExtras[i] || 0) : 0);
      if (g.addon && g.addon.course) out.push(0);
    });
    return out;
  }

  // 把每個人選的款式整理成note用的文字片段——沿用原本
  // attendeeAddonStyles「併進note欄位」的做法（沒有新增後端欄位），
  // 這次同時涵蓋首幅跟加購兩種。
  function flattenDesignNotes() {
    const notes = [];
    attendeeGroups.forEach((g, i) => {
      if (g.primary.design) notes.push(`第${i + 1}位首幅款式：${g.primary.design}`);
      if (g.addon && g.addon.design) notes.push(`第${i + 1}位加購款式：${g.addon.design}`);
    });
    return notes.join("；");
  }

  let presetCourse = null;






  // 款式選擇卡（2026-12-04重新設計，取代原本底線文字連結）：左邊款式縮圖、
  // 中間「款式圖案」小標＋款式名稱（中文粗體、英文淡色小字）、右邊「更換／
  // 選擇」提示；還沒選時是虛線框＋「請選擇款式圖案」。整張卡都是按鈕。
  function designPickerCardHtml(img, name, kind, hasAddon) {
    // 有加購時，第一幅與加購的卡片小標要分得出來：第一幅款式／第二幅（加購）款式
    const label = kind === "addon" ? "第二幅（加購）款式" : (hasAddon ? "第一幅款式" : "款式圖案");
    const arrow = '<svg viewBox="0 0 10 6" width="10" height="6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>';
    if (!name) {
      return `<span class="design-picker-card__thumb design-picker-card__thumb--empty" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></span>
        <span class="design-picker-card__text"><span class="design-picker-card__label">${label}</span><span class="design-picker-card__name">${kind === "addon" ? "請選擇加購款式圖案" : "請選擇款式圖案"}</span></span>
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
    // 揪團模式：課程固定、名稱與團購價只在列表上方顯示一次（見
    // enterGroupMode() 插入的 .group-course-summary），每一份只留「第N份」
    // 加款式選擇，不再重複顯示課程選單。
    if (lockedCourse) {
      row.innerHTML = `<span class="attendee-course-row__label">第${i + 1}${groupMode ? "份" : "位"}</span>`;
    } else {
      row.innerHTML = `
      <span class="attendee-course-row__label">第${i + 1}位：課程</span>
      <button type="button" class="attendee-course-picker" data-attendee-index="${i}">
        <span class="attendee-course-picker__name">${existing || "請選擇課程"}</span>
        ${picked ? (groupMode ? `<span class="attendee-course-picker__price price-text"><s class="price-discount__original">${formatMoney(picked.price)}</s> <span class="price-discount__final">${formatMoney(tieredPrice(existing, GROUP_QTY))}</span></span>` : `<span class="attendee-course-picker__price price-text">${formatMoney(picked.price)}</span>`) : ""}
        <svg class="confirm-field__chevron" viewBox="0 0 10 6" width="10" height="6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>
      </button>
    `;
      row.querySelector(".attendee-course-picker").addEventListener("click", () => openCoursePickerSheet(i));
    }

    // 首幅款式（2026-12-03新增）：這款課有款式縮圖可選時，顯示已選
    // 的款式／讓使用者重新打開縮圖選擇；沒有款式可選（通用頁）就
    // 完全不顯示這段，行為跟改動前一樣。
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

    // 加購第二幅（2026-12-03重構）：原本是courses picker裡的一個獨立
    // 選項，改成這款課有對應addonChoices時，顯示一個勾選框，勾選後
    // 把addon掛到同一個attendeeGroups[i]上面（不是多開一個attendee），
    // 立刻接著跳出款式選擇。單筆預約總份數（flattenCourses().length）
    // 達到MAX_QTY時停用勾選框，呼應後端qty<=MAX_QTY的硬性上限。
    const addonChoice = existing && ADDON_CHOICES_OVERRIDE && ADDON_CHOICES_OVERRIDE[existing];
    if (addonChoice) {
      const label = document.createElement("label");
      // .confirm-field是column排列（給文字輸入框用），勾選框要用
      // .confirm-checkbox這個row排列的元件（跟#pet-addon-consent-label
      // 同一套），不然checkbox會跑到文字上方而不是文字左邊
      // （2026-12-04修正：原本誤用了.confirm-field）。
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
      label.append(checkbox, document.createTextNode(`現場加購第二幅（同一人）＋${formatMoney(addonChoice.price)}`));
      if (atLimit) {
        const limitNote = document.createElement("small");
        limitNote.textContent = `已達單筆預約上限${maxPieces()}份作品`;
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

  // 同行者Email（選填）：不一次全部展開，客人按「新增」才多一格，最多3位
  // （後端 parseCompanionEmails 的上限）也不超過「人數-1」，每格可以自己移除。
  let companionValues = [];
  function companionMax() { return Math.max(0, Math.min(currentQty() - 1, 3)); }
  // skipSync：新增／移除按鈕自己已經改好 companionValues，重畫時不能再從畫面
  // 上讀一次（會把剛新增的空格蓋掉）；人數改變等其他情況才先同步畫面上已輸入的值。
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
  // 課程固定時，名稱與價格只在款式列表上方顯示一次（不要每位都重複一次），
  // 步驟說明文字也換成對應的說明。
  let stepIntroOriginal = null;
  function stepIntroEl() {
    let el = attendeeCoursesEl.previousElementSibling;
    if (el && el.id === "course-lock-summary") el = el.previousElementSibling;
    return el && el.tagName === "P" ? el : null;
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
    const paid = tieredPrice(lockedCourse, headcount);
    const name = isKidGroup() ? "親子班・春聯沙畫班（揪團）" : (!groupMode && isKidClassLabel(selectedSlotLabel) ? "親子班・春聯沙畫班（1.5小時）" : lockedCourse);
    const priceHtml = paid < base
      ? `<s class="price-discount__original">${formatMoney(base)}</s> <span class="price-discount__final">${formatMoney(paid)}</span>`
      : formatMoney(paid);
    el.innerHTML = `<strong></strong><span class="price-text">${priceHtml}／${isKidGroup() ? "份" : "人"}</span>`;
    el.querySelector("strong").textContent = name;
    if (stepIntro) {
      const addonOk = ADDON_CHOICES_OVERRIDE && ADDON_CHOICES_OVERRIDE[lockedCourse];
      stepIntro.textContent = groupMode
        ? (isKidGroup() ? "請為每一份選好想做的款式。" : "請為每一位選好想做的款式。") + (addonOk ? `想現場多做一幅，也可以在每一${isKidGroup() ? "份" : "位"}下方勾選「加購第二幅」（限同一人）。` : "")
        : `這個時段的課程已經固定，請為每一位選好想做的款式。${addonOk ? "想現場多做一幅，也可以在下方勾選「加購第二幅」（限同一人）。" : ""}`;
    }
  }

  function renderAttendeeCourses() {
    renderCompanionEmails();
    const qty = currentQty();
    const sharedNotice=document.getElementById('pet-addon-notice');
    if(sharedNotice)attendeeCoursesEl.after(sharedNotice);
    attendeeCoursesEl.innerHTML = "";
    const next = [];
    // 大人班揪團還沒選課程時，不顯示每位的列，只顯示提示（款式要等課程決定）。
    const waitingGroupCourse = isAdultGroup() && !lockedCourse;
    if (waitingGroupCourse) {
      const hint = document.createElement("p");
      hint.className = "group-course-hint";
      hint.textContent = "請先在上方選好這次揪團要做的課程，再為每一位選款式。";
      attendeeCoursesEl.appendChild(hint);
    }
    for (let i = 0; i < (waitingGroupCourse ? 0 : qty); i++) {
      const g = attendeeGroups[i] || { primary: { course: lockedCourse || (i === 0 && presetCourse ? presetCourse : ""), design: null }, addon: null };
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
  // 寵物課程只可能出現在首幅（primary），不會出現在同一人加購第二幅
  // 的欄位上（春聯檔期的addonChoices只有流動畫／沙畫兩款），所以照
  // attendee index對應attendeeExtras維持不變，不用跟著flattenCourses()
  // 一起拆分。
  function attendeeCourseAt(i){return attendeeGroups[i]?attendeeGroups[i].primary.course:'';}
  function petExtraTotals(){return attendeeGroups.reduce((result,g,i)=>{const c=g.primary.course;if(c==='寵物油畫－大寵')result.big+=Number(attendeeExtras[i]||0);if(c==='寵物油畫－小寵')result.small+=Number(attendeeExtras[i]||0);return result;},{big:0,small:0});}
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
    // 2026-12-03：團體優惠級距要用headcount（實際出席人數），不是
    // pieces.length（總份數），否則1人加購2幅會被誤套2人同行價，跟
    // 後端priceForAttendees(courses, headcount)算出來的金額不一致。
    const petSum = totals.big*700+totals.small*500;
    const sum = petSum + pieces.reduce((total,course)=>total+tieredPrice(course,headcount),0);
    // 2人／4人以上同行有團體優惠時，原價（1人價）打折前後都顯示出來
    // （2026-12-03新增）：使用者反映要讓客人看到自己省了多少，不是
    // 只顯示折扣後的總價，不然感受不到「揪越多人越划算」的誘因。沒有
    // 優惠可比（通用booking/頁面、或剛好只有1人）時originalSum會跟
    // sum一樣，就只顯示單一價格，不會無緣無故多出一個刪除線。
    // 明細逐項列出（2026-12-04新增）：每份作品一行（課程名＋實付價），
    // 有N人同行價或加購優惠的項目另外畫掉原價，最後列出「共省下」。
    // 加購第二幅的原價＝它對應的那款課程的單價（例如沙畫春聯班980，
    // 加購只要680），用ADDON_CHOICES_OVERRIDE反查，不是tiers算出來的。
    const lineItems = pieces.map((course) => {
      const paid = tieredPrice(course, headcount);
      let original = tieredPrice(course, 1);
      const baseCourse = ADDON_CHOICES_OVERRIDE && Object.keys(ADDON_CHOICES_OVERRIDE).find((k) => ADDON_CHOICES_OVERRIDE[k].label === course);
      if (baseCourse) original = COURSE_PRICE[baseCourse] || original;
      const isGroupAddon = groupMode && ADDON_CHOICES_OVERRIDE && Object.values(ADDON_CHOICES_OVERRIDE).some((a) => a.label === course);
      return { name: isKidGroup() ? (isGroupAddon ? "親子班・春聯沙畫班（加購第二幅）" : "親子班・春聯沙畫班（揪團）") : course, paid, original };
    });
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
        // 揪團：同名稱的項目合併成一行「名稱 × 份數」，不要同一個課程名稱列6次。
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
    const deposit = Math.min(DEPOSIT_AMOUNT * pieces.length, sum);
    if (originalSum > sum) {
      totalPriceEl.innerHTML = `<s class="price-discount__original">${formatMoney(originalSum)}</s> <span class="price-discount__final">${formatMoney(sum)}</span>`;
    } else {
      totalPriceEl.textContent = formatMoney(sum);
    }
    totalDepositEl.textContent = formatMoney(deposit);
    totalBalanceEl.textContent = formatMoney(sum - deposit);
    const piecesEl = document.getElementById('booking-total-pieces');
    if (piecesEl) {
      if (pieces.length !== headcount) {
        piecesEl.textContent = `共 ${pieces.length} 份作品`;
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

  // 人數加減按鈕（2026-12-04新增）：原生number輸入框的上下小箭頭太小、
  // 手機上很難點，改成兩側各一顆大按鈕，輸入框仍可直接打字。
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
  // 選到的時段本身的label（2026-12-03新增，給下面formatSlotEndTime()
  // 算真實時長用）——不同限定班時長不一樣（1.5小時／3小時），不能
  // 再套用SLOT_DURATION_HOURS這個寫死的3小時常數。
  let selectedSlotLabel = "";




  function periodOf(time) {
    const hour = Number((time || "").split(":")[0]);
    if (hour < 12) return "morning";
    if (hour < 18) return "afternoon";
    return "evening";
  }





  // 常態課程沒有時段標籤可以讀時長，維持原本的3小時假設；春聯這類
  // 限定班（2026-12-03新增）各自時長不同（1.5／3小時），要從時段
  // 標籤文字裡的「（N小時）」解析出真正的時長，不能整批套用同一個
  // 寫死的常數，否則課程頁顯示的下課時間會跟標籤寫的時長對不起來。
  const DEFAULT_SLOT_DURATION_HOURS = 3;

  // 親子班判斷（2026-12-04）：後台時段名稱可能叫「小孩限定・…」或
  // 「親子班・…」，兩種寫法都認，之後改名不會讓圖示／下課時間失效。
  function isKidClassLabel(label) {
    const l = String(label || "");
    return l.includes("小孩") || l.includes("親子班");
  }

  function slotDurationHours(label) {
    const match = String(label || "").match(/([\d.]+)\s*小時/);
    const parsed = match ? Number(match[1]) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    // 小孩限定・春聯沙畫班的label沒有寫「（N小時）」，實際是1.5小時
    // （2026-12-04補上，不然會被當成預設3小時，下課時間算錯）。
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
      // 大人班揪團每位可選不同課程（流動畫／沙畫1.5小時、羊Diss 3小時），沒有單一的下課時間，
      // 只顯示開始時間與時長範圍。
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
      // 這天有沒有限定主題班（2026-12-03新增）：只要當天任一時段有label，
      // 就在月曆上標出來，讓在通用預約頁（沒套用SLOT_LABEL_FILTER、
      // 所有課程時段混在一起顯示）瀏覽的學生，一眼看出「這天不只是
      // 一般畫畫課」，進而被導去對應的限定班推廣頁——通用頁本身不知道
      // 要連去哪個推廣頁，所以只做視覺提示＋下面的banner連結，不是把
      // 一般時段藏起來。
      const hasThemed = daySlots.some((s) => s.label);





      const isFull = !isPast && daySlots.length > 0 && daySlots.every((s) => s.remaining === 0);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "booking-calendar__day" + (isFull ? " booking-calendar__day--full" : hasAvailability && !isPast ? " booking-calendar__day--available" : "") + (hasThemed && !isPast ? " booking-calendar__day--themed" : "");
      btn.disabled = isPast || !hasAvailability;
      btn.setAttribute("aria-pressed", ds === selectedDate ? "true" : "false");
      // 這天有小孩限定班就把小圓點換成小朋友線條圖示（2026-12-04新增，
      // 跟時段按鈕標籤上的圖示同一款），不用點進去才知道是親子場。
      const hasKid = daySlots.some((s) => isKidClassLabel(s.label));
      const kidIcon = '<span class="booking-calendar__day-kid" aria-label="親子場"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5.5" r="2.5"/><path d="M3.5 20v-4.5a4.5 4.5 0 0 1 9 0V20"/><circle cx="18" cy="11" r="2"/><path d="M15 20v-3a3 3 0 0 1 6 0v3"/></svg></span>';
      btn.innerHTML = isFull
        ? `<span>${d}</span><span class="booking-calendar__day-label">額滿</span>`
        : `<span>${d}</span>${hasKid && !isPast ? kidIcon : '<span class="booking-calendar__day-dot" aria-hidden="true"></span>'}`;
      btn.addEventListener("click", () => selectDate(ds));
      calendarGridEl.appendChild(btn);
    }
  }

  function selectDate(ds) {
    selectedDate = ds;
    selectedTime = null;
    selectedSlotLabel = "";
    slotIdInput.value = "";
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
          // 小孩限定班加一個小朋友線條圖示（2026-12-03新增，使用者要求
          // 用線條圖示而不是文字/emoji，跟全站既有的icon風格一致）；
          // label文字本身還是用appendChild文字節點塞進去，不是innerHTML，
          // 避免後台填的標籤文字被當成HTML解析。
          if (isKidClassLabel(s.label)) {
            const icon = document.createElement("span");
            icon.className = "booking-timeslot-inline__tag-icon";
            icon.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5.5" r="2.5"/><path d="M3.5 20v-4.5a4.5 4.5 0 0 1 9 0V20"/><circle cx="18" cy="11" r="2"/><path d="M15 20v-3a3 3 0 0 1 6 0v3"/></svg>';
            tagEl.appendChild(icon);
          }
          tagEl.appendChild(document.createTextNode(s.label));
        }
        btn.addEventListener("click", () => {
          // 2026-12-04新增：如果在春聯時段／常態時段之間切換，先前選好
          // 的課程會變成跟新時段對不上的組合（送出會被後端
          // validateSpringCampaignMatch擋下），這裡直接清空重選，不要
          // 讓使用者帶著一個送出一定失敗的選擇往下走。
          const wasCampaign = isSpringCampaignLabel(selectedSlotLabel);
          selectedDate = ds;
          selectedTime = s.time;
          selectedSlotLabel = s.label || "";
          if (!groupMode && isSpringCampaignLabel(selectedSlotLabel) !== wasCampaign) {
            attendeeGroups.forEach((g) => { g.primary = { course: "", design: null }; g.addon = null; });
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
    if (candidates.length > 0) selectDate(candidates[0]);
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

  // 本機預覽模式（2026-12-04新增）：正式站的預約API只允許 risuanart.com
  // 呼叫，網址是 localhost 時抓不到時段，頁面上的月曆、場次按鈕、春聯導購
  // 都看不到。只有「網址是 localhost／127.0.0.1」而且「帶 ?preview=1」才會
  // 改用下面這份假資料，正式網站上這段永遠不會啟動。
  const IS_LOCAL_PREVIEW = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname) && new URLSearchParams(window.location.search).get("preview") === "1";
  function previewSlots() {
    const mk = (date, time, label, remaining) => ({ date, time, label, remaining, capacity: 8 });
    return [
      mk("2026-12-27", "10:00", "流動畫春聯限定班（1.5小時）", 4),
      mk("2027-01-02", "14:00", "沙畫春聯限定班（1.5小時）", 4),
      mk("2027-01-10", "14:00", "流動畫春聯限定班（1.5小時）", 0),
      mk("2027-01-17", "14:00", "羊Diss春聯限定班（3小時）", 4),
      mk("2027-01-23", "10:00", "沙畫春聯限定班（1.5小時）", 4),
      mk("2027-01-24", "14:00", "親子班・春聯沙畫班（1.5小時）", 4),
      mk("2027-01-30", "14:00", "沙畫春聯限定班（1.5小時）", 4),
      mk("2027-01-31", "10:00", "流動畫春聯限定班（1.5小時）", 4),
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
        if (SLOT_LABEL_FILTER && !String(s.label || "").includes(SLOT_LABEL_FILTER)) return;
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

  // 課程介紹卡下方的「可預約場次」快速入口（2026-12-04新增，給春聯專屬頁
  // 用）：頁面上任何帶data-course-slots="關鍵字"的容器，都會列出時段
  // label含該關鍵字、今天以後的場次，每個場次是一顆按鈕，點下去直接把
  // 日期／時段帶進下方預約表單（月曆跳到對應月份、順便預選這款課程），
  // 並捲動到表單。沒有這種容器的頁面（通用booking/）完全不受影響。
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
    // 課程由時段決定，鎖定邏輯在 updateSelectedSlotSummary() 裡處理。
    renderCalendar();
    renderTimeslotsForDate(sl.date);
    updateSelectedSlotSummary();
    updateSubmitState();
    const target = document.getElementById("booking-form-view") || form;
    if (target && target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // 限定主題班導購banner（2026-12-03新增）：通用預約頁的月曆跟時段
  // 按鈕已經用booking-calendar__day--themed／booking-timeslot-inline--themed
  // 標出哪天有限定班，但使用者可能還沒捲到那裡就先離開，這裡額外加一條
  // 顯眼的導購banner直接連去推廣頁。只在「這個頁面本身沒有套用
  // SLOT_LABEL_FILTER」（代表這是通用頁，不是某個限定班自己的推廣頁，
  // 推廣頁本身已經全部是限定班，不需要再導購一次）且真的抓到有限定
  // 時段時才顯示；找不到對應的banner元素就安靜跳過，不報錯——這樣
  // 舊頁面在補上這段HTML之前也不會壞。
  function updateThemeCourseBanner() {
    const banner = document.getElementById("theme-course-banner");
    if (!banner || SLOT_LABEL_FILTER) return;
    let hasThemed = false;
    for (const slots of slotsByDate.values()) {
      if (slots.some((s) => s.label)) { hasThemed = true; break; }
    }
    banner.hidden = !hasThemed;
  }


  // 一個attendeeGroup算「完成」：首幅課程選了、首幅有款式可選時要
  // 選了款式、如果加購了第二幅，加購本身也要選了款式（加購跟首幅
  // 是同一款課程的款式清單，用g.primary.course查）。
  function groupComplete(g) {
    if (!g.primary.course) return false;
    const designs = COURSE_DESIGNS_OVERRIDE && COURSE_DESIGNS_OVERRIDE[g.primary.course];
    if (designs && !g.primary.design) return false;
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
  function updateSubmitState() {
    syncKidConfirm();
    const qty = currentQty();
    const allCoursesPicked = attendeeGroups.length === qty && attendeeGroups.every(groupComplete);
    submitBtn.disabled = !(allCoursesPicked && Boolean(slotIdInput.value) && agreeNoticeCheckbox.checked && kidConfirmOk());
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideError();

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

    const pieces = flattenCourses();
    // 選的款式目前沒有獨立的後端欄位，併進note欄位讓工作室備貨時看得到
    // （見flattenDesignNotes()說明），不影響既有note本身的自由備註用途，
    // 只是在前面補一段。
    const designNotes = flattenDesignNotes();
    const rawNote = document.getElementById("booking-note").value.trim();
    const combinedNote = [designNotes, rawNote].filter(Boolean).join("　｜　");

    const payload = {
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

    submitBtn.disabled = true;
    submitBtn.querySelector("span").textContent = "處理中…";

    try {
      const res = await fetch(`${API_BASE}/api/course-booking?action=create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "建立預約失敗，請稍後再試一次");

      payFormBookingId.value = data.bookingId;
      payForm.action = `${API_BASE}/api/course-booking?action=pay`;
      payForm.submit();
    } catch (err) {
      showError(`預約發生問題：${err.message}`);
      submitBtn.disabled = false;
      submitBtn.querySelector("span").textContent = "確認並前往付款";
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




        const balanceText = data.balanceDue > 0 ? `，尾款 ${formatMoney(data.balanceDue)} 請於上課當天以現金或轉帳支付` : "";
        document.getElementById("result-confirmed-text").textContent = `${data.date} ${data.time} - ${formatSlotEndTime(data.time)}，${describeAttendeeCourses(
          data.courses
        )}，已付預約金 ${formatMoney(data.depositAmount)}${balanceText}。期待與您見面！`;
        renderDmCard(data);
        // 還不是會員的人，付款成功後多一張「加入會員累積點數」邀請卡
        // （2026-12-04新增）；已登入就不顯示，不打擾。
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

  function init() {
    const bookingId = new URLSearchParams(window.location.search).get("bookingId");
    if (bookingId) {
      formView.hidden = true;
      resultView.hidden = false;
      pollBookingStatus(bookingId, 0);
      return;
    }

    const courseSlug = new URLSearchParams(window.location.search).get("course");
    presetCourse = (courseSlug && COURSE_SLUG_DEFAULT[courseSlug]) || null;

    todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
    renderAttendeeCourses();
    loadAvailability();
    bindGroupModeButtons();
  }

  // ---- 親子班自行揪團模式 ----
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
        const slot = { date: s.date, time: s.time, remaining: GROUP_QTY, capacity: GROUP_QTY, label: groupType === "adult" ? "春聯班・揪團" : "親子班・揪團" }; // 按鈕上的標籤要短，完整名稱只存在後台時段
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

  // 大人班揪團：整團選一種課程的按鈕列（流動畫／沙畫／羊Diss，顯示4人以上同行價）。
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
    GROUP_ADULT_COURSES.forEach((label) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "group-course-choice__btn";
      btn.setAttribute("aria-pressed", label === groupAdultCourse ? "true" : "false");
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
      btn.addEventListener("click", () => {
        groupAdultCourse = label;
        applySlotCourseLock();
        updateSelectedSlotSummary();
        renderGroupCourseChoice();
      });
      box.appendChild(btn);
    });
  }

  function enterGroupMode(type) {
    if (groupMode) return;
    groupMode = true;
    groupType = type === "adult" ? "adult" : "kid";
    attendeeGroups = [];
    attendeeExtras = [];
    lockedCourse = groupType === "kid" ? GROUP_COURSE : null;
    groupAdultCourse = null;
    // 數量欄位本身有max="4"，不放寬的話6會讓表單驗證失敗、按送出沒反應。
    qtyInput.max = String(GROUP_QTY);
    qtyInput.min = String(GROUP_QTY);
    qtyInput.value = String(GROUP_QTY);
    const qtyField = document.querySelector(".booking-qty-field");
    if (qtyField) {
      qtyField.hidden = true;
      // 步驟1的說明改成揪團專用：份數固定6份，不用再選人數。
      const qtyIntro = qtyField.previousElementSibling;
      if (qtyIntro && qtyIntro.tagName === "P") qtyIntro.textContent = groupType === "adult" ? "大人班揪團固定為 6 位，已經幫你確認好，不用另外選人數。" : "親子班揪團固定為 6 份，已經幫你確認好，不用另外選人數。";
    }
    const banner = document.getElementById("group-mode-banner");
    if (banner) {
      banner.hidden = false;
      const title = banner.querySelector(".group-mode-banner__title");
      const text = banner.querySelector(".group-mode-banner__text");
      if (groupType === "adult") {
        if (title) title.textContent = "大人班自行揪團預約";
        if (text) text.textContent = "整團 6 位一起預約，整團只做同一種課程（一個時段只處理一種材料），請先在下方選好；每位再選自己的款式，流動畫與沙畫的同一人可以加購第二幅（NT$680）。參加者須為高中（含）以上，不開放親友陪同、無法攜帶孩童入場。下方日曆只會顯示可以揪團的日期與時段，付款成功後該時段就會留給你們這一團。";
      } else {
        if (title) title.textContent = "親子班自行揪團預約";
        if (text) text.textContent = "整團 6 份一起預約，課程為沙畫春聯班、每份 NT$850，請為每一份選好款式，同一人也可以加購第二幅（NT$680）。下方日曆只會顯示可以揪團的日期與時段，付款成功後該時段就會留給你們這一團。";
      }
    }
    if (groupType === "adult") renderGroupCourseChoice();
    selectedSlotLabel = "";
    renderAttendeeCourses();
    loadGroupAvailability();
    const target = document.getElementById("booking-form-view") || form;
    if (target && target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function bindGroupModeButtons() {
    // 所有 [data-group-start] 按鈕（親子班說明卡、「揪團開班」區塊的大人班／親子班）
    // 依屬性值決定揪團類型。
    document.querySelectorAll("[data-group-start]").forEach((btn) => {
      btn.addEventListener("click", () => enterGroupMode(btn.getAttribute("data-group-start")));
    });
    const exitBtn = document.getElementById("group-mode-exit");
    // 離開揪團模式直接重新載入頁面，回到一般預約的乾淨狀態（沒有填的資料
    // 會消失，但揪團模式本來就是另一種預約，混著用比較容易出錯）。
    if (exitBtn) exitBtn.addEventListener("click", () => { window.location.href = window.location.pathname + "#booking-form-view"; window.location.reload(); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
