// 預約頁：登入會員可以用點數折抵「預約金」（1 點＝NT$1）。
// 預約金仍然全額折抵課程總價，只是線上刷卡的金額變少，尾款不變。
// 這支只負責畫面與輸入；可用點數、上限與實際扣點全部由後端
// （api/course-booking.js create）決定。booking.js 每次重算總價時呼叫
// RisuanBookingPoints.setDeposit(預約金)，送出時用 getPointsToUse() 取得折抵點數。
(function () {
  const depositEl = document.getElementById("booking-total-deposit");
  if (!depositEl) return;
  const depositRow = depositEl.closest(".booking-total__row");
  if (!depositRow) return;

  const box = document.createElement("div");
  box.className = "booking-points";
  box.id = "booking-points";
  box.hidden = true;
  box.innerHTML = `
    <p class="booking-points__head"><span>使用點數折抵預約金</span><span id="booking-points-balance"></span></p>
    <div class="booking-points__control">
      <input type="number" id="booking-points-input" min="0" step="1" inputmode="numeric" placeholder="輸入要折抵的點數" aria-label="要折抵的點數">
      <button type="button" class="booking-points__all" id="booking-points-all">全部使用</button>
    </div>
    <p class="booking-total__row" id="booking-points-applied-row" hidden><span>點數折抵</span><span class="price-text" id="booking-points-applied"></span></p>
    <p class="booking-total__row" id="booking-points-card-row" hidden><span>實際刷卡金額</span><span class="price-text" id="booking-points-card"></span></p>
    <p class="booking-points__note">1 點＝NT$1。預約金仍全額折抵課程總價，尾款不變；刷卡金額最低 NT$1。</p>`;
  depositRow.after(box);

  const input = box.querySelector("#booking-points-input");
  const balanceEl = box.querySelector("#booking-points-balance");
  const appliedRow = box.querySelector("#booking-points-applied-row");
  const cardRow = box.querySelector("#booking-points-card-row");
  let deposit = 0;
  let usable = 0;

  const money = (n) => "$" + Number(n).toLocaleString("en-US");

  function availablePoints() {
    const account = window.RisuanAccount;
    const customer = account && account.getCustomer && account.getCustomer();
    if (!customer) return 0;
    return Math.max(0, Number(customer.pointsBalance || 0) - Number(customer.pointsReserved || 0));
  }

  function maxUsable() {
    return Math.max(0, Math.min(availablePoints(), deposit - 1));
  }

  function clamp() {
    const requested = Math.max(0, Math.floor(Number(input.value) || 0));
    const next = Math.min(requested, usable);
    if (input.value !== "" && String(next) !== input.value) input.value = String(next);
    return next;
  }

  function render() {
    usable = maxUsable();
    const show = deposit > 1 && availablePoints() > 0;
    box.hidden = !show;
    if (!show) { input.value = ""; return; }
    balanceEl.textContent = `你有 ${availablePoints().toLocaleString("en-US")} 點，這次最多可折抵 ${usable.toLocaleString("en-US")} 點`;
    input.max = String(usable);
    const used = clamp();
    appliedRow.hidden = cardRow.hidden = used <= 0;
    if (used > 0) {
      box.querySelector("#booking-points-applied").textContent = "-" + money(used);
      box.querySelector("#booking-points-card").textContent = money(deposit - used);
    }
  }

  input.addEventListener("input", render);
  box.querySelector("#booking-points-all").addEventListener("click", () => {
    input.value = String(maxUsable());
    render();
  });
  window.addEventListener("risuan:account-changed", render);
  if (window.RisuanAccount && window.RisuanAccount.syncProfile) window.RisuanAccount.syncProfile().then(render).catch(() => {});

  window.RisuanBookingPoints = {
    setDeposit(value) {
      deposit = Math.max(0, Number(value) || 0);
      render();
    },
    getPointsToUse() {
      return box.hidden ? 0 : clamp();
    },
  };
})();
