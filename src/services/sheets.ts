/**
 * Google Sheets service.
 * Replaces all Apps Script SpreadsheetApp / getSheetObjects calls.
 * Uses the googleapis npm package with a service account key file.
 */

import { google, sheets_v4 } from 'googleapis';
import { Category, Article } from '../types.js';

const SHEET_ID = process.env.GOOGLE_SHEET_ID!;

function getClient(): sheets_v4.Sheets {
  const auth = new google.auth.GoogleAuth({
    keyFile: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE,
    scopes:  ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth });
}

// ── Generic sheet reader ──────────────────────────────────────

async function getSheetRows(tab: string): Promise<Record<string, string>[]> {
  const sheets = getClient();
  const res    = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range:         tab,
  });
  const rows = res.data.values || [];
  if (rows.length < 2) return [];
  const headers = rows[0] as string[];
  return rows.slice(1).map((row, idx) => {
    const obj: Record<string, string> = { _row: String(idx + 2) };
    headers.forEach((h, i) => { obj[h] = String(row[i] ?? ''); });
    return obj;
  });
}

// ── Generic single-cell writer ────────────────────────────────

async function setCell(tab: string, row: number, col: number, value: string | number): Promise<void> {
  const sheets = getClient();
  const colLetter = String.fromCharCode(64 + col);
  await sheets.spreadsheets.values.update({
    spreadsheetId:     SHEET_ID,
    range:             `${tab}!${colLetter}${row}`,
    valueInputOption:  'RAW',
    requestBody:       { values: [[value]] },
  });
}

async function setRange(tab: string, row: number, startCol: number, values: (string | number)[]): Promise<void> {
  const sheets     = getClient();
  const startLetter = String.fromCharCode(64 + startCol);
  const endLetter   = String.fromCharCode(64 + startCol + values.length - 1);
  await sheets.spreadsheets.values.update({
    spreadsheetId:    SHEET_ID,
    range:            `${tab}!${startLetter}${row}:${endLetter}${row}`,
    valueInputOption: 'RAW',
    requestBody:      { values: [values] },
  });
}

async function appendRow(tab: string, values: (string | number)[]): Promise<void> {
  const sheets = getClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId:    SHEET_ID,
    range:            tab,
    valueInputOption: 'RAW',
    requestBody:      { values: [values] },
  });
}

async function deleteRow(tab: string, row: number): Promise<void> {
  const sheets = getClient();
  // Get sheet ID (gid) for the named tab
  const meta   = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID });
  const sheet  = meta.data.sheets?.find(s => s.properties?.title === tab);
  if (!sheet?.properties?.sheetId) throw new Error(`Sheet tab not found: ${tab}`);
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: SHEET_ID,
    requestBody: {
      requests: [{
        deleteDimension: {
          range: {
            sheetId:    sheet.properties.sheetId,
            dimension:  'ROWS',
            startIndex: row - 1,
            endIndex:   row,
          },
        },
      }],
    },
  });
}

// ── Public API ────────────────────────────────────────────────

export async function getTreeData(): Promise<{ categories: Category[]; articles: Article[] }> {
  const [catRows, artRows] = await Promise.all([
    getSheetRows('Categories'),
    getSheetRows('Articles'),
  ]);
  const categories = catRows
    .map(r => ({
      category_id: r.category_id,
      name:        r.name,
      parent_id:   r.parent_id || 'NULL',
      order_index: Number(r.order_index),
    } as Category))
    .sort((a, b) => a.order_index - b.order_index);

  const articles = artRows
    .map(r => ({
      article_id:  r.article_id,
      doc_id:      r.doc_id,
      doc_url:     r.doc_url,
      title:       r.title,
      category_id: r.category_id || 'UNASSIGNED',
      order_index: Number(r.order_index),
      status:      r.status as 'ACTIVE' | 'ERROR',
    } as Article))
    .sort((a, b) => a.order_index - b.order_index);

  return { categories, articles };
}

export async function createCategory(name: string, parentId: string): Promise<Category> {
  if (!name.trim()) throw new Error('Category name is required.');
  const existing = (await getSheetRows('Categories'));
  const siblings  = existing.filter(c => c.parent_id === parentId);
  const newCat: Category = {
    category_id: 'cat-' + randomId(),
    name:        name.trim(),
    parent_id:   parentId || 'NULL',
    order_index: siblings.length,
  };
  await appendRow('Categories', [newCat.category_id, newCat.name, newCat.parent_id, newCat.order_index]);
  return newCat;
}

export async function renameCategory(categoryId: string, newName: string): Promise<void> {
  if (!newName.trim()) throw new Error('New name is required.');
  const rows   = await getSheetRows('Categories');
  const target = rows.find(r => r.category_id === categoryId);
  if (!target) throw new Error('Category not found.');
  await setCell('Categories', Number(target._row), 2, newName.trim());
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const rows   = await getSheetRows('Categories');
  const target = rows.find(r => r.category_id === categoryId);
  if (!target) throw new Error('Category not found.');

  const artRows = await getSheetRows('Articles');
  for (const art of artRows) {
    if (art.category_id === categoryId) {
      await setCell('Articles', Number(art._row), 5, 'UNASSIGNED');
    }
  }
  for (const cat of rows) {
    if (cat.parent_id === categoryId) {
      await setCell('Categories', Number(cat._row), 3, 'NULL');
    }
  }
  await deleteRow('Categories', Number(target._row));
}

export async function registerArticle(
  docUrl: string,
  docId: string,
  title: string,
  categoryId: string,
): Promise<Article> {
  const existing = await getSheetRows('Articles');
  if (existing.some(a => a.doc_id === docId)) {
    throw new Error('This Google Doc is already registered.');
  }
  const siblings   = existing.filter(a => a.category_id === categoryId);
  const newArticle: Article = {
    article_id:  'art-' + randomId(),
    doc_id:      docId,
    doc_url:     docUrl.trim(),
    title,
    category_id: categoryId || 'UNASSIGNED',
    order_index: siblings.length,
    status:      'ACTIVE',
  };
  await appendRow('Articles', [
    newArticle.article_id, newArticle.doc_id, newArticle.doc_url,
    newArticle.title, newArticle.category_id, newArticle.order_index, newArticle.status,
  ]);
  return newArticle;
}

export async function getArticleRow(articleId: string): Promise<Record<string, string>> {
  const rows   = await getSheetRows('Articles');
  const target = rows.find(r => r.article_id === articleId);
  if (!target) throw new Error('Article not found.');
  return target;
}

export async function syncArticleTitle(articleId: string, title: string): Promise<void> {
  const rows   = await getSheetRows('Articles');
  const target = rows.find(r => r.article_id === articleId);
  if (!target) return;
  await setCell('Articles', Number(target._row), 4, title);
  await setCell('Articles', Number(target._row), 7, 'ACTIVE');
}

export async function markArticleError(articleId: string): Promise<void> {
  const rows   = await getSheetRows('Articles');
  const target = rows.find(r => r.article_id === articleId);
  if (!target) return;
  await setCell('Articles', Number(target._row), 7, 'ERROR');
}

export async function moveArticle(articleId: string, categoryId: string, orderIndex?: number): Promise<void> {
  const rows   = await getSheetRows('Articles');
  const target = rows.find(r => r.article_id === articleId);
  if (!target) throw new Error('Article not found.');
  await setCell('Articles', Number(target._row), 5, categoryId);
  if (orderIndex !== undefined) {
    await setCell('Articles', Number(target._row), 6, orderIndex);
  }
}

export async function deleteArticle(articleId: string): Promise<void> {
  const rows   = await getSheetRows('Articles');
  const target = rows.find(r => r.article_id === articleId);
  if (!target) throw new Error('Article not found.');
  await deleteRow('Articles', Number(target._row));
}

export async function reorderTree(
  updatedCategories: { category_id: string; parent_id: string; order_index: number }[],
  updatedArticles:   { article_id: string; category_id: string; order_index: number }[],
): Promise<void> {
  const catRows = await getSheetRows('Categories');
  for (const u of updatedCategories) {
    const match = catRows.find(c => c.category_id === u.category_id);
    if (match) await setRange('Categories', Number(match._row), 3, [u.parent_id, u.order_index]);
  }
  const artRows = await getSheetRows('Articles');
  for (const u of updatedArticles) {
    const match = artRows.find(a => a.article_id === u.article_id);
    if (match) await setRange('Articles', Number(match._row), 5, [u.category_id, u.order_index]);
  }
}

function randomId(): string {
  return Math.random().toString(36).slice(2, 10);
}
