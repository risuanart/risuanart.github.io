










(function () {
  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  const BOOKING_STATUS_LABEL = { confirmed: "已確認", cancelled: "已取消", pending_reschedule: "待安排新日期" };

  function bookingStatusText(b) {
    if (b.status === "cancelled") return "已取消";
    if (b.cancelRequestedAt) return "取消申請處理中";
    const label = BOOKING_STATUS_LABEL[b.status] || b.status;
    return Number(b.rescheduleCount || 0) > 0 ? `${label} · 已改期 ${Number(b.rescheduleCount)} 次` : label;
  }




  function renderBookingDetailStatic(container, b) {
    if (b.status === "pending_reschedule") { container.innerHTML = `<p class="account-booking-item__msg">這筆預約已保留資料，原時段座位已釋出，待與畫室確認新日期。</p>`; return true; }
    if (b.status === "cancelled") {
      container.innerHTML = `<p class="account-booking-item__msg">這筆預約已經取消。</p>`;
      return true;
    }
    if (b.cancelRequestedAt) {
      container.innerHTML = `<p class="account-booking-item__msg">您已送出取消申請，我們會依網站公告的退費政策盡快為您處理，處理完成後會寄信通知您，請留意信箱。</p>`;
      return true;
    }
    return false;
  }

  // 換課程項目區塊（2026-12-11新增）：courseChangeData 沒帶的話整段不顯示
  // （booking-manage.js／account-page.js 還沒串好這支API之前，舊的呼叫
  // 方式完全不受影響）。
  function renderCourseChangeBlock(courseChangeData) {
    if (!courseChangeData) return "";
    const policyHtml = `<p class="account-booking-item__policy ${courseChangeData.eligible ? "" : "is-blocked"}">${escapeHtml(courseChangeData.reason)}</p>`;
    if (!courseChangeData.eligible) {
      return `<div class="account-booking-item__course-change">${policyHtml}</div>`;
    }
    const courses = courseChangeData.currentCourses || [];
    const options = courseChangeData.options || [];
    const rowsHtml = courses
      .map((course, i) => {
        // 目前課程萬一不在可選清單裡（理論上不該發生，但保守起見處理一下），
        // 補進去當第一個選項，確保下拉選單一開始的值真的等於
        // data-original-value，不然沒有人動過選單也會被誤判成「已更改」。
        const rowOptions = options.some((o) => o.label === course) ? options : [{ label: course, price: "" }, ...options];
        return `
        <div class="account-booking-item__course-row">
          <span class="account-booking-item__course-row-label">第 ${i + 1} 位 · 目前「${escapeHtml(course)}」</span>
          <select class="account-booking-item__course-select" data-attendee-index="${i}" data-original-value="${escapeHtml(course)}">
            ${rowOptions
              .map(
                (o) => `<option value="${escapeHtml(o.label)}" ${o.label === course ? "selected" : ""}>${escapeHtml(o.label)}${o.price !== "" ? `（$${escapeHtml(o.price)}）` : ""}</option>`
              )
              .join("")}
          </select>
        </div>`;
      })
      .join("");
    return `
      <div class="account-booking-item__course-change">
        ${policyHtml}
        ${rowsHtml}
        <div class="account-booking-item__actions">
          <button type="button" class="work__cta account-booking-item__course-change-confirm">確認更換課程項目</button>
        </div>
      </div>
    `;
  }

  function renderBookingDetail(container, b, rescheduleData, courseChangeData) {
    const historyHtml = (b.rescheduleHistory || []).filter(h => h.action !== 'hold').map(h => `<p class="account-booking-item__msg">${escapeHtml(h.date)} ${escapeHtml(h.time)} → ${escapeHtml(h.newDate)} ${escapeHtml(h.newTime)}</p>`).join('');
    const policyHtml = `<p class="account-booking-item__policy ${rescheduleData.eligible ? "" : "is-blocked"}">${escapeHtml(rescheduleData.reason)}</p>`;
    const slotsHtml = rescheduleData.eligible
      ? rescheduleData.options.length
        ? `
        <ul class="account-booking-item__slots">
          ${rescheduleData.options
            .map(
              (o, i) => `
            <li class="account-booking-item__slot-option">
              <label style="display:flex;align-items:center;gap:var(--space-2);width:100%;cursor:pointer;">
                <input type="radio" name="reschedule-slot-${escapeHtml(b.bookingId)}" value="${escapeHtml(o.slotId)}" ${i === 0 ? "checked" : ""}>
                <span>${escapeHtml(o.date)} ${escapeHtml(o.time)}（剩 ${escapeHtml(o.remaining)} 位）</span>
              </label>
            </li>`
            )
            .join("")}
        </ul>
        <button type="button" class="work__cta account-booking-item__reschedule-confirm">確認改期</button>
        `
        : `<p class="account-booking-item__msg">目前沒有可以改期的未來時段，請私訊我們協助安排。</p>`
      : "";
    const courseChangeHtml = renderCourseChangeBlock(courseChangeData);
    const cancelHtml = `
      <div class="account-booking-item__actions">
        <button type="button" class="work__cta account-booking-item__cancel-toggle">申請取消這筆預約</button>
      </div>
      <div class="account-booking-item__cancel-form" hidden>
        <textarea class="account-booking-item__cancel-note" placeholder="取消原因（選填）"></textarea>
        <div class="account-booking-item__actions">
          <button type="button" class="work__cta work__cta--primary account-booking-item__cancel-submit">送出取消申請</button>
        </div>
      </div>
    `;
    container.innerHTML = `${historyHtml}${policyHtml}${slotsHtml}${courseChangeHtml}${cancelHtml}<p class="account-booking-item__msg" hidden></p>`;
  }

  window.BookingDetailUI = { escapeHtml, bookingStatusText, renderBookingDetailStatic, renderBookingDetail };
})();
