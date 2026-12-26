// A form on a published page has nowhere to send its answers: the page may call no server (docs/adr/0024). So it either opens the
// visitor's own mail or phone with the message written, or the page says that the form is an example. An invitation once answered
// "We'll save you a seat", and nobody was told (#801).
// The note carries the attribute data-form-note, so code finds it in every language.
export const NOTE_ATTR = 'data-form-note';

const NOTE = {
  en: 'This form is an example. It sends nothing.', uk: 'Ця форма є прикладом. Вона нічого не надсилає.', ja: 'このフォームは見本です。何も送信されません。',
  zh: '此表单仅为示例，不会发送任何内容。', hi: 'यह फ़ॉर्म एक नमूना है। इससे कुछ भी नहीं भेजा जाता।', de: 'Dieses Formular ist ein Beispiel. Es sendet nichts.',
  ar: 'هذا النموذج مثال فقط. لا يرسل أي شيء.', fr: "Ce formulaire est un exemple. Il n'envoie rien.", es: 'Este formulario es un ejemplo. No envía nada.',
  nl: 'Dit formulier is een voorbeeld. Het verstuurt niets.', da: 'Denne formular er et eksempel. Den sender ingenting.', tr: 'Bu form bir örnektir. Hiçbir şey göndermez.',
};

// Fields that ask a visitor for something the owner of the page should get. A calculator or a search box has none of them.
const ASKS = /(?:^|[^a-z])(?:e-?mail|phone|tel|guests?|rsvp|attending|attendance|message|full-?name|first-?name|last-?name|your-?name|contact|subscribe|newsletter|booking|reservation)(?:[^a-z]|$)/i;
const words = (el) => ['name', 'id', 'autocomplete'].map((a) => el.getAttribute(a) || '').join(' ').replace(/([a-z])([A-Z])/g, '$1-$2').replace(/_/g, '-');
const OPENS = /(?:mailto|tel|sms):|\bwa\.me\/|\bt\.me\//i;

// Words that promise somebody got the answer. A "not" or "nothing" just before them says the opposite.
const PROMISES = [
  /\b(?:we(?:'|’|\\')?(?:ll| will)|i(?:'|’|\\')?ll) (?:save|keep|reserve|hold) you\b/i, /\bwe(?:'|’|\\')?(?:ll| will) (?:be in touch|get back to you|contact you)\b/i,
  /(?<!\b(?:not|nothing|never|no)\b.{0,24})\b(?:been|was|is|successfully|message|rsvp|reply|response|booking|form) (?:sent|saved|received|recorded|submitted|confirmed)\b/i,
  /(?<!не |нічого )(?:надіслано|відправлено|збережено|отримано)(?!\p{L})/iu, /(?<!nicht |nichts )(?:gesendet|gespeichert|übermittelt|erhalten)(?!\p{L})/iu,
  /(?<!niet |niets )\b(?:verzonden|verstuurd|opgeslagen|ontvangen)\b/i, /(?<!pas |rien )(?:envoyée?|enregistrée?|bien reçue?)(?!\p{L})/iu,
  /(?<!no |nada )(?:(?:ha sido|fue|se ha) (?:enviad|guardad|recibid)[oa]|(?:mensaje|formulario|respuesta) enviad[oa])(?!\p{L})/iu, /(?<!ikke |intet |ingenting )\b(?:er sendt|er gemt|er modtaget)\b/i,
  /(?:gönderildi|kaydedildi|alındı)(?!\p{L})/iu, /(?:送信(?:しました|されました|完了)|受け付けました|保存しました)/, /(?:已(?:发送|提交|保存|收到)|提交成功|发送成功)/,
  /(?:भेज दिया|सहेज लिया|भेजा गया|मिल गया)/, /(?:تم (?:الإرسال|إرسال|الحفظ|حفظ|استلام))/,
];

// { asks, opens, noted, promise } of a page.
export async function formFacts(html) {
  const facts = { asks: false, opens: false, noted: false, promise: '' };
  let submits = false, text = '', depth = 0;
  const attr = (el, name) => { if (OPENS.test(el.getAttribute(name) || '')) facts.opens = true; };
  await new HTMLRewriter()
    .on('form', { element(el) { submits = true; attr(el, 'action'); } })
    .on('button', { element() { submits = true; } })
    .on('input,textarea,select', { element(el) {
      const type = (el.getAttribute('type') || '').toLowerCase();
      if (['hidden', 'search', 'range', 'color'].includes(type)) return;
      if (['submit', 'image'].includes(type)) submits = true;
      else if (el.tagName === 'textarea' ? /message|comment|contact/i.test(words(el)) : type === 'email' || type === 'tel' || ASKS.test(words(el))) facts.asks = true;
    } })
    .on(`[${NOTE_ATTR}]`, { element(el) {
      if (el.hasAttribute('hidden') || /display\s*:\s*none/i.test(el.getAttribute('style') || '')) return;
      depth++; el.onEndTag(() => { depth--; });
    }, text(t) { if (depth && t.text.trim()) facts.noted = true; } })
    .on('script:not([src])', { text(t) { text += t.text; } })
    .on('body', { text(t) { if (!depth) text += t.text; } })
    .transform(new Response(String(html))).arrayBuffer();
  if (!submits) facts.asks = false;
  if (/(?:location|open|href)[^;\n]{0,80}(?:mailto|tel|sms):|(?:mailto|sms):[^"'`]*["'`$]|\bwa\.me\//i.test(text)) facts.opens = true;
  facts.promise = PROMISES.map((p) => p.exec(text)?.[0]).find(Boolean) || '';
  return facts;
}

// What the model has to change before the page goes out, or ''.
export async function pretendFormError(html) {
  const f = await formFacts(html);
  if (!f.asks || (f.opens || f.noted) && !f.promise) return '';
  const promise = f.promise ? ` It also says "${f.promise}", which is not true: take that out.` : '';
  return `the form on this page sends its answers nowhere, because a published page can call no server.${promise} When the user gave an email address or a phone number for the answers, open it with the answers filled in (location.href = 'mailto:...?subject=...&body=' + encodeURIComponent(...), or tel: or sms:) and say on the page that the visitor still has to press Send there. Otherwise put a visible line right above the submit button, in the language of the page: <p ${NOTE_ATTR}>${NOTE.en}</p>, and after a submit show only a thank-you that promises nothing. Show a message next to an empty required field. Then publish again`;
}

// The last word when the model did not add the note: chat writes it under the first form, or at the end of the page.
export async function withFormNote(html, lang = '') {
  const f = await formFacts(html);
  if (!f.asks || f.noted || f.opens) return html;
  const code = (/<html\b[^>]*\blang\s*=\s*["']?([a-z]{2})/i.exec(String(html).slice(0, 2000))?.[1] || lang || 'en').toLowerCase();
  const note = `<p ${NOTE_ATTR} style="margin:12px 0;font-size:14px">${NOTE[code] || NOTE.en}</p>`;
  let done = false;
  const put = (el) => { if (!done) { done = true; el.append(note, { html: true }); } };
  const once = await new HTMLRewriter().on('form', { element: put }).transform(new Response(String(html))).text();
  return done ? once : new HTMLRewriter().on('body', { element: put }).transform(new Response(String(html))).text();
}
