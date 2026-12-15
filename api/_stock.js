// 在庫管理（Upstash Redis。Vercel の Storage > Marketplace > Upstash for Redis を作ってプロジェクトに接続すると、下の環境変数が自動で入る）
//   KV_REST_API_URL / KV_REST_API_TOKEN（または UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN）
// 仕組み: stock:<id> に「いま買える個数」を持つ。注文の決済ページを作る時に個数を取り置き（30分）、
//   支払い完了の通知で確定、支払われなければ30分後に自動で戻す。取り置きは1つの命令で一度に行うので、同時に押されても二重にならない。
// 環境変数が無い間は在庫管理なし（何個でも買える）。個数の初期値は buffet/stock-default.json（無い物は1個）。

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const enabled = () => !!(URL_ && TOKEN);
let defaults = {};
try { defaults = require("../buffet/stock-default.json"); } catch (e) { defaults = {}; }
const HOLD_SEC = 30 * 60;

async function redis(cmd) {
  const r = await fetch(URL_, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(cmd) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error("redis: " + (j.error || r.status));
  return j.result;
}
async function pipeline(cmds) {
  const r = await fetch(URL_ + "/pipeline", { method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(cmds) });
  const j = await r.json().catch(() => []);
  if (!r.ok) throw new Error("redis pipeline " + r.status);
  return j.map((x) => x.result);
}

const SWEEP = `
local ex = redis.call('ZRANGEBYSCORE','resq','-inf',ARGV[1])
for _, ref in ipairs(ex) do
  local h = redis.call('HGETALL','res:'..ref)
  for i = 1, #h, 2 do redis.call('INCRBY','stock:'..h[i], h[i+1]) end
  redis.call('DEL','res:'..ref); redis.call('ZREM','resq',ref)
end
`;
const RESERVE = SWEEP + `
for i, k in ipairs(KEYS) do
  local cur = tonumber(redis.call('GET', k) or '0')
  if cur < tonumber(ARGV[3 + i]) then return {0, k} end
end
for i, k in ipairs(KEYS) do
  redis.call('DECRBY', k, ARGV[3 + i])
  redis.call('HSET', 'res:'..ARGV[2], string.sub(k, 7), ARGV[3 + i])
end
redis.call('ZADD','resq', ARGV[1] + ${HOLD_SEC}, ARGV[2])
return {1}
`;
const RELEASE = `
local h = redis.call('HGETALL','res:'..ARGV[1])
for i = 1, #h, 2 do redis.call('INCRBY','stock:'..h[i], h[i+1]) end
redis.call('DEL','res:'..ARGV[1]); redis.call('ZREM','resq',ARGV[1])
return 1
`;
const COMMIT = `redis.call('DEL','res:'..ARGV[1]); redis.call('ZREM','resq',ARGV[1]); return 1`;

const now = () => Math.floor(Date.now() / 1000);
const seedCmds = (ids) => ids.map((id) => ["SETNX", "stock:" + id, String(defaults[id] != null ? defaults[id] : 1)]);

// 残り個数 { id: n }（取り置き中の分は引いてある）
async function getStock() {
  if (!enabled()) return null;
  const ids = Object.keys(defaults);
  if (ids.length) await pipeline(seedCmds(ids));
  await redis(["EVAL", SWEEP, "0", String(now())]);
  const vals = ids.length ? await redis(["MGET"].concat(ids.map((i) => "stock:" + i))) : [];
  const out = {}; ids.forEach((id, i) => { out[id] = Math.max(0, parseInt(vals[i], 10) || 0); });
  return out;
}
// ids: { id: 個数 }。取り置けたら {ok:true}、足りなければ {ok:false, soldOut:[id]}。在庫管理なしなら常に ok。
async function reserve(ref, want) {
  if (!enabled()) return { ok: true, skipped: true };
  const ids = Object.keys(want);
  await pipeline(seedCmds(ids));
  const r = await redis(["EVAL", RESERVE, String(ids.length)].concat(ids.map((i) => "stock:" + i), [String(now()), ref, "0"], ids.map((i) => String(want[i]))).flat());
  return r[0] === 1 ? { ok: true } : { ok: false, soldOut: [String(r[1]).slice(6)] };
}
async function release(ref) { if (enabled()) await redis(["EVAL", RELEASE, "0", ref]); }
async function commit(ref) { if (enabled()) await redis(["EVAL", COMMIT, "0", ref]); }
async function setStock(id, qty) { if (!enabled()) return false; await redis(["SET", "stock:" + id, String(Math.max(0, qty | 0))]); return true; }

module.exports = { enabled, getStock, reserve, release, commit, setStock };
