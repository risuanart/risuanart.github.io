(function () {
  const coupon = document.getElementById("spring-coupon");
  const couponActive = coupon && Date.now() < Date.parse(coupon.dataset.expiresAt);
  const seenKey = "risuan-material-offer-2026";
  const couponSeenKey = "risuan-spring-coupon-2026";
  const dialog = document.createElement("dialog");
  if (typeof dialog.showModal !== "function") return;

  let storage;
  try {
    storage = window.sessionStorage;
    if (storage.getItem(couponActive ? couponSeenKey : seenKey)) return;
  } catch {
    storage = null;
  }

  const earlyBird = Date.now() < Date.parse("2026-12-16T00:00:00+08:00");
  dialog.className = "material-offer";
  dialog.setAttribute("aria-labelledby", "material-offer-title");
  dialog.innerHTML = `
    <form method="dialog">
      <button class="material-offer__close" type="submit" aria-label="關閉優惠資訊" autofocus>×</button>
    </form>
    ${couponActive ? `
      <h2 id="material-offer-title">春聯材料包早鳥至 12/15</h2>
      <p><strong>SPRING1500</strong>，滿 <strong>NT$1,500 折 NT$100</strong></p>
      <a class="material-offer__link" href="/account/">登入／加入會員，領 50 點新會員禮</a>
    ` : `
      <h2 id="material-offer-title">${earlyBird ? "春聯材料包早鳥至 12/15" : "材料包購物優惠"}</h2>
      <p>商品折抵後，超商滿 <strong>NT$1,300</strong>、宅配滿 <strong>NT$3,000</strong> 免運。</p>
      <p>新加入會員登入即贈 <strong>50 點</strong>，可在之後的訂單折抵現金。</p>
      <a class="material-offer__link" href="/account/">登入／加入會員，領 50 點新會員禮</a>
    `}
  `;
  document.body.append(dialog);
  dialog.showModal();
  try {
    storage.setItem(seenKey, "1");
    if (couponActive) storage.setItem(couponSeenKey, "1");
  } catch {
    // The card is still dismissible when browser storage is full.
  }
})();
