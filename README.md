# TW-CMS — Level 2 Documentation CMS

A lightweight, Google-Workspace-native CMS that syncs Google Docs into a structured Knowledge Portal. No server required — runs entirely on Google Apps Script + Google Sheets.

---

## Project Structure

```
TW-CMS-001/
├── app.html            # Unified single-page app (Author Workspace + Knowledge Portal)
├── config.js           # Centralized configuration (Apps Script URL)
├── renderer.js         # Shared Google Docs JSON → HTML renderer
├── API_CONTRACT.md     # Full API documentation for backend endpoints & Level 1 contract
├── README.md
└── backend/
    ├── Code.gs.txt     # Google Apps Script backend (copy contents into Apps Script editor)
    └── appsscript.json # Apps Script manifest (advanced services + OAuth scopes)
```

---

## How It Works

- **`app.html`** is the single entry point. It renders two views controlled by a URL query param:
  - `app.html` or `app.html?view=workspace` → **Author Workspace** (default)
  - `app.html?view=portal` → **Knowledge Portal**
- **`config.js`** holds the deployed Apps Script Web App URL. Edit this file when you redeploy.
- **`renderer.js`** converts native Google Docs JSON into sanitized HTML. Used by both the Author preview and the Portal reader.
- **`backend/Code.gs.txt`** is the Apps Script backend. Paste its contents into your Google Apps Script project.

---

## Setup

### 1. Google Apps Script Backend

1. Open [script.google.com](https://script.google.com) and create a new project bound to your Google Sheet.
2. Paste the contents of `backend/Code.gs.txt` into the editor.
3. Copy the contents of `backend/appsscript.json` into the project's `appsscript.json` (enable "Show manifest file" in Project Settings).
4. Enable advanced services: **Google Docs API** and **Google Drive API** (Resources → Advanced Google Services).
5. Set your `ADMIN_SECRET` constant in `Code.gs` to a strong secret string.
6. Deploy as a Web App: **Execute as** `User deploying the web app`, **Who has access** `Anyone, even anonymous`.
7. Copy the `/exec` deployment URL.

### 2. Frontend Configuration

Open `config.js` and paste your Web App URL:

```js
window.CMS_CONFIG = {
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec'
};
```

### 3. Google Sheet Structure

Your bound spreadsheet must have two tabs with exact column headers:

**Categories** tab:
| category_id | name | parent_id | order_index |

**Articles** tab:
| article_id | doc_id | doc_url | title | category_id | order_index | status |

---

## Admin Token

All write operations (create/rename/delete categories, register/move/delete articles, reorder) require an admin token.

1. Set `ADMIN_SECRET` in `backend/Code.gs.txt` before deploying.
2. When using the Author Workspace, enter the same secret in the **Admin Token** field at the top of the page and click **Save**. The token is stored in `sessionStorage` only — it is never persisted to disk or sent to any server other than your own Apps Script endpoint.

---

## Level 1 Integration

If your team has a Level 1 API deployed, set `LEVEL1_API_URL` in `Code.gs`:

```js
const LEVEL1_API_URL = 'https://your-level1-api.example.com/extract';
```

Leave it as `''` to use the built-in Google Docs fallback (reads directly via Drive + Docs APIs).

See `API_CONTRACT.md` for the exact JSON contract Level 1 must return.

---

## Views

| URL | View | Access |
|-----|------|--------|
| `app.html` | Author Workspace | Admin (token required for writes) |
| `app.html?view=workspace` | Author Workspace | Admin (token required for writes) |
| `app.html?view=portal` | Knowledge Portal | Public (read-only) |
| `app.html?view=portal&article=art-xxxxxxxx` | Specific article | Public (read-only) |
