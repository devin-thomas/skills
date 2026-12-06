import assert from 'node:assert/strict';
import test from 'node:test';
import { startLoopbackMcpServer as startServer } from '../../dist/mcp/index.js';
import { catalogBundle } from '../support/bundle.mjs';

const startLoopbackMcpServer = (options = {}) => startServer({ bundle: catalogBundle, ...options });

async function post(url, message, protocolVersion) {
  return fetch(url, {
    method: 'POST',
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      ...(protocolVersion ? { 'mcp-protocol-version': protocolVersion } : {}),
      ...(protocolVersion === '2026-07-28' ? { 'mcp-method': message.method } : {}),
    },
    body: JSON.stringify(message),
  });
}

async function jsonFrom(response) {
  const body = await response.text();
  if (response.headers.get('content-type')?.includes('text/event-stream')) {
    const data = body.split(/\r?\n/).find((line) => line.startsWith('data: '));
    assert.ok(data, body);
    return JSON.parse(data.slice(6));
  }
  return JSON.parse(body);
}

test('loopback MCP accepts initialization then exposes only list and show with show id required', async (t) => {
  const server = await startLoopbackMcpServer();
  t.after(() => server.close());

  const initialized = await post(server.url, {
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'skills-test', version: '1.0.0' } },
  });
  assert.equal(initialized.status, 200);
  assert.equal((await jsonFrom(initialized)).result.protocolVersion, '2025-11-25');

  const listed = await post(server.url, { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, '2025-11-25');
  assert.equal(listed.status, 200);
  const tools = (await jsonFrom(listed)).result.tools;
  assert.equal(tools.length, 2);
  const show = tools.find((tool) => tool.name.includes('catalog.show'));
  assert.ok(show);
  assert.deepEqual(show.inputSchema.required, ['id']);
  assert.deepEqual(show.inputSchema.properties.id, { type: 'string', minLength: 1 });
});

test('loopback MCP accepts a sessionless current-version catalog request', async (t) => {
  const server = await startLoopbackMcpServer();
  t.after(() => server.close());

  const response = await post(server.url, {
    jsonrpc: '2.0', id: 3, method: 'tools/list',
    params: { _meta: {
      'io.modelcontextprotocol/protocolVersion': '2026-07-28',
      'io.modelcontextprotocol/clientCapabilities': {},
    } },
  }, '2026-07-28');
  assert.equal(response.status, 200, await response.clone().text());
  const payload = await jsonFrom(response);
  assert.equal(payload.result.tools.length, 2);
});

test('loopback MCP rejects non-loopback Host and Origin headers', async (t) => {
  const server = await startLoopbackMcpServer();
  t.after(() => server.close());
  const response = await fetch(server.url, {
    method: 'POST',
    headers: { host: 'example.com', origin: 'http://example.com', 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(response.status, 403);
});

test('loopback MCP answers show for a retired id with its pointer entry, and still refuses an unknown id', async (t) => {
  const server = await startLoopbackMcpServer();
  t.after(() => server.close());
  const call = async (id, name) => {
    const listed = await jsonFrom(await post(server.url, { jsonrpc: '2.0', id: 10, method: 'tools/list', params: {} }, '2025-11-25'));
    const tool = listed.result.tools.find((candidate) => candidate.name.includes('catalog.show')).name;
    return jsonFrom(await post(server.url, { jsonrpc: '2.0', id, method: 'tools/call', params: { name: tool, arguments: { id: name } } }, '2025-11-25'));
  };

  const retired = await call(11, 'perfect-playlist');
  assert.ok(!retired.result.isError, JSON.stringify(retired));
  const text = JSON.stringify(retired.result);
  assert.match(text, /perfect-playlist left the Uppercut Labs skills catalog in 2\.0\.0\. It ships with Perfect Playlist: python -m pip install perfect-playlist\. Details: https:\/\/starter\.uppercut-labs\.com\/skills\/perfect-playlist/);
  assert.doesNotMatch(text, /Nothing was installed|Unknown skill/);
  const data = JSON.parse(retired.result.content[0].text).result;
  assert.equal(data.kind, 'retired');
  assert.equal(data.pointer, 'perfect-playlist');
  assert.equal(data.retiredIn, '2.0.0');
  assert.equal(data.install[0].kind, 'pypi');

  const unknown = await call(12, 'no-such-skill');
  assert.ok(unknown.result?.isError || unknown.error, JSON.stringify(unknown));
});

test('loopback MCP list names the catalog skills, then the products that ship their own, like the command line', async (t) => {
  const server = await startLoopbackMcpServer();
  t.after(() => server.close());
  const listed = await jsonFrom(await post(server.url, { jsonrpc: '2.0', id: 20, method: 'tools/list', params: {} }, '2025-11-25'));
  const tool = listed.result.tools.find((candidate) => candidate.name.includes('catalog.list')).name;
  const called = await jsonFrom(await post(server.url, { jsonrpc: '2.0', id: 21, method: 'tools/call', params: { name: tool, arguments: {} } }, '2025-11-25'));
  assert.ok(!called.result.isError, JSON.stringify(called));
  const entries = JSON.parse(called.result.content[0].text).result;
  const skills = entries.filter(({ kind }) => kind === 'skill');
  const pointers = entries.filter(({ kind }) => kind === 'pointer');
  assert.equal(skills.length + pointers.length, entries.length, 'every entry says what it is');
  assert.deepEqual(skills.map(({ id }) => id), catalogBundle.manifest.skills.map(({ id }) => id));
  assert.deepEqual(entries.map(({ kind }) => kind), [...skills, ...pointers].map(({ kind }) => kind), 'skills come first');
  assert.deepEqual(pointers.map(({ id, title, install, replaces }) => ({ id, title, install, replaces })),
    catalogBundle.pointers.map((pointer) => ({ id: pointer.id, title: pointer.title, install: pointer.install[0].text, replaces: pointer.replaces })));
  assert.ok(pointers.length >= 5);
  assert.ok(pointers.some(({ id, replaces }) => id === 'perfect-playlist' && replaces.includes('perfect-playlist')));
});
