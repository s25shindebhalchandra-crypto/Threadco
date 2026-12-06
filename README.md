# ThreadCo — Clothing E-Commerce Store

ThreadCo is a full-stack demo online clothing store for **Men**, **Women**, and **Kids**, built with **HTML, CSS, JavaScript, Bootstrap 5**, and a zero-dependency **Node.js** HTTP backend.

## Features

- **72-Product Catalog**: 24 products each for Men, Women, and Kids stored in `products.json` with local product photography in `images/products/`.
- **Interactive Filtering & Sorting**: Filter by category, price range, cloth/fabric, brand, and clothing type, and sort by featured, price (low-to-high / high-to-low), or name.
- **Shopping Cart & Checkout**: Persistent cart (`localStorage`), quantity controls, free shipping above ₹999 (₹79 below ₹999), first-order promo code `THREAD20` (20% off), and demo payment methods (UPI, Card, Net Banking, Cash on Delivery) with server-side price recalculation.
- **User & Admin Authentication**:
  - Salted `scrypt` password hashing and HMAC-SHA256 signed session tokens.
  - One-click **User Demo** and **Admin Demo** logins on `login.html`.
- **Admin Dashboard (`admin.html`)**: View store metrics (products, orders, revenue, users, messages), add or remove products, and review placed orders, registered users, and contact messages.
- **Contact Form**: Persists customer inquiries to `data/messages.json`.

## Demo Credentials

| Role | Email | Password | Redirects To |
| --- | --- | --- | --- |
| **User** | `user@threadco.in` | `User@1234` | `index.html` |
| **Admin** | `admin@threadco.in` | `Admin@1234` | `admin.html` |

## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+ recommended)

### Run the Server
```bash
npm start
```
The server runs at `http://localhost:3000` by default. To use a different port:
```bash
PORT=3001 node server.js
```

### Pages
- **Storefront:** `http://localhost:3000/`
- **Login / Register:** `http://localhost:3000/login.html`
- **Admin Dashboard:** `http://localhost:3000/admin.html`

## Project Structure

```text
├── admin.html          # Admin dashboard UI
├── admin.js            # Admin dashboard client logic
├── data/               # Runtime JSON storage (users, orders, messages, session secret)
├── images/products/    # Local product photographs
├── index.html          # Storefront homepage & checkout modal
├── login.html          # Login, registration & demo login page
├── login.js            # Auth form validation & API calls
├── main.js             # Storefront filtering, cart & checkout logic
├── package.json        # Project metadata and start script
├── products.json       # Product catalog (72 items)
├── server.js           # Node.js HTTP server, static routing & REST API
└── style.css           # Custom styling
```

## API Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/products` | Public | List products (optional `?category=men\|women\|kids`) |
| `POST` | `/api/register` | Public | Register a new customer account |
| `POST` | `/api/login` | Public | Authenticate user/admin and return a Bearer token |
| `POST` | `/api/contact` | Public | Submit a contact message |
| `POST` | `/api/orders` | Public | Validate and place an order (recalculates prices server-side) |
| `GET` | `/api/admin/overview` | Admin | Fetch store stats, orders, users, and messages |
| `POST` | `/api/admin/products` | Admin | Add a new product to `products.json` |
| `DELETE` | `/api/admin/products/:id` | Admin | Delete a product by ID |

## Authors

- **Bhalchandra Shinde**
- **Rudra Yenogle**

## License

ISC
