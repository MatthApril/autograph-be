const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const authentication = require("../src/middlewares/authentication");
process.env.ACCESS_TOKEN_SECRET = "test-access-secret-not-for-production";
async function run(token) {
  const req = {headers: token ? {authorization: "Bearer " + token} : {}};
  const result = {status: 200, next: false};
  const res = {status(code) { result.status = code; return this; },
    json(body) { result.body = body; return this; }};
  await authentication(req, res, () => { result.next = true; result.user = req.user; });
  return result;
}
test("Bearer JWT is required and expired tokens are rejected", async () => {
  assert.equal((await run()).status, 401);
  const expired = jwt.sign({user_id: 1}, process.env.ACCESS_TOKEN_SECRET, {expiresIn:-1});
  assert.equal((await run(expired)).body.code, "TOKEN_EXPIRED");
  const other = jwt.sign({user_id: 1}, "not-the-access-secret");
  assert.equal((await run(other)).status,401);
  const ok = jwt.sign({user_id: 42}, process.env.ACCESS_TOKEN_SECRET, {expiresIn:60});
  const result = await run(ok);
  assert.equal(result.next,true);
  assert.equal(result.user.user_id,42);
});
