// docs/adr/0024: a published page says when it ends before the event it is about, and its form never pretends to send.
import { describe, expect, test } from 'bun:test';
import { pretendFormError, withFormNote } from '../src/form-note.js';
import { endsBefore, eventDay } from '../web/src/event-day.js';
import { runTask } from '../src/loop.js';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const page = (body, script = '') => `<!doctype html><html lang="de"><body>${body}<script>${script}</script></body></html>`;
const RSVP = '<form id="rsvp"><input name="guest" required><button>Senden</button></form>';

describe('the day of the event', () => {
  test('is read in every language of chat', () => {
    for (const t of ['a party on 20 December 2026 at 18:00', 'Dec 20', 'December 20th, 2026', 'на 20 грудня', '20. Dezember', 'le 20 décembre', 'el 20 de diciembre de 2026', '20 december', '20 Aralık', '2026年12月20日', '12月20日', '٢٠ ديسمبر ٢٠٢٦', '20 दिसंबर', '20.12.2026', '12/20/2026', '2026-12-20']) {
      expect(eventDay(t, NOW)?.toDateString(), t).toBe('Sun Dec 20 2026');
    }
  });
  test('a past day, a day far away without a year, and a date that can be read two ways are not used', () => {
    for (const t of ['built 3 March 2020', 'born 3 March 1990', 'May 5, 1987', 'open since 5 October', '12/05/2027', 'version 1.2.2026', 'the December 2026 menu', '31 February 2027', '']) expect(eventDay(t, NOW), t).toBeNull();
  });
  test('a page that ends on or after the day needs no word', () => {
    const day = new Date(2026, 11, 20), at = (d) => new Date(2026, 11, d, 12).getTime();
    expect(endsBefore(day, at(9))).toBe(day);
    expect(endsBefore(day, at(20))).toBe(day); // gone at noon of the day itself
    expect(endsBefore(day, at(21))).toBeNull();
    expect(endsBefore(day, null)).toBeNull(); // kept with no end
    expect(endsBefore(null, at(9))).toBeNull();
  });
});

describe('a form on a published page', () => {
  test('without an address or a note goes back to the model, with the false promise named', async () => {
    expect(await pretendFormError(page(RSVP, "out.textContent = `Thank you! We'll save you a seat.`"))).toContain(`"We'll save you"`);
    expect(await pretendFormError(page('<input type="email"><button>OK</button>'))).toContain('data-form-note');
  });
  test('is fine when it opens the mail, or says that it is an example', async () => {
    for (const html of [
      page(RSVP, "location.href = 'mailto:anna@example.com?body=' + encodeURIComponent(name)"),
      page('<form action="mailto:anna@example.com"><input name="email"><button>OK</button></form>'),
      page('<p data-form-note>Dieses Formular ist ein Beispiel. Es sendet nichts.</p>' + RSVP, "out.textContent = 'Danke!'"),
    ]) expect(await pretendFormError(html), html).toBe('');
  });
  test('a hidden or empty note does not count', async () => {
    for (const note of ['<p data-form-note hidden>Example</p>', '<p data-form-note style="display:none">Example</p>', '<p data-form-note></p>']) expect(await pretendFormError(page(note + RSVP)), note).not.toBe('');
  });
  test('promises are found in other languages, and their opposite is not one', async () => {
    const noted = '<p data-form-note>x</p>' + RSVP;
    for (const said of ['Your RSVP was sent!', 'Дякуємо, відповідь надіслано!', 'Nachricht gesendet', 'Message envoyé', 'Mensaje enviado', 'Bericht verzonden', 'Mesajınız gönderildi', '送信しました', '提交成功', 'تم الإرسال']) expect(await pretendFormError(page(noted, `out.textContent='${said}'`)), said).toContain('not true');
    for (const said of ['Nothing was sent.', 'Нічого не надіслано', 'Es wurde nichts gesendet', 'Danke, Anna!']) expect(await pretendFormError(page(noted, `out.textContent='${said}'`)), said).toBe('');
  });
  test('a calculator, a search box and a page without a form are left alone', async () => {
    for (const html of [page('<form><input name="amount" type="number"><button>Count</button></form>'), page('<input type="search" name="contact"><button>Go</button>'), page('<h1>Email us</h1><p>Add your email here</p>')]) {
      expect(await pretendFormError(html), html).toBe('');
      expect(await withFormNote(html)).toBe(html);
    }
  });
  test('chat writes the note itself when the model did not, in the language of the page', async () => {
    const out = await withFormNote(page(RSVP));
    expect(out).toContain('Es sendet nichts.</p></form>');
    expect(await withFormNote(out)).toBe(out);
  });
  test('the model gets one chance, then the page goes out with the note', async () => {
    const path = '~/site/index.html', published = [];
    const replies = [{ publish: path }, { publish: path }, { say: 'Published' }].map((r) => JSON.stringify(r));
    const r = await runTask({
      task: 'make a party invitation web page with an RSVP form',
      computer: { start: async () => ({ data: { id: 'p1', provider: 'upstash' } }), stop: async () => ({ data: {} }), read: async () => ({ data: { encoding: 'utf8', content: page(RSVP) } }), write: async () => ({ data: {} }) },
      model: async () => ({ text: replies.shift() }),
      publish: async (html) => (published.push(html), { url: 'https://chat.flisk.si/s/x' }),
    });
    expect(r.stats.errors).toBe(1);
    expect(published).toHaveLength(1);
    expect(published[0]).toContain('data-form-note');
  });
});
