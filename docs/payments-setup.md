# School payments

Implemented October 8, 2026. Production code is safe to deploy before credentials exist: online checkout is unavailable, and invoice simulation returns 410 without changing data.

## Platform activation (Doodlepad owner)

1. Set up Stripe Connect and enable OAuth for schools connecting their existing full-dashboard Stripe accounts. This integration uses the OAuth extension flow, not platform-owned Express/Custom accounts. Schools may create an account during Stripe authorization.
2. Add `https://doodlepad-microschool.vercel.app/api/stripe/connect/callback` to Stripe's permitted OAuth redirect URLs.
3. Add server-only Vercel Production variables using the secure dashboard or CLI: `STRIPE_SECRET_KEY`, `STRIPE_CONNECT_CLIENT_ID`, `STRIPE_WEBHOOK_SECRET`, `PAYMENTS_APP_URL=https://doodlepad-microschool.vercel.app`. Match the secret key and OAuth client ID modes. Never put secret keys in NEXT_PUBLIC variables or chat.
4. Register `https://doodlepad-microschool.vercel.app/api/webhooks/stripe` for **events on connected accounts**, subscribing to `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Use the endpoint signing secret for STRIPE_WEBHOOK_SECRET and API version `2026-09-30.endive` to match the installed Stripe SDK.
5. Redeploy after adding variables. Use a preview environment with a separate test Supabase database to exercise the complete flow in Stripe test mode before enabling live mode, including a declined payment, cancellation, duplicate webhook delivery, and receipt verification. Do not use a real card for testing.

## School activation

The verified operator opens Settings → Parent payments → Connect Stripe, authorizes their school account, and finishes verification and bank details in Stripe. Refresh status checks Stripe directly; a return from authorization alone never means charges or payouts are enabled. A Stripe account can belong to only one school in Doodlepad. Switching modes/accounts is an administrative operation, not a client-writable account ID field.

## Parent experience

A verified parent sees invoices addressed to their exact email, including invoices without a student link. Each open invoice has Pay securely when platform payments are configured. Checkout checks that the school is connected and charges and payouts are enabled. Payment uses a direct charge on the school's Stripe account without a Doodlepad platform fee. The parent returns to a pending confirmation message; the server retrieves Stripe's session and checks the connected account, stored checkout, invoice, school, exact amount, currency, mode and paid status. A signed webhook performs the same confirmation if the parent doesn't return. A confirmed payment appears in history with the Stripe receipt.

Current supported currencies: USD, CAD, GBP, EUR, AUD, NZD, all two-decimal. Other currencies are rejected explicitly. Checkout uses the installed Stripe API's allowed_payment_method_types filter for card payments. Repeated clicks reuse the existing open checkout; session creation uses an invoice-specific idempotency key.

## Integrity and operational boundaries

OAuth state is random, hashed, ten-minute, browser-bound, user-bound and school-bound, and atomically consumed once. OAuth access/refresh tokens are not stored. Connected-account linkage and checkout correlation are service-role-only tables. Invoice writes are API-only; operators are school-scoped. Paid invoices cannot be reopened and an invoice with Stripe checkout cannot be voided through Doodlepad; recording an offline payment first checks and expires unpaid Stripe checkout, and refuses processing or already paid Stripe sessions. Offline payments are explicitly labeled manual. Signature failures never mutate invoices; database settlement failures ask Stripe to retry. Unpaid checkout completion never marks an invoice paid.

Refunds/disputes and payouts are managed in the school's Stripe dashboard. Automatic refund/dispute accounting, recurring subscriptions, split/partial payments, and public unauthenticated payment links are outside this implementation. Invoice status currently represents the original successful payment, not subsequent refunds; operators should reconcile refunds in Stripe. A disconnected school account fails closed; reconnection/account replacement requires administrative support to preserve in-flight invoice correlation.

Production credentials were absent at implementation time. No live charge or real Stripe end-to-end transaction has been tested. Automated tests cover authorization, payment matching, duplicate confirmation, signature rejection, database retry handling, OAuth state/replay, invoice locks and database permissions.

References: https://docs.stripe.com/connect/oauth-reference and https://docs.stripe.com/connect/direct-charges.md?platform=web&ui=stripe-hosted

Production requires live Stripe credentials and refuses to settle test-mode sessions. Never point a test payment deployment at the production invoice database.

## Offline payments

Operators can use Families → Billing → Record offline payment without any Stripe account or configuration. The school must already have received the full invoice amount. Record cash, bank transfer, cheque or other method, payment date, optional reference and internal note. Records include the operator and recording timestamp. Parents see the paid invoice, date and method; internal notes and operator identity are stripped from parent responses. Partial payments and subsequent corrections/reversals are not supported by this first version. Duplicate submissions cannot overwrite a settled record.
