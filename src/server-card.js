// The MCP Server Card, so a client or scanner can find the /mcp server from this host's /.well-known.
// The name, version and tools are read from src/mcp.js, so the card cannot list a tool the server does not have.
import { SERVER_INFO, TOOLS } from './mcp.js';

export function serverCard(origin) {
  const base = new URL('/', origin).origin;
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name: 'si.flisk/analytics',
    title: 'Flisk Analytics',
    description: 'Cookieless web analytics: add a site, get the install snippet and read its visitor numbers.',
    version: SERVER_INFO.version,
    websiteUrl: `${base}/`,
    remotes: [
      {
        type: 'streamable-http',
        url: `${base}/mcp`,
        headers: [
          {
            name: 'Authorization',
            description: `An analytics key, sent as "Bearer fa_...". Create one at ${base}/tokens after signing in. Not needed by clients that sign in with OAuth.`,
            isRequired: false,
            isSecret: true,
            value: 'Bearer {analytics_key}',
            variables: { analytics_key: { description: 'Your analytics key', isRequired: true, isSecret: true } },
          },
        ],
      },
    ],
    tools: TOOLS.map(({ name, description }) => ({ name, description })),
  };
}

export const serverCardJson = (origin) => `${JSON.stringify(serverCard(origin), null, 2)}\n`;
