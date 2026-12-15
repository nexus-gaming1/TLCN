# Hướng Dẫn Đóng Góp & Quy Ước Mã Nguồn (CONTRIBUTING)

Tài liệu này mô tả cấu trúc mã nguồn, quy ước đặt tên, tiêu chuẩn kiểm tra chất lượng và quy trình phát triển đang được áp dụng trong dự án **NEXUS Cloud Cyber OS**.

---

## 1. Tổ Chức Mã Nguồn

### 1.1 Tổng quan cấu trúc Repository

```text
TLCN/
├── .github/workflows/       # CI/CD Pipeline (GitHub Actions 6 chặng)
├── backend/                 # API Server (Node.js, Express, Sequelize, MySQL)
├── frontend/                # Web App (React 19, Vite, TailwindCSS)
├── NetClient/               # Desktop Client (C#)
├── docs/                    # Tài liệu kỹ thuật & đặc tả API
├── sonar-project.properties # Cấu hình SonarCloud / SonarQube
└── docker-compose.yml       # Cấu hình môi trường Docker
```

### 1.2 Backend (`backend/src/`) — Kiến trúc phân tầng (Layered Architecture)

Mã nguồn backend được tổ chức theo các tầng trách nhiệm:

```text
backend/src/
├── config/          # Cấu hình kết nối DB, biến môi trường
├── constants/       # Hằng số dùng chung toàn hệ thống
├── controllers/     # Tiếp nhận HTTP request, gọi service và trả response
├── dtos/            # Chuẩn hóa dữ liệu vào/ra (Data Transfer Objects)
├── middleware/      # Xác thực JWT, phân quyền, xử lý lỗi tập trung
├── migrations/      # Sequelize migrations
├── models/          # Sequelize ORM models
├── repositories/    # Truy vấn dữ liệu trực tiếp với DB/Model
├── routes/          # Định nghĩa Express routes
├── services/        # Xử lý logic nghiệp vụ chính & transaction
├── sockets/         # Xử lý realtime qua Socket.IO
├── stores/          # Lưu trữ trạng thái in-memory (nếu có)
├── utils/           # Tiện ích dùng chung, seeder, migration runner
└── validators/      # Kiểm tra & làm sạch dữ liệu đầu vào
```

Luồng xử lý chuẩn: `routes` → `middleware` → `controllers` → `validators` / `dtos` → `services` → `repositories` → `models`.

### 1.3 Frontend (`frontend/src/`) — Tổ chức theo Feature / FSD

Mã nguồn frontend được tổ chức theo hướng mô-đun tính năng (Feature-Sliced Design):

```text
frontend/src/
├── pages/           # Trang theo vai trò: admin/, auth/, customer/, member/, staff/
├── widgets/         # Các khối giao diện lớn ghép từ nhiều feature
├── features/        # Mô-đun nghiệp vụ (auth, catalog, combos, games, hardware-config, machines, members, notifications, pricing-plans, reports, station-drawer, transactions...)
├── entities/        # Thực thể nghiệp vụ dùng chung
└── shared/          # Thành phần dùng chung (adapters/, api/, config/, constants/, context/, hooks/, socket/, ui/, utils/)
```

---

## 2. Quy Ước Đặt Tên & Phong Cách Code

### 2.1 Quy ước đặt tên tệp (Naming Conventions)

| Thành phần | Quy ước | Ví dụ |
|---|---|---|
| Backend Controllers, Services, Repositories, Routes, Validators, DTOs | `camelCase` + hậu tố vai trò | `pricingPlanController.js`, `pricingPlanService.js`, `gameRepository.js`, `hardwareSpecValidator.js`, `hardwareProfileDto.js` |
| Backend Sequelize Models | `PascalCase` | `PricingPlan.js`, `Game.js`, `Member.js` |
| Backend Unit/Integration Tests | `*.test.js` trong `backend/tests/<role>/<feature>/` | `backend/tests/admin/pricing-plans/pricingPlanService.test.js` |
| Frontend Feature Folders | `kebab-case` | `pricing-plans/`, `hardware-config/`, `customer-profile/`, `station-drawer/` |
| Frontend React Components | `PascalCase.jsx` | `GoogleCallbackPage.jsx`, `SocialAuthOptions.jsx` |
| Frontend Hooks / Utils / Tests | `camelCase.js` / `*.test.js` | `App.test.js` |

### 2.2 Quy chuẩn Backend (Node.js / CommonJS)

- **Module system**: Dùng CommonJS (`require` / `module.exports`).
- **Định dạng code**: Thụt lề 2 spaces, nháy đơn `'...'`, kết thúc câu lệnh bằng `;` (đồng bộ theo cấu hình [.prettierrc](./.prettierrc) ở thư mục gốc).
- **Format JSON Response chuẩn**:
  ```js
  return res.json({
    status: 'success', // hoặc 'error'
    data: result,
    message: 'Thông báo kết quả',
  });
  ```
- **Xử lý lỗi (Error Handling)**:
  - Tầng `services/` và `validators/` ném `Error` có gắn `err.statusCode` (ví dụ `createHttpError(message, statusCode)` hoặc `createValidationError(message, statusCode)`).
  - Tầng `controllers/` bọc `try / catch` và chuyển lỗi sang middleware xử lý qua `next(error)`.
- **JSDoc & Comment**: Viết JSDoc (`/** ... */`) mô tả ngắn gọn mục đích của class, hàm nghiệp vụ và validator.

### 2.3 Quy chuẩn Frontend (React 19 / ESM)

- **Module system**: Dùng ES Modules (`import` / `export`).
- **React**: Sử dụng JSX runtime mới (`react/react-in-jsx-scope: off`), không dùng `prop-types` (`react/prop-types: off`).
- Tuân thủ quy tắc React Hooks (`react/rules-of-hooks: error`) và tách export component rõ ràng (`react/only-export-components: warn`).

---

## 3. Linting & Kiểm Tra Chất Lượng Mã Nguồn

### 3.1 Backend ESLint (`backend/.eslintrc.cjs`)

Cấu hình kế thừa `eslint:recommended` (`env: { node: true, es2022: true, commonjs: true }`) với các rule chính:
- `no-undef`: `error`
- `no-var`: `error`
- `prefer-const`: `warn`
- `no-unused-vars`: `warn` (bỏ qua biến bắt đầu bằng `_`)
- `no-console`: `off`

Chạy kiểm tra:
```bash
cd backend
npm run lint
```

### 3.2 Frontend ESLint, Oxlint & Prettier (`frontend/.eslintrc.cjs`, `frontend/.oxlintrc.json`, `.prettierrc`)

- **ESLint**: Kế thừa `eslint:recommended`, `plugin:react/recommended`, `plugin:react/jsx-runtime`; bật `no-unused-vars: warn` (bỏ qua biến bắt đầu bằng `_`).
- **Oxlint**: Bật plugin `react`, `oxc` với `react/rules-of-hooks: error` và `react/only-export-components: warn`.
- **Prettier**: Dùng cấu hình chung [.prettierrc](./.prettierrc) ở thư mục gốc (`singleQuote: true`, `semi: true`, `tabWidth: 2`, `trailingComma: "es5"`, `printWidth: 100`).

Chạy kiểm tra & format:
```bash
cd frontend
npm run lint
npm run format:check   # Kiểm tra format
npm run format         # Tự động format src/**/*.{js,jsx,css}
```

### 3.3 SonarCloud (`sonar-project.properties`)

- Mã nguồn quét: `backend/src`, `frontend/src`.
- Mã nguồn test: `backend/tests/**/*.test.js`.
- Báo cáo coverage: `backend/coverage/lcov.info` (tạo bằng `c8`).
- Lưu ý: Hạn chế trùng lặp code (duplication) và giữ complexity ở mức thấp để đạt Quality Gate.

---

## 4. Kiểm Thử (Testing)

Dự án sử dụng **Node Test Runner** (`node --test`) cho cả backend và frontend.

```bash
# Chạy toàn bộ test backend
cd backend && npm test

# Chạy test backend kèm báo cáo coverage (lcov)
cd backend && npm run coverage

# Chạy test theo nhóm nghiệp vụ backend
cd backend && npm run test:admin
cd backend && npm run test:staff
cd backend && npm run test:customer

# Chạy test frontend
cd frontend && npm test
```

---

## 5. Quy Trình Pull Request & CI/CD

### 5.1 Quy ước Branch & Commit

- **Đặt tên nhánh (Branch)**:
  - `main`: Nhánh production ổn định.
  - `feature/<ten-tinh-nang>`: Phát triển tính năng mới (khớp trigger `feature/**` trong CI/CD).
  - `config/<ten-cau-hinh>`: Cập nhật cấu hình hệ thống / CI/CD.
- **Quy ước Commit (Conventional Commits)**:
  - `feat: <mô tả>` — Thêm tính năng mới.
  - `fix: <mô tả>` — Sửa lỗi.
  - `test: <mô tả>` — Thêm hoặc cập nhật unit/integration test.
  - `refactor: <mô tả>` — Tái cấu trúc code không thay đổi hành vi.
  - `docs: <mô tả>` — Cập nhật tài liệu.
  - `chore: <mô tả>` — Cập nhật cấu hình, dependencies, tooling.

### 5.2 Đường ống CI/CD

Workflow CI/CD được định nghĩa tại `.github/workflows/ci-cd.yml`, kích hoạt khi push lên `main`, `develop`, `feature/**`, `config/CICD` hoặc tạo Pull Request vào `main`, `develop`:

1. **Chặng 1 — Build**: Cài dependencies (`npm ci`) và `npm run build` frontend.
2. **Chặng 2 — Lint**: Chạy `npm run lint` cho cả `backend` và `frontend`.
3. **Chặng 3 — Test**: Chạy `npm test` cùng dịch vụ MySQL 8.0.
4. **Chặng 4 — Security & SonarQube**: Kiểm tra bảo mật và quét SonarCloud.
5. **Chặng 5 — Docker**: Build và đẩy image lên GHCR.
6. **Chặng 6 — Deploy**: Triển khai lên môi trường Staging.

Trước khi tạo Pull Request, đảm bảo đã chạy pass cục bộ:
- `npm run lint` ở cả `backend/` và `frontend/`
- `npm test` ở cả `backend/` và `frontend/`
- `npm run build` ở `frontend/`
