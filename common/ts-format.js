// 時間標記的輸出格式（content script 與側邊欄共用）
//   ffmpeg ：00:12:34.567（-ss / -t 參數用）
//   comment：12:34、1:02:03（一般時間格式，也是 YouTube 留言的時間連結格式）；formatted = true 時固定 hh:mm:ss
//   seconds：754
//   twitch ：12m34s、1h2m3s（VOD 網址 ?t= 參數用）
//   歌回模式：留言格式補空白到 8 字元（預設補右側）＋「 / 」＋備註（歌名）
TWE.tsFormat = (() => {
  const p2 = (n) => String(n).padStart(2, '0');

  function ffmpeg(t) {
    const ms = Math.max(0, Math.floor(t * 1000));
    const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
    return p2(h) + ':' + p2(m) + ':' + p2(s) + '.' + String(ms % 1000).padStart(3, '0');
  }

  function split(t) {
    const r = Math.max(0, Math.round(t));   // 四捨五入到秒
    return { h: Math.floor(r / 3600), m: Math.floor(r / 60) % 60, s: r % 60, r };
  }

  function comment(t, formatted) {
    const { h, m, s } = split(t);
    if (formatted) return p2(h) + ':' + p2(m) + ':' + p2(s);
    return (h > 0 ? h + ':' + p2(m) : String(m)) + ':' + p2(s);
  }

  const seconds = (t) => split(t).r;

  function twitch(t) {
    const { h, m, s } = split(t);
    return (h > 0 ? h + 'h' : '') + (m > 0 || h > 0 ? m + 'm' : '') + s + 's';
  }

  // 歌回模式的一行
  function utawaku(t, note, opt) {
    let ts = comment(t, opt && opt.formatted);
    if (!(opt && opt.formatted) && ts.length < 8) {
      const pad = ' '.repeat(8 - ts.length);
      ts = opt && opt.padLeft ? pad + ts : ts + pad;
    }
    return ts + ' / ' + (note || '');
  }

  // 複製用：時間＋備註（歌回模式時改用歌回格式）
  function commentText(entry, opt) {
    return entry.marks.map((mk) => (opt && opt.utawaku
      ? utawaku(mk.t, mk.note, opt)
      : (comment(mk.t, false) + (mk.note ? ' ' + mk.note : '')))).join('\n');
  }

  function dateText(ms) {
    const d = new Date(ms);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' +
      p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds());
  }

  // 匯出用：4 種格式並列
  function exportText(entries) {
    const head = [
      '格式：FFmpeg｜時間｜秒數｜Twitch｜備註',
      '  FFmpeg：-ss / -t 參數，例 ffmpeg -ss 00:12:34.567 -i input.mp4 -c copy -t 00:03:00 output.mp4',
      '  時間：一般時間格式（h:mm:ss）',
      '  秒數：總秒數',
      '  Twitch：VOD 網址參數，例 https://www.twitch.tv/videos/VOD_ID?t=12m34s',
      '※ 直播中記錄的時間為已開台時長，對應這場直播 VOD 的時間'
    ].join('\n');
    const blocks = entries.map((e) => {
      const lines = [
        '標題：' + (e.title || e.id),
        e.author ? '頻道：' + e.author + (e.login && e.login !== e.author.toLowerCase() ? '（' + e.login + '）' : '') : null,
        e.vodId ? 'VOD：https://www.twitch.tv/videos/' + e.vodId : null,
        !e.vodId && e.login ? '頻道網址：https://www.twitch.tv/' + e.login + '（這場直播沒有找到 VOD）' : null,
        e.start ? '開台時間：' + dateText(Date.parse(e.start)) : null,
        ''
      ].filter((x) => x !== null);
      for (const mk of e.marks) {
        lines.push([ffmpeg(mk.t), comment(mk.t, false), seconds(mk.t), twitch(mk.t), mk.note || ''].join('｜'));
      }
      return lines.join('\n');
    });
    return head + '\n\n' + blocks.join('\n\n' + '-'.repeat(40) + '\n\n') + '\n';
  }

  // 解析手動輸入的時間：1:02:03、62:03、3723、1h2m3s、00:12:34.5；無法解析時回傳 null
  function parse(text) {
    const s = String(text || '').trim().replace(/：/g, ':').replace(/\s+/g, '');
    if (!s) return null;
    let m = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s?)?$/i);
    if (m && /[hms]/i.test(s) && (m[1] || m[2] || m[3])) return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
    m = s.match(/^(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d+)?)$/);
    if (!m) return null;
    const parts = s.split(':').map(Number);
    if (parts.slice(1).some((x) => x >= 60)) return null;
    return parts.reduce((acc, x) => acc * 60 + x, 0);
  }

  return { ffmpeg, comment, seconds, twitch, utawaku, commentText, exportText, dateText, parse };
})();
