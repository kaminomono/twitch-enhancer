// 與 MAIN world player-bridge.js 溝通
TWE.bridge = {
  call(cmd, args) {
    return new Promise((resolve) => {
      const id = Math.random().toString(36).slice(2);
      const handler = (e) => {
        let d;
        try { d = JSON.parse(e.detail); } catch (err) { return; }
        if (d.id !== id) return;
        clearTimeout(timer);
        document.removeEventListener('twe:res', handler);
        resolve(d.result);
      };
      const timer = setTimeout(() => {
        document.removeEventListener('twe:res', handler);
        resolve(null);
      }, 5000);
      document.addEventListener('twe:res', handler);
      document.dispatchEvent(new CustomEvent('twe:req', { detail: JSON.stringify({ id, cmd, args: args || null }) }));
    });
  }
};
