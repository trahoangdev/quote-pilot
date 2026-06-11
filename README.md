# ✈️ QuotePilot - Sales Quote Autopilot

QuotePilot is an advanced AI-powered Sales Engineering Agent designed to automate the B2B and SaaS sales workflow. Built using the **Qwen Cloud API**, **Node.js**, **Next.js**, and integrated with a **Telegram Bot** for human-in-the-loop approvals.

## 🚀 Key Features

* **⚡ Autopilot Inquiry Analysis:** Automatically reads client inquiries, extracts structured requirements (modules, hourly rates, timeline, budget), and estimates development hours using Qwen Cloud.
* **❓ Ambiguity Detection:** Flags vague client requests and drafts a professional clarification email asking for specific missing details.
* **💰 Budget-Optimized Quotes:** Automatically calculates a detailed cost breakdown and proposes a discount (up to 20%) to match the client's stated budget.
* **🤖 Telegram Bot Approval (Human-in-the-Loop):** Sends interactive rich cards to the manager on Telegram with quick actions (`Approve`, `Reject`, `Ask Clarification`).
* **📄 Automated PDF Proposals:** Clicking "Approve" automatically generates a beautifully formatted PDF proposal and sends it back to the manager on Telegram.
* **✉️ AI Draft Email Responses:** Generates a ready-to-send personalized email proposing a 15-minute discovery call with the PDF proposal attached.
* **📊 Live Dashboard:** Visualizes pipeline statistics, active inquiries, conversion metrics, and simulated CRM logs in real-time.

---

## 🛠️ Tech Stack & Architecture

```
                      +-------------------+
                      |   Client Inquiry  |
                      +---------+---------+
                                |
                                v
                      +---------+---------+
                      |  Express Backend  |
                      +----+---------+----+
                           |         |
         +-----------------+         +-----------------+
         |                                             |
         v                                             v
+--------+--------+                           +--------+--------+
| Qwen Cloud API  |                           |  Telegram Bot   |
| (Requirements & |                           | (Manager Review |
|  Email Drafting)|                           |  & PDF Delivery)|
+-----------------+                           +--------+--------+
         |                                             |
         +-----------------+         +-----------------+
                           |         |
                           v         v
                      +----+---------+----+
                      | Next.js Dashboard |
                      | (Live Pipeline    |
                      |  & CRM Logs)      |
                      +-------------------+
```

* **Frontend:** Next.js (App Router, React 19, TypeScript, CSS)
* **Backend:** Node.js (Express, ES6 Modules, pdfkit, Telegraf)
* **LLM Engine:** Qwen Cloud API (`qwen-plus` or `qwen-max`)
* **HIL Channel:** Telegram Bot (Inline Callbacks)
* **Database:** Local JSON File DB

---

## 📦 Getting Started

### Prerequisites
* [Node.js](https://nodejs.org/) (v18+)
* Telegram Account (and a Bot Token from [@BotFather](https://t.me/BotFather))
* Qwen Cloud API Key (or use the built-in **Mock Fallback Mode**!)

---

### Installation & Run

#### 1. Backend Setup
1. Navigate to the backend folder:
   ```bash
   cd QuotePilot/backend
   ```
2. Create your `.env` configuration:
   ```bash
   cp .env.example .env
   ```
3. Edit `.env` and fill in your keys:
   ```env
   PORT=5000
   QWEN_API_KEY=your_qwen_api_key  # Or set to "mock" to use the offline analyzer
   TELEGRAM_BOT_TOKEN=your_bot_token
   TELEGRAM_CHAT_ID=your_chat_id   # Auto-filled once you /start the bot
   ```
4. Install dependencies and start:
   ```bash
   npm install
   npm start
   ```

#### 2. Frontend Setup
1. Navigate to the frontend folder:
   ```bash
   cd QuotePilot/frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📱 Using the Telegram Bot
1. Search for your bot on Telegram and click **Start** (or send `/start`).
2. The bot will print your **Chat ID** and automatically register you as the Active Manager.
3. Submit a simulated client inquiry from the **Next.js Web Dashboard** (e.g. click the *E-Commerce* template).
4. Click **Run Qwen Autopilot** in the Web UI.
5. Watch your Telegram chat! You will instantly receive a rich proposal card with approval buttons.
6. Click **Approve** on Telegram. The bot will generate the PDF proposal, send the document to your Telegram chat, and sync the deal to the CRM.
