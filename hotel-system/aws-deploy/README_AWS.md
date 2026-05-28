# Hướng dẫn Triển khai AWS EC2 + Docker Compose + HTTPS

Tài liệu này hướng dẫn bạn từng bước triển khai hệ thống quản lý khách sạn lên máy chủ **AWS EC2** bằng công nghệ **Docker Compose** và cấu hình **HTTPS (SSL)** miễn phí tự động bằng **Let's Encrypt** theo **Phương án B**.

Tất cả các script cấu hình đã được tạo sẵn trong thư mục `aws-deploy/` này.

---

## 📋 YÊU CẦU CHUẨN BỊ
1. **Tài khoản AWS** đang hoạt động.
2. **Một tên miền (Domain Name)** (Ví dụ: `khachsan.com`, bạn có thể mua ở Namecheap, GoDaddy, Cloudflare DNS, v.v.).
3. **Cơ sở dữ liệu & Cấu hình**: Toàn bộ hệ thống chạy qua Docker Compose của bạn đã hoạt động ổn định trên local.

---

## 🛠️ BƯỚC 1: KHỞI TẠO AWS EC2 & SECURITY GROUP
1. Đăng nhập vào **AWS Console** -> Tìm dịch vụ **EC2** -> Chọn **Launch Instance**.
2. **Name**: Đặt tên (ví dụ: `Hotel-Management-Server`).
3. **OS Image (AMI)**: Chọn **Ubuntu Server 24.04 LTS** (x86_64).
4. **Instance Type**: 
   * Chọn `t3.medium` (2 vCPUs, 4GB RAM - Khuyên dùng để chạy mượt cả cụm microservices).
   * Hoặc chọn `t2.micro` / `t3.micro` (Thuộc gói AWS Free Tier miễn phí, nhưng RAM 1GB có thể hơi lag khi chạy 8 containers cùng lúc).
5. **Key Pair**: Tạo key pair mới và tải về file `.pem` (ví dụ: `hotel-key.pem`) để đăng nhập SSH.
6. **Network Settings**:
   * **VPC & Subnet**: AWS sẽ tự động chọn **Default VPC** và **Default Subnet** (mặc định) cho tài khoản của bạn. Bạn hãy **giữ nguyên cấu hình mặc định** này (không cần tạo VPC mới để tránh phức tạp và phát sinh chi phí).
   * **Firewall (Security group)**: Chọn **Create security group**.
   * Thêm các luật inbound (Inbound Rules) sau:
     * **SSH (Cổng 22)**: Nguồn `Anywhere (0.0.0.0/0)` (để bạn SSH vào server).
     * **HTTP (Cổng 80)**: Nguồn `Anywhere (0.0.0.0/0)` (để Let's Encrypt xác thực và trỏ Web thường).
     * **HTTPS (Cổng 443)**: Nguồn `Anywhere (0.0.0.0/0)` (để truy cập Web bảo mật).
7. **Configure Storage**: Để **20 GB** gp3 SSD.
8. Click **Launch Instance**.

---

## 🌐 BƯỚC 2: CẤU HÌNH ĐỊA CHỈ IP HOẶC TÊN MIỀN (DNS)

### Phương án A: Nếu bạn KHÔNG CÓ tên miền (Dùng trực tiếp IP Public)
Nếu bạn không có tên miền, bạn hoàn toàn có thể dùng **IP Public** của máy chủ EC2 để demo!
1. Lấy **Public IPv4 Address** của EC2 instance từ AWS Console (Ví dụ: `54.213.43.120`).
2. **Cấu hình Security Group trên AWS**:
   - Truy cập Security Group của EC2, thêm một luật **Inbound Rule** mới:
     - **Custom TCP (Cổng 8000)**: Nguồn `Anywhere (0.0.0.0/0)` (Để trình duyệt máy khách gọi được API Gateway Kong trên server).
3. Khi dùng IP trực tiếp, hệ thống sẽ chạy qua giao thức **HTTP** (không cần cấu hình SSL/Certbot).

### Phương án B: Nếu bạn CÓ tên miền (Cấu hình DNS Routing)
1. Thêm **2 bản ghi A Record** trong trang quản lý Tên miền (Cloudflare, GoDaddy...):
   - Bản ghi 1: Type `A` | Name `@` | Value: **IP Public** của EC2.
   - Bản ghi 2: Type `A` | Name `api` | Value: **IP Public** của EC2.

---

## 💻 BƯỚC 3: KẾT NỐI SSH VÀ CHẠY SCRIPT TỰ ĐỘNG CÀI ĐẶT
1. Mở terminal trên máy tính cá nhân của bạn, di chuyển đến thư mục chứa file key `.pem` vừa tải.
2. Cấp quyền đọc cho key và kết nối SSH:
   ```bash
   chmod 400 hotel-key.pem
   ssh -i hotel-key.pem ubuntu@<IP_PUBLIC_CỦA_EC2>
   ```
3. Sau khi đã vào được máy chủ Ubuntu EC2, tải code của bạn lên (bằng Git Clone hoặc SFTP):
   ```bash
   git clone <URL_KHO_MÃ_NGUỒN_DỰ_ÁN_CỦA_BẠN>
   cd hotel-system
   ```
4. Chạy script tự động cài đặt Docker, Docker Compose, Nginx và Certbot được tạo sẵn:
   ```bash
   # Cấp quyền và chạy script
   chmod +x aws-deploy/setup-ec2.sh
   ./aws-deploy/setup-ec2.sh
   ```
   *(Script sẽ tự động cài toàn bộ môi trường và khởi động lại dịch vụ Docker. Bạn chỉ cần chờ 2-3 phút).*

---

## ⚙️ BƯỚC 4: CẤU HÌNH ĐỊNH TUYẾN WEB (NGINX & SSL)

### Trường hợp 1: Dùng trực tiếp IP Public (Không có tên miền)
Nếu bạn dùng IP trực tiếp, bạn sẽ cấu hình Nginx để trỏ cổng `80` mặc định vào Web Frontend:
1. Mở file cấu hình Nginx:
   ```bash
   sudo nano aws-deploy/nginx.conf
   ```
2. Giữ nguyên hoặc điều chỉnh block cấu hình đầu tiên (Phần cổng `80` cho IP raw - block này đã được thiết lập sẵn trong `nginx.conf` với `server_name _`).
3. Kích hoạt Nginx:
   ```bash
   sudo cp aws-deploy/nginx.conf /etc/nginx/sites-available/motel-app
   sudo ln -s /etc/nginx/sites-available/motel-app /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl restart nginx
   ```
   *(Khi này, truy cập `http://<IP_PUBLIC>` sẽ tự động hiện giao diện React).*

### Trường hợp 2: Dùng Tên miền (Có SSL HTTPS)
1. Mở file cấu hình Nginx và thay đổi tên miền của bạn:
   ```bash
   sudo nano aws-deploy/nginx.conf
   ```
   *Thay thế các chuỗi `yourdomain.com` và `api.yourdomain.com` thành tên miền của bạn.*
2. Kích hoạt Nginx:
   ```bash
   sudo cp aws-deploy/nginx.conf /etc/nginx/sites-available/motel-app
   sudo ln -s /etc/nginx/sites-available/motel-app /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl restart nginx
   ```
3. Chạy Certbot để lấy SSL tự động:
   ```bash
   sudo certbot --nginx -d <tenmien_cua_ban.com> -d api.<tenmien_cua_ban.com>
   ```

---

## 🚀 BƯỚC 5: KHỞI CHẠY CONTAINER VÀ HOÀN TẤT
1. Khởi chạy toàn bộ hệ thống bằng Docker Compose:
   ```bash
   docker compose up -d --build
   ```
   *(Hệ thống đã được lập trình để tự động nhận diện địa chỉ IP Public hoặc Tên miền truy cập từ trình duyệt tại file `frontend/src/services/api.js` nên bạn **không cần cấu hình file .env thủ công**).*
2. Kiểm tra các containers đang hoạt động:
   ```bash
   docker compose ps
   ```

---

🎉 **Chúc mừng!** Hệ thống microservices quản lý khách sạn của bạn hiện đã hoạt động trực tuyến trên AWS! Bạn có thể mở trình duyệt và truy cập ngay địa chỉ IP Public hoặc tên miền để chạy demo!

