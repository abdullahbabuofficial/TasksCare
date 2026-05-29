import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const RETRYABLE_STATUSES = new Set([
  408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 527,
]);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function errorMessage(error: unknown): string {
  if (!error) return "";
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

export function isRetryableSupabaseError(error: unknown): boolean {
  if (!error) return false;
  const record = error as Record<string, unknown>;
  const status = Number(record.status ?? record.statusCode ?? record.code);
  if (RETRYABLE_STATUSES.has(status)) return true;

  const text = errorMessage(error).toLowerCase();
  return (
    text.includes("timeout") ||
    text.includes("timed out") ||
    text.includes("retryable") ||
    text.includes("fetch failed") ||
    text.includes("network") ||
    text.includes("cloudflare") ||
    text.includes("ssl handshake") ||
    text.includes("web server is down") ||
    text.includes("database timed out") ||
    text.includes("temporarily") ||
    text.includes("unexpected token '<'") ||
    /\b5(?:0[0-4]|2[0-7])\b/.test(text)
  );
}

export async function retrySupabaseResult<T extends { error: unknown }>(
  label: string,
  fn: () => PromiseLike<T>,
  attempts = 5,
): Promise<T> {
  let lastResult: T | undefined;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const result = await fn();
      lastResult = result;
      if (!isRetryableSupabaseError(result.error) || attempt === attempts) {
        return result;
      }
      console.warn(`[live-e2e] ${label} retry ${attempt}/${attempts}: ${errorMessage(result.error)}`);
    } catch (error) {
      if (!isRetryableSupabaseError(error) || attempt === attempts) {
        throw error;
      }
      console.warn(`[live-e2e] ${label} retry ${attempt}/${attempts}: ${errorMessage(error)}`);
    }

    await sleep(Math.min(8_000, 500 * 2 ** (attempt - 1)));
  }

  return lastResult!;
}

export const retryingFetch: typeof fetch = async (input, init) => {
  const method = (init?.method ?? "GET").toUpperCase();
  const canRetry = method === "GET" || method === "HEAD";
  let lastResponse: Response | undefined;
  let lastError: unknown;

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(input, init);
      if (!canRetry || !RETRYABLE_STATUSES.has(response.status) || attempt === 4) {
        return response;
      }
      lastResponse = response;
    } catch (error) {
      lastError = error;
      if (!canRetry || attempt === 4) {
        throw error;
      }
    }

    await sleep(Math.min(4_000, 400 * 2 ** (attempt - 1)));
  }

  if (lastResponse) return lastResponse;
  throw lastError ?? new Error("Supabase fetch failed before receiving a response");
};

export function createLiveClient(supabaseUrl: string, supabaseKey: string): SupabaseClient {
  return createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: retryingFetch },
  });
}

async function findProfileIdByEmail(admin: SupabaseClient, email: string): Promise<string | null> {
  const { data, error } = await retrySupabaseResult(`profile lookup after createUser(${email})`, () =>
    admin.from("profiles").select("id").eq("email", email).maybeSingle(),
  );
  if (error) return null;
  return typeof data?.id === "string" ? data.id : null;
}

export async function createAuthUserWithRetry(
  admin: SupabaseClient,
  params: {
    email: string;
    password: string;
    email_confirm?: boolean;
    user_metadata?: Record<string, unknown>;
  },
): Promise<string> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const { data, error } = await admin.auth.admin.createUser(params);
    if (!error && data.user?.id) {
      return data.user.id;
    }

    lastError = error;
    const existingId = await findProfileIdByEmail(admin, params.email);
    if (existingId) {
      return existingId;
    }

    if (!isRetryableSupabaseError(error) || attempt === 5) {
      break;
    }
    console.warn(`[live-e2e] createUser(${params.email}) retry ${attempt}/5: ${errorMessage(error)}`);
    await sleep(Math.min(10_000, 750 * 2 ** (attempt - 1)));
  }

  throw new Error(`createUser(${params.email}) failed: ${errorMessage(lastError)}`);
}

export async function signInWithPasswordWithRetry(
  client: SupabaseClient,
  email: string,
  password: string,
): Promise<void> {
  const { error } = await retrySupabaseResult(`sign-in(${email})`, () =>
    client.auth.signInWithPassword({ email, password }),
  );
  if (error) {
    throw new Error(`sign-in(${email}) failed: ${errorMessage(error)}`);
  }
}
