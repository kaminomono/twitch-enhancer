// 聊天室（直播聊天室、VOD 聊天重播、彈出式聊天室 /popout/頻道/chat）
//   1. 點擊訊息中的表情 → 複製表情名稱（例：mrlotwKEKW）；可設定為 Alt + 點擊
//   2. 選取文字複製（Ctrl+C）時，表情轉成名稱（瀏覽器預設會漏掉圖片）
(() => {
  const S = () => TWE.settings || TWE.DEFAULTS;
  const MSG_SCOPE = '.chat-line__message, .vod-message, .video-chat__message, [data-a-target="chat-line-message"]';
  const EMOTE = 'img.chat-line__message--emote, img.chat-image';

  function toast(msg) {
    let t = document.getElementById('twe-chat-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'twe-chat-toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('twe-show');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('twe-show'), 1500);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    }
  }

  // 表情的按鈕外框會開啟表情卡片；複製時在 capture 階段攔下
  function emoteFromEvent(e) {
    const img = e.target instanceof Element ? e.target.closest(EMOTE) : null;
    if (!img || !img.closest(MSG_SCOPE)) return null;
    return img.getAttribute('alt') || null;
  }

  function onPointer(e) {
    if (!S().enableChatCopy || e.button !== 0) return;
    if (S().chatCopyTrigger === 'alt' && !e.altKey) return;
    const name = emoteFromEvent(e);
    if (!name) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (e.type === 'click') copyText(name).then((ok) => toast(ok ? '已複製 ' + name : '複製失敗'));
  }
  // mousedown / pointerdown 也要攔，否則 Twitch 可能在按下時就開啟表情卡片
  ['pointerdown', 'mousedown', 'mouseup', 'click'].forEach((t) => window.addEventListener(t, onPointer, true));

  document.addEventListener('copy', (e) => {
    if (!S().enableChatCopy || !S().chatCopySelection) return;
    const sel = document.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return;
    const anc = sel.getRangeAt(0).commonAncestorContainer;
    const el = anc.nodeType === 1 ? anc : anc.parentElement;
    if (!el || !(el.closest(MSG_SCOPE) || el.querySelector(MSG_SCOPE) || el.closest('.chat-scrollable-area__message-container, .video-chat'))) return;
    const frag = sel.getRangeAt(0).cloneContents();
    const imgs = frag.querySelectorAll(EMOTE);
    if (!imgs.length) return;
    frag.querySelectorAll('img').forEach((img) => {
      img.replaceWith(document.createTextNode(img.matches(EMOTE) ? ' ' + (img.getAttribute('alt') || '') + ' ' : ''));
    });
    const text = frag.textContent.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
    e.clipboardData.setData('text/plain', text);
    e.preventDefault();
  });
})();
