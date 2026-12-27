import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const binDirectory = process.env.WRONG_NEBULA_BIN_DIR ?? path.join(os.homedir(), '.local/bin');
const initializeRequest = `${JSON.stringify({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: {name: 'wrong-nebula-smoke-test', version: '1.0.0'},
  },
})}\n`;

const servers = [
  {name: 'Sculta MCP', command: 'sculta-mcp'},
  {name: 'Hullyeah MCP', command: 'hullyeah-mcp'},
  {name: 'BoneDry MCP', command: 'bonedry', args: ['mcp']},
  {name: 'Jolteon MCP', command: 'jolteon-mcp'},
  {name: 'RootCause MCP', command: 'rootcause', args: ['mcp']},
  {name: 'Clipen MCP', command: 'clipen', args: ['mcp']},
];

for (const server of servers) {
  const executable = path.join(binDirectory, server.command);
  const result = spawnSync(executable, server.args ?? [], {
    input: initializeRequest,
    encoding: 'utf8',
    timeout: 10000,
    maxBuffer: 1024 * 1024,
  });

  if (result.error) {
    throw new Error(`${server.name} failed to start or respond: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`${server.name} exited with status ${result.status}: ${result.stderr.trim()}`);
  }

  const response = (result.stdout ?? '')
    .split(/\r?\n/)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .find((message) => message?.jsonrpc === '2.0' && message.id === 1);

  if (!response?.result?.protocolVersion) {
    throw new Error(`${server.name} did not return a valid MCP initialize result.`);
  }

  console.log(`${server.name}: initialize OK (${response.result.protocolVersion})`);
}
