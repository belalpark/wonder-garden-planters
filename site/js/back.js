// The phone's back button, and the browser's, closes what is open over the page (a photo, the card of a numbered
// point, the documents list) one at a time, instead of leaving the page. Each open layer adds one history entry;
// when a layer closes by its own button, its entry is taken back off.
const open = [];   // {id, close}, oldest first
let seq = 0, skip = 0;

// close: called when the back button closes the layer; returns an id for closed()
export function opened(close) {
  const id = ++seq;
  open.push({ id, close });
  try { history.pushState(Object.assign({}, history.state, { wgo: id }), '', location.href); } catch (e) { /* a sandboxed frame may refuse */ }
  return id;
}

// the layer closed itself (its button, Escape, a press outside it)
export function closed(id) {
  const i = open.findIndex((o) => o.id === id); if (i < 0) return;
  open.splice(i, 1);
  if (history.state && history.state.wgo === id) { skip++; history.back(); }
}

if (typeof window !== 'undefined') window.addEventListener('popstate', (e) => {
  if (skip) { skip--; return; }
  const top = e.state && e.state.wgo;
  // close every layer opened after the entry the browser is back on
  for (let i = open.length - 1; i >= 0; i--) {
    if (top && open[i].id <= top) break;
    const o = open.splice(i, 1)[0];
    o.close();
  }
});
