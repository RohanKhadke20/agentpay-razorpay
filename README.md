# 🤖 AgentPay Razorpay — Autonomous AI Agent Payment Orchestration

> An enterprise-grade integration framework empowering autonomous AI agents to negotiate, orchestrate, and settle real-time financial transactions via Razorpay and Google Gemini AI function calling.

---

## 🌟 Overview

As autonomous AI agents evolve from conversational assistants into economic actors that execute tasks independently (e.g., booking compute instances, purchasing API credits, fulfilling procurement requests), they require a secure, cryptographically verified payment execution layer.

**AgentPay Razorpay** provides an end-to-end payment gateway and AI agent interface built on **Next.js 14 (App Router)**, **Google Gemini 2.0 / 1.5 Pro Flash**, **Razorpay Payments SDK**, and **Prisma ORM**.

---

## 🚀 Key Architectural Features

- **🧠 Google Gemini Function Calling (`@google/genai`)**:
  - The AI agent dynamically parses natural language purchase requests, checks inventory, constructs order items, and executes the `createPaymentOrder` tool call autonomously.
- **💳 Razorpay Payment Gateway Integration**:
  - Automated Razorpay Order creation with currency normalization, itemized receipts, and deterministic checkout URLs.
  - Seamless frontend modal checkout execution with client callback handling.
- **🔐 Cryptographic Webhook Verification**:
  - HMAC SHA-256 signature validation on `/api/webhooks/razorpay` to prevent replay attacks and spoofed payment notifications.
- **📊 Real-Time Transaction Ledger**:
  - SQLite database orchestrated via **Prisma ORM** maintaining persistent audit trails of orders, agent actions, payment states (`CREATED`, `PAID`, `FAILED`), and webhook events.
- **🎨 Glassmorphic Cyber UI**:
  - Interactive dual-panel dashboard featuring live Agent Reasoning Streams, Terminal logs, and Order Cart breakdowns.

---

## 📁 Repository Structure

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
├── types/                     # TypeScript definitions
├── .env.example               # Sanitized environment configuration template
└── README.md                  # Project documentation
```

---

## 🛠️ Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 14 (App Router) + TypeScript |
| **AI Engine** | Google Gemini API (`@google/genai`) |
| **Payments** | Razorpay Node.js SDK + Razorpay Checkout JS |
| **Database & ORM** | SQLite + Prisma ORM |
| **Styling** | Tailwind CSS + Lucide React |

---

## 🏃 Quick Start Guide

### 1. Prerequisites
- Node.js 18+ installed
- Razorpay Test Account ([razorpay.com](https://razorpay.com/))
- Google AI Studio API Key ([aistudio.google.com](https://aistudio.google.com/))

### 2. Installation
```bash
git clone https://github.com/RohanKhadke20/agentpay-razorpay.git
cd agentpay-razorpay
npm install
```

### 3. Environment Configuration
Copy the sample environment file and configure your API keys:
```bash
cp .env.example .env.local
```

Edit `.env.local`:
```env
GEMINI_API_KEY=your_gemini_api_key
RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_KEY_SECRET=your_razorpay_secret
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
DATABASE_URL="file:./dev.db"
```

### 4. Database Setup
Generate Prisma client and run migrations:
```bash
npx prisma generate
npx prisma db push
```

### 5. Running Locally
```bash
npm run dev
```

Visit `http://localhost:3000` to interact with the autonomous payment agent.

---

## 🧪 Security Standards

- **Zero Secret Exposure**: `.env` and `.env.local` files are strictly excluded from version control via `.gitignore`.
- **HMAC Signatures**: Every incoming payment webhook is cryptographically verified against the configured webhook secret before order status updates are committed.
- **Type-Safe Validation**: All agent tool inputs and payment payloads are strictly typed with TypeScript.

---

## 📜 License

MIT License &copy; 2026 Rohan Khadke.
