# BracketDex Hub — CRM & Operations Platform

> **Full-stack CRM, billing, field tracking, and employee management system** built for creative agencies.

---

## 📲 Download Android App (APK)

| Version | Download |
|---------|----------|
| **v2.2 Release** | [⬇ BracketDex_CRM_Hub_v2.2_release.apk](https://github.com/DarshanChoudhari2022/creativemark-hub/releases/latest) |
| **Latest Build** | [⬇ creativemark-hub-latest.apk](https://github.com/DarshanChoudhari2022/creativemark-hub/releases/latest) |

> **How to install:** Download the APK → Allow "Install from unknown sources" on your Android device → Open the file to install.

---

## 🌐 Web App

Live at: **[https://creativemark-hub.vercel.app](https://creativemark-hub.vercel.app)**

---

## ✨ Features

- 📊 **Dashboard** — KPI cards, revenue charts, profit trends, lead pipeline
- 👥 **Clients & Leads** — Full CRM with stage tracking, follow-ups, and heat scores
- 🧾 **Quotations & Bills** — Generate quotes, convert to bills, record payments
- 💰 **Financials** — Revenue, expenses, salary disbursements, and profit analysis
- 📍 **Live Tracking** — Real-time field team GPS tracking and verification
- 🗓️ **Shifts & Assignments** — Schedule employees, assign clients and visits
- 🤝 **Partners** — Partner referral tracking and commission ledger
- 📁 **Field Reports** — Submission and review of field activity reports
- 🏢 **Projects** — Project-wise sales and performance tracking
- 🔔 **Notifications** — In-app alerts for overdue bills and follow-ups

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + TypeScript + Vite |
| UI | Tailwind CSS + shadcn/ui |
| Backend | Supabase (PostgreSQL + Auth + Storage) |
| Charts | Recharts |
| Mobile | Capacitor (Android APK) |
| Hosting | Vercel |

---

## 🚀 Local Development

```bash
npm install
npm run dev
```

---

## 📦 Build APK

```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleRelease
```

---

*Built by BracketDex · © 2026*
