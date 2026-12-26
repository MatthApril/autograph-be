// In-memory Prisma stand-in: verifies the service protocol, not SQL infrastructure.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const tables = { folder: new Map(), note: new Map(), inkStroke: new Map() };

function matches(row, where) {
  return Object.entries(where).every(([k, value]) => {
    if (value && typeof value === "object" && !(value instanceof Date)) {
      return (!value.gte || row[k] >= value.gte) && (!value.lte || row[k] <= value.lte);
    }
    return row[k] === value;
  });
}
const db = Object.fromEntries(Object.entries(tables).map(([key, table]) => [key, {
  findUnique: async ({where}) => table.get(where.id) ?? null,
  findFirst: async ({where}) => [...table.values()].find(x => matches(x, where)) ?? null,
  findMany: async ({where}) => [...table.values()].filter(x => matches(x, where)),
  create: async ({data}) => {
    if (table.has(data.id)) throw new Error("duplicate");
    const row = {...data, syncedAt: new Date()}; table.set(row.id, row); return row;
  },
  update: async ({where, data}) => {
    const row = table.get(where.id);
    if (!row || !matches(row, where)) throw new Error("not found");
    Object.assign(row, data, {syncedAt: new Date()}); return row;
  },
  updateMany: async ({where, data}) => {
    const rows = [...table.values()].filter(x => matches(x, where));
    rows.forEach(row => Object.assign(row, data)); return {count: rows.length};
  }
}]));
db.$executeRaw = async () => 0;
db.$transaction = async fn => fn(db);
require.cache[require.resolve("../src/config/prisma")] = {exports: db};
const sync = require("../src/services/syncService");
const folder = crypto.randomUUID(), note = crypto.randomUUID(), ink = crypto.randomUUID();
const base = Date.now() - 10000;
const dates = {created_at: base, updated_at: base, deleted_at: null};
test("push, pull, tombstones, stale write and cross-account isolation", async () => {
  let r = await sync.pushChanges(1, {
    folders: [{id: folder, name:"Work", ...dates}],
    notes: [{id: note, folder_id:folder, title:"Offline", content:{v:1,blocks:[]}, ...dates}],
    ink_strokes:[{id:ink,note_id:note,points:[0.1,0.2,0],...dates}]
  });
  assert.equal(r.accepted.folders.length, 1);
  assert.equal(r.accepted.notes.length, 1);
  assert.equal(r.accepted.ink_strokes.length, 1);
  const first = await sync.pullChanges(1);
  assert.equal(first.notes[0].title,"Offline");
  assert.equal(first.ink_strokes[0].id,ink);
  assert.equal((await sync.pullChanges(2)).notes.length,0);
  r = await sync.pushChanges(2,{notes:[{id:note,title:"Hijack",...dates,updated_at:base+1}]});
  assert.equal(r.rejected.notes[0].code,"CONFLICT");
  r = await sync.pushChanges(2,{notes:[{id:crypto.randomUUID(),folder_id:folder,...dates}]});
  assert.equal(r.rejected.notes[0].code,"FOLDER_NOT_FOUND");
  r = await sync.pushChanges(1,{notes:[{id:note,folder_id:folder,title:"Latest",...dates,updated_at:base+2}]});
  assert.equal(r.accepted.notes.length,1);
  r = await sync.pushChanges(1,{notes:[{id:note,title:"Stale",...dates,updated_at:base+1}]});
  assert.equal(r.skipped.notes.length,1);
  assert.equal((await sync.pullChanges(1)).notes[0].title,"Latest");
  r = await sync.pushChanges(1,{folders:[{id:folder,name:"Work",...dates,updated_at:base+3,deleted_at:base+3}]});
  assert.equal(r.accepted.folders.length,1);
  const changed = await sync.pullChanges(1,first.cursor);
  assert.ok(changed.folders[0].deleted_at);
  assert.equal(changed.notes[0].folder_id,null);
  r = await sync.pushChanges(1,{notes:[{id:note,folder_id:folder,title:"After delete",...dates,updated_at:base+4}]});
  assert.equal(r.accepted.notes.length,1);
  assert.equal((await sync.pullChanges(1)).notes[0].folder_id,null);
  await sync.pushChanges(1,{notes:[{id:note,...dates,updated_at:base+5,deleted_at:base+5}]});
  assert.ok((await sync.pullChanges(1)).notes[0].deleted_at);
});
