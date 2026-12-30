const env = process.env;

export interface AppConfig {
  appName: string;
  kofiUsername: string;
  timeZone: string;
}

/**
 * Reads runtime environment variables via bracket access so Next.js/Webpack
 * does not statically inline empty Docker build-time values on the server.
 */
export function getAppConfig(): AppConfig {
  return {
    appName: env["NEXT_PUBLIC_APP_NAME"] || "Queer Speed Meet",
    kofiUsername: env["NEXT_PUBLIC_KO_FI_USERNAME"] || "hannahbee91",
    timeZone: env["NEXT_PUBLIC_TIMEZONE"] || "America/Los_Angeles",
  };
}

export function getBaseUrl(): string {
  const raw = env["NEXTAUTH_URL"] || env["AUTH_URL"] || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}
