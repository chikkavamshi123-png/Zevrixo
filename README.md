# DriveCare store

A starter storefront for automotive accessories and car-care products. It includes a shopping cart and Cashfree's hosted checkout flow.

## Before taking payments

1. Create a Cashfree merchant account and complete its required business verification.
2. Copy `.env.example` to `.env` and add your **sandbox** Cashfree App ID and Secret Key. Keep these keys private.
3. Set `PUBLIC_URL` to the public HTTPS address of the website before testing returns or webhooks. `localhost` is fine only for viewing the store.
4. When you are ready to go live, set `CASHFREE_ENV=production`, use your production keys, and replace `cashfree.sandbox.js` in `public/index.html` with `cashfree.prod.js`.

The order is created on the server and is checked with Cashfree again after the customer returns. Do not ship products solely from the browser result. In a production launch, add a database for orders and use the verified webhook / order-status check before fulfillment.

## Store admin

Open `/admin` on the deployed site to sign in and manage products. Set `ADMIN_PASSWORD` and a long random `ADMIN_SESSION_SECRET` in your deployment settings before using it. The product manager can add, edit, remove, and attach a product photo.

Product data is stored in `data/products.json` by this starter. A public production store should use a database and object storage for product images; Render's local service storage may be replaced during redeploys unless you add persistent storage.

## Run locally

Install Node.js 18 or newer, then run `npm start` inside this folder and open `http://localhost:3000`.

## Publish at zevrixo.in with Render

1. Put this `drivecare-store` folder in a GitHub repository, then create a new Render Web Service from that repository. Render will use `render.yaml` to configure the service.
2. In Render, add the Cashfree sandbox keys as protected environment variables and set `PUBLIC_URL` to `https://zevrixo.in`.
3. In GoDaddy DNS, point the root domain and `www` subdomain to the custom-domain records Render gives you. Add `zevrixo.in` and `www.zevrixo.in` as custom domains in Render first.
4. After the website is live on HTTPS, set Cashfree's return and webhook URLs to `https://zevrixo.in/api/cashfree/webhook`, test with sandbox payments, then use production keys and set `CASHFREE_ENV=production`.
