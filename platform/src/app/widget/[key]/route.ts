// The website chat bubble: a small script businesses paste into their site. It adds a round button
// in the corner that opens the chat window (/webchat/<key>) in a frame. No cookies, no tracking.

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: RouteContext<"/widget/[key]">) {
  const { key } = await ctx.params;
  const safe = /^[0-9a-f]{16,40}$/.test(key) ? key : "";
  const origin = new URL(req.url).origin;
  const js = `(function(){if(window.__scalencyChat||!${JSON.stringify(safe)})return;window.__scalencyChat=1;
var o=${JSON.stringify(origin)},k=${JSON.stringify(safe)},open=false,d=document;
var f=d.createElement("iframe");f.title="Chat";f.allow="clipboard-write";
f.src=o+"/webchat/"+k+"?page="+encodeURIComponent(location.href);
f.style.cssText="position:fixed;bottom:92px;right:20px;width:370px;height:560px;max-width:calc(100vw - 32px);max-height:calc(100vh - 120px);border:0;border-radius:16px;box-shadow:0 24px 60px rgba(16,24,40,.22);z-index:2147483646;display:none;background:#fff";
var b=d.createElement("button");b.type="button";b.setAttribute("aria-label","Open chat");
b.style.cssText="position:fixed;bottom:20px;right:20px;width:58px;height:58px;border-radius:50%;border:0;cursor:pointer;z-index:2147483647;box-shadow:0 10px 28px rgba(16,24,40,.25);background:#0465C7;display:flex;align-items:center;justify-content:center;transition:transform .15s";
var chat='<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/></svg>',x='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
b.innerHTML=chat;b.onmouseenter=function(){b.style.transform="scale(1.06)"};b.onmouseleave=function(){b.style.transform=""};
b.onclick=function(){open=!open;f.style.display=open?"block":"none";b.innerHTML=open?x:chat;b.setAttribute("aria-label",open?"Close chat":"Open chat")};
window.addEventListener("message",function(e){if(e.origin!==o||!e.data||e.data.scalencyChat!==1)return;if(e.data.colour&&/^#[0-9a-fA-F]{6}$/.test(e.data.colour))b.style.background=e.data.colour;if(e.data.position==="left"){b.style.right="auto";b.style.left="20px";f.style.right="auto";f.style.left="20px"}if(e.data.close&&open)b.click()});
function add(){d.body.appendChild(f);d.body.appendChild(b)}if(d.body)add();else d.addEventListener("DOMContentLoaded",add)})();`;
  return new Response(js, { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=300" } });
}
