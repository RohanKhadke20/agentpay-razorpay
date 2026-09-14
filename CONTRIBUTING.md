# Contributing to AgentPay Razorpay

We welcome contributions to AgentPay Razorpay! Whether you are expanding Gemini tool definitions, adding other payment gateways, or improving webhook idempotency, here is our development workflow.

---

## 🛠️ Development Setup

1. **Clone the Repo**:
   ```bash
   git clone https://github.com/RohanKhadke20/agentpay-razorpay.git
   cd agentpay-razorpay
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Configure Local Environment**:
   ```bash
   cp .env.example .env.local
   # Fill in your Gemini API key and Razorpay test credentials
   ```

4. **Initialize Database**:
   ```bash
   npx prisma generate
   npx prisma db push
   ```

5. **Start Dev Server**:
   ```bash
   npm run dev
   ```

---

## 🔒 Security Standards

- **Never commit `.env` or live production API keys.**
- Ensure all webhook handlers enforce HMAC SHA-256 signature verification.
