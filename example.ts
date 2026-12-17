import { loadTelemetry, runRecaptcha } from "./src";

const result = await runRecaptcha({
  siteKey: "APP_SITE_KEY",
  packageName: "APP_PACKAGE_NAME",
  sdkVersion: "APP_SDK_VERSION",
  iosVersion: "APP_IOS_VERSION",
  sessionId: "APP_SESSION_ID",
  action: "APP_ACTION",
  baseUrl: "https://www.recaptcha.net/recaptcha/api3",
  telemetryBytes: await loadTelemetry(),
});

console.log({
  uuid: result.uuid,
  recaptchaToken: result.mrr.token,
  tokenLength: result.mrr.token.length,
});
