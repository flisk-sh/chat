// What a homework question is (docs/adr/0007). No imports: the page and the server both use this file.
export const WAYS = ['solve', 'two', 'together'];
export const PHOTO_TYPE = /^image\/(png|jpeg|gif|webp)$/;

// JavaScript's \b knows only Latin letters, so the edges of a word are written out.
const word = (list) => new RegExp(`(?<![\\p{L}])(?:${list})`, 'iu');
const ASKS = [
  word('homework|worksheet|lab (?:report|work)|(?:solve|do|answer|complete|finish) (?:this|these|the|my|all|it|them|both|tasks?|exercises?|problems?|questions?|equations?)(?![\\p{L}])'),
  word("домашн|домашк|дз(?![\\p{L}])|лаборатор|розв['’ʼ]?яж|розв['’ʼ]?яз|виріши|вирішен|вирішит|рішення|порішай|завданн|задач|контрольн[аоу]|самостійн[аоу]"),
  word('реши(?![\\p{L}])|решите|решить|решени|задани|порешай'),
];

export const asksHomework = (text) => ASKS.some((re) => re.test(String(text || '').slice(0, 2000)));
