alter table booking_svc.bookings
  add column if not exists checkout_receipt jsonb,
  add column if not exists checkout_payment_id uuid;
