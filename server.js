const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

loadEnvironment();

const port = Number(process.env.PORT || 3000);
const publicDir = path.join(__dirname, 'public');
const productDataPath = path.join(__dirname, 'data', 'products.json');
const orders = new Map();
const cashfreeBaseUrl = process.env.CASHFREE_ENV === 'production'
  ? 'https://api.cashfree.com'
  : 'https://sandbox.cashfree.com';

function readProducts() {
  try { return JSON.parse(fs.readFileSync(productDataPath, 'utf8')); } catch (_) { return []; }
}
function writeProducts(products) {
  fs.mkdirSync(path.dirname(productDataPath), { recursive: true });
  fs.writeFileSync(productDataPath, JSON.stringify(products, null, 2));
}
function sessionSecret() { return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD || ''; }
function sign(value) { return crypto.createHmac('sha256', sessionSecret()).update(value).digest('base64url'); }
function cookieValue(request, name) { return (request.headers.cookie || '').split(';').map(item => item.trim()).find(item => item.startsWith(`${name}=`))?.slice(name.length + 1); }
function isAdmin(request) {
  const token = cookieValue(request, 'drivecare_admin');
  if (!token || !sessionSecret()) return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature || signature.length !== sign(payload).length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(sign(payload)))) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).expiresAt > Date.now(); } catch (_) { return false; }
}
function adminCookie(response) {
  const payload = Buffer.from(JSON.stringify({ expiresAt: Date.now() + 8 * 60 * 60 * 1000 })).toString('base64url');
  response.setHeader('Set-Cookie', `drivecare_admin=${payload}.${sign(payload)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800`);
}

function loadEnvironment() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}

function sendJson(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', chunk => { body += chunk; if (body.length > 1200000) request.destroy(); });
    request.on('end', () => resolve(body));
    request.on('error', reject);
  });
}

function uniqueOrderId() {
  return `dc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

async function createCashfreeOrder(payload) {
  const response = await fetch(`${cashfreeBaseUrl}/pg/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-client-id': process.env.CASHFREE_CLIENT_ID,
      'x-client-secret': process.env.CASHFREE_CLIENT_SECRET,
      'x-api-version': '2025-01-01',
      'x-request-id': crypto.randomUUID()
    },
    body: JSON.stringify(payload)
  });
  const responseData = await response.json();
  if (!response.ok) throw new Error(responseData.message || 'Cashfree could not create this order.');
  return responseData;
}

async function getCashfreeOrder(orderId) {
  const response = await fetch(`${cashfreeBaseUrl}/pg/orders/${encodeURIComponent(orderId)}`, {
    headers: {
      'x-client-id': process.env.CASHFREE_CLIENT_ID,
      'x-client-secret': process.env.CASHFREE_CLIENT_SECRET,
      'x-api-version': '2025-01-01'
    }
  });
  const responseData = await response.json();
  if (!response.ok) throw new Error(responseData.message || 'Cashfree could not verify this order.');
  return responseData;
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);
  try {
    if (request.method === 'GET' && url.pathname === '/api/products') return sendJson(response, 200, readProducts());
    if (request.method === 'GET' && url.pathname === '/api/admin/session') return sendJson(response, 200, { authenticated: isAdmin(request) });
    if (request.method === 'POST' && url.pathname === '/api/admin/login') {
      const { password } = JSON.parse(await readBody(request));
      if (!process.env.ADMIN_PASSWORD || !sessionSecret()) return sendJson(response, 503, { message: 'Admin login is not configured yet.' });
      const expected = Buffer.from(process.env.ADMIN_PASSWORD);
      const received = Buffer.from(String(password || ''));
      if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) return sendJson(response, 401, { message: 'Incorrect password.' });
      adminCookie(response); return sendJson(response, 200, { authenticated: true });
    }
    if (request.method === 'POST' && url.pathname === '/api/admin/logout') { response.setHeader('Set-Cookie', 'drivecare_admin=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); return sendJson(response, 200, { authenticated: false }); }
    if (url.pathname.startsWith('/api/admin/products')) {
      if (!isAdmin(request)) return sendJson(response, 401, { message: 'Please sign in to manage products.' });
      const products = readProducts();
      if (request.method === 'GET') return sendJson(response, 200, products);
      if (request.method === 'POST') {
        const product = JSON.parse(await readBody(request));
        if (!product.name || !Number.isFinite(Number(product.price))) return sendJson(response, 400, { message: 'Product name and price are required.' });
        const newProduct = { id: `product_${crypto.randomUUID()}`, name: String(product.name).slice(0, 100), price: Number(product.price), category: ['Car care', 'Bike care', 'Accessories'].includes(product.category) ? product.category : 'Accessories', color: /^#[0-9a-f]{6}$/i.test(product.color || '') ? product.color : '#dce8df', image: String(product.image || '').slice(0, 900000), visual: '✦' };
        products.push(newProduct); writeProducts(products); return sendJson(response, 201, newProduct);
      }
      const id = decodeURIComponent(url.pathname.slice('/api/admin/products/'.length));
      const index = products.findIndex(product => product.id === id);
      if (index < 0) return sendJson(response, 404, { message: 'Product not found.' });
      if (request.method === 'PUT') { const update = JSON.parse(await readBody(request)); products[index] = { ...products[index], name: String(update.name || products[index].name).slice(0, 100), price: Number.isFinite(Number(update.price)) ? Number(update.price) : products[index].price, category: ['Car care', 'Bike care', 'Accessories'].includes(update.category) ? update.category : products[index].category, color: /^#[0-9a-f]{6}$/i.test(update.color || '') ? update.color : products[index].color, image: String(update.image || products[index].image || '').slice(0, 900000) }; writeProducts(products); return sendJson(response, 200, products[index]); }
      if (request.method === 'DELETE') { products.splice(index, 1); writeProducts(products); return sendJson(response, 200, { deleted: true }); }
      return sendJson(response, 405, { message: 'Method not allowed.' });
    }
    if (request.method === 'POST' && url.pathname === '/api/orders') {
      if (!process.env.CASHFREE_CLIENT_ID || !process.env.CASHFREE_CLIENT_SECRET) {
        return sendJson(response, 503, { message: 'Payment setup is incomplete. Add Cashfree sandbox keys to .env first.' });
      }
      const { amount, customer } = JSON.parse(await readBody(request));
      const total = Number(amount);
      if (!Number.isFinite(total) || total < 1 || total > 500000) return sendJson(response, 400, { message: 'Invalid order total.' });
      if (!customer?.name || !/^\S+@\S+\.\S+$/.test(customer.email) || !/^\d{10}$/.test(customer.phone || '')) {
        return sendJson(response, 400, { message: 'Enter your name, email and a valid 10-digit mobile number.' });
      }

      const orderId = uniqueOrderId();
      const publicUrl = (process.env.PUBLIC_URL || `http://${request.headers.host}`).replace(/\/$/, '');
      const cashfreeOrder = await createCashfreeOrder({
        order_id: orderId,
        order_amount: total,
        order_currency: 'INR',
        customer_details: {
          customer_id: `customer_${crypto.createHash('sha256').update(customer.email).digest('hex').slice(0, 18)}`,
          customer_name: customer.name.slice(0, 100),
          customer_email: customer.email,
          customer_phone: customer.phone
        },
        order_meta: {
          return_url: `${publicUrl}/?order_id={order_id}`,
          notify_url: `${publicUrl}/api/cashfree/webhook`
        },
        order_note: 'DriveCare store purchase'
      });
      orders.set(orderId, { customer, amount: total, createdAt: new Date().toISOString() });
      return sendJson(response, 201, { orderId, paymentSessionId: cashfreeOrder.payment_session_id });
    }

    if (request.method === 'GET' && url.pathname.startsWith('/api/orders/')) {
      const orderId = decodeURIComponent(url.pathname.slice('/api/orders/'.length));
      const order = await getCashfreeOrder(orderId);
      return sendJson(response, 200, { orderId, status: order.order_status, amount: order.order_amount });
    }

    if (request.method === 'POST' && url.pathname === '/api/cashfree/webhook') {
      // Persist to a database before fulfilling an order in production. Webhooks are an additional signal;
      // use the verified GET /pg/orders/{order_id} status before shipping any product.
      const rawBody = await readBody(request);
      const timestamp = request.headers['x-webhook-timestamp'];
      const signature = request.headers['x-webhook-signature'];
      if (process.env.CASHFREE_WEBHOOK_SECRET && (!timestamp || !signature)) return sendJson(response, 401, { message: 'Missing webhook signature.' });
      if (process.env.CASHFREE_WEBHOOK_SECRET) {
        const expected = crypto.createHmac('sha256', process.env.CASHFREE_WEBHOOK_SECRET).update(timestamp + rawBody).digest('base64');
        const expectedBuffer = Buffer.from(expected);
        const signatureBuffer = Buffer.from(signature);
        if (expectedBuffer.length !== signatureBuffer.length || !crypto.timingSafeEqual(expectedBuffer, signatureBuffer)) return sendJson(response, 401, { message: 'Invalid webhook signature.' });
      }
      return sendJson(response, 200, { received: true });
    }

    if (request.method === 'GET') {
      const requested = url.pathname === '/' ? 'index.html' : url.pathname === '/admin' ? 'admin.html' : url.pathname.slice(1);
      const filePath = path.resolve(publicDir, requested);
      if (!filePath.startsWith(publicDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) return sendJson(response, 404, { message: 'Not found' });
      const extension = path.extname(filePath);
      const contentType = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8' }[extension] || 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': contentType });
      return fs.createReadStream(filePath).pipe(response);
    }
    sendJson(response, 405, { message: 'Method not allowed' });
  } catch (error) {
    console.error(error);
    sendJson(response, 500, { message: error.message || 'Something went wrong. Please try again.' });
  }
});

server.listen(port, '0.0.0.0', () => console.log(`DriveCare is running at http://localhost:${port}`));
