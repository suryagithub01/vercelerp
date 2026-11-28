const clients = new Set();

export function addSseClient(res, meta = {}) {
  const client = { res, ...meta };
  clients.add(client);
  res.on('close', () => {
    clients.delete(client);
  });
  return client;
}

export function broadcastWorkspaceUpdate(workspaceId, workspace = null) {
  const payload = JSON.stringify({
    type: 'workspace_updated',
    workspaceId: Number(workspaceId),
    workspace,
    timestamp: Date.now(),
  });
  for (const client of clients) {
    try {
      client.res.write(`data: ${payload}\n\n`);
    } catch {
      clients.delete(client);
    }
  }
}

export function broadcastPlatformUpdate() {
  const payload = JSON.stringify({
    type: 'platform_updated',
    timestamp: Date.now(),
  });
  for (const client of clients) {
    try {
      client.res.write(`data: ${payload}\n\n`);
    } catch {
      clients.delete(client);
    }
  }
}
