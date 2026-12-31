# 🚀 NEXUS Cloud Cyber OS

Hệ thống Quản lý Phòng máy & Hệ sinh thái Cyber Game / Cloud Gaming đám mây (**NEXUS Cloud Cyber OS**), bao gồm Web Portal (Admin, Nhân viên thu ngân, Khách hàng), Backend API realtime và Agent trạm máy Windows (`NetClient`).

---

## 🛠️ Công Nghệ Sử Dụng (Tech Stack)

- **Backend**: Node.js, Express 5, Sequelize ORM, MySQL 8.0, Socket.IO, JWT Authentication (Access + Refresh HttpOnly Cookie).
- **Frontend**: React 19, Vite, TailwindCSS, TanStack React Query, Recharts, Lucide Icons, Socket.IO Client.
- **Desktop / Machine Agent**: C# (.NET 8 / .NET 10) — `NetClient` (Windows Service + LockOverlay UI qua Named Pipe IPC).
- **Tích hợp & Tiện ích**: Google OAuth2, Gemini AI Chatbot, SePay Webhook (nạp tiền tự động), Cloudinary (upload ảnh), ExcelJS (xuất báo cáo).
- **Code Quality, Testing & Monitoring**: ESLint, Oxlint, Prettier, Node Test Runner (`node --test`), `c8`, SonarQube, Prometheus, Grafana, Alertmanager.
- **DevOps & Containerization**: Docker, Multi-stage Dockerfiles, Docker Compose, Nginx Alpine, GitHub Actions (CI/CD 6 chặng).

---

## 💻 Yêu Cầu Về Môi Trường (Environment Requirements)

### 1. Môi trường phát triển cục bộ (Local Development)
- **Hệ điều hành**: Windows 10/11, macOS hoặc Linux *(riêng `NetClient` yêu cầu Windows)*.
- **Node.js**: phiên bản `>= 20.x` (LTS khuyên dùng) đi kèm `npm`.
- **Cơ sở dữ liệu**: **MySQL `>= 8.0`** (chạy local hoặc MySQL Cloud / TiDB tương thích).
- **Git**: phiên bản mới nhất.
- *(Tùy chọn - nếu chạy `NetClient` trên máy trạm)*: **.NET 8 / .NET 10 SDK** trên Windows.

### 2. Môi trường Docker (Tùy chọn)
- **Docker Desktop** (hoặc Docker Engine + Docker Compose v2).

### 3. Biến môi trường cần cấu hình
Tạo file `backend/.env` trước khi chạy Backend (tham khảo danh sách biến dưới đây):

```env
# Server & CORS
PORT=3001
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

# Database (MySQL)
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=game
DB_SSL=false

# Authentication (JWT)
JWT_SECRET=your_jwt_secret_key
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_SECRET=your_refresh_token_secret_key
REFRESH_TOKEN_EXPIRES_IN=7d

# Tích hợp tùy chọn (có thể để trống nếu chỉ chạy luồng cơ bản)
GEMINI_API_KEY=                  # Bật Chatbot AI hỗ trợ khách hàng
GEMINI_MODEL=gemini-2.5-flash    # Model Gemini sử dụng
GOOGLE_CLIENT_ID=                # Đăng nhập Google OAuth2
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:3001/api/auth/google/callback
CLOUDINARY_CLOUD_NAME=           # Upload ảnh đại diện / sản phẩm / game
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
SEPAY_WEBHOOK_TOKEN=             # Xác thực webhook nạp tiền SePay
PROMETHEUS_TOKEN=                # Bảo vệ endpoint /metrics
```

*(Tùy chọn cho Frontend)*: Tạo `frontend/.env` nếu Backend không chạy ở `http://localhost:3001/api`:
```env
VITE_API_BASE_URL=http://localhost:3001/api
```

---

## 🏁 Các Bước Cài Đặt Từ Repository

### Bước 1: Clone Repository

```bash
git clone https://github.com/Akashi169/TLCN.git
cd TLCN
```

### Bước 2: Chọn 1 trong 2 cách khởi chạy

---

#### 🟢 Cách 1: Khởi chạy Thủ Công (Local Development — Khuyên dùng khi demo / phát triển)

##### 1. Khởi tạo Cơ sở dữ liệu MySQL
Đảm bảo dịch vụ MySQL đang chạy và tạo database (mặc định tên `game`):
```sql
CREATE DATABASE IF NOT EXISTS game CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

##### 2. Cài đặt & Chạy Backend
```bash
# Truy cập thư mục backend
cd backend

# Cài đặt thư viện
npm install

# Tạo và điền thông số vào file backend/.env (theo mẫu ở mục Yêu cầu môi trường)

# Đồng bộ bảng, chạy migrations và nạp dữ liệu mẫu (Seeder)
npm run db:init

# Khởi chạy Backend (Development mode với Nodemon)
npm run dev
```
> Backend API hoạt động tại: `http://localhost:3001` (Kiểm tra nhanh: `http://localhost:3001/health`).

##### 3. Cài đặt & Chạy Frontend
Mở một cửa sổ Terminal mới từ thư mục gốc `TLCN`:
```bash
cd frontend
npm install
npm run dev
```
> Giao diện Web hoạt động tại: `http://localhost:5173`.

##### 4. *(Tùy chọn)* Khởi chạy Agent máy trạm Windows (`NetClient`)
Nếu muốn kiểm thử kết nối máy trạm thật trên Windows:
1. Cập nhật địa chỉ Backend (`Server.Url`) trong `NetClient/NetClient.Service/Configuration/appsettings.json`.
2. Chạy `NetClient/start-all.bat` (chế độ dev/test) hoặc `NetClient/install-service.bat` (cài Windows Service + màn hình khóa `LockOverlay`).

---

#### 🐳 Cách 2: Khởi chạy bằng Docker Compose

1. Tạo file `backend/.env.mysql` từ mẫu `backend/.env.mysql.example` và điền mật khẩu MySQL:
   ```bash
   cp backend/.env.mysql.example backend/.env.mysql
   ```
2. Đảm bảo đã có `backend/.env` với thông tin khớp `backend/.env.mysql`.
3. Khởi chạy các container:
   ```bash
   # Khởi chạy MySQL, Backend, Frontend và Monitoring Stack (Prometheus, Grafana, Alertmanager)
   docker compose up -d --build

   # (Tùy chọn) Bật thêm SonarQube
   docker compose --profile tools up -d
   ```
4. Nạp dữ liệu mẫu lần đầu vào MySQL container (nếu database mới hoàn toàn):
   ```bash
   docker compose exec backend npm run db:init
   ```
5. Kiểm tra trạng thái & truy cập:
   - **Frontend App**: `http://localhost:8080`
   - **Backend API**: `http://localhost:3002` (mặc định map `3002:3001` trong `docker-compose.yml`)
   - **API Health Check**: `http://localhost:3002/health`
   - **Grafana**: `http://localhost:3000` | **Prometheus**: `http://localhost:9090` | **SonarQube** *(profile tools)*: `http://localhost:9000`

*Dừng toàn bộ dịch vụ Docker:* `docker compose down`

---

## 🔑 Tài Khoản Dùng Thử 

Sau khi chạy `npm run db:init` (hoặc `npm run db:seed`), hệ thống sẽ tự động khởi tạo sẵn các tài khoản đại diện cho từng vai trò để Hội đồng đăng nhập và nghiệm thu ngay tại trang `/login`.

> **Mật khẩu chung cho tất cả tài khoản dùng thử:** `123456`

| Vai trò (Role) | Tên đăng nhập (`username`) | Mật khẩu | Họ tên hiển thị | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| **Quản trị viên (`ADMIN`)** | `admin` | `123456` | Quản Trị Viên | Toàn quyền điều hành hệ thống, cấu hình máy, bảng giá, báo cáo |
| **Nhân viên (`STAFF`)** | `staff` | `123456` | Nhân Viên Thu Ngân A | Tiếp nhận đơn F&B, nạp tiền, xử lý support ticket trong ca |
| **Nhân viên (`STAFF`)** | `employee` | `123456` | Nhân Viên Thu Ngân B | Tài khoản nhân viên dự phòng |
| **Khách hàng (`CUSTOMER`)** | `user` | `123456` | Khách Hàng VIP | Hạng **Vàng** (1.800 điểm), ví chính `500.000đ`, ví KM `50.000đ` |
| **Khách hàng (`CUSTOMER`)** | `customer` | `123456` | Nguyễn Hoàng Long | Hạng **Kim Cương** (4.500 điểm), ví chính `3.200.000đ`, ví KM `800.000đ` |
| **Khách hàng (`CUSTOMER`)** | `nam.nv` | `123456` | Nguyễn Văn Nam | Hạng **Đồng** (350 điểm) |
| **Khách hàng (`CUSTOMER`)** | `khoa_cyber` | `123456` | Lê Minh Khoa | Hạng **Bạc** (1.200 điểm) |

---

## 📖 Hướng Dẫn Sử Dụng Các Chức Năng Chính

Sau khi khởi chạy hệ thống, mở trình duyệt và truy cập địa chỉ Frontend (`http://localhost:5173` nếu chạy Local, hoặc `http://localhost:8080` nếu chạy Docker), đăng nhập tại `/login` bằng một trong các tài khoản dùng thử ở trên. Hệ thống sẽ tự động điều hướng về đúng phân hệ theo vai trò.

---

### 1. Luồng Khách Hàng / Hội Viên (`CUSTOMER`)

#### a. Xem ví, hạng thành viên & nạp tiền (`/customer/profile`, `/customer/wallet-history`)
1. Ở thanh điều hướng bên trái, chọn **Hồ sơ cá nhân** để xem số dư ví chính, ví khuyến mãi, điểm tích lũy và hạng hội viên (*Đồng / Bạc / Vàng / Kim Cương*).
2. Để kiểm tra biến động số dư hoặc nạp tiền, chọn **Lịch sử ví** → lọc theo loại giao dịch, phương thức thanh toán hoặc khoảng ngày.
3. Khi cần nạp tiền tự động, thực hiện chuyển khoản theo thông tin QR/nội dung hệ thống cung cấp; khi SePay gửi webhook về, số dư ví sẽ tự động cập nhật realtime.

#### b. Thuê máy chơi từ xa — Cloud Remote (`/customer/remote-rental`)
1. Chọn mục **Thuê máy từ xa** ở thanh điều hướng bên trái.
2. Dùng thanh tìm kiếm hoặc bật bộ lọc để tìm máy đang ở trạng thái sẵn sàng (`ONLINE` và có bảng giá `REMOTE`).
3. Nhấn vào thẻ máy muốn thuê → trong hộp thoại thuê máy (**RentalModal**), xem đơn giá theo giờ và xác nhận bắt đầu phiên thuê.
4. Khi phiên đang chạy, theo dõi thời gian và chi phí trực tiếp trên **Floating Rental Widget** ở góc màn hình.

#### c. Mua & kích hoạt gói Combo Time (`/customer/combos`)
1. Chọn mục **Gói Combo Time** ở thanh điều hướng bên trái.
2. Duyệt danh sách các gói Combo đang mở bán → nhấn **Mua** trên gói mong muốn và xác nhận thanh toán bằng ví.
3. Sau khi sở hữu gói, nhấn **Kích hoạt** để áp dụng gói giờ chơi vào phiên hiện tại và theo dõi thanh đếm ngược thời gian còn lại.

#### d. Đặt đồ ăn / nước uống tận máy (`/customer/orders`)
1. Chọn mục **Đặt đơn hàng** ở thanh điều hướng bên trái.
2. Lọc theo danh mục hoặc tìm kiếm món ăn/thức uống → nhấn thêm vào giỏ hàng và điều chỉnh số lượng ở ngăn giỏ hàng bên phải.
3. Chọn phương thức thanh toán (ví hội viên hoặc tiền mặt) → nhấn **Đặt hàng**.
4. Theo dõi trạng thái đơn hàng cập nhật trực tiếp qua **ActiveOrderTracker** (từ lúc chờ xác nhận → đang chế biến → hoàn tất); có thể hủy đơn hoặc báo sự cố nếu cần.

#### e. Duyệt kho Game & hỏi Trợ lý AI (`/customer/games`)
1. Chọn **Kho Game** để xem danh sách game theo thể loại; có thể nhấn **Thuê ngay** trên game hỗ trợ để chuyển nhanh sang trang thuê máy tương ứng.
2. Nhấn vào biểu tượng **Chatbot AI** ở góc dưới bên phải màn hình để hỏi đáp về bảng giá, gói combo, dịch vụ phòng máy *(cần cấu hình `GEMINI_API_KEY` ở Backend)*.

---

### 2. Luồng Nhân Viên (`STAFF`)

#### a. Xử lý đơn hàng F&B realtime tại quầy (`/staff`)
1. Sau khi đăng nhập bằng tài khoản `staff`, hệ thống mở trang **Quầy nhân viên**. Kiểm tra huy hiệu góc trên hiển thị **Đang kết nối** (Socket.IO đã sẵn sàng nhận đơn mới).
2. Khi khách hàng đặt món, đơn mới sẽ tự động xuất hiện theo từng tab trạng thái:
   - Với đơn thanh toán tiền mặt: nhấn xác nhận thu tiền.
   - Chuyển trạng thái sang **Đang chế biến** → sau khi giao tận máy thì nhấn **Hoàn tất**.
   - Nếu có phát sinh: sử dụng các nút **Hủy đơn**, **Hoàn tiền** hoặc **Ghi nhận sự cố** ngay trên thẻ đơn hàng.
3. Để tạo đơn trực tiếp cho khách tại quầy, nhấn nút **Tạo đơn tại quầy** trên thanh công cụ nhanh.

#### b. Nạp tiền nhanh cho hội viên (`/staff`)
1. Tại thanh công cụ nhanh ở **Quầy nhân viên**, nhấn nút **Nạp tiền hội viên**.
2. Chọn hội viên, nhập số tiền và loại giao dịch (nạp tiền chính / tặng khuyến mãi) → xác nhận để cộng tiền ngay lập tức.

#### c. Tiếp nhận Hỗ trợ & Thông báo (`/staff`)
1. Chuyển sang tab **Hỗ Trợ & Khiếu Nại** ở phần đầu danh sách để xem các yêu cầu từ máy trạm và nhấn xử lý.
2. Có thể bấm **Lịch sử đơn hàng** hoặc **Lịch sử đã xử lý** để tra cứu lại các giao dịch/phiếu cũ trong ca.

---

### 3. Luồng Quản Trị Viên (`ADMIN`)

#### a. Giám sát & điều khiển phòng máy realtime (`/admin`)
1. Đăng nhập bằng tài khoản `admin` để vào **Sơ đồ phòng máy**.
2. Dùng thanh tìm kiếm, bộ lọc trạng thái (`Tất cả`, `Đang dùng`, `Sẵn sàng`, `Remote`, `Bảo trì`) hoặc chuyển đổi giữa chế độ xem lưới/danh sách.
3. Nhấn vào một thẻ máy (hoặc chuột phải mở menu ngữ cảnh) để thao tác trực tiếp:
   - Xem thông tin phiên hiện tại, cấu hình và trạng thái phần cứng trong **StationDrawer**.
   - Gửi lệnh điều khiển trạm máy (khóa/mở khóa, đăng xuất, khởi động lại, tắt máy, Wake-on-LAN).
   - **Chuyển trạm máy** cho hội viên sang máy khác nếu cần.
   - Nạp/trừ ví, tạo đơn tại quầy hoặc gửi thông báo trực tiếp tới màn hình máy đó.

#### b. Quản lý máy trạm, cấu hình & bảng giá (`/admin/machines`, `/admin/config`, `/admin/pricing-plans`)
1. Vào **Danh sách máy** để thêm mới, chỉnh sửa hoặc phân bổ máy vào các khu vực (Zone).
2. Vào **Cấu hình máy** để thiết lập và gán bộ thông số phần cứng (CPU, GPU, RAM, màn hình) cho từng máy/phân khu.
3. Vào **Bảng giá & Giờ vàng** để tạo đơn giá theo giờ (cho phiên tại quán `LOCAL` hoặc `REMOTE`) và cấu hình khung giờ khuyến mãi theo độ ưu tiên.

#### c. Quản lý hội viên, sản phẩm, kho game & báo cáo (`/admin/members`, `/admin/catalog`, `/admin/games`, `/admin/transactions`, `/admin/reports`)
1. Vào **Hội viên** để tra cứu tài khoản, khóa/mở khóa hội viên hoặc điều chỉnh số dư.
2. Vào **Sản phẩm & Combo** để thêm/sửa món ăn, nước uống và cấu hình các gói Combo Time.
3. Vào **Kho game** để quản lý danh mục và gắn game cho các máy trạm.
4. Vào **Giao dịch** để kiểm tra toàn bộ sổ cái thu/chi, và vào **Báo cáo thống kê** để xem biểu đồ doanh thu theo thời gian hoặc xuất file Excel.

---

## 🧪 Kiểm Tra Chất Lượng Code & Unit Tests

### Phân tích tĩnh mã nguồn (Lint & Format):
```bash
# Kiểm tra Backend
cd backend && npm run lint

# Kiểm tra Frontend
cd frontend && npm run lint
```

### Chạy Unit Test & Coverage:
```bash
# Test Backend (Node Test Runner)
cd backend && npm test

# Test Backend kèm báo cáo Coverage
cd backend && npm run coverage

# Test Frontend
cd frontend && npm test
```

---

## 🔄 Đường Ống CI/CD 6 Chặng (GitHub Actions Workflow)

Mỗi khi code được push lên nhánh `main`, đường ống CI/CD (`.github/workflows/ci-cd.yml`) tự động kích hoạt 6 chặng nối tiếp nhau:

1. **Chặng 1 - Build**: Cài đặt dependencies (NPM Cache) & biên dịch code.
2. **Chặng 2 - Lint**: Phân tích tĩnh code bằng ESLint cho Backend & Frontend.
3. **Chặng 3 - Test**: Tự động chạy toàn bộ Unit Tests.
4. **Chặng 4 - Security & SonarQube Scan**: Quét lỗ hổng bảo mật thư viện (`npm audit`, Trivy) và đẩy mã nguồn lên SonarQube Scanner.
5. **Chặng 5 - Đóng gói (Docker)**: Build Docker Multi-stage image, đánh version tag commit SHA & `latest`, đẩy lên GitHub Container Registry (GHCR).
6. **Chặng 6 - Triển khai tự động**: Kích hoạt triển khai lên server Staging.

---

## 📁 Cấu Trúc Thư Mục Dự Án

```
TLCN/
├── .github/workflows/ci-cd.yml   # GitHub Actions 6-Stage Pipeline
├── backend/                      # Backend API (Express 5, Sequelize, Socket.IO)
│   ├── src/                      # Controllers, Services, Repositories, Models, Routes, Migrations
│   ├── tests/                    # Backend Unit & Integration Tests
│   ├── .env.mysql.example        # Mẫu biến môi trường MySQL cho Docker
│   └── Dockerfile                # Multi-stage Dockerfile Backend
├── frontend/                     # Frontend SPA (React 19, Vite, TailwindCSS)
│   ├── src/                      # Pages, Features, Widgets, Shared
│   ├── nginx.conf                # Cấu hình Nginx cho SPA & API Proxy
│   └── Dockerfile                # Multi-stage Dockerfile Vite + Nginx
├── NetClient/                    # C# Agent chạy trên máy trạm Windows (Service + LockOverlay UI)
├── NexusControl/                 # Ứng dụng Desktop điều khiển quản trị
├── monitoring/                   # Cấu hình Prometheus, Grafana, Alertmanager, Exporters
├── docker-compose.yml            # Khởi chạy MySQL + Backend + Frontend + Monitoring + SonarQube
├── sonar-project.properties      # Cấu hình SonarQube Scanner
└── README.md                     # Tài liệu hướng dẫn cài đặt và sử dụng
```
