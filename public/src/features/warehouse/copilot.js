// In-memory MCP tools, exclusively for the simulated humanoid. No transport
// leaves the tab; both players use the same robot command interlocks.
const tools = [
  ['read_telemetry', 'Read the current simulated arm and belt state.'],
  ['inspect_cargo', 'Check the lifted freight and confirm its outbound route.'],
  ['release_load', 'Transfer the freight to the synchronized belt.'],
].map(([name, description]) => ({ name, description, inputSchema: {
  type: 'object', properties: {}, additionalProperties: false,
} }));

export function createRobotServer(shift) {
  let initialized = false;
  return ({ id, method, params }) => {
    const error = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
    const reply = result => ({ jsonrpc: '2.0', id, result });
    if (method === 'initialize') return reply({
      protocolVersion: '2025-06-18', capabilities: { tools: {} },
      serverInfo: { name: 'orbital-freight-sim', version: '0.3.0' },
    });
    if (method === 'notifications/initialized') { initialized = true; return; }
    if (!initialized) return error(-32002, 'Not initialized');
    if (method === 'tools/list') return reply({ tools });
    if (method !== 'tools/call') return error(-32601, 'Method not found');
    const name = params?.name;
    if (!tools.some(tool => tool.name === name) || Object.keys(params.arguments ?? {}).length) {
      return error(-32602, 'Invalid tool or arguments');
    }
    let failure;
    if (name !== 'read_telemetry') {
      if (shift.partner === 'off') failure = 'Partner offline';
      else if (name === 'release_load' && (shift.partner !== 'relay' || !shift.locked)) {
        failure = 'Relay not aligned';
      } else failure = shift.command(name === 'inspect_cargo' ? 'inspect' : 'release');
      if (!failure) shift.lastTool = name;
    }
    const state = shift.telemetry();
    return reply({ isError: !!failure, structuredContent: state,
      content: [{ type: 'text', text: failure || JSON.stringify(state) }] });
  };
}

export function createCopilot(shift) {
  const send = createRobotServer(shift);
  let id = 0;
  const request = (method, params) => send({ jsonrpc: '2.0', id: ++id, method, params }).result;
  request('initialize', { protocolVersion: '2025-06-18', capabilities: {},
    clientInfo: { name: 'devin-sim', version: '0.3.0' } });
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  const call = name => request('tools/call', { name, arguments: {} });
  return () => {
    if (shift.partner === 'off' || shift.stopped || !shift.holding) return;
    const state = call('read_telemetry').structuredContent;
    if (!state.inspected && (state.mode === 'lift' || state.mode === 'carry')) call('inspect_cargo');
    if (shift.partner === 'relay' && state.aligned) call('release_load');
  };
}
