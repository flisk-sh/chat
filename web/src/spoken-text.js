import {linkWords, splitUi, uiToText} from '../../src/openui-text.js';

// Line breaks and the code block after them, or a code block alone. The breaks are taken whole with or without a block after them: a pattern
// that needs the block tries again from each of them.
const BLOCK = /(?:\r\n*|\n+)(```[\s\S]*?```\r?\n*)?|(```[\s\S]*?```\r?\n*)/g;

// Turns Markdown, code and links into plain spoken words. An interface is read as its words; one still being written is
// not read at all.
export function spokenText(text) {
  return splitUi(text || '')
    .map((p) => (p.type === 'md' ? p.text : p.closed ? uiToText(p.code) : ''))
    .filter(Boolean)
    .join('\n\n')
    .replace(BLOCK, (all, after, alone) => (after || alone ? ' ' : all))
    .replace(/!\[([^\]]*)(?:\](?:\([^)]+(\)|$))?|$)/g, linkWords)
    .replace(/\[([^\]]+)(?:\](?:\([^)]+(\)|$))?|$)/g, linkWords)
    .replace(/https?:\/\/\S+/g, ' link ')
    .replace(/[*_#>|`~]/g, ' ')
    .replace(/\r?\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .replace(/([.!?…]) *\. +/g, '$1 ')
    .trim()
    .slice(0, 3000);
}
