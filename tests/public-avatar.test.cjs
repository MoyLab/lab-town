const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("signed atlas uses a versioned URL and verifies bytes before decoding", async () => {
  const bytes = Buffer.from("synthetic digest fixture");
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  const requests = [], decoded = [], revoked = [];
  const context = vm.createContext({
    crypto: crypto.webcrypto, Blob, URL: {
      createObjectURL: () => "blob:verified",
      revokeObjectURL: url => revoked.push(url),
    },
    Image: class {
      naturalWidth=192; naturalHeight=320;
      async decode(){ decoded.push(this.src); }
    },
    fetch: async (url, options) => {
      requests.push([url, options.credentials, options.redirect, options.mode]);
      return {status: 200, arrayBuffer: async () => Uint8Array.from(bytes).buffer};
    },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../site/characters/member-status.js"), "utf8"), context);
  const member = {role:"member-1", appearance:"custom", avatarSha256:digest};
  assert.ok(await context.loadCharacterImage(member));
  assert.deepEqual(requests, [[`assets/characters/custom/member-1.png?v=${digest}`, "omit", "error", "same-origin"]]);
  assert.deepEqual(decoded, ["blob:verified"]);
  assert.deepEqual(revoked, ["blob:verified"]);
  assert.equal(await context.loadCharacterImage({...member, avatarSha256:"0".repeat(64)}), null);
  assert.deepEqual(decoded, ["blob:verified"]);
});

test("a cached roster cannot restore an older artwork or footstep effect", () => {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../site/characters/member-status.js"), "utf8"), context);
  const member = {role:"ruguoh", name:"Old", memberType:"student", appearance:"custom",
    sprite:0, footstepEffect:"stars", idleRoute:"town-roam"};
  const profile = {id:"member-1", name:"Current", memberType:"student",
    avatar:{sprite:1, effect:"none", route:"default", sha256:null}};
  assert.equal(context.matchesAvatar(member, profile), false);
  assert.equal(context.matchesAvatar({role:"ruguoh", sprite:1}, profile), true);
  assert.equal(context.matchesAvatar({...member, avatarSha256:"a".repeat(64)}, {...profile, avatar:undefined}), false);
});
