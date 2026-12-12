// One line per proxied request. Never log bodies, cookies, query strings or auth headers.
export function logRequest(method: string, path: string, status: number, ms: number, error?: string): void {
  const time = new Date().toISOString();
  process.stdout.write(`${time} ${method} ${path} ${status} ${ms.toFixed(0)}ms${error ? ` error=${JSON.stringify(error)}` : ''}\n`);
}
