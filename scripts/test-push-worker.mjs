import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const source = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
const ORIGIN = "https://academy.example";
function setup() {
  const listeners = new Map();
  const events = [];
  let windows = [];
  let fetchFails = false;
  const fetchMock = async (req) => {
    events.push(["fetch", req]);
    if (fetchFails) throw Error("offline");
    return new Response("fixture");
  };
  const cache = {
    put: async (key) => { events.push(["cache", key]); },
    match: async (key) => key === "/" ? new Response("public offline") : undefined,
  };
  const self = {
    addEventListener: (type, f) => listeners.set(type, f),
    location: { origin: ORIGIN },
    skipWaiting: async () => { events.push(["skipWaiting"]); },
    registration: { showNotification: async (title, options) => { events.push(["show", title, options]); } },
    clients: {
      claim: async () => { events.push(["claim"]); },
      matchAll: async () => windows,
      openWindow: async (url) => { events.push(["open", url]); },
    },
  };
  const caches = {
    open: async () => cache,
    keys: async () => ["ameen-v1", "ameen-v2", "other-feature"],
    delete: async (key) => { events.push(["purge", key]); },
  };
  runInNewContext(source, { self, caches, fetch: fetchMock, Request, Response, URL });
  const dispatch = async (type, rest = {}) => {
    let promise;
    listeners.get(type)({ waitUntil: (p) => { promise = p; }, respondWith: (p) => { promise = p; }, ...rest });
    return promise;
  };
  return { events, dispatch, setWindows: (value) => { windows = value; }, goOffline: () => { fetchFails = true; } };
}

test("worker never caches navigation responses, scopes cleanup and keeps anonymous offline fallback", async () => {
  const { events, dispatch, goOffline } = setup();
  await dispatch("install");
  assert.equal(events[0][1].credentials, "omit");
  await dispatch("activate");
  assert.deepEqual(events.filter(([type]) => type === "purge"), [["purge", "ameen-v1"]]);
  const navigation = { url: ORIGIN + "/community/messages", method: "GET", mode: "navigate" };
  await dispatch("fetch", { request: navigation });
  assert.deepEqual(events.filter(([type]) => type === "cache"), [["cache", "/"]]);
  goOffline();
  assert.equal(await (await dispatch("fetch", { request: navigation })).text(), "public offline");
  assert.equal(await dispatch("fetch", { request: { url: ORIGIN + "/api/notifications", method: "GET" } }), undefined);
});

test("worker notification click restricts paths and waits for the chosen window navigation", async () => {
  const { events, dispatch, setWindows } = setup();
  for (const link of ["https://outside.example/", "//outside.example/", "/\\outside.example/"]) {
    await dispatch("notificationclick", { notification: { close() {}, data: { link } } });
  }
  assert.deepEqual(events, [["open", ORIGIN + "/"], ["open", ORIGIN + "/"], ["open", ORIGIN + "/"]]);
  const focus = async () => { events.push(["focus"]); };
  setWindows([{ url: ORIGIN + "/community", navigate: async (url) => { events.push(["navigate", url]); return { focus }; }, focus }]);
  await dispatch("notificationclick", { notification: { close() {}, data: { link: "/community/messages" } } });
  assert.deepEqual(events.slice(-2), [["navigate", ORIGIN + "/community/messages"], ["focus"]]);
});

test("worker handles malformed push payloads safely", async () => {
  const { events, dispatch } = setup();
  await dispatch("push", { data: { json() { throw new SyntaxError(); } } });
  assert.equal(events[0][1], "أكاديمية أمين");
  assert.equal(events[0][2].data.link, "/");
});
