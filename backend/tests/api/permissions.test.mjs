import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  apiRequest,
  apiRequestWithoutSession,
  requestAs,
} from "./helpers.mjs";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const apiDir = path.resolve(currentDir, "../../src/app/api");
const permissionsFile = path.resolve(currentDir, "../../src/lib/permissions.ts");
const frontendAccessFile = path.resolve(
  currentDir,
  "../../../frontend/src/lib/access-data.ts",
);

const PERMISSION_KEYS = [
  "sales",
  "sales_returns",
  "products",
  "stock",
  "warehouses",
  "purchases",
  "purchase_returns",
  "customers",
  "suppliers",
  "debtors",
  "payments",
  "expenses",
  "reports",
  "settings",
  "notifications",
  "announcements",
];

const ADMIN_DEFAULTS = {
  sales: true,
  sales_returns: true,
  products: true,
  stock: true,
  warehouses: false,
  purchases: false,
  purchase_returns: false,
  customers: true,
  suppliers: false,
  debtors: true,
  payments: true,
  expenses: false,
  reports: true,
  settings: false,
  notifications: true,
  announcements: false,
};

const FRONTEND_ROUTE_PERMISSIONS = {
  "/products": "products",
  "/stock": "stock",
  "/warehouses": "warehouses",
  "/sales": "sales",
  "/sales-return": "sales_returns",
  "/purchases": "purchases",
  "/purchase-return": "purchase_returns",
  "/people": "customers",
  "/suppliers": "suppliers",
  "/debtors": "debtors",
  "/payments": "payments",
  "/expenses": "expenses",
  "/reports": "reports",
};

const PUBLIC_ROUTES = new Set([
  "auth/[...path]/route.ts",
  "auth/owner-access/route.ts",
  "health/db/route.ts",
  "health/route.ts",
]);

const PROTECTED_GET_ENDPOINTS = [
  "/api/sales",
  "/api/sales/returns",
  "/api/products",
  "/api/stock",
  "/api/warehouses",
  "/api/purchases",
  "/api/purchases/returns",
  "/api/customers",
  "/api/suppliers",
  "/api/payments",
  "/api/expenses",
  "/api/reports/dashboard",
  "/api/settings",
  "/api/users",
  "/api/announcements",
  "/api/notifications",
  "/api/audit-logs",
];

const ADMIN_DENIED_GET = [
  { path: "/api/warehouses", permission: "warehouses" },
  { path: "/api/purchases", permission: "purchases" },
  { path: "/api/purchases/returns", permission: "purchase_returns" },
  { path: "/api/suppliers", permission: "suppliers" },
  { path: "/api/expenses", permission: "expenses" },
  { path: "/api/settings", permission: "settings" },
  { path: "/api/users", roleOnly: true },
];

const ADMIN_ALLOWED_GET = [
  { path: "/api/sales", permission: "sales" },
  { path: "/api/sales/returns", permission: "sales_returns" },
  { path: "/api/products", permission: "products" },
  { path: "/api/stock", permission: "stock" },
  { path: "/api/customers", permission: "customers" },
  { path: "/api/payments", permission: "payments" },
  { path: "/api/reports/dashboard", permission: "reports" },
  { path: "/api/notifications" },
  { path: "/api/announcements" },
];

const ADMIN_DENIED_MUTATIONS = [
  {
    path: "/api/warehouses",
    method: "POST",
    body: {},
    permission: "warehouses",
  },
  {
    path: "/api/announcements",
    method: "POST",
    body: {},
    permission: "announcements",
  },
  {
    path: "/api/settings",
    method: "PATCH",
    body: {},
    permission: "settings",
  },
  { path: "/api/users", method: "POST", body: {}, roleOnly: true },
];

function listRouteFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listRouteFiles(fullPath));
    } else if (entry.name === "route.ts") {
      files.push(fullPath);
    }
  }
  return files;
}

function authCallPattern() {
  return /requirePermission\s*\(|requireRole\s*\(|requireRequestSession\s*\(|assertPermission\s*\(/;
}

test("role defaults match the reviewed permission matrix", () => {
  const source = readFileSync(permissionsFile, "utf8");
  const keysBlock = source.slice(
    source.indexOf("PERMISSION_KEYS = ["),
    source.indexOf("] as const"),
  );
  for (const key of PERMISSION_KEYS) {
    assert.match(keysBlock, new RegExp(`"${key}"`), `Missing permission key ${key}`);
  }

  const adminBlock = source.slice(
    source.indexOf("const adminDefaults"),
    source.indexOf("const superAdminDefaults"),
  );
  for (const [key, allowed] of Object.entries(ADMIN_DEFAULTS)) {
    assert.match(
      adminBlock,
      new RegExp(`\\b${key}: ${allowed}\\b`),
      `Admin default for ${key} should be ${allowed}`,
    );
  }

  const superBlock = source.slice(
    source.indexOf("const superAdminDefaults"),
    source.indexOf("export const ROLE_DEFAULTS"),
  );
  assert.match(superBlock, /PERMISSION_KEYS\.map\(\(key\) => \[key, true\]\)/);
});

test("frontend defaults and route gates match the reviewed matrix", () => {
  const source = readFileSync(frontendAccessFile, "utf8");

  const typeBlock = source.slice(
    source.indexOf("export type PermissionKey"),
    source.indexOf("export type AdminPermissions"),
  );
  for (const key of PERMISSION_KEYS) {
    assert.match(typeBlock, new RegExp(`"${key}"`), `Missing frontend key ${key}`);
  }

  const adminBlock = source.slice(
    source.indexOf("export const defaultAdminPermissions"),
    source.indexOf("export const permissionGroups"),
  );
  for (const [key, allowed] of Object.entries(ADMIN_DEFAULTS)) {
    assert.match(
      adminBlock,
      new RegExp(`\\b${key}: ${allowed}\\b`),
      `Frontend admin default for ${key} should be ${allowed}`,
    );
  }

  const routesBlock = source.slice(
    source.indexOf("export const routePermissions"),
    source.indexOf("export function normalizePermissions"),
  );
  for (const [route, permission] of Object.entries(FRONTEND_ROUTE_PERMISSIONS)) {
    assert.match(
      routesBlock,
      new RegExp(`"${route}": "${permission}"`),
      `Frontend route ${route} should require ${permission}`,
    );
  }
});

test("every API handler requires a session, permission, or role", () => {
  const routeFiles = listRouteFiles(apiDir);
  assert.ok(routeFiles.length >= 20, "Expected to find API route handlers");

  for (const file of routeFiles) {
    const relative = path.relative(apiDir, file).replaceAll("\\", "/");
    if (PUBLIC_ROUTES.has(relative)) continue;

    const source = readFileSync(file, "utf8");
    const handlers = [
      ...source.matchAll(
        /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/g,
      ),
    ];
    assert.ok(handlers.length > 0, `${relative} exports no HTTP handlers`);

    for (let index = 0; index < handlers.length; index += 1) {
      const handler = handlers[index];
      const next = handlers[index + 1];
      const block = source.slice(handler.index, next?.index ?? source.length);
      assert.match(
        block,
        authCallPattern(),
        `${relative} ${handler[1]} must call an auth or permission helper`,
      );
    }

    for (const match of source.matchAll(
      /requirePermission\(\s*request,\s*"([a-z_]+)"\s*\)/g,
    )) {
      assert.ok(
        PERMISSION_KEYS.includes(match[1]),
        `${relative} uses unknown permission ${match[1]}`,
      );
    }
  }
});

test("health endpoints stay public", async () => {
  const health = await apiRequestWithoutSession("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.data.status, "ok");
});

test("protected API routes reject requests without a session", async () => {
  for (const endpoint of PROTECTED_GET_ENDPOINTS) {
    const response = await apiRequestWithoutSession(endpoint);
    assert.equal(response.status, 401, `${endpoint} should require a session`);
  }
});

test("invalid session cookies are rejected", async () => {
  const response = await requestAs(
    "stocky.session_token=invalid-test-session",
    "/api/products",
  );
  assert.equal(response.status, 401);
});

test("shop admin is denied restricted modules and allowed shop modules", async (t) => {
  const session = await apiRequest("/api/auth/session");
  assert.equal(session.status, 200);

  const profile = session.data.profile;
  if (profile.role !== "admin") {
    t.skip(`TEST_EMAIL resolved to ${profile.role}, not admin`);
    return;
  }

  const overrides = profile.permissions ?? {};

  for (const endpoint of ADMIN_DENIED_GET) {
    if (!endpoint.roleOnly && overrides[endpoint.permission] === true) {
      t.diagnostic(`${endpoint.path} explicitly allowed by override`);
      continue;
    }
    const response = await apiRequest(endpoint.path);
    assert.equal(response.status, 403, `${endpoint.path} should be denied`);
    assert.equal(response.error?.code, "FORBIDDEN");
  }

  for (const endpoint of ADMIN_ALLOWED_GET) {
    if (endpoint.permission && overrides[endpoint.permission] === false) {
      t.diagnostic(`${endpoint.path} explicitly denied by override`);
      continue;
    }
    const response = await apiRequest(endpoint.path);
    assert.equal(response.status, 200, `${endpoint.path} should be allowed`);
  }

  for (const endpoint of ADMIN_DENIED_MUTATIONS) {
    if (!endpoint.roleOnly && overrides[endpoint.permission] === true) {
      t.diagnostic(`${endpoint.path} explicitly allowed by override`);
      continue;
    }
    const response = await apiRequest(endpoint.path, {
      method: endpoint.method,
      body: endpoint.body,
    });
    assert.equal(
      response.status,
      403,
      `${endpoint.method} ${endpoint.path} should be denied`,
    );
  }
});

test("super admin can read restricted modules", async (t) => {
  const session = await apiRequest("/api/auth/session");
  assert.equal(session.status, 200);

  const profile = session.data.profile;
  if (profile.role !== "super_admin") {
    t.skip(`TEST_EMAIL resolved to ${profile.role}, not super_admin`);
    return;
  }

  for (const endpoint of ADMIN_DENIED_GET) {
    const response = await apiRequest(endpoint.path);
    assert.equal(response.status, 200, `${endpoint.path} should be allowed`);
  }
});
