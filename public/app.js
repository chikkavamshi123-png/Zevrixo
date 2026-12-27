const defaultProducts = [
  { id: 'wash', name: 'pH Neutral Car Wash Shampoo, 1 L', category: 'Car care', price: 499, visual: '✦', color: '#dce8df', image: 'assets/car-care-kit.jpg' },
  { id: 'freshener', name: 'Long Lasting Helmet & Car Freshener', category: 'Accessories', price: 349, visual: '◉', color: '#eee1c6' },
  { id: 'microfiber', name: 'Ultra Plush Microfiber Towel Set', category: 'Car care', price: 599, visual: '≋', color: '#d9e0ed', image: 'assets/car-care-kit.jpg' },
  { id: 'holder', name: '360° Magnetic Phone Mount', category: 'Accessories', price: 799, visual: '⌾', color: '#e7d6cf' },
  { id: 'tyre', name: 'Bike Chain Clean & Lube Kit', category: 'Bike care', price: 649, visual: '◒', color: '#d3dfdf' },
  { id: 'organizer', name: 'Premium Seat-back Car Organizer', category: 'Accessories', price: 899, visual: '▤', color: '#e4ddcb' }
];

function storageGet(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || fallback); } catch (_) { return JSON.parse(fallback); }
}
function storageSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* The store still works for this page session. */ }
}
const uploadedProducts = storageGet('drivecare-products', '[]');
let products = [...defaultProducts, ...uploadedProducts];

let cart = storageGet('drivecare-cart', '[]').filter(item => products.some(product => product.id === item.id));
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const productsEl = document.querySelector('#products');
const cartEl = document.querySelector('#cart');
const backdrop = document.querySelector('#backdrop');
const customerDialog = document.querySelector('#customer-dialog');
document.title = 'Zevrixo — Car & bike accessories';
document.querySelectorAll('.brand > span').forEach(logo => {
  logo.innerHTML = '<svg viewBox="0 0 32 32" width="24" height="24" aria-label="Zevrixo logo" role="img"><path d="M7 8h18L8 24h17" fill="none" stroke="#111820" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 13h7M18 19h7" fill="none" stroke="#111820" stroke-width="1.6" stroke-linecap="round" opacity=".72"/></svg>';
  logo.style.cssText = 'width:32px;height:32px;display:grid;place-items:center;border-radius:8px;background:#ffad21';
});
document.querySelectorAll('.brand strong').forEach(name => { name.innerHTML = 'zev<span>rixo</span>'; });
document.querySelector('.hero-kicker').textContent = 'ZEVRIXO GARAGE SALE';
document.querySelector('.navigation strong').textContent = 'Zevrixo Garage Sale — up to 35% off';

let sortByPrice = false;
function renderProducts(list = products) {
  const visibleProducts = [...list].sort((a, b) => sortByPrice ? a.price - b.price : 0);
  productsEl.innerHTML = visibleProducts.length ? visibleProducts.map(product => `<article class="product"><div class="product-art" style="--product-color:${product.color}">${product.image ? `<img src="${product.image}" alt="${product.name}" />` : `<span>${product.visual}</span>`}<small>ZEVRIXO</small></div><p>${product.category}</p><h3>${product.name}</h3><div><b>${money.format(product.price)}</b><button data-product="${product.id}" class="add-product" aria-label="Add ${product.name} to cart">+</button></div></article>`).join('') : '<p class="no-products">No products match those filters yet.</p>';
}
renderProducts();
async function loadLiveProducts() {
  try {
    const response = await fetch('/api/products');
    const managedProducts = await response.json();
    if (response.ok && Array.isArray(managedProducts) && managedProducts.length) { products = managedProducts; renderProducts(); renderCart(); }
  } catch (_) { /* Opening the local preview still shows the built-in catalogue. */ }
}
loadLiveProducts();
productsEl.addEventListener('click', event => { const id = event.target.dataset.product; if (id) addToCart(id); });

function addToCart(id) { const found = cart.find(item => item.id === id); if (found) found.quantity += 1; else cart.push({ id, quantity: 1 }); saveAndRender(); openCart(); }
function changeQuantity(id, change) { const item = cart.find(entry => entry.id === id); item.quantity += change; if (item.quantity <= 0) cart = cart.filter(entry => entry.id !== id); saveAndRender(); }
function saveAndRender() { storageSet('drivecare-cart', cart); renderCart(); }
function renderCart() {
  const items = cart.map(item => ({ ...products.find(product => product.id === item.id), quantity: item.quantity }));
  const count = items.reduce((total, item) => total + item.quantity, 0); const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  document.querySelector('#cart-count').textContent = count; document.querySelector('#subtotal').textContent = money.format(total); document.querySelector('#checkout').disabled = !items.length;
  cartEl.querySelector('#cart-items').innerHTML = items.length ? items.map(item => `<div class="cart-item"><div class="cart-icon" style="--product-color:${item.color}">${item.visual}</div><div><h3>${item.name}</h3><p>${money.format(item.price)}</p><div class="quantity"><button data-change="-1" data-id="${item.id}">−</button><span>${item.quantity}</span><button data-change="1" data-id="${item.id}">+</button></div></div><b>${money.format(item.price * item.quantity)}</b></div>`).join('') : '<p class="empty-cart">Your cart is waiting for its first upgrade.</p>';
}
cartEl.querySelector('#cart-items').addEventListener('click', event => { if (event.target.dataset.id) changeQuantity(event.target.dataset.id, Number(event.target.dataset.change)); });
function openCart() { cartEl.classList.add('open'); backdrop.classList.add('show'); cartEl.setAttribute('aria-hidden', 'false'); }
function closeCart() { cartEl.classList.remove('open'); backdrop.classList.remove('show'); cartEl.setAttribute('aria-hidden', 'true'); }
document.querySelector('#open-cart').onclick = openCart; document.querySelector('#close-cart').onclick = closeCart; backdrop.onclick = closeCart;
document.querySelector('#search-form').addEventListener('submit', event => {
  event.preventDefault();
  const query = document.querySelector('#search-input').value.trim().toLowerCase();
  if (!query) return document.querySelector('#shop').scrollIntoView({ behavior: 'smooth' });
  renderProducts(products.filter(product => `${product.name} ${product.category}`.toLowerCase().includes(query)));
  document.querySelector('#shop').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
function applyFilters() {
  const checked = [...document.querySelectorAll('[data-filter]:checked')].map(input => input.dataset.filter);
  if (checked.includes('all') || !checked.length) return renderProducts(products);
  const categories = checked.filter(value => value === 'car-care' || value === 'bike-care' || value === 'accessories');
  const prices = checked.filter(value => value.includes('500') || value === 'above-1000');
  renderProducts(products.filter(product => {
    const categoryMatch = !categories.length || categories.includes(product.category.toLowerCase().replace(' ', '-'));
    const priceMatch = !prices.length || (prices.includes('under-500') && product.price < 500) || (prices.includes('500-1000') && product.price >= 500 && product.price <= 1000) || (prices.includes('above-1000') && product.price > 1000);
    return categoryMatch && priceMatch;
  }));
}
document.querySelectorAll('[data-filter]').forEach(input => input.addEventListener('change', event => {
  if (event.target.dataset.filter === 'all' && event.target.checked) document.querySelectorAll('[data-filter]:not([data-filter="all"])').forEach(other => { other.checked = false; });
  if (event.target.dataset.filter !== 'all' && event.target.checked) document.querySelector('[data-filter="all"]').checked = false;
  applyFilters();
}));
document.querySelector('#sort-button').addEventListener('click', event => {
  sortByPrice = !sortByPrice;
  event.currentTarget.textContent = sortByPrice ? 'Sort: Price low to high ▴' : 'Sort: Featured ▾';
  applyFilters();
});
document.querySelector('#checkout').onclick = () => customerDialog.showModal();

document.querySelector('#customer-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget); const total = cart.reduce((sum, item) => sum + products.find(product => product.id === item.id).price * item.quantity, 0);
  const payButton = document.querySelector('#pay-button'); const error = document.querySelector('#form-error'); error.textContent = ''; payButton.disabled = true; payButton.textContent = 'Preparing secure checkout…';
  try {
    const response = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: total, customer: Object.fromEntries(form) }) });
    const order = await response.json(); if (!response.ok) throw new Error(order.message);
    const cashfree = Cashfree({ mode: 'sandbox' });
    cashfree.checkout({ paymentSessionId: order.paymentSessionId, redirectTarget: '_self' });
  } catch (exception) { error.textContent = exception.message || 'Checkout could not start. Please try again.'; payButton.disabled = false; payButton.textContent = 'Continue to payment'; }
});

async function showPaymentResult() {
  const orderId = new URLSearchParams(location.search).get('order_id'); if (!orderId) return;
  try { const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}`); const order = await response.json(); if (order.status === 'PAID') { cart = []; saveAndRender(); alert('Payment received — thank you for your order!'); history.replaceState({}, '', '/'); } else { alert(`Payment status: ${order.status}. Your order will only be confirmed after payment is successful.`); } } catch (_) { alert('We could not confirm the payment yet. Please contact support with your order ID: ' + orderId); }
}
renderCart(); showPaymentResult();
