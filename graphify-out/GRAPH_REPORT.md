# Graph Report - TLCN  (2026-12-14)

## Corpus Check
- 446 files · ~313,866 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 78 file(s) not represented in the graph (top: .dll 45, (none) 8, .bat 6)

## Summary
- 3348 nodes · 6958 edges · 185 communities (117 shown, 68 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 305 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1eb411ca`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- backend/index.js
- constants/enums.js
- connectSocket
- NotificationForm
- SessionService
- MemberRepository
- gameAssignmentService.js
- server.js
- IpcMessage
- TransactionTable.jsx
- NetClient.Shared.Models
- machine.service.js
- MachineStatus
- IpcClientService
- PerformanceMonitor
- SessionService
- jwt.js
- MainScreen
- NetClient.Service.Services
- ComputerController
- ServiceCatalogService
- AccountManagementPage.jsx
- NetClient.Tests
- frontend/package.json
- App.jsx
- test-server/package.json
- lucide-react
- RevenueReportPage.jsx
- LockOverlay
- MemberController
- sequelize-cli
- pricing-plans/pricingPlanRoutes.test.js
- MachineManagementPage.jsx
- UserRole
- scripts
- gameRoutes.js
- HardwareProfileFormModal.jsx
- with
- dependencies
- test-server/package.json
- AuthApiService
- GameRepository
- TransactionManagementPage.jsx
- Sidebar
- GameManagementPage.jsx
- backend/package.json
- ComboTimeService
- ref_express
- GameRepository
- react
- ComboController
- ServiceCatalogRepository
- BusinessLogicError
- ValidationError
- IpcAction
- HardwareProfileService
- ComputerService
- ref_node_assert
- AnnouncementRepository
- jobs
- OrderController
- TransactionRepository
- pricingPlanService.js
- ServiceCatalogRepository
- MachineService
- steps
- Nexus Control API Client — AI Reference
- Computer
- GameService
- OrderRepository
- ComputerStatus
- ComboTime
- Hướng dẫn sử dụng API Client trong Nexus Control
- ComputerSocketService
- ComboService
- dashboardRoutes.js
- backend
- Hệ Thống NetClient - C# Agent Quản Lý Phòng Net (Cyber Cafe Client)
- GameService
- Member
- Quy Trình Phát Triển Tính Năng Tương Tác Giữa Backend và Client (NetClient)
- MemberService
- RevenueChart.jsx
- RegisterPayload
- ReportService
- User
- Game
- BillingService
- MachineStore
- SunshineService.cs
- NetClient.Service/Program.cs
- frontend
- mysql
- volumes
- sonarqube
- stage-4-security-scan
- stationFormatter.js
- ServiceItem
- grafana
- CatalogService
- healthcheck
- prometheus
- 4. 5 Nguyên Tắc Bất Di Bất Dịch (Bắt Buộc Nhớ)
- TransactionController
- ComboPackage
- ServiceOrder
- ReportRepository
- CategoryService
- StationControlService
- lucide-react
- TransactionManagementPage.jsx
- config/enums.js
- stage-5-package-docker
- MachineInfo
- env
- PricingPlan
- CommandAck
- BillingWorker
- PairingManagementService
- PricingPlanService
- MemberService
- .oxlintrc.json
- Mandatory Graphify-First Workflow
- PricingPlan
- AdminDashboardPage.jsx
- Func
- ComboItem.js
- GameCategory.js
- alertmanager
- RentalSession.js
- ServiceOrderItem.js
- mysql-exporter
- Các bước phát triển chi tiết:
- MemberService
- hardwareSpecValidator.js
- Member Real & Bonus Balance Lifecycle
- AuthController
- SocketContracts.cs
- stage-6-deploy
- ComputerZone
- ComboPackage
- FinancialTransaction
- sequelize
- CategoryService
- blackbox-exporter
- gamePresets.js
- Các bước phát triển chi tiết:
- SupportService
- ComputerStatus
- config/enums.js
- dashboardRoutes.js
- JsonSerializerOptions
- CategoryRepository
- BillingWorker
- .oxlintrc.json
- socket.io@^4.8.4
- AnnouncementService
- NetClient Service & App Architecture
- HardwareService
- AuthLoginResponse
- ComboItem.js
- GameCategory.js
- HardwareProfile.js
- MembershipRank.js
- OrderSocketService
- SePayService
- constants.js
- hardwareSpecValidator.js
- services
- ComputerZone
- FinancialTransaction
- RefreshToken.js
- ServiceCategory.js
- ProfileService
- HardwareComponent.js
- ZonePricingPlan.js
- RemotePairMessage
- prom-client
- vercel.json

## God Nodes (most connected - your core abstractions)
1. `lucide-react` - 120 edges
2. `react` - 106 edges
3. `db` - 60 edges
4. `ValidationError` - 58 edges
5. `sequelize` - 50 edges
6. `NotFoundError` - 48 edges
7. `IpcMessage` - 46 edges
8. `OrderService` - 45 edges
9. `LockOverlay` - 44 edges
10. `IpcServerService` - 38 edges

## Surprising Connections (you probably didn't know these)
- `Bước 2.3: `IpcServerService` tiếp nhận và kích hoạt sự kiện C#` --references--> `IpcServerService`  [INFERRED]
  docs/QUY_TRINH_TUONG_TAC_BACKEND_CLIENT.md → NetClient/NetClient.Service/Services/IpcServerService.cs
- `Bước 2.4: `SocketService` gửi tín hiệu về Backend Socket.IO` --references--> `SocketService`  [INFERRED]
  docs/QUY_TRINH_TUONG_TAC_BACKEND_CLIENT.md → NetClient/NetClient.Service/Services/SocketService.cs
- `Bước 1: Khai báo Contract chung` --references--> `IpcAction`  [INFERRED]
  docs/AI_AGENT_BACKEND_CLIENT_GUIDELINES.md → NetClient/NetClient.Shared/Ipc/IpcMessages.cs
- `Bước 1.3: Định nghĩa IPC Action và thông điệp chung` --references--> `IpcAction`  [INFERRED]
  docs/QUY_TRINH_TUONG_TAC_BACKEND_CLIENT.md → NetClient/NetClient.Shared/Ipc/IpcMessages.cs
- `Bước 1.4: Tiếp nhận và hiển thị trên UI Client (`LockOverlay` hoặc `NetClientApp`)` --references--> `LockOverlay`  [INFERRED]
  docs/QUY_TRINH_TUONG_TAC_BACKEND_CLIENT.md → NetClient/NetClient.UI/Forms/LockOverlay.Designer.cs

## Import Cycles
- None detected.

## Communities (185 total, 68 thin omitted)

### Community 0 - "backend/index.js"
Cohesion: 0.11
Nodes (18): allowedOrigins, app, client, cookieParser, cors, express, http, io (+10 more)

### Community 1 - "constants/enums.js"
Cohesion: 0.05
Nodes (61): ComboTimeStatus, OrderStatus, PaymentMethodEnum, PaymentStatus, SessionType, SupportRequestStatus, SupportRequestType, TransactionCategory (+53 more)

### Community 2 - "connectSocket"
Cohesion: 0.15
Nodes (18): RentalModal(), StationCard(), STATUS_CONFIG, useCustomerProfile(), SupportedComputersBadgeList(), CustomerGamesPage(), isStationReadyForRemote(), RentalPage() (+10 more)

### Community 3 - "NotificationForm"
Cohesion: 0.12
Nodes (3): NotificationForm, FLASHWINFO, TaskbarNotifier

### Community 4 - "SessionService"
Cohesion: 0.09
Nodes (12): PairingRequest, Name, PairingId, Pin, PairingResult, Status, SunshineException, ErrorCode (+4 more)

### Community 5 - "MemberRepository"
Cohesion: 0.06
Nodes (10): ProfileController, ProfileDto, MemberRepository, ProfileService, assert, MockMemberRepository, test, assert (+2 more)

### Community 6 - "gameAssignmentService.js"
Cohesion: 0.06
Nodes (36): defaultInstance, errorHandler(), defaultInstance, defaultInstance, escapeLikePattern(), { Op }, router, router (+28 more)

### Community 7 - "server.js"
Cohesion: 0.08
Nodes (13): path, initSocket(), { Server }, app, broadcastUpdate(), cors, express, http (+5 more)

### Community 8 - "IpcMessage"
Cohesion: 0.10
Nodes (8): IpcServerService, HasConnectedClients, MoonlightStreamMonitor, SocketService, LogoutAck, Error, MachineId, Success

### Community 9 - "TransactionTable.jsx"
Cohesion: 0.17
Nodes (18): TransactionDetailDrawer(), CATEGORY_MAP, CategoryBadge(), EmptyTransactionsState(), formatCurrency(), formatDateTime(), getAmountMeta(), PaymentBadge() (+10 more)

### Community 11 - "machine.service.js"
Cohesion: 0.17
Nodes (7): ComboManagementSection(), CreateEditComboModal(), ActivateComboModal(), PurchaseComboModal(), CustomerComboPage(), apiClient, comboService

### Community 12 - "MachineStatus"
Cohesion: 0.17
Nodes (10): MachineStatus, IN_USE, LOCKED, OFFLINE, ONLINE, StatusUpdatePayload, MachineId, PreviousStatus (+2 more)

### Community 13 - "IpcClientService"
Cohesion: 0.09
Nodes (19): IpcMessage, Action, Error, ExecutablePath, GameId, GameName, MachineId, Message (+11 more)

### Community 14 - "PerformanceMonitor"
Cohesion: 0.08
Nodes (22): MEMORYSTATUSEX, PerformanceMonitor, PerformanceData, CpuUsage, DiskUsage, GpuMemoryUsageMb, GpuTemperature, GpuUsage (+14 more)

### Community 15 - "SessionService"
Cohesion: 0.10
Nodes (10): SessionService, CurrentMemberId, CurrentSessionStartedAt, CurrentStatus, CurrentUser, Hostname, IsRemoteSession, MachineId (+2 more)

### Community 16 - "jwt.js"
Cohesion: 0.10
Nodes (18): AuthService, bcrypt, bcrypt, crypto, GoogleAuthService, { Op }, ForbiddenError, UnauthorizedError (+10 more)

### Community 17 - "MainScreen"
Cohesion: 0.15
Nodes (6): NetClientApp, NetClient.App.Forms, NetClient.App.Services, Program, MainScreen, Program

### Community 18 - "NetClient.Service.Services"
Cohesion: 0.28
Nodes (3): NetClient.Service.Services, NetClient.Tests, IpcCommunicationTests

### Community 19 - "ComputerController"
Cohesion: 0.05
Nodes (3): ComputerController, findMachineByAddress(), machineNotFoundResponse()

### Community 20 - "ServiceCatalogService"
Cohesion: 0.07
Nodes (5): ServiceCatalogController, ServiceCatalogService, toBoolean(), assert, { describe, it }

### Community 21 - "AccountManagementPage.jsx"
Cohesion: 0.12
Nodes (22): CreateMemberModal(), EditMemberModal(), CURRENT_YEAR_NUM, ExportMemberModal(), INITIAL_DATE, MemberDetailModal(), MemberFilterBar(), MemberKpiCards() (+14 more)

### Community 22 - "NetClient.Tests"
Cohesion: 0.08
Nodes (26): net10.0, NetClient.Service, net10.0-windows, Microsoft.NET.Sdk, Microsoft.NET.Sdk, NetClient.Tests, net10.0-windows, Microsoft.NET.Sdk (+18 more)

### Community 23 - "frontend/package.json"
Cohesion: 0.05
Nodes (47): dependencies, exceljs@^4.4.0, lucide-react@^1.50.0, react@^19.2.8, react-dom@^19.2.8, react-hot-toast@^2.6.1, react-router-dom@^7.18.3, socket.io-client@^4.8.4 (+39 more)

### Community 24 - "App.jsx"
Cohesion: 0.09
Nodes (38): AccountMembersWrapper(), AdminWrapper(), App(), CustomerComboWrapper(), CustomerFoodWrapper(), CustomerGamesWrapper(), CustomerProfileWrapper(), CustomerRemoteRentalWrapper() (+30 more)

### Community 25 - "test-server/package.json"
Cohesion: 0.12
Nodes (18): author, dependencies, cors@^2.8.5, express@^4.21.2, socket.io@^4.8.3, description, cors, express (+10 more)

### Community 26 - "lucide-react"
Cohesion: 0.18
Nodes (5): CartDrawer(), MenuCard(), ReportIssueModal(), CustomerFoodPage(), lucide-react

### Community 27 - "RevenueReportPage.jsx"
Cohesion: 0.05
Nodes (72): recharts@^3.10.1, EXCEL_SECTIONS, ExcelSectionRow(), ExportExcelPreviewModal(), getSectionMetricLabel(), CustomPieTooltip(), METHOD_COLORS, METHOD_LABELS (+64 more)

### Community 28 - "LockOverlay"
Cohesion: 0.10
Nodes (8): A. NetClient.Shared (Thư viện dùng chung - Shared Library), C. NetClient.UI (Ứng dụng Màn Hình Khóa / LockOverlay), E. NetClient.Tests (Dự án Kiểm Thử Tự Động / xUnit), IpcConstants, LogoutPayload, Command, LockOverlay, CreateParams

### Community 29 - "MemberController"
Cohesion: 0.20
Nodes (7): express, router, assert, express, http, sampleMember, test

### Community 31 - "pricing-plans/pricingPlanRoutes.test.js"
Cohesion: 0.08
Nodes (23): CommandService, LaunchRequestEntry, CompletedAck, ExpiresAt, InFlightTask, IsCompleted, CommandPayload, Command (+15 more)

### Community 32 - "MachineManagementPage.jsx"
Cohesion: 0.16
Nodes (16): ACTION_CONFIG, BulkActionConfirmModal(), BulkAssignZoneModal(), CreateMachineModal(), EditMachineModal(), MachineBulkActionBar(), MachineFilterBar(), MachineKpiCards() (+8 more)

### Community 33 - "UserRole"
Cohesion: 0.14
Nodes (10): UserRole, WebhookController, verifySePayWebhook(), express, router, express, router, assert (+2 more)

### Community 34 - "scripts"
Cohesion: 0.08
Nodes (26): scripts, coverage, coverage:combo, coverage:games, coverage:hardware, coverage:members, coverage:pricing, coverage:transactions (+18 more)

### Community 35 - "gameRoutes.js"
Cohesion: 0.28
Nodes (5): CategoryController, defaultInstance, express, router, express

### Community 36 - "HardwareProfileFormModal.jsx"
Cohesion: 0.09
Nodes (3): assert, createService(), test

### Community 37 - "with"
Cohesion: 0.08
Nodes (25): with, build-args, cache, cache-dependency-path, cache-from, cache-to, context, exit-code (+17 more)

### Community 38 - "dependencies"
Cohesion: 0.09
Nodes (23): dependencies, bcryptjs@^3.0.3, cookie-parser@^1.4.7, cors@^2.8.6, dotenv@^17.4.2, exceljs@^4.4.0, express@^5.2.1, jsonwebtoken@^9.0.3 (+15 more)

### Community 39 - "test-server/package.json"
Cohesion: 0.12
Nodes (13): GameProcessLauncher, IProcessHandle, ExitCode, HasExited, Id, MainModuleFileName, SessionId, SystemProcessHandle (+5 more)

### Community 40 - "AuthApiService"
Cohesion: 0.12
Nodes (10): AuthApiService, AuthLoginData, User, AuthLoginResult, AuthMemberProfile, MemberId, AuthUser, MemberId (+2 more)

### Community 41 - "GameRepository"
Cohesion: 0.07
Nodes (5): GameController, GameAssignmentService, assert, EventEmitter, test

### Community 42 - "TransactionManagementPage.jsx"
Cohesion: 0.14
Nodes (5): NetClient.UI.Forms, NetClient.Shared.Models, NetClient.Service.DTO, NetClient.UI, NetClient.UI.Services

### Community 43 - "Sidebar"
Cohesion: 0.24
Nodes (11): CreatePricingPlanModal(), PricingPlanDetailModal(), PricingPlanFilterBar(), PricingPlanKpiCards(), PlanTypeBadge(), PricingPlanTable(), PricingPlanManagementPage(), formatNumberWithCommas() (+3 more)

### Community 44 - "GameManagementPage.jsx"
Cohesion: 0.14
Nodes (16): CreateGameModal(), EditGameModal(), GameComputerAssignmentModal(), FilterDropdown(), GameFilterBar(), GameFormModal(), GameKpiCards(), GameTable() (+8 more)

### Community 45 - "backend/package.json"
Cohesion: 0.12
Nodes (21): author, description, devDependencies, c8@^12.0.0, eslint@^8.57.1, nodemon@^3.1.14, sinon@^22.1.0, socket.io-client@^4.8.4 (+13 more)

### Community 47 - "ref_express"
Cohesion: 0.15
Nodes (14): authenticateToken(), authorizeRoles(), express, router, express, optionalAuth(), router, express (+6 more)

### Community 49 - "react"
Cohesion: 0.10
Nodes (23): ProfileAccountForm(), ProfileIdentityHeader(), RankRewardsWidget(), TopUpModal(), WalletBalanceWidget(), CustomerProfileView(), CustomerDashboardPage(), CustomerProfilePage() (+15 more)

### Community 51 - "ServiceCatalogRepository"
Cohesion: 0.09
Nodes (18): NotificationGroup, Count, Items, Title, Type, UnreadCount, NotificationItem, CreatedAt (+10 more)

### Community 52 - "BusinessLogicError"
Cohesion: 0.07
Nodes (8): OrderService, SupportService, assertMemberAccountActive(), AppError, BusinessLogicError, NotFoundError, createOrderHarness(), createSupportTestEnv()

### Community 53 - "ValidationError"
Cohesion: 0.07
Nodes (17): AnnouncementType, { Op }, AnnouncementService, CATEGORY_ALIAS, DEFAULT_TRANSACTION_CONFIG, extractMemberIdentifier(), normalizeCategory(), normalizePaymentMethod() (+9 more)

### Community 54 - "IpcAction"
Cohesion: 0.12
Nodes (16): IpcAction, ClientLogin, ClientLogout, HideOverlay, LaunchGame, LaunchGameResult, LegacyClientLogin, LoginResult (+8 more)

### Community 55 - "HardwareProfileService"
Cohesion: 0.25
Nodes (4): createHttpError(), executeWithDeadlockRetry(), handleServiceError(), HardwareProfileService

### Community 57 - "ref_node_assert"
Cohesion: 0.06
Nodes (25): getSupportedComputersByGame(), { Op }, assert, test, assert, test, assert, bcrypt (+17 more)

### Community 59 - "jobs"
Cohesion: 0.12
Nodes (15): env, BACKEND_IMAGE_NAME, FRONTEND_IMAGE_NAME, REGISTRY, jobs, stage-1-build, name, on (+7 more)

### Community 60 - "OrderController"
Cohesion: 0.09
Nodes (3): OrderController, assert, test

### Community 62 - "pricingPlanService.js"
Cohesion: 0.09
Nodes (12): PricingPlanController, createHttpError(), PricingPlanService, sanitizeTime(), syncZoneAssociations(), validatePlanName(), validatePricePerHour(), validateTimeRange() (+4 more)

### Community 64 - "MachineService"
Cohesion: 0.06
Nodes (5): DEFAULT_STATUS_CONFIG, mapComputerToMachineDTO(), STATUS_CONFIG_MAP, ZONE_ICON_MAP, MachineService

### Community 65 - "steps"
Cohesion: 0.20
Nodes (18): steps, stage-2-lint, name, needs, runs-on, steps, steps, steps (+10 more)

### Community 66 - "Nexus Control API Client — AI Reference"
Cohesion: 0.13
Nodes (14): Approved service pattern, Authentication state machine, Change procedure for a new endpoint, Client interface, Control login, Current endpoint contracts, Current user, DTO mapping (+6 more)

### Community 70 - "ComputerStatus"
Cohesion: 0.07
Nodes (19): ComputerStatus, HardwareProfileDto, computerServiceInstance, { Op }, createTelemetryService(), { Op }, TelemetryService, assert (+11 more)

### Community 72 - "Hướng dẫn sử dụng API Client trong Nexus Control"
Cohesion: 0.14
Nodes (13): 1. Cấu hình địa chỉ backend, 2. Gọi API cơ bản, 3. Xác thực và phiên đăng nhập, 4. Đọc kết quả và xử lý lỗi, 5. Hủy request và timeout, 6. Tạo service cho nghiệp vụ mới, 7. Kiểm thử, 8. Checklist khi thêm API mới (+5 more)

### Community 76 - "backend"
Cohesion: 0.15
Nodes (13): depends_on, env_file, environment, image, networks, ports, restart, stop_grace_period (+5 more)

### Community 77 - "Hệ Thống NetClient - C# Agent Quản Lý Phòng Net (Cyber Cafe Client)"
Cohesion: 0.14
Nodes (13): 1. Kiến Trúc 2-Process (Service + UI), 2. Cấu Trúc Thư Mục, 3. Contract Giao Tiếp Socket.IO (Client ⇄ Backend), 4. Hướng Dẫn Chạy & Kiểm Thử, 5. Cài Đặt Khởi Động Cùng Windows (Triển Khai Máy Trạm), A. Client → Server, B. Server → Client, Bước 1: Chạy Unit Tests tự động (+5 more)

### Community 80 - "Quy Trình Phát Triển Tính Năng Tương Tác Giữa Backend và Client (NetClient)"
Cohesion: 0.17
Nodes (11): findComputer(), 3. Trường Hợp 2: Client Kích Hoạt Hành Động Gửi Yêu Cầu Về Backend Cập Nhật CSDL, 5. Bảng Checklist Kiểm Thử Trước Khi Merge (Quality Gate Checklist), Bước 2.1: Bắt sự kiện trên UI (`NetClientApp` hoặc `LockOverlay`), Bước 2.2: Gửi thông điệp IPC tới `NetClient.Service`, Bước 2.3: `IpcServerService` tiếp nhận và kích hoạt sự kiện C#, Bước 2.4: `SocketService` gửi tín hiệu về Backend Socket.IO, Bước 2.5: Backend đón nhận, tìm máy tính và ghi nhận CSDL (+3 more)

### Community 82 - "RevenueChart.jsx"
Cohesion: 0.14
Nodes (14): DB_HOST, DB_NAME, DB_PASSWORD, DB_PORT, DB_USER, GH_TOKEN, JWT_EXPIRES_IN, JWT_SECRET (+6 more)

### Community 83 - "RegisterPayload"
Cohesion: 0.17
Nodes (11): RegisterPayload, Hostname, Ipv6, LocalIp, MacAddress, MachineId, MemberId, SessionStartedAt (+3 more)

### Community 84 - "ReportService"
Cohesion: 0.22
Nodes (3): ReportController, assert, { describe, it }

### Community 85 - "User"
Cohesion: 0.13
Nodes (8): 1. Absolute Invariants (Never Violate), 2. Reference Documentation, Rule: Backend & NetClient Architectural Invariants, ComputerStatusLog, User, ⚠️ NGUYÊN TẮC 2: BẢO VỆ SCHEMA & MODEL CSDL, 1. Tổng Quan Kiến Trúc Hệ Thống (Architecture Overview), Các nguyên tắc nền tảng bắt buộc tuân thủ:

### Community 90 - "NetClient.Service/Program.cs"
Cohesion: 0.14
Nodes (7): NetClient.Service.Security, Program, SunshineCredentialSetup, SunshineCredentials, Password, Username, SunshineCredentialStore

### Community 91 - "frontend"
Cohesion: 0.22
Nodes (9): condition, backend, container_name, depends_on, image, networks, ports, restart (+1 more)

### Community 92 - "mysql"
Cohesion: 0.22
Nodes (9): container_name, env_file, image, networks, ports, restart, stop_grace_period, volumes (+1 more)

### Community 93 - "volumes"
Cohesion: 0.25
Nodes (8): volumes, alertmanager_data, grafana_data, mysql_data, prometheus_data, sonarqube_data, sonarqube_extensions, sonarqube_logs

### Community 94 - "sonarqube"
Cohesion: 0.20
Nodes (10): SONAR_ES_BOOTSTRAP_CHECKS_DISABLE, sonarqube, container_name, environment, image, networks, ports, profiles (+2 more)

### Community 95 - "stage-4-security-scan"
Cohesion: 0.29
Nodes (7): SONAR_HOST_URL, SONAR_TOKEN, stage-4-security-scan, env, name, needs, runs-on

### Community 96 - "stationFormatter.js"
Cohesion: 0.29
Nodes (9): calculateDuration(), extractGameFromLog(), formatStationDTO(), STATUS_MAP, SYSTEM_LOG_PREFIXES, assert, test, assert (+1 more)

### Community 98 - "grafana"
Cohesion: 0.17
Nodes (12): GF_SECURITY_ADMIN_PASSWORD, GF_SECURITY_ADMIN_USER, GF_USERS_ALLOW_SIGN_UP, container_name, depends_on, environment, image, networks (+4 more)

### Community 100 - "healthcheck"
Cohesion: 0.54
Nodes (8): healthcheck, healthcheck, interval, retries, start_period, test, timeout, healthcheck

### Community 101 - "prometheus"
Cohesion: 0.22
Nodes (9): command, container_name, depends_on, image, networks, ports, restart, volumes (+1 more)

### Community 102 - "4. 5 Nguyên Tắc Bất Di Bất Dịch (Bắt Buộc Nhớ)"
Cohesion: 0.22
Nodes (8): 1. Sơ Đồ Luồng Tổng Quát (3 Tầng), 2. Cheat Sheet 3 Kịch Bản Phát Triển, 3. Bảng Vị Trí File Cần Sửa Cho Từng Tác Vụ, 4. 5 Nguyên Tắc Bất Di Bất Dịch (Bắt Buộc Nhớ), Hướng Dẫn Nhanh: Quy Trình Code Tương Tác Backend ⇄ NetClient, Kịch Bản 1: Server Đẩy Lệnh Xuống Client (Server-to-Client Push), Kịch Bản 2: Client Gửi Hành Động Lên Server (Client-to-Server Action), Kịch Bản 3: Client Truy Vấn Dữ Liệu Cấu Trúc (Client Queries Backend)

### Community 103 - "TransactionController"
Cohesion: 0.40
Nodes (3): buildCounterPayload(), syncMemberSessionSafe(), TransactionController

### Community 107 - "CategoryService"
Cohesion: 0.15
Nodes (13): MYSQL_DATABASE, MYSQL_ROOT_PASSWORD, stage-3-test, env, image, options, ports, mysql (+5 more)

### Community 109 - "lucide-react"
Cohesion: 0.10
Nodes (36): CancelOrderModal(), INCIDENT_RESOLUTION_TEMPLATES, LogOrderIncidentModal(), buildRefundPayload(), getRefundItemKey(), isNonRefundableComboItem(), RefundHistorySection(), RefundItemRow() (+28 more)

### Community 110 - "TransactionManagementPage.jsx"
Cohesion: 0.08
Nodes (28): CatalogTable(), getStockBadgeClass(), ItemStatusToggle(), ItemStockCell(), CreateItemModal(), CreateHardwareModal(), EditHardwareModal(), DEFAULT_ZONE_OPTIONS (+20 more)

### Community 111 - "config/enums.js"
Cohesion: 0.18
Nodes (10): app, express, assert, { describe, it, beforeEach, after }, getSessionStub, logoutSessionStub, request, sinon (+2 more)

### Community 112 - "stage-5-package-docker"
Cohesion: 0.22
Nodes (10): permissions, stage-5-package-docker, contents, packages, if, name, needs, permissions (+2 more)

### Community 113 - "MachineInfo"
Cohesion: 0.22
Nodes (8): MachineInfo, Hostname, Ipv6, LocalIp, MacAddress, MachineId, Status, WindowsUser

### Community 114 - "env"
Cohesion: 0.30
Nodes (11): ActiveTicketsGrid(), getOrderRefundInfo(), getTicketStatusMeta(), RefundTicketModal(), RejectTicketModal(), ResolveTicketModal(), StaffSupportTicketSection(), TICKET_STATUS_META (+3 more)

### Community 115 - "PricingPlan"
Cohesion: 0.42
Nodes (6): crypto, GoogleAuthController, buildGoogleAuthUrl(), exchangeCodeForUserProfile(), getGoogleOAuthConfig(), isGoogleOAuthConfigured()

### Community 116 - "CommandAck"
Cohesion: 0.22
Nodes (9): 2. Mục Đích và Nhiệm Vụ Của Từng File Trong Hệ Thống Client (NetClient Codebase Breakdown), B. NetClient.Service (Windows Background Service / SYSTEM), D. NetClientApp (Ứng dụng Thanh Công Cụ Khách Hàng / MainScreen), F. Kịch Bản Khởi Chạy & Triển Khai Dịch Vụ (Scripts & Solution), CommandAck, Command, Error, MachineId (+1 more)

### Community 117 - "BillingWorker"
Cohesion: 0.36
Nodes (10): ActiveOrdersList(), ActiveOrderTracker(), ConfirmCancelOrderModal(), CUSTOMER_STATUS_META, getCustomerStatusBadge(), getStepActiveIndex(), OrderHistoryList(), OrderHistoryModal() (+2 more)

### Community 118 - "PairingManagementService"
Cohesion: 0.10
Nodes (17): ALLOWED_SECTIONS, applyBanner(), buildOperationsSheet(), buildOverviewSheet(), buildRevenueSheet(), buildRevenueWorkbook(), buildSoldItemsSheet(), buildWalletLedgerSheet() (+9 more)

### Community 121 - ".oxlintrc.json"
Cohesion: 0.20
Nodes (9): 1. Vai Trò & Tổng Quan Hệ Thống, 2. Các Ràng Buộc Bất Biến Bắt Buộc Tuân Thủ (Critical Invariants), 3. Bản Đồ File Quan Trọng (File Map), Hướng Dẫn & Quy Tắc Dành Cho AI Code Agent (Backend ⇄ NetClient), ⚠️ NGUYÊN TẮC 1: ĐỊNH DANH MÁY TRẠM TRONG CSDL, ⚠️ NGUYÊN TẮC 3: GHI NHẬN AUDIT LOG TRẠNG THÁI MÁY, ⚠️ NGUYÊN TẮC 4: AN TOÀN ĐA LUỒNG WINFORMS (UI THREAD SAFETY), ⚠️ NGUYÊN TẮC 5: AN TOÀN IPC NAMED PIPE (+1 more)

### Community 124 - "AdminDashboardPage.jsx"
Cohesion: 0.07
Nodes (43): StationCard(), typeIconMap, DEFAULT_ZONE_FORM, ZONE_MODES, ZoneManagementModal(), SendNotificationModal(), StationDrawer(), submitDrawerWalletTransaction() (+35 more)

### Community 125 - "Func"
Cohesion: 0.11
Nodes (10): SunshinePairingManager, IsDetecting, SunshinePairing, Address, Id, Name, MockHttpClientFactory, MockHttpMessageHandler (+2 more)

### Community 127 - "GameCategory.js"
Cohesion: 0.29
Nodes (7): 4. Quy Trình 6 Bước Chuẩn Khi Thêm Tính Năng Mới, Bước 1: Khai báo Contract chung, Bước 2: Xử lý tại `NetClient.Service`, Bước 3: Xử lý trên UI (`NetClientApp` hoặc `NetClient.UI`), Bước 4: Xử lý tại Backend, Bước 5: Kiểm thử tự động (Testing), Bước 6: Tự kiểm tra Checklist (Self-Verification)

### Community 128 - "alertmanager"
Cohesion: 0.25
Nodes (8): command, container_name, image, networks, ports, restart, volumes, alertmanager

### Community 129 - "RentalSession.js"
Cohesion: 0.40
Nodes (4): BillingMode, { Model, DataTypes }, RentalSession, RentalSessionStatus

### Community 131 - "mysql-exporter"
Cohesion: 0.25
Nodes (8): command, container_name, depends_on, image, networks, restart, volumes, mysql-exporter

### Community 132 - "Các bước phát triển chi tiết:"
Cohesion: 0.25
Nodes (8): 3. Trường Hợp 1: Backend Gửi Command / Yêu Cầu Tới Client (Server-to-Client Push), Bước 1.1: Định nghĩa sự kiện phía Backend, Bước 1.2: Lắng nghe và xử lý tại `NetClient.Service`, Bước 1.3: Định nghĩa IPC Action và thông điệp chung, Bước 1.4: Tiếp nhận và hiển thị trên UI Client (`LockOverlay` hoặc `NetClientApp`), Bước 1.5: Backend lắng nghe ACK và cập nhật CSDL, Các bước phát triển chi tiết:, Sơ đồ tuần tự (Sequence Diagram)

### Community 134 - "hardwareSpecValidator.js"
Cohesion: 0.22
Nodes (5): AnnouncementController, SupportController, express, router, asyncHandler()

### Community 135 - "Member Real & Bonus Balance Lifecycle"
Cohesion: 0.29
Nodes (7): if, name, needs, outputs, runs-on, check-staging-runner, runner_online

### Community 137 - "SocketContracts.cs"
Cohesion: 0.07
Nodes (26): PairingAck, Error, IntentId, MachineId, Success, PairingConfirmPayload, DeviceName, IntentId (+18 more)

### Community 138 - "stage-6-deploy"
Cohesion: 0.20
Nodes (10): run, IMAGE_TAG, stage-6-deploy, shell, defaults, env, if, name (+2 more)

### Community 141 - "FinancialTransaction"
Cohesion: 0.33
Nodes (6): LoginAck, Error, MachineId, Password, Success, Username

### Community 144 - "blackbox-exporter"
Cohesion: 0.29
Nodes (7): command, container_name, image, networks, restart, volumes, blackbox-exporter

### Community 145 - "gamePresets.js"
Cohesion: 0.67
Nodes (3): CYBER_GAME_PRESETS, extractSteamAppId(), findPresetByQuery()

### Community 146 - "Các bước phát triển chi tiết:"
Cohesion: 0.29
Nodes (7): 4. Trường Hợp 3: Client Cần Lấy Dữ Liệu Từ Backend (Client Queries Backend), Bước 3.1: Xây dựng REST API Endpoint phía Backend, Bước 3.2: Xây dựng Service Client trong C#, Bước 3.3: Định nghĩa DTO C# mapping JSON, Bước 3.4: Hiển thị lên giao diện Form Windows, Các bước phát triển chi tiết:, Sơ đồ tuần tự (Sequence Diagram)

### Community 148 - "ComputerStatus"
Cohesion: 0.04
Nodes (48): RemotePairingStatus, db, fs, path, sequelize, { Sequelize, DataTypes }, { Op }, USER_PROFILE_ATTRIBUTES (+40 more)

### Community 149 - "config/enums.js"
Cohesion: 0.29
Nodes (6): ComputerStatus, OrderStatus, SessionStatus, TransactionCategory, TransactionType, UserRole

### Community 150 - "dashboardRoutes.js"
Cohesion: 0.33
Nodes (3): DashboardController, express, router

### Community 151 - "JsonSerializerOptions"
Cohesion: 0.50
Nodes (4): LoginPayload, Command, IsRemote, Username

### Community 154 - ".oxlintrc.json"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 155 - "socket.io@^4.8.4"
Cohesion: 0.50
Nodes (4): NotificationPayload, DurationSeconds, Message, Title

### Community 159 - "AuthLoginResponse"
Cohesion: 0.40
Nodes (4): AuthLoginResponse, Data, Message, Status

### Community 166 - "constants.js"
Cohesion: 0.40
Nodes (4): PAYMENT_METHODS, TRANSACTION_CATEGORIES, TRANSACTION_STATUS, TRANSACTION_TYPES

### Community 167 - "hardwareSpecValidator.js"
Cohesion: 0.70
Nodes (3): checkComponentField(), createValidationError(), validateHardwareSpecInput()

### Community 168 - "services"
Cohesion: 0.40
Nodes (4): networks, nexus_network, driver, services

### Community 177 - "RemotePairMessage"
Cohesion: 0.67
Nodes (3): RemotePairMessage, DeviceName, Pin

## Knowledge Gaps
- **210 isolated node(s):** `Pin`, `DeviceName`, `net10.0-windows`, `Microsoft.Extensions.Hosting (11.0.0)`, `Microsoft.Extensions.Hosting.WindowsServices (11.0.0)` (+205 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1517 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **68 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `registerMachineSocket()` connect `ComputerStatus` to `Quy Trình Phát Triển Tính Năng Tương Tác Giữa Backend và Client (NetClient)`, `GameRepository`, `ComputerStatus`, `server.js`?**
  _High betweenness centrality (0.220) - this node is a cross-community bridge._
- **What connects `Pin`, `DeviceName`, `net10.0-windows` to the rest of the system?**
  _210 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `backend/index.js` be split into smaller, more focused modules?**
  _Cohesion score 0.11231884057971014 - nodes in this community are weakly interconnected._
- **Why does `5. Bảng Checklist Kiểm Thử Trước Khi Merge (Quality Gate Checklist)` connect `Quy Trình Phát Triển Tính Năng Tương Tác Giữa Backend và Client (NetClient)` to `IpcMessage`?**
  _High betweenness centrality (0.211) - this node is a cross-community bridge._
- **Should `constants/enums.js` be split into smaller, more focused modules?**
  _Cohesion score 0.046052631578947366 - nodes in this community are weakly interconnected._
- **Why does `findComputer()` connect `Quy Trình Phát Triển Tính Năng Tương Tác Giữa Backend và Client (NetClient)` to `ComputerStatus`?**
  _High betweenness centrality (0.211) - this node is a cross-community bridge._
- **Should `NotificationForm` be split into smaller, more focused modules?**
  _Cohesion score 0.11904761904761904 - nodes in this community are weakly interconnected._