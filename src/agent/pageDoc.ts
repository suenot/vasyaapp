// The document of an agent page: the agent's HTML with the app's theme, base styles and the bridge put first in
// its head. Pure, so it is tested without a DOM.

export const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--text);font:14px/1.5 var(--font);-webkit-font-smoothing:antialiased}
body{padding:28px 32px 48px;max-width:1280px}
h1{font-size:24px;line-height:1.2;margin:0 0 4px;font-weight:600;letter-spacing:-.01em}
h2{font-size:15px;margin:28px 0 10px;font-weight:600}
h3{font-size:13px;margin:0 0 8px;font-weight:600;color:var(--muted)}
p{margin:0 0 10px}
a{color:var(--accent)}
.muted{color:var(--muted)}.faint{color:var(--faint)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:14px 16px}
.kpi{font-size:30px;font-weight:600;line-height:1.1;letter-spacing:-.02em}
.kpi .label,.label{display:block;font-size:12px;font-weight:500;color:var(--muted);letter-spacing:0;margin-top:4px}
.badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:500;background:var(--surface-2);color:var(--muted)}
.badge.good{color:var(--good);background:color-mix(in srgb,var(--good) 14%,transparent)}
.badge.warn{color:var(--warn);background:color-mix(in srgb,var(--warn) 14%,transparent)}
.badge.bad{color:var(--bad);background:color-mix(in srgb,var(--bad) 14%,transparent)}
.btn,button{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:9px;border:1px solid var(--border);background:var(--surface-2);color:var(--text);font:inherit;font-size:13px;cursor:pointer;text-decoration:none}
.btn:hover,button:hover{border-color:var(--accent)}
.btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}
table{width:100%;border-collapse:collapse}
th{text-align:start;font-size:12px;font-weight:500;color:var(--muted);padding:6px 10px;border-bottom:1px solid var(--border)}
td{padding:9px 10px;border-bottom:1px solid var(--border);vertical-align:middle}
tr:last-child td{border-bottom:none}
ul.list{list-style:none;margin:0;padding:0}
ul.list li{padding:10px 0;border-bottom:1px solid var(--border)}
ul.list li:last-child{border-bottom:none}
`;

/** Runs inside the page: chat buttons, vasya.open, and the scroll position the next version starts at. */
export const BRIDGE = `(function(){
var post=function(m){m.vasyaPage=1;parent.postMessage(m,'*')};
window.vasya={open:function(t){post({type:'open',target:t||{}})}};
document.addEventListener('click',function(e){
var el=e.target&&e.target.closest?e.target.closest('[data-open-chat]'):null;if(!el)return;e.preventDefault();
var t={};var a=el.getAttribute('data-account');if(a)t.accountId=a;
var c=el.getAttribute('data-chat');if(c)t.chatId=Number(c);
var p=el.getAttribute('data-provider-chat');if(p)t.providerChatId=p;post({type:'open',target:t});},true);
var timer;addEventListener('scroll',function(){clearTimeout(timer);timer=setTimeout(function(){post({type:'scroll',y:scrollY})},80)},{passive:true});
var y=window.__vasyaScroll||0;if(y){var go=function(){scrollTo(0,y)};addEventListener('DOMContentLoaded',go);addEventListener('load',go);}
})();`;

/** The page's HTML with the theme, the base styles and the bridge put first in its head. */
export function composePage(html: string, theme: string, scroll: number): string {
  const inject = `<meta charset="utf-8"><base target="_blank"><style>${theme}${BASE_CSS}</style><script>window.__vasyaScroll=${Math.max(0, Math.round(scroll)) || 0};${BRIDGE}</script>`;
  const doctype = /^\s*<!doctype/i.test(html) ? '' : '<!doctype html>';
  const head = /<head\b[^>]*>/i.exec(html);
  if (head) return doctype + html.slice(0, head.index + head[0].length) + inject + html.slice(head.index + head[0].length);
  const root = /<html\b[^>]*>/i.exec(html);
  if (root) return doctype + html.slice(0, root.index + root[0].length) + '<head>' + inject + '</head>' + html.slice(root.index + root[0].length);
  return doctype + '<html><head>' + inject + '</head><body>' + html + '</body></html>';
}

