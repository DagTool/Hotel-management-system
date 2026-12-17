# Hotel Management System trên Cloudflare + Supabase

Bản này thay stack Docker (7 service Express + Kong + RabbitMQ + Redis + Postgres) bằng:

| Trước (Docker) | Bây giờ |
| --- | --- |
| 7 microservice Express + Kong | **1 Cloudflare Worker** ([Hono](https://hono.dev)), cùng đường dẫn `/api/...` |
| Frontend nginx | Static assets phục vụ ngay từ Worker (cùng origin, không cần CORS) |
| 7 database PostgreSQL | **1 project Supabase, 7 schema** (`auth_svc`, `room_svc`, `guest_svc`, `booking_svc`, `payment_svc`, `inventory_svc`, `history_svc`) |
| RabbitMQ | Bỏ. Log check-in/check-out ghi cùng transaction với booking |
| Redis (cache user) | Bỏ. Đọc thẳng từ Postgres |
| bcrypt | PBKDF2-SHA256 (WebCrypto) |

Bản Docker cũ vẫn nguyên trong `services/`, `kong/`, `docker-compose.yml`.

## Điều đã thay đổi so với bản cũ

- **Mọi API (trừ login/register/refresh/logout/health) đều yêu cầu JWT**, và `branch_id` trong query/body phải trùng chi nhánh trong token. Bản cũ không có bước này vì chỉ chạy nội bộ.
- Check-in, check-out, ghi lịch sử nằm trong **một transaction**; DB có unique index chặn double booking và thanh toán thành công hai lần.
- **Sửa lỗi cộng đôi tiền dịch vụ khi tạo payment** (frontend gửi `amount` đã gồm dịch vụ, bản cũ cộng thêm lần nữa).
- Xóa hotel xóa luôn phòng/khách/booking/thanh toán/lịch sử (FK cascade); bản cũ để dữ liệu mồ côi.
- Mật khẩu tối thiểu 8 ký tự; refresh token được băm trước khi lưu; mã mời sinh bằng CSPRNG (10 ký tự).
- Bỏ `POST /api/histories` (client không còn tự ghi log) và adapter OTA trong booking-service (không được route nào dùng).
- Danh sách lịch sử trả tối đa 1000 bản ghi mới nhất.

## Triển khai

### 1. Supabase

Tạo project tại <https://supabase.com> hoặc dùng project hiện tại mà Worker kết nối. Lấy mã **Project Ref** từ URL trang quản trị Supabase của project.

Thiết lập một lần trên mỗi máy. Chạy từ thư mục `hotel-system` trong PowerShell và thay `YOUR_PROJECT_REF` bằng mã project:

```powershell
npm.cmd ci
npx.cmd supabase login
npx.cmd supabase link --project-ref YOUR_PROJECT_REF
```

Từ lần sau, sau khi thêm file SQL vào `supabase/migrations/`, chạy:

```powershell
npm.cmd run db:push
```

Lệnh áp dụng các migration còn thiếu vào project đã liên kết. Có thể xem trước bằng `npm.cmd run db:push -- --dry-run`.

Với project từng cập nhật qua SQL Editor, dùng `npx.cmd supabase migration list --remote` để kiểm tra lịch sử. Nếu một migration đã được chạy thủ công đầy đủ và chưa có trong lịch sử, ghi nhận đúng phiên bản đó bằng `npx.cmd supabase migration repair VERSION --status applied --remote`. Ví dụ, dùng phiên bản `20261217000000` khi đã xác minh file khởi tạo schema được áp dụng đầy đủ. [Hướng dẫn Supabase về lịch sử migration](https://supabase.com/docs/reference/cli/supabase-migration-repair#supabase-migration-repair)

Để kết nối Worker, lấy chuỗi **Transaction pooler** (cổng `6543`) từ phần **Connect** của project Supabase.

Các schema này không nằm trong `public` và bị thu quyền với `anon`/`authenticated`, nên anon key không đọc được dữ liệu. Worker kết nối thẳng bằng chuỗi kết nối Postgres.

### 2. Cloudflare

```bash
cd hotel-system/cloudflare
npm install
npx wrangler login
npx wrangler secret put DATABASE_URL   # chuỗi Transaction pooler của Supabase
npx wrangler secret put JWT_SECRET     # openssl rand -base64 48
npm run deploy                         # build frontend rồi deploy Worker + assets
```

Nếu Worker không mở được kết nối TLS tới Supabase, dùng [Cloudflare Hyperdrive](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-database-providers/supabase/) với URI **Direct connection** của cùng project. Tắt cache truy vấn để dữ liệu đăng nhập và phân quyền luôn được đọc từ database. Thêm binding `HYPERDRIVE` với ID Cloudflare cấp vào `wrangler.jsonc`, rồi triển khai lại. Khi có binding, Worker ưu tiên Hyperdrive.

### Cài trên Android

Sau khi deploy, mở địa chỉ **HTTPS của Hotel System** bằng Chrome trên điện thoại. Trong menu **⋮**, chọn **Cài đặt ứng dụng** hoặc **Thêm vào màn hình chính**. Sau đó mở **Hotel System** từ biểu tượng vừa được thêm và đăng nhập bằng tài khoản đang dùng trên web.

Ứng dụng cài từ Chrome dùng chung dữ liệu với bản web. Khi mất mạng, ứng dụng hiện trang báo mất kết nối. Các thao tác nhận phòng, trả phòng và thanh toán cần kết nối Internet.

### 3. Chạy local

```bash
cd hotel-system/cloudflare
cp .dev.vars.example .dev.vars        # điền DATABASE_URL, JWT_SECRET
npm run dev                           # Worker ở http://localhost:8787
# terminal khác:
npm --prefix ../frontend run dev:cloudflare   # Vite ở http://localhost:3000, proxy /api sang 8787
```

Có thể trỏ `DATABASE_URL` vào Postgres local (thêm `?sslmode=disable`) sau khi chạy file migration.

Nếu cấu hình Wrangler có binding `HYPERDRIVE`, đặt `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` trong môi trường chạy Wrangler để trỏ binding local vào Postgres cần kiểm thử. Dùng kết nối có hỗ trợ prepared statements.

### Kiểm thử

```bash
npm run typecheck
npm test
```

## Cần biết

- **Gói Workers Free giới hạn 10 ms CPU/request.** Băm mật khẩu PBKDF2 (100k vòng, mức tối đa Workers cho phép) có thể vượt giới hạn này ở login/register. Nếu gặp lỗi `Exceeded CPU limit`, dùng gói Workers Paid.
- Chưa có giới hạn tần suất đăng nhập. Nên thêm **Rate limiting rule** cho `POST /api/auth/login` trong Cloudflare dashboard (*Security → WAF*).
- Mật khẩu của tài khoản cũ (bcrypt) **không** dùng được ở bản này; đây là hệ thống mới nên người dùng đăng ký lại.
