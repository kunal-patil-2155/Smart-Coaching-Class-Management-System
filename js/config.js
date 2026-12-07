// config.js
// Explicit Environment-Separated Firebase & Storage Gateway Configuration
// Never silently falls back from staging to production.

export const PRODUCTION_PROJECT_ID = "smart-coaching-class-system";
export const STAGING_PROJECT_ID = "smartclasshub-stg-synthetic";
export const STAGING_PROJECT_NUMBER = "609283404624";

export const PRODUCTION_FIREBASE_CONFIG = Object.freeze({
    apiKey: "AIzaSyByX9LSfst6x9fAw4YLzEsc85XBpJbcdJU",
    authDomain: "smart-coaching-class-system.firebaseapp.com",
    projectId: "smart-coaching-class-system",
    storageBucket: "smart-coaching-class-system.firebasestorage.app",
    messagingSenderId: "1053616388732",
    appId: "1:1053616388732:web:8308db1684c4f800fa67f9"
});

export const STAGING_GATEWAY_BASE_URL = "https://smartclasshub-gateway-staging.kp5443319.workers.dev";
export const PRODUCTION_GATEWAY_BASE_URL = "https://smartclasshub-gateway-production.kp5443319.workers.dev";

// Public Firebase Web App configuration for smartclasshub-stg-synthetic (609283404624).
export const STAGING_FIREBASE_CONFIG_TEMPLATE = Object.freeze({
    apiKey: "AIzaSyAGRr_LUwJuj9R9_Cd2oMt4vEcU7aOtOaw",
    authDomain: "smartclasshub-stg-synthetic.firebaseapp.com",
    projectId: STAGING_PROJECT_ID,
    storageBucket: "smartclasshub-stg-synthetic.firebasestorage.app",
    messagingSenderId: STAGING_PROJECT_NUMBER,
    appId: "1:609283404624:web:759607d5756ac542603255"
});

export function getAppEnvironment(explicitEnv = null) {
    const raw =
        explicitEnv ??
        (typeof globalThis !== "undefined" ? globalThis.__SCH_ENV__ : undefined) ??
        "production";

    if (raw !== "production" && raw !== "staging") {
        throw new Error(`Unsupported application environment '${String(raw)}'. Expected 'production' or 'staging'.`);
    }
    return raw;
}

export function resolveFirebaseConfig(explicitEnv = null, stagingOverride = null) {
    const environment = getAppEnvironment(explicitEnv);
    if (environment === "production") {
        return { ...PRODUCTION_FIREBASE_CONFIG };
    }

    const runtimeOverride =
        stagingOverride ??
        (typeof globalThis !== "undefined" ? globalThis.__SCH_STAGING_FIREBASE_CONFIG__ : null);

    const merged = {
        ...STAGING_FIREBASE_CONFIG_TEMPLATE,
        ...(runtimeOverride && typeof runtimeOverride === "object" ? runtimeOverride : {})
    };

    // Never silently fall back from staging to production; fail closed if incomplete or mismatched.
    if (merged.projectId !== STAGING_PROJECT_ID) {
        throw new Error(
            `Staging Firebase projectId mismatch: expected '${STAGING_PROJECT_ID}', got '${String(merged.projectId)}'.`
        );
    }
    if (!merged.apiKey || typeof merged.apiKey !== "string" || !merged.appId || typeof merged.appId !== "string") {
        throw new Error(
            "Staging Firebase Web App configuration is incomplete (missing apiKey or appId for smartclasshub-stg-synthetic). Refusing silent fallback to production."
        );
    }

    return Object.freeze(merged);
}

export function resolveGatewayConfig(explicitEnv = null, gatewayOverride = null) {
    const environment = getAppEnvironment(explicitEnv);
    const runtimeOverride =
        gatewayOverride ??
        (typeof globalThis !== "undefined" ? globalThis.__SCH_GATEWAY_CONFIG__ : null);

    const defaultBaseUrl = environment === "staging" ? STAGING_GATEWAY_BASE_URL : PRODUCTION_GATEWAY_BASE_URL;
    let baseUrl = defaultBaseUrl;

    if (runtimeOverride && typeof runtimeOverride === "object" && typeof runtimeOverride.baseUrl === "string") {
        const candidate = runtimeOverride.baseUrl.trim();
        if (candidate) {
            let parsed;
            try {
                parsed = new URL(candidate);
            } catch {
                throw new Error(`Invalid Gateway override URL for '${environment}'.`);
            }
            const normalizedOrigin = parsed.origin;
            const isLocalStaging =
                environment === "staging" &&
                parsed.protocol === "http:" &&
                (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");

            if (environment === "production") {
                if (!PRODUCTION_GATEWAY_BASE_URL) {
                    throw new Error("Production Gateway URL is not configured; runtime overrides are rejected.");
                }
                if (normalizedOrigin !== new URL(PRODUCTION_GATEWAY_BASE_URL).origin || parsed.protocol !== "https:") {
                    throw new Error("Cross-environment or external Gateway override rejected in production.");
                }
            } else {
                const stagingOrigin = new URL(STAGING_GATEWAY_BASE_URL).origin;
                if (!isLocalStaging && (parsed.protocol !== "https:" || normalizedOrigin !== stagingOrigin)) {
                    throw new Error("Cross-environment or external Gateway override rejected in staging.");
                }
            }
            baseUrl = normalizedOrigin;
        }
    }

    return Object.freeze({
        environment,
        baseUrl
    });
}

// Preserve default production export for existing callers when __SCH_ENV__ is not set to 'staging'.
export const firebaseConfig =
    getAppEnvironment() === "production"
        ? { ...PRODUCTION_FIREBASE_CONFIG }
        : resolveFirebaseConfig("staging");

export const appConfig = {
    instituteName: "Smart Coaching Classes",
    demoMode: false,
    version: "1.0.0",
    environment: getAppEnvironment()
};
