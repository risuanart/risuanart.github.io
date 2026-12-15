(function () {
  function validFullName(value) {
    if (typeof value !== "string" || /[\p{Cc}\p{Cf}]/u.test(value)) return false;
    const name = value.normalize("NFKC").trim();
    if (!/^\p{L}[\p{L}\p{M} .’'·・‧‐‑-]*$/u.test(name)) return false;
    const letters = name.match(/\p{L}/gu) || [];
    if (/^[.·・‧’'‐‑-]|[·・‧’'‐‑-]$|[.·・‧’'‐‑-]{2}/u.test(name)) return false;
    if (letters.length < 2 || name.length > 100) return false;
    const compact = letters.join("");
    if (/(小姐|先生|女士|太太|媽媽|爸爸|老師|同學|阿姨|小姐姐|小姊|姊姊|妹妹|哥哥|弟弟|媽咪|爹地|夫人)$/.test(compact)) return false;
    if (/^(?:mr|mrs|ms|miss|dr)(?:[. ]|$)/i.test(name)) return false;
    return !/^(?:匿名|訪客|不具名|無名氏|姓名|未填寫|unknown|null|undefined)$/i.test(compact);
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { validFullName };
  else window.validFullName = validFullName;
})();
