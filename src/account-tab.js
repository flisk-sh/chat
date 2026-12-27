// What keeps two accounts in one browser apart (flisk-sh/connectors ADR 0133 and 0163).
// - A tab belongs to the account it was opened with. Every call it makes carries that name, and the server refuses it with 409 once the
//   browser is signed in as somebody else. A guest's page carries no name.
// - Chats, AI keys and what goes with them are kept for each account. The first account in a browser has the plain keys, which are also
//   the ones of a guest, so nothing that was there before is lost. Every other account has `<key>@<GitHub id>`: a login can change.
const named = (login, anon) => !!login && !anon && !/^anon-/i.test(String(login));
export const OLD_TAB = 'You switched to another account in another tab. Nothing was changed. Reload this page.';

// Runs before the page's own code, on both pages. `chatKey` is what storage code calls for the name of a key. It is text and not a
// function, because the build may add helpers to a function that the browser does not have.
const TAB = `(function(me,id){
var owner=id,plain=window.fetch,here=function(u){try{return new URL(u,location.href).origin===location.origin}catch(e){return false}};
try{owner=localStorage.getItem('chat_owner')||'';if(!owner)localStorage.setItem('chat_owner',owner=id)}catch(e){}
window.chatKey=function(k){return owner!==id&&/^(chat_history_v1|chat_kept_pages_v1|chat_ai|chat_key_.+|chat_model_.+|flisk_code_closed)$/.test(k)?k+'@'+id:k};
window.fetch=function(to,o){
if(typeof to!=='string'||!here(to))return plain.call(window,to,o);
var h=new Headers(o&&o.headers);h.set('x-flisk-account',me);return plain.call(window,to,Object.assign({},o,{headers:h}))};
// A link that connects a service or signs out: the name goes along, also when it opens in a new tab.
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(!a||!here(a.href))return;
var u=new URL(a.href);if(!/^\\/(connect\\/|auth\\/signout$)/.test(u.pathname)&&!u.searchParams.has('again'))return;u.searchParams.set('as',me);a.href=u.pathname+u.search},true);
})`;
export const accountTab = (login, anon = false, id = login) => (named(login, anon) ? `<script>${TAB}(${[login, id].map((v) => JSON.stringify(String(v)).replace(/</g, '\\u003c'))})</script>` : '');

// A WebSocket and a link cannot send a header, so they carry ?as= instead.
export const isOldTab = (request, session) => {
  const as = request.headers.get('x-flisk-account') || new URL(request.url).searchParams.get('as');
  return !!as && named(session?.login) && session.login !== as;
};
// The links that connect a service or allow more on GitHub, which are answered before the session is read. In /auth/start?switch=1&as=ben
// the name is the account to offer in the picker, so that one goes through.
export const isAccountLink = (url) => url.searchParams.has('as') && (/^\/connect\//.test(url.pathname) || (url.pathname === '/auth/start' && url.searchParams.has('again')));
