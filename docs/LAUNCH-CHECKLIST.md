# Launch checklist (pilot cafe)

## The day before
- [ ] Deployed; `https://<your-domain>/healthz` shows `{"status":"ok"}`.
- [ ] Logged in as admin on the live URL; changed the starting password (menu in the top bar -> Change password).
- [ ] Menu entered (names, categories, prices in INR); anything not ready is marked unavailable.
- [ ] Tables created to match the real tables. Opened **Tables & QR on the live domain** and printed the QR codes.
- [ ] Scanned a printed QR with a real phone on mobile data (not wifi): menu loads, order goes through, shows up on the staff screen with the beep.
- [ ] Staff device: bookmark `/admin/orders`, keep it logged in, turn the volume up, disable auto-lock/sleep.
- [ ] Manual database backup taken (see DEPLOY.md).
- [ ] Phone numbers: yours (for the cafe to call if something breaks).

## Opening day
- [ ] Keep the paper order pad at the counter as a fallback. If the system or internet is down, take orders on paper.
- [ ] Staff screen open and showing "live" (green) before the first customer.
- [ ] Place one test order from a table QR, move it New -> Preparing -> Ready -> Served, then continue.
- [ ] Table cards say "Scan to order"; put one on every table.

## During the first week
- [ ] Note every problem (staff confusion, wrong prices, slow screens). Add each as a ticket.
- [ ] Check `fly logs` once a day.
- [ ] Take a manual backup each evening for the first week.

## What this version does NOT do (tell the cafe)
- No online payment: customers pay at the counter as usual.
- No order-ready sound/notification on the customer's phone, only the on-screen status.
- One admin login per cafe. Staff share it for now.
- Orders cannot be edited after they are placed; cancel and re-order.
