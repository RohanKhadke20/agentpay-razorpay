# 🤖 AgentPay Razorpay

<div align="center">

[![Next.js 14](https://img.shields.io/badge/Next.js-14.2-black?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![Google Gemini](https://img.shields.io/badge/Google%20Gemini-AI%20Function%20Calling-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://aistudio.google.com/)
[![Razorpay](https://img.shields.io/badge/Razorpay-Payments%20SDK-0C2340?style=for-the-badge&logo=razorpay&logoColor=white)](https://razorpay.com/)
[![Prisma ORM](https://img.shields.io/badge/Prisma-6.19-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg?style=for-the-badge)](LICENSE)

**Autonomous AI Agent Payment Orchestration Protocol with Cryptographic Webhook Verification**

[Quick Start](#-quick-start-guide) &bull; [Sequence Flow](#-transaction-sequence-flow) &bull; [Architecture](#-key-architectural-features) &bull; [Contributing](#-contributing)

</div>

---

## 🌟 Overview

**AgentPay Razorpay** provides an autonomous financial execution and payment settlement layer for AI agents. Powered by **Google Gemini AI Function Calling** and **Razorpay Payments API**, it bridges conversational agent reasoning with verifiable financial transactions, zero-trust cryptographic signature validation, and persistent transaction ledgers.

---

## 🔄 Transaction Sequence Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Frontend as AgentPay Dashboard (Next.js 14)
    participant AgentRoute as /api/agent/interact
    participant Gemini as Google Gemini AI (Function Calling)
    participant Broker as Payment Broker
    participant Razorpay as Razorpay Payments API
    participant Webhook as /api/webhooks/razorpay
    participant DB as SQLite / Prisma Ledger

    User->>Frontend: "Purchase 2 Quantum Units for Node 4"
    Frontend->>AgentRoute: POST natural language prompt
    AgentRoute->>Gemini: Stream intent + declare tool definitions
    Gemini-->>AgentRoute: Tool Call: createPaymentOrder(qty=2, item='Quantum Units')
    AgentRoute->>Broker: Validate catalog price & stock
    Broker->>Razorpay: orders.create({ amount: 19900, currency: 'INR' })
    Razorpay-->>Broker: Order ID: order_N91xYk...
    Broker->>DB: INSERT INTO Order (status='CREATED')
    Broker-->>Frontend: Return Order ID & Checkout Payload
    Frontend->>User: Launch Razorpay Modal (UPI / Card)
    User->>Razorpay: Complete authorization
    Razorpay->>Webhook: POST payment.captured + HMAC Signature
    Webhook->>Webhook: Cryptographic SHA-256 verification
    Webhook->>DB: UPDATE Order SET status='PAID'
    Webhook-->>Frontend: Event Confirmation
    Frontend->>User: "Payment Confirmed! Ledger Updated."
```

---

## 🚀 Key Architectural Features

- **🧠 Google Gemini Function Calling**: Dynamic natural language parsing into strongly typed tool payloads (`createPaymentOrder`).
- **💳 Deterministic Razorpay Orders**: Automated order creation with currency normalization and checkout modal integration.
- **🔐 Cryptographic HMAC Verification**: Zero-trust webhook validation verifying SHA-256 signatures against replay and spoofing attacks.
- **📊 Real-Time Transaction Ledger**: Persistent SQLite storage managed with **Prisma ORM** maintaining complete audit records of agent decisions.
- **🧪 Zero-Friction Test Script**: Built-in test runner (`npx tsx scripts/test-agent.ts`) allowing complete simulation without live cards.

---

## 📂 Repository Structure

```text
agentpay-razorpay/
├── app/
│   ├── api/
│   │   ├── agent/interact/    # AI Agent Gemini invocation & tool calling endpoint
│   │   └── webhooks/razorpay/ # Cryptographic webhook verification & order fulfillment
│   ├── layout.tsx             # Root layout & theme providers
│   ├── page.tsx               # Main AgentPay Operations Dashboard
│   └── globals.css            # Tailwind styling & animations
├── components/                # Modular UI primitives, modals, & ledger views
├── prisma/
│   ├── schema.prisma          # Relational database models (Order, Transaction, WebhookLog)
│   └── dev.db                 # Local SQLite database
├── lib/                       # Razorpay client & Gemini AI configurations
├── scripts/                   # Headless test scripts (test-agent.ts)
├── .env.example               # Sanitized environment configuration template
├── LICENSE                    # MIT Open-Source License
├── CONTRIBUTING.md            # Contributor guidelines
└── README.md                  # Project documentation
```

---

## 🏃 Quick Start Guide

### 1. Installation
```bash
git clone https://github.com/RohanKhadke20/agentpay-razorpay.git
cd agentpay-razorpay
npm install
```

### 2. Environment Configuration
```bash
cp .env.example .env.local
```

Edit `.env.local` with your developer keys:
```env
GEMINI_API_KEY=your_gemini_api_key
RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_KEY_SECRET=your_razorpay_secret
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
DATABASE_URL="file:./dev.db"
```

### 3. Database Initialization
```bash
npx prisma generate
npx prisma db push
```

### 4. Running Locally
```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) to interact with the autonomous payment agent.

---

## 📜 License & Community

- Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for details.
- Review [`CONTRIBUTING.md`](CONTRIBUTING.md) for contribution guidelines.
