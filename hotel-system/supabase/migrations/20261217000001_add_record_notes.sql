alter table room_svc.rooms add column if not exists note text not null default '';
alter table guest_svc.guests add column if not exists note text not null default '';
