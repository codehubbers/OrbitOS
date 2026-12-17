export function getAllowedSocketOrigins() {
  const origins = new Set();
  const configuredUrl = process.env.ORBITOS_PUBLIC_URL?.trim();

  if (configuredUrl) {
    try {
      origins.add(new URL(configuredUrl).origin);
    } catch {
      // An invalid URL is ignored; production requests with an Origin header
      // then fail closed until the deployment is configured correctly.
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    const ports = new Set(['3000', '3001', '4100']);
    if (process.env.ORBITOS_DEV_PORT) {
      ports.add(process.env.ORBITOS_DEV_PORT);
    }
    for (const port of ports) {
      origins.add(`http://localhost:${port}`);
      origins.add(`http://127.0.0.1:${port}`);
    }
  }

  return origins;
}

export function isAllowedSocketOrigin(
  origin,
  allowedOrigins = getAllowedSocketOrigins(),
) {
  return !origin || allowedOrigins.has(origin);
}
