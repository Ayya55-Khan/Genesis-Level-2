# TW-CMS API Contract

## Overview

The TW-CMS Level 2 backend is a Google Apps Script Web App (`backend/Code.gs`) deployed as an HTTP endpoint. It exposes two HTTP methods:

- `GET` — public, read-only (used by the Knowledge Portal)
- `POST` — protected, requires a valid `adminToken` in the request body (used by the Author Workspace)

All responses are JSON with the envelope:
```json
{ "success": true,  "data": { ... } }
{ "success": false, "error": "Error message string" }
```

---

## GET Endpoints

### `getTree`
Returns all categories and articles sorted by `order_index`.

**Request**
```
GET ?action=getTree
```

**Response `data`**
```json
{
  "categories": [
    {
      "category_id": "cat-xxxxxxxx",
      "name": "Getting Started",
      "parent_id": "NULL",
      "order_index": 0
    }
  ],
  "articles": [
    {
      "article_id": "art-xxxxxxxx",
      "doc_id": "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms",
      "doc_url": "https://docs.google.com/document/d/...",
      "title": "Introduction",
      "category_id": "cat-xxxxxxxx",
      "order_index": 0,
      "status": "ACTIVE"
    }
  ]
}
```

---

### `getLiveArticle`
Fetches live content for a single article from Google Docs (or Level 1 API if configured).

**Request**
```
GET ?action=getLiveArticle&articleId=art-xxxxxxxx
```

**Response `data`**
```json
{
  "article": { "article_id": "...", "title": "...", "doc_url": "...", "status": "ACTIVE" },
  "metadata": {
    "docId": "...",
    "docUrl": "...",
    "title": "...",
    "createdDate": "2024-01-01T00:00:00.000Z",
    "lastModifiedDate": "2024-06-01T00:00:00.000Z"
  },
  "content": { /* Native Google Docs REST API document JSON */ }
}
```

---

## POST Endpoints

All POST requests must include `adminToken` matching `ADMIN_SECRET` in `Code.gs`.

**Request headers**
```
Content-Type: text/plain;charset=utf-8
```

**Request body (JSON string)**
```json
{ "action": "<actionName>", "adminToken": "<your-secret>", ...actionFields }
```

---

### `createCategory`
```json
{ "action": "createCategory", "adminToken": "...", "name": "My Category", "parent_id": "NULL" }
```
`parent_id` is `"NULL"` for top-level, or an existing `category_id` for a subcategory.

**Response `data`**: the new category object.

---

### `renameCategory`
```json
{ "action": "renameCategory", "adminToken": "...", "category_id": "cat-xxxxxxxx", "name": "New Name" }
```

---

### `deleteCategory`
```json
{ "action": "deleteCategory", "adminToken": "...", "category_id": "cat-xxxxxxxx" }
```
Articles in the deleted category are moved to `UNASSIGNED`. Child subcategories are promoted to root. Source Google Docs are never deleted.

---

### `registerArticle`
```json
{ "action": "registerArticle", "adminToken": "...", "doc_url": "https://docs.google.com/document/d/...", "category_id": "cat-xxxxxxxx" }
```
Use `"category_id": "UNASSIGNED"` to leave unassigned.

---

### `moveArticle`
```json
{ "action": "moveArticle", "adminToken": "...", "article_id": "art-xxxxxxxx", "category_id": "cat-yyyyyyyy", "order_index": 2 }
```

---

### `deleteArticle`
```json
{ "action": "deleteArticle", "adminToken": "...", "article_id": "art-xxxxxxxx" }
```
Removes the CMS reference only. Source Google Doc is untouched.

---

### `reorderTree`
Batch-updates `order_index` (and optionally `parent_id`) for categories and articles.
```json
{
  "action": "reorderTree",
  "adminToken": "...",
  "categories": [
    { "category_id": "cat-xxxxxxxx", "parent_id": "NULL", "order_index": 0 }
  ],
  "articles": [
    { "article_id": "art-xxxxxxxx", "category_id": "cat-xxxxxxxx", "order_index": 1 }
  ]
}
```

---

## Level 1 API Contract

When `LEVEL1_API_URL` is set in `Code.gs`, the backend calls it via POST for both `registerArticle` and `getLiveArticle`.

**Level 1 Request (sent by Level 2)**
```json
{ "url": "https://docs.google.com/document/d/..." }
```

**Level 1 Expected Response**
```json
{
  "title": "Document Title",
  "metadata": {
    "docId": "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms",
    "docUrl": "https://docs.google.com/document/d/...",
    "title": "Document Title",
    "createdDate": "2024-01-01T00:00:00.000Z",
    "lastModifiedDate": "2024-06-01T00:00:00.000Z"
  },
  "content": { /* Native Google Docs REST API document JSON (v1 Documents resource) */ }
}
```

- `title` (string, required) — document title
- `metadata` (object, required) — document metadata
- `content` (object, required) — native Google Docs JSON as returned by the [Docs REST API `documents.get`](https://developers.google.com/docs/api/reference/rest/v1/documents/get)

If Level 1 returns an `error` field or a non-200 status, Level 2 throws and marks the article `ERROR` in Sheets.
