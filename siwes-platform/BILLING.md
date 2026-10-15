# OPay test billing

SIWIT app has an OPay BankTransfer test scaffold for a one-time payment that would grant an institution 365 days of access. Only institution administrators can create a transfer or check its status in the configured backend. A transfer stays pending until the server queries OPay and confirms the stored reference, order number, amount and NGN currency. A signed callback also triggers that query. The database settlement function serializes renewals and ignores repeat settlement of the same attempt. The current dashboard Billing screen uses a separate browser-local simulation; it does not initiate an OPay transfer.

## Setup

1. For a new Supabase project, apply `db/schema.sql`. For a database created from the earlier SIWAPP schema, apply `db/opay-upgrade.sql` once. The upgrade preserves historic payment records and existing access expiry. It does not delete legacy database fields or records.
2. Set `OPAY_ENV=test`, `OPAY_MERCHANT_ID`, `OPAY_PRIVATE_KEY`, and `OPAY_ANNUAL_AMOUNT_KOBO` in the server environment. The amount is in kobo and must be chosen before a checkout can start. This scaffold refuses live mode.
3. Set `NEXT_PUBLIC_APP_URL` to the public HTTPS app origin so OPay can reach `/api/billing/webhook`. A localhost callback cannot receive remote notifications; an institution admin can use the status endpoint to trigger verification in a test environment.

`POST /api/billing/checkout` returns the reference, bank name, account number and transfer expiry. `GET /api/billing/status?reference=...` returns the latest provider-verified status and the resulting access expiry. Both require an institution-admin bearer token. OPay calls `POST /api/billing/webhook` with a signed callback.

The integration follows OPay's [Bank Transfer Payment](https://documentation.opaycheckout.com/bank-transfer), [Query Payment Status](https://documentation.opaycheckout.com/query-payment-status), [API Signature](https://documentation.opaycheckout.com/api-signature), and [Callback Signature](https://documentation.opaycheckout.com/callback-signature) documents. Local tests use response fixtures; a real OPay test merchant and reachable callback URL are still needed for an end-to-end provider test.

## Target account and delegation rules

[The account and access contract](../siwit-account-access-contract.md) is authoritative for the next phase. Institution owners and explicitly assigned Billing Managers receive scoped billing rights; the existing scaffold's coarse institution-admin token check does not yet implement that capability model. A business can delegate district/location/branch staff and subordinate managers to grant/remove local supervisor roles, but business permissions do not grant another institution's billing or academic access. Resolve multiple memberships separately, never merge their capabilities across tenants.

Institution entitlement lapse blocks academic actions for owners/all institution staff and expanded institution grants, while authorised billing, controlled recovery/revocation and student/assigned-supervisor core work continue. Business supervisor-role removal is a separate access decision: it blocks affected signing regardless of payment status while preserving permitted business-staff duties, other grants and historic signed records. Documented delegation/role requirements still need implementation; this update does not change the OPay scaffold.
