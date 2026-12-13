# Security Specification — PARIS THE FASHION ZONE

## 1. Data Invariants

1. **PII Isolation**: Customer profiles (`users/{userId}`), saved addresses (`users/{userId}/addresses/{addressId}`), carts, wishlists, and orders (`orders/{orderId}`) are readable only by the owning authenticated user (`request.auth.uid`) or a verified Store Admin (`isAdmin()`). Unauthenticated or cross-user list/get requests are strictly denied.
2. **Role Escalation Prevention**: Customers creating a user profile (`users/{userId}`) must set `role: 'customer'` and cannot modify `role`, `uid`, or `createdAt` on update. Admin access requires either `admins/{uid}` or the bootstrapped verified store owner email (`karansinghshekhawat780@gmail.com` with `email_verified == true`).
3. **Price & Payment Integrity**: Non-admin users cannot create, modify, or delete `products`, `categories`, or `coupons`. Online-paid orders require verified payment metadata (`razorpayOrderId`, `razorpayPaymentId`, `razorpaySignature`), and customers cannot mark a Cash on Delivery order as `'Paid'` or advance an order to `'Delivered'`/`'Shipped'`.
4. **Stock Consistency**: Customers placing an order may only decrement `products.stockQuantity` (never increase it, never write negative stock, and never alter prices or product metadata).
5. **Path & Size Hardening**: Every document ID path parameter is validated with `isValidId()`, every string enforces `.size()` bounds, and all arrays enforce `.size() <= MAX`.
6. **Temporal Integrity**: `createdAt` and `updatedAt` fields must equal `request.time` on creation/mutation and `createdAt` is immutable after creation.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Self-Assigned Admin**: `POST users/u1` with `{ uid: "u1", role: "admin", ... }` -> **PERMISSION_DENIED**.
2. **Cross-User Address Creation**: Authenticated as `u1`, `POST users/u2/addresses/a1` -> **PERMISSION_DENIED**.
3. **Unverified Email Spoofing**: Token with `email: "karansinghshekhawat780@gmail.com"`, `email_verified: false` attempting `POST products/p1` -> **PERMISSION_DENIED**.
4. **Shadow Field Injection on Profile Update**: `PATCH users/u1` adding `{ isVip: true }` -> **PERMISSION_DENIED**.
5. **Product Price Tampering by Customer**: Authenticated customer `PATCH products/p1` with `{ discountPrice: 1 }` -> **PERMISSION_DENIED**.
6. **Negative Stock Manipulation**: Customer `PATCH products/p1` with `{ stockQuantity: -5 }` -> **PERMISSION_DENIED**.
7. **Fake Online Order Without Payment Proof**: Customer `POST orders/o1` with `{ paymentMethod: "UPI", paymentStatus: "Paid", razorpayPaymentId: "" }` -> **PERMISSION_DENIED**.
8. **Customer Advancing Order Status to Delivered**: Customer `PATCH orders/o1` with `{ status: "Delivered" }` -> **PERMISSION_DENIED**.
9. **Blanket User List Scraping**: Non-admin customer running `LIST users` -> **PERMISSION_DENIED**.
10. **Blanket Order List Scraping**: Non-admin customer running `LIST orders` without `where('userId', '==', uid)` -> **PERMISSION_DENIED**.
11. **Oversized ID Poisoning**: Creating document with 500-char ID or invalid characters `../admin` -> **PERMISSION_DENIED**.
12. **Terminal Order Mutation**: Customer attempting to cancel an already `'Delivered'` order -> **PERMISSION_DENIED**.
