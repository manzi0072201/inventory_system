# Permission Matrix

This document is the reviewed access matrix for the inventory system. The runtime
source of truth remains:

- Backend defaults: `backend/src/lib/permissions.ts`
- Backend enforcement: `backend/src/lib/http.ts`
- Session and override resolution: `backend/src/lib/auth/session.ts`
- Frontend navigation and route gates: `frontend/src/lib/access-data.ts`

## Roles

| UI label | Database role | Default intent |
| --- | --- | --- |
| Super Admin | `super_admin` | Full company access, including settings, purchasing, warehouses, announcements, and employee management. |
| Shop Admin | `admin` | Day-to-day shop access. Purchasing, warehouses, expenses, settings, announcements management, and user management stay locked unless a super admin grants a specific override. |

The owner email configured through `OWNER_EMAIL` is treated as a super admin even
if the stored role differs. User-level overrides in `owner_role_overrides` or
`user_permissions` take precedence over role defaults.

## Permission Defaults

| Permission | Super Admin | Shop Admin | Protects |
| --- | --- | --- | --- |
| `sales` | Allow | Allow | Creating, viewing, voiding sales and opening POS. |
| `sales_returns` | Allow | Allow | Creating and viewing sales returns. |
| `products` | Allow | Allow | Product catalog create, update, delete, import, and export. |
| `stock` | Allow | Allow | Stock views, adjustments, movements, and thresholds. |
| `warehouses` | Allow | Deny | Warehouse locations and warehouse management. |
| `purchases` | Allow | Deny | Purchase orders, receiving, and purchase voids. |
| `purchase_returns` | Allow | Deny | Returning goods to suppliers. |
| `customers` | Allow | Allow | Customer records and customer account maintenance. |
| `suppliers` | Allow | Deny | Supplier records. |
| `debtors` | Allow | Allow | Debtor workspace, debtor navigation, and payment-due notifications. |
| `payments` | Allow | Allow | Recording and viewing customer payments. |
| `expenses` | Allow | Deny | Expenses and expense categories. |
| `reports` | Allow | Allow | Dashboard, report endpoints, exports, and audit log viewing. |
| `settings` | Allow | Deny | Company settings, branding, receipt settings, and related configuration. |
| `notifications` | Allow | Allow | Managing and broadcasting notifications. All authenticated users can read their own notifications. |
| `announcements` | Allow | Deny | Creating, editing, and deleting announcements. All authenticated users can read announcements. |

## HTTP Enforcement

All API routes require a valid session except health checks and the authentication
proxy. The tables below describe the permission layer applied after session
validation.

| API area | Permission or role | Notes |
| --- | --- | --- |
| `/api/auth/*`, `/api/profile` | Session | Current-user endpoints. No module permission required beyond a valid active session. |
| `/api/branding` | Session | Any active authenticated user. |
| `/api/uploads` | Session plus upload scope | Avatars need only a session. Company logos require `settings`. Product images require `products`. |
| `/api/health`, `/api/health/db`, `/api/auth/[...path]` | Public | Intentionally unauthenticated infrastructure and sign-in endpoints. |
| `/api/auth/owner-access` | Public with owner secret | Rate-limited owner recovery endpoint. It verifies the configured owner email, super admin role, and owner secret before signing in. It does not use a session cookie. |
| `/api/users`, `/api/users/[id]` | `super_admin` role | Shop admins receive `403` for list, create, update, reset, and suspend actions. |
| `/api/sales`, `/api/sales/[id]`, `/api/sales/[id]/void` | `sales` | |
| `/api/sales/returns`, `/api/sales/returns/[id]` | `sales_returns` | |
| `/api/products`, `/api/products/[id]` | `products` | Includes import and export. |
| `/api/stock`, `/api/stock/adjustments`, `/api/stock/movements`, `/api/stock/thresholds` | `stock` | |
| `/api/warehouses`, `/api/warehouses/[id]` | `warehouses` | |
| `/api/purchases`, `/api/purchases/[id]`, `/api/purchases/[id]/void` | `purchases` | |
| `/api/purchases/returns`, `/api/purchases/returns/[id]` | `purchase_returns` | |
| `/api/customers`, `/api/customers/[id]` | `customers` | |
| `/api/suppliers`, `/api/suppliers/[id]` | `suppliers` | |
| `/api/payments`, `/api/payments/[id]` | `payments` | |
| `/api/expenses`, `/api/expenses/[id]`, `/api/expense-categories`, `/api/expense-categories/[id]` | `expenses` | |
| `/api/reports/*`, `/api/audit-logs` | `reports` | All report endpoints share the `reports` permission. |
| `/api/settings` | `settings` | |
| `/api/notifications` read | Session | Users can read only their own notifications. |
| `/api/notifications` create | `notifications` | Broadcasting or targeting users requires the permission. |
| `/api/notifications/[id]` | Session + ownership | Users can update only their own notification read state. |
| `/api/announcements` read | Session | Announcements are readable by all active users. |
| `/api/announcements` create, `/api/announcements/[id]` update/delete | `announcements` | Management is denied to shop admins by default. |

## Frontend Route Gates

`frontend/src/middleware.ts` and `frontend/src/lib/access-data.ts` hide paths that
the current user cannot access. Backend enforcement remains authoritative; hidden
navigation is not a substitute for API checks.

| Route | Required permission |
| --- | --- |
| `/products` | `products` |
| `/stock` | `stock` |
| `/warehouses` | `warehouses` |
| `/sales` | `sales` |
| `/sales-return` | `sales_returns` |
| `/purchases` | `purchases` |
| `/purchase-return` | `purchase_returns` |
| `/people` | `customers` |
| `/suppliers` | `suppliers` |
| `/debtors` | `debtors` |
| `/payments` | `payments` |
| `/expenses` | `expenses` |
| `/reports` | `reports` |
| `/settings`, `/user-management` | Super Admin only |
| `/announcements` | Any active authenticated user can read. |

## Expected Negative Access

These cases are covered by `backend/tests/api/permissions.test.mjs` when the test
account has the shop admin role, and by the static route-coverage check for every
API handler.

| Caller | Request | Expected result |
| --- | --- | --- |
| No session or invalid session | Any protected API route | `401` |
| Shop Admin | `GET /api/warehouses` | `403` |
| Shop Admin | `GET /api/purchases` | `403` |
| Shop Admin | `GET /api/purchases/returns` | `403` |
| Shop Admin | `GET /api/suppliers` | `403` |
| Shop Admin | `GET /api/expenses` | `403` |
| Shop Admin | `GET /api/settings` | `403` |
| Shop Admin | `GET /api/users` | `403` |
| Shop Admin | `POST /api/warehouses` | `403` |
| Shop Admin | `POST /api/announcements` | `403` |
| Shop Admin | `GET /api/announcements` | `200` |
| Shop Admin | `GET /api/notifications` | `200` |
| Shop Admin | Allowed module route, such as `GET /api/products` | `200` |
| Super Admin | Restricted module route | `200` |
| Suspended user | Any protected API route | `401` |

## Review Checklist

When adding a protected API route:

1. Call `requirePermission(request, "<permission>")` or `requireRole(request, ["super_admin"])` in every exported handler that touches data.
2. Use `requireRequestSession(request)` only for current-user data such as profile, uploads, branding, or notification read state.
3. Never rely on frontend route hiding for authorization.
4. Add the route to the table above.
5. Add the route's path to `PROTECTED_GET_ENDPOINTS` in `backend/tests/api/permissions.test.mjs` when it is a read endpoint that should be denied without a session.
6. Run `npm test` and `npm run typecheck` in `backend/`.

## Known Boundary

The `debtors` permission currently acts as a UI and notification gate. Debtor data
is served through customer, payment, and report endpoints, which enforce their own
permissions. A shop admin with `reports` enabled and `debtors` disabled can still
call report endpoints. Review this boundary before making debtor reports stricter.
