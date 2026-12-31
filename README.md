# 📬 Pandey Mail Cockpit

An AI-powered, multi-Gmail unified workspace built for speed, privacy, and a seamless Gmail-style experience across desktop and mobile.

[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel)](https://pandey-mail-cockpit.vercel.app)
[![Portfolio](https://img.shields.io/badge/Portfolio-Kaushlendra_Pandey-4f46e5?style=for-the-badge&logo=netlify&logoColor=white)](https://kaushlendraportfolio.netlify.app/)
[![Pandey Universe](https://img.shields.io/badge/Explore-Pandey_Universe-7c3aed?style=for-the-badge&logo=netlify&logoColor=white)](https://pandeyuniverse.netlify.app/)

---

## 🌐 Live Links

* **Live Web App:** https://pandey-mail-cockpit.vercel.app
* **Backend API Status:** https://pandey-mail-cockpit-backend.onrender.com/health
* **Developer Portfolio:** https://kaushlendraportfolio.netlify.app/
* **Pandey Universe (All Projects Hub):** https://pandeyuniverse.netlify.app/

---

## ✨ Key Features

* **Unified Multi-Gmail Inbox:** Connect and manage multiple Gmail accounts in one dashboard using **Google OAuth 2.0**.
* **Strict Session Isolation:** Every user receives a signed `HttpOnly` session cookie so connected accounts and emails stay strictly isolated per browser session—zero cross-user data leakage.
* **Safe Public Demo Mode:** Visitors immediately land in an isolated Demo Inbox to explore all features safely without exposing real user data.
* **Rich HTML Email & Image Rendering:** Renders newsletters, inline banners, buttons, and formatted emails cleanly inside a sandboxed `<iframe>` matching Gmail's layout while keeping the cockpit UI safe.
* **Gemini AI Assistant:**
  * Concise **AI Thread Summaries**
  * Automatic **Action Items Checklist** detection
  * **Urgency Badges** (`URGENT` / `NORMAL`)
  * Tone-aware **AI Replies** (`Professional`, `Friendly`, `Short`) and **AI Draft Generator**
* **Gmail-Style Mobile & Desktop UI:** 3-column desktop view with keyboard shortcuts (`Ctrl+K` Command Palette, `/`, `J`/`K`, `S`, `U`), plus a responsive mobile slide-out drawer, full-screen reading/compose panes, and floating compose button.
* **Full Email Actions & Productivity:** Compose & reply with file attachments, custom signatures, quick templates, Star/Pin/Archive/Trash (with Undo), Read/Unread sync, Bulk Actions, Dark/Light mode, and one-click Google Calendar integration.
* **Cold-Start Friendly UX:** Immediate silent `/health` wake-up ping, Gmail-style pulse skeleton loaders, progressive server wake-up status messages, and automatic retry logic for free-tier cloud hosting.
* **Request Test Access Flow:** Built-in form synced to **Neon PostgreSQL** allowing visitors to request Gmail Test User access directly from the app.

---

## 🛠️ Tech Stack

* **Frontend (`apps/web`):** Next.js, React, Tailwind CSS, Lucide Icons
* **Backend (`apps/backend`):** Node.js, Express.js, Google APIs (`googleapis`)
* **Database:** PostgreSQL on **Neon**
* **AI Engine:** Google **Gemini AI** (`@google/generative-ai`)
* **Authentication & Security:** Google OAuth 2.0 + HMAC-SHA256 Signed `HttpOnly` Session Cookies
* **Deployment:** Vercel (Frontend) & Render (Backend)

---

## 🧪 Try It Yourself (Test Access)

The app is open in **Demo Mode** for instant exploration. To test with your own Gmail account while the Google OAuth app is in **Testing** mode:

1. Visit **https://pandey-mail-cockpit.vercel.app**
2. Go to **Active Account → Add Account**
3. Enter your Gmail address in the **Request Test Access** form.
4. Once added to the Google Cloud Console **Test users** list, you can connect your Gmail immediately.

---

## 👤 About the Creator

**Kaushlendra Pandey**  
B.Sc. IT Student at KES' B.K. Shroff College of Arts & M.H. Shroff College of Commerce (University of Mumbai) • Google Student Ambassador (2026–2027)

* **Portfolio:** https://kaushlendraportfolio.netlify.app/
* **Pandey Universe:** https://pandeyuniverse.netlify.app/
* **GitHub:** https://github.com/Kaushlendra123456
* **Instagram:** https://instagram.com/googleaiwithkp
