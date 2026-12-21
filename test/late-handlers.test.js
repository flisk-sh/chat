import { test, expect } from 'bun:test';
import { lateHandlerError } from '../src/loop.js';

const page = (script, body = '<div id="products"></div><button id="checkout" disabled>Checkout</button>') => `<html><body>${body}<script>${script}</script></body></html>`;

const dead = `
const products = [{ n: 'Candle', p: 9 }];
let cart = 0;
function renderProducts() {
  document.getElementById('products').innerHTML = products.map((x) => '<button class="add">Add</button>').join('');
}
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.add').forEach((btn) => btn.addEventListener('click', () => { cart++; }));
  renderProducts();
});`;

test('handlers attached before the buttons exist are refused (#760)', async () => {
  expect(await lateHandlerError(page(dead))).toContain('.add');
  expect(await lateHandlerError(page(dead))).toContain('renderProducts()');
});

test('handlers attached after rendering, by delegation, or to buttons in the markup are fine', async () => {
  const after = dead.replace("  document.querySelectorAll('.add').forEach((btn) => btn.addEventListener('click', () => { cart++; }));\n  renderProducts();", "  renderProducts();\n  document.querySelectorAll('.add').forEach((btn) => btn.addEventListener('click', () => { cart++; }));");
  expect(await lateHandlerError(page(after))).toBe('');
  const delegated = dead.replace("document.querySelectorAll('.add').forEach((btn) => btn.addEventListener('click', () => { cart++; }));", "document.getElementById('products').addEventListener('click', () => { cart++; });");
  expect(await lateHandlerError(page(delegated))).toBe('');
  expect(await lateHandlerError(page(dead, '<button class="add">Add</button>'))).toBe('');
});
