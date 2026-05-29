#!/usr/bin/env node

const API_BASE = "https://api.cloudflare.com/client/v4";

const domain = process.env.MAILBOX_DOMAIN || "taskscare.com";
const zoneId = process.env.CLOUDFLARE_ZONE_ID || process.env.MAILBOX_ZONE_ID || "";
const workerName = process.env.MAILBOX_WORKER_NAME || "taskscare-mailbox-email";
const replaceExistingMx = isTruthy(
  process.env.MAILBOX_REPLACE_EXISTING_MX || process.env.CLOUDFLARE_EMAIL_ROUTING_REPLACE_EXISTING_MX,
);
const recipients = (process.env.MAILBOX_ALLOWED_RECIPIENTS || "contacts@taskscare.com,info@taskscare.com")
  .split(",")
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);

const apiToken = process.env.CLOUDFLARE_API_TOKEN || process.env.CF || process.env.CF_ACCESS_TOKEN || "";
const globalApiKey =
  process.env.CLOUDFLARE_GLOBAL_API_KEY ||
  process.env.CLOUDFLARE_API_KEY ||
  process.env.CLOUDFARE_GLOBAL_API ||
  "";
const authEmail = process.env.CLOUDFLARE_EMAIL || "";

function isTruthy(value) {
  return ["1", "true", "yes", "on"].includes(
    String(value || "")
      .trim()
      .toLowerCase(),
  );
}

function headers() {
  const base = { "Content-Type": "application/json" };
  if (apiToken) {
    return { ...base, Authorization: `Bearer ${apiToken}` };
  }
  if (globalApiKey && authEmail) {
    return { ...base, "X-Auth-Key": globalApiKey, "X-Auth-Email": authEmail };
  }
  if (globalApiKey && !authEmail) {
    throw new Error(
      "CLOUDFLARE_GLOBAL_API_KEY/CLOUDFARE_GLOBAL_API is set, but CLOUDFLARE_EMAIL is missing.",
    );
  }
  throw new Error(
    "Missing Cloudflare credentials. Set CLOUDFLARE_API_TOKEN/CF or global key + CLOUDFLARE_EMAIL.",
  );
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...headers(),
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    const errorText = (payload.errors || [])
      .map((error) => `${error.code || "error"}: ${error.message}`)
      .join("; ");
    throw new Error(
      `${options.method || "GET"} ${path} failed (${response.status}): ${errorText || response.statusText}`,
    );
  }
  return payload;
}

function searchParams(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  return search.toString();
}

async function listDnsRecords(zone, params) {
  const records = [];
  let page = 1;
  let totalPages = 1;

  do {
    const query = searchParams({ ...params, page, per_page: 100 });
    const response = await request(`/zones/${zone.id}/dns_records?${query}`);
    records.push(...(response.result || []));
    totalPages = response.result_info?.total_pages || 1;
    page += 1;
  } while (page <= totalPages);

  return records;
}

function isCloudflareEmailMx(record) {
  const content = String(record.content || "")
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");
  return content.endsWith(".mx.cloudflare.net");
}

async function removeBlockingMxRecords(zone) {
  const records = await listDnsRecords(zone, { type: "MX", name: domain });
  const blockers = records.filter((record) => !isCloudflareEmailMx(record));

  if (blockers.length === 0) {
    console.log("No non-Cloudflare MX records are blocking Email Routing.");
    return;
  }

  const summary = blockers
    .map((record) => `${record.name} ${record.priority ?? ""} ${record.content}`.trim())
    .join("; ");

  if (!replaceExistingMx) {
    throw new Error(
      `Non-Cloudflare MX records exist: ${summary}. Set MAILBOX_REPLACE_EXISTING_MX=true to cut over to Cloudflare Email Routing.`,
    );
  }

  console.log(`Replacing existing MX records for ${domain}: ${summary}`);
  for (const record of blockers) {
    await request(`/zones/${zone.id}/dns_records/${record.id}`, { method: "DELETE" });
    console.log(`Deleted MX record ${record.name} -> ${record.content}.`);
  }
}

async function getEmailRoutingSettings(zone) {
  const settings = await request(`/zones/${zone.id}/email/routing`);
  const result = settings.result || {};
  console.log(
    `Email Routing settings: enabled=${String(result.enabled)} status=${result.status || "unknown"}.`,
  );
  return result;
}

function mailboxRule(recipient, priority) {
  return {
    name: `TasksCare mailbox ${recipient}`,
    enabled: true,
    priority,
    matchers: [{ type: "literal", field: "to", value: recipient }],
    actions: [{ type: "worker", value: [workerName] }],
  };
}

function matchesRecipient(rule, recipient) {
  return (rule.matchers || []).some(
    (matcher) =>
      matcher.type === "literal" &&
      matcher.field === "to" &&
      String(matcher.value || "").toLowerCase() === recipient,
  );
}

async function main() {
  if (recipients.length === 0) {
    throw new Error("MAILBOX_ALLOWED_RECIPIENTS resolved to an empty list.");
  }

  let zone = zoneId ? { id: zoneId, name: domain } : null;
  if (!zone) {
    const zones = await request(`/zones?name=${encodeURIComponent(domain)}&per_page=10`);
    zone = zones.result?.find((item) => item.name === domain);
    if (!zone) {
      throw new Error(`Cloudflare zone not found for ${domain}. Confirm the credential owns this zone.`);
    }
  }

  console.log(`Using Cloudflare zone ${domain} (${zone.id}).`);

  await getEmailRoutingSettings(zone);
  await removeBlockingMxRecords(zone);

  try {
    await request(`/zones/${zone.id}/email/routing/dns`, { method: "POST" });
    console.log("Email Routing DNS records were enabled/configured.");
  } catch (error) {
    console.warn(`Email Routing DNS setup returned a warning: ${error.message}`);
  }

  const finalSettings = await getEmailRoutingSettings(zone);
  if (finalSettings.enabled !== true || finalSettings.status !== "ready") {
    throw new Error(
      `Email Routing is not ready for ${domain}. enabled=${String(finalSettings.enabled)} status=${
        finalSettings.status || "unknown"
      }. Check existing MX records or Cloudflare Email Routing setup.`,
    );
  }

  const existingRules = await request(`/zones/${zone.id}/email/routing/rules?per_page=100`);
  for (const [index, recipient] of recipients.entries()) {
    const body = mailboxRule(recipient, 10 + index);
    const existing = (existingRules.result || []).find((rule) => matchesRecipient(rule, recipient));

    if (existing?.id) {
      await request(`/zones/${zone.id}/email/routing/rules/${existing.id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      console.log(`Updated Email Routing rule for ${recipient} -> Worker ${workerName}.`);
      continue;
    }

    await request(`/zones/${zone.id}/email/routing/rules`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    console.log(`Created Email Routing rule for ${recipient} -> Worker ${workerName}.`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
