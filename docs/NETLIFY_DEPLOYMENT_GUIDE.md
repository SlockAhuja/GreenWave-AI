# GreenWave AI — Production Netlify Deployment Guide

This guide covers deploying the **GreenWave AI** React + Vite dashboard to **Netlify** and separating the **Cloud Dashboard** from the **Local Edge Hardware System** (USB webcam, YOLOv8, NodeMCU ESP8266, Arduino Uno).

---

## 1. Architecture: Cloud Dashboard vs. Local Edge Hardware

| Component | Where It Runs | Notes |
| :--- | :--- | :--- |
| **React + Vite Dashboard** | Netlify (Global CDN) | Runs standalone simulation, analytics, and UI anywhere. |
| **FastAPI Simulation Backend** *(Optional)* | Render / Railway / Fly.io | Cloud-hosted simulation & SQLite persistence (`backend/Dockerfile`). Cannot access laptop USB devices. |
| **Local Edge Backend** | Your Laptop (`http://127.0.0.1:8000`) | Required for USB webcam, YOLOv8/ByteTrack, NodeMCU Wi-Fi (`HTTP`), and Arduino Uno (`UART`). |

> **Important:** Netlify hosts static frontend files and **cannot** directly access your laptop's USB webcam, USB serial ports, or private LAN NodeMCU IP. When the local edge backend is offline, the dashboard displays **Local Edge Backend Offline** rather than fabricating hardware status.

---

## 2. Connect GitHub Repository to Netlify

1. Push your repository to GitHub (ensure `.env` and `firmware/**/secrets.h` are excluded via `.gitignore`).
2. Log in to [app.netlify.com](https://app.netlify.com/) → **Add new site** → **Import an existing project**.
3. Choose **GitHub** and select your `AMP` repository.

---

## 3. Repository & Build Settings (`netlify.toml`)

Netlify automatically reads `netlify.toml` at the repository root:
- **Base directory:** `frontend`
- **Build command:** `npm run build`
- **Publish directory:** `dist` (resolved inside `frontend/`, i.e. `frontend/dist`)
- **Node version:** `20`
- **SPA Fallback Redirect:** `/* → /index.html (200)` so refreshing any route works.

---

## 4. Environment Variable Configuration

In Netlify **Site configuration → Environment variables**, configure:

| Variable | Value | Required? |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `https://your-backend-or-tunnel.example.com` | **Optional** (leave unset for standalone browser simulation mode; set when connecting to a cloud backend or HTTPS edge tunnel). |

Never put Wi-Fi passwords, `EDGE_API_TOKEN`, or private keys in `VITE_*` variables (they are bundled into public client JavaScript).

---

## 5. Deployment Procedure

1. Verify local build: `cd frontend && npm run build`
2. Commit and push to `main` on GitHub.
3. Netlify automatically triggers a build using `netlify.toml`.
4. Open your assigned `https://<site-name>.netlify.app` URL and verify page refresh on all tabs.

---

## 6. Custom Domain Configuration

1. In Netlify: **Domain management → Add a domain**.
2. Point your DNS (`CNAME` to `<site-name>.netlify.app` or `ALIAS`/Netlify DNS).
3. Enable automatic **Let's Encrypt HTTPS** under **HTTPS**.
4. Add your custom domain to `CORS_ORIGINS` on your backend.

---

## 7. Cloud Backend Hosting (Optional Simulation Backend)

If you deploy `backend/` to Render/Railway/Fly.io using `render.yaml` or `backend/Dockerfile`:
- **Startup command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health check:** `GET /api/health`
- **Required env vars:**
  - `ENVIRONMENT=production`
  - `CORS_ORIGINS=https://your-site.netlify.app`
  - `NODEMCU_URL=` *(leave empty in cloud)*

---

## 8. Local Hardware & Secure Edge Tunnel Connection

To control your physical **USB webcam + NodeMCU + Arduino Uno** from the deployed Netlify site:
1. Run the FastAPI edge backend on your laptop: `cd backend && py run_server.py`.
2. Set `EDGE_API_TOKEN` in your local `.env` and `CORS_ORIGINS=https://your-site.netlify.app`.
3. Expose port `8000` over an **authenticated HTTPS tunnel** (e.g., `cloudflared tunnel --url http://127.0.0.1:8000` or `ngrok http 8000`).
4. **Never** port-forward or expose the NodeMCU ESP8266 (`port 80`) directly to the public internet.
5. In the Netlify dashboard, go to **System Settings → Optional Remote FastAPI Backend URL**, paste your `https://...` tunnel URL, and save.

---

## 9. Common Deployment Errors & Solutions

| Error | Cause | Solution |
| :--- | :--- | :--- |
| **404 on page refresh** | Missing SPA redirect | Ensure `netlify.toml` has `[[redirects]] from = "/*" to = "/index.html" status = 200`. |
| **Build fails: `package.json` not found** | Wrong base directory | Set `base = "frontend"` in `netlify.toml` / Netlify UI. |
| **Mixed Content / Blocked HTTP** | `VITE_API_BASE_URL` uses `http://` on an `https://` Netlify site | Always use an `https://` backend or HTTPS tunnel URL. |
| **CORS blocked in browser** | Netlify origin missing from `CORS_ORIGINS` | Add `https://your-site.netlify.app` to backend `CORS_ORIGINS`. |

---

## 10. Updating After Pushing New Commits

Push to your connected GitHub branch (`git push origin main`). Netlify automatically rebuilds and publishes atomically, keeping previous deploys available for instant rollback under **Deploys**.

---

## 11. Pre-Deployment Checklist

- [ ] `npm run build` and `npx tsc --noEmit` succeed with 0 errors.
- [ ] `py -m pytest backend/tests -v` passes.
- [ ] No hardcoded `localhost` API URLs, private LAN IPs, or Wi-Fi passwords in `frontend/src/`.
- [ ] `.env` and `firmware/**/secrets.h` are ignored by `.gitignore`.
- [ ] `netlify.toml` has `base = "frontend"`, `command = "npm run build"`, `publish = "dist"`, and SPA redirect.
- [ ] Backend `CORS_ORIGINS` includes the production Netlify domain.

