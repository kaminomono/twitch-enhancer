// 便利功能
//   1. 自動領取頻道點數：聊天室下方點數按鈕旁出現獎勵寶箱（.claimable-bonus__icon）時自動點擊（需登入）
//   2. 自動略過成熟內容 / 內容分級確認畫面：自動按「開始觀看」
TWE.extras = (() => {
  const S = () => TWE.settings;
  let lastClaim = 0;
  let claimed = 0;
  let lastGate = 0;

  const GATE_SELECTORS = [
    '[data-a-target="content-classification-gate-overlay-start-watching-button"]',
    '[data-a-target="player-overlay-mature-accept"]',
    '[data-a-target*="gate"] button[data-a-target*="start-watching"]'
  ].join(',');

  function claimPoints() {
    if (!S() || !S().autoClaimPoints) return;
    if (Date.now() - lastClaim < 5000) return;
    const icon = document.querySelector('.claimable-bonus__icon');
    const btn = icon && icon.closest('button');
    if (!btn || btn.disabled) return;
    lastClaim = Date.now();
    btn.click();
    claimed++;
    if (S().autoClaimToast) TWE.util.toast(`已自動領取頻道點數（本頁第 ${claimed} 次）`);
  }

  function skipGate() {
    if (!S() || !S().autoSkipMature) return;
    if (Date.now() - lastGate < 2000) return;
    const btn = document.querySelector(GATE_SELECTORS);
    if (!btn || btn.disabled) return;
    lastGate = Date.now();
    btn.click();
  }

  setInterval(() => { claimPoints(); skipGate(); }, 1000);

  return { onPageChange: () => { claimed = 0; } };
})();
