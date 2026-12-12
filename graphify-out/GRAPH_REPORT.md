# Graph Report - TLCN  (2026-12-12)

## Corpus Check
- 443 files · ~312,207 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 78 file(s) not represented in the graph (top: .dll 45, (none) 8, .bat 6)

## Summary
- 2573 nodes · 5239 edges · 176 communities (103 shown, 73 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 176 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `66efff08`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- index.js
- enums.js
- react
- Task
- MemberRepository
- hardwareConfig.test.js
- react
- Fact
- NetClient.Service.Services
- machine.service.js
- StatusUpdatePayload
- UserSessionService
- HeartbeatPayload
- SessionService
- auth.test.js
- SunshineService.cs
- LockOverlay
- NexusControl.Services
- AccountManagementPage.jsx
- ServiceCatalogService
- AccountManagementPage.jsx
- NetClient.Tests
- RevenueReportPage.jsx
- transactionService.js
- memberRoutes.test.js
- migrationRunner.js
- CommandService
- scripts
- transactionRoutes.test.js
- Hướng dẫn sử dụng API Client trong Nexus Control
- gameAssignment.integration.test.js
- computerService.unit.test.js
- gameService.test.js
- LoginScreen
- GameProcessLauncher
- with
- gameAssignment.unit.test.js
- system_text
- CreateTopUpModal.jsx
- ManageConfigPage.jsx
- test-server/package.json
- server.js
- UserRole
- AuthApiService.cs
- useActiveRentalSession.js
- LoginPage.jsx
- NotificationItem
- OrderService
- MachineService
- PerformanceData
- StaffPendingOrderDto
- 🚀 NEXUS Cloud Cyber OS
- computerSocketService.js
- NotFoundError
- e_tlcn_game_tlcn_backend_src_constants_enums_userrole
- OrderController
- PerformanceMonitor
- pricingPlanService.test.js
- MachineService
- MachineStatus
- transactionService.test.js
- jobs
- transactionService.js
- AdminDashboardPage.jsx
- ref_node_assert
- TransactionRepository
- SocketService
- ComputerSocketService
- name
- SupportRepository
- ref_node_assert
- ServiceCatalogPage.jsx
- Member
- CreateCounterOrderModal.jsx
- machineSocket.integration.test.js
- ComboTime
- env
- NetClient.UI/Program.cs
- reportController.test.js
- backend
- dependencies
- hardwareProfileService.js
- ComputerSocketService
- NetClient.UI/Services/IpcClientService.cs
- Program.Main
- OrderService
- BillingService
- services
- models/index.js
- MachineStore
- mysql
- GameAssignmentService
- steps
- SupportService
- healthcheck
- OrderService
- Các bước phát triển chi tiết:
- ReportRepository
- stage-3-test
- ComboPackage
- StaffDashboardPage.jsx
- TransactionManagementPage.jsx
- computer.route.test.js
- Nexus Control API Client — AI Reference
- frontend/package.json
- StaffSupportTicketSection.jsx
- googleAuthController.js
- googleAuthService.js
- ActiveOrderTracker.jsx
- ReportService
- PairingManagementService
- 2. Các Ràng Buộc Bất Biến Bắt Buộc Tuân Thủ (Critical Invariants)
- MemberController
- AdminDashboardPage.jsx
- SunshinePairingManagerTests
- ComputerZoneService
- 4. Quy Trình 6 Bước Chuẩn Khi Thêm Tính Năng Mới
- RefundOrderModal.jsx
- OrderManagementView
- NexusControl.csproj
- StaffOrderCard.jsx
- SocketContracts.cs
- announcementController.js
- check-staging-runner
- SunshinePairing
- PairingDetectedPayload
- stage-6-deploy
- SupportSocketService
- LoginAck
- AnnouncementSocketService
- PairingAck
- vite
- PairingConfirmPayload
- backend_src_models_index
- LoginPayload
- NotificationPayload
- NotificationGroup
- Nexus Cyber Management System Overview
- PairingStartDetectionPayload
- umzug@^3.8.3

## God Nodes (most connected - your core abstractions)
1. `lucide-react` - 84 edges
2. `react` - 68 edges
3. `ValidationError` - 49 edges
4. `IpcMessage` - 45 edges
5. `OrderService` - 45 edges
6. `NotFoundError` - 40 edges
7. `ComputerController` - 37 edges
8. `ReportService` - 37 edges
9. `LockOverlay` - 36 edges
10. `BusinessLogicError` - 36 edges

## Surprising Connections (you probably didn't know these)
- `Bước 1: Khai báo Contract chung` --references--> `IpcAction`  [INFERRED]
  docs/AI_AGENT_BACKEND_CLIENT_GUIDELINES.md → NetClient/NetClient.Shared/Ipc/IpcMessages.cs
- `1. Vai Trò & Tổng Quan Hệ Thống` --references--> `LockOverlay`  [INFERRED]
  docs/AI_AGENT_BACKEND_CLIENT_GUIDELINES.md → NetClient/NetClient.UI/Forms/LockOverlay.Designer.cs
- `Bước 6: Tự kiểm tra Checklist (Self-Verification)` --references--> `Computer`  [INFERRED]
  docs/AI_AGENT_BACKEND_CLIENT_GUIDELINES.md → backend/src/models/Computer.js
- `⚠️ NGUYÊN TẮC 5: AN TOÀN IPC NAMED PIPE` --references--> `IpcServerService`  [INFERRED]
  docs/AI_AGENT_BACKEND_CLIENT_GUIDELINES.md → NetClient/NetClient.Service/Services/IpcServerService.cs
- `3. Bản Đồ File Quan Trọng (File Map)` --references--> `IpcAction`  [INFERRED]
  docs/AI_AGENT_BACKEND_CLIENT_GUIDELINES.md → NetClient/NetClient.Shared/Ipc/IpcMessages.cs

## Import Cycles
- None detected.

## Communities (176 total, 73 thin omitted)

### Community 0 - "index.js"
Cohesion: 0.11
Nodes (8): allowedOrigins, app, cookieParser, cors, express, http, io, server

### Community 1 - "enums.js"
Cohesion: 0.06
Nodes (51): ComboTimeStatus, OrderStatus, PaymentMethodEnum, PaymentStatus, SessionType, SupportRequestStatus, SupportRequestType, TransactionCategory (+43 more)

### Community 2 - "react"
Cohesion: 0.11
Nodes (19): RentalModal(), StationCard(), STATUS_CONFIG, CartDrawer(), MenuCard(), ReportIssueModal(), CustomerFoodPage(), RentalPage() (+11 more)

### Community 4 - "Task"
Cohesion: 0.11
Nodes (16): PairingRequest, Name, PairingId, Pin, PairingResult, Status, SunshineException, ErrorCode (+8 more)

### Community 6 - "hardwareConfig.test.js"
Cohesion: 0.11
Nodes (13): errorHandler(), express, router, assert, express, test, assert, express (+5 more)

### Community 7 - "react"
Cohesion: 0.22
Nodes (8): LiveStats(), LoginForm(), ShowcaseVisuals(), SocialAuthOptions(), LoginPage(), OAUTH_ERROR_MESSAGES, authService, SplitScreenLayout()

### Community 8 - "Fact"
Cohesion: 0.15
Nodes (6): IpcServerService, HasConnectedClients, LogoutAck, Error, MachineId, Success

### Community 10 - "NetClient.Service.Services"
Cohesion: 0.15
Nodes (3): NetClient.Service.Security, NetClient.Service, NetClient.Service.Services

### Community 11 - "machine.service.js"
Cohesion: 0.21
Nodes (7): DEFAULT_STATUS_CONFIG, mapComputerToMachineDTO(), STATUS_CONFIG_MAP, ZONE_ICON_MAP, API_BASE_URL, apiClient, dashboardService

### Community 12 - "StatusUpdatePayload"
Cohesion: 0.25
Nodes (5): StatusUpdatePayload, MachineId, PreviousStatus, Status, Timestamp

### Community 13 - "UserSessionService"
Cohesion: 0.07
Nodes (26): IpcMessage, Action, Error, ExecutablePath, GameId, GameName, MachineId, Message (+18 more)

### Community 14 - "HeartbeatPayload"
Cohesion: 0.22
Nodes (8): HeartbeatPayload, Ipv6, MachineId, MemberId, Performance, Status, Timestamp, Username

### Community 15 - "SessionService"
Cohesion: 0.16
Nodes (9): SessionService, CurrentMemberId, CurrentSessionStartedAt, CurrentStatus, CurrentUser, Hostname, IsRemoteSession, MachineId (+1 more)

### Community 16 - "auth.test.js"
Cohesion: 0.07
Nodes (13): AuthController, router, AuthService, bcrypt, crypto, { Op }, GoogleAuthService, AppError (+5 more)

### Community 19 - "LockOverlay"
Cohesion: 0.05
Nodes (3): ComputerController, findMachineByAddress(), machineNotFoundResponse()

### Community 20 - "NexusControl.Services"
Cohesion: 0.11
Nodes (4): ServiceCatalogService, toBoolean(), assert, { describe, it }

### Community 21 - "AccountManagementPage.jsx"
Cohesion: 0.08
Nodes (15): HardwareKpiBento(), HARDWARE_FIELDS, HardwareProfileFormModal(), ComponentSpecCell(), EmptyHardwareState(), HardwareSpecsTable(), RowActions(), StatusToggle() (+7 more)

### Community 22 - "ServiceCatalogService"
Cohesion: 0.09
Nodes (19): net10.0-windows, Microsoft.NET.Sdk, net10.0-windows, Microsoft.NET.Sdk, net10.0-windows, Microsoft.NET.Sdk, AntdUI (2.4.20), coverlet.collector (10.1.1) (+11 more)

### Community 23 - "AccountManagementPage.jsx"
Cohesion: 0.05
Nodes (49): dependencies, exceljs@^4.4.0, lucide-react@^1.50.0, react@^19.2.8, react-dom@^19.2.8, react-hot-toast@^2.6.1, react-router-dom@^7.18.3, recharts@^3.10.1 (+41 more)

### Community 24 - "NetClient.Tests"
Cohesion: 0.12
Nodes (26): AccountMembersWrapper(), AdminWrapper(), App(), CustomerComboWrapper(), CustomerFoodWrapper(), CustomerGamesWrapper(), CustomerProfileWrapper(), CustomerRemoteRentalWrapper() (+18 more)

### Community 27 - "RevenueReportPage.jsx"
Cohesion: 0.05
Nodes (68): EXCEL_SECTIONS, ExcelSectionRow(), ExportExcelPreviewModal(), getSectionMetricLabel(), CustomPieTooltip(), METHOD_COLORS, METHOD_LABELS, PaymentMethodChart() (+60 more)

### Community 28 - "transactionService.js"
Cohesion: 0.06
Nodes (6): LockOverlay, CreateParams, NotificationForm, Program, FLASHWINFO, TaskbarNotifier

### Community 29 - "memberRoutes.test.js"
Cohesion: 0.18
Nodes (9): express, router, assert, test, assert, express, http, sampleMember (+1 more)

### Community 30 - "migrationRunner.js"
Cohesion: 0.11
Nodes (5): startServer(), FINANCIAL_CATEGORIES, OLD_FINANCIAL_CATEGORIES, initTestDb(), runMigrations()

### Community 31 - "CommandService"
Cohesion: 0.09
Nodes (16): CommandService, LaunchRequestEntry, CompletedAck, ExpiresAt, InFlightTask, IsCompleted, CommandAck, Command (+8 more)

### Community 32 - "scripts"
Cohesion: 0.12
Nodes (14): ACTION_CONFIG, BulkActionConfirmModal(), BulkAssignZoneModal(), CreateMachineModal(), EditMachineModal(), MachineBulkActionBar(), MachineTable(), renderSessionInfo() (+6 more)

### Community 33 - "transactionRoutes.test.js"
Cohesion: 0.33
Nodes (4): router, assert, express, test

### Community 34 - "Hướng dẫn sử dụng API Client trong Nexus Control"
Cohesion: 0.08
Nodes (26): scripts, coverage, coverage:combo, coverage:games, coverage:hardware, coverage:members, coverage:pricing, coverage:transactions (+18 more)

### Community 35 - "gameAssignment.integration.test.js"
Cohesion: 0.17
Nodes (9): defaultInstance, GameController, express, router, defaultInstance, assert, express, http (+1 more)

### Community 36 - "computerService.unit.test.js"
Cohesion: 0.09
Nodes (3): assert, createService(), test

### Community 37 - "gameService.test.js"
Cohesion: 0.08
Nodes (25): with, build-args, cache, cache-dependency-path, cache-from, cache-to, context, exit-code (+17 more)

### Community 38 - "LoginScreen"
Cohesion: 0.10
Nodes (20): dependencies, bcryptjs@^3.0.3, cookie-parser@^1.4.7, cors@^2.8.6, dotenv@^17.4.2, exceljs@^4.4.0, express@^5.2.1, jsonwebtoken@^9.0.3 (+12 more)

### Community 39 - "GameProcessLauncher"
Cohesion: 0.12
Nodes (14): NetClient.Shared.Services, GameProcessLauncher, IProcessHandle, ExitCode, HasExited, Id, MainModuleFileName, SessionId (+6 more)

### Community 40 - "with"
Cohesion: 0.10
Nodes (15): AuthApiService, AuthLoginData, User, AuthLoginResponse, Data, Message, Status, AuthMemberProfile (+7 more)

### Community 41 - "gameAssignment.unit.test.js"
Cohesion: 0.10
Nodes (3): assert, EventEmitter, test

### Community 42 - "system_text"
Cohesion: 0.16
Nodes (5): NetClient.Service.DTO, NetClient.UI.Services, RemotePairMessage, DeviceName, Pin

### Community 43 - "CreateTopUpModal.jsx"
Cohesion: 0.15
Nodes (13): StationDrawer(), submitDrawerWalletTransaction(), ACTION_TABS, ACTION_UI_CONFIG, CreateTopUpModal(), LockedMemberBanner(), MemberBalancePreview(), PAYMENT_OPTIONS (+5 more)

### Community 44 - "ManageConfigPage.jsx"
Cohesion: 0.17
Nodes (7): GameComputerAssignmentModal(), FilterDropdown(), GameFilterBar(), GameFormModal(), GameTable(), GameManagementPage(), lucide-react

### Community 45 - "test-server/package.json"
Cohesion: 0.13
Nodes (19): author, description, devDependencies, c8@^12.0.0, eslint@^8.57.1, nodemon@^3.1.14, sinon@^22.1.0, socket.io-client@^4.8.4 (+11 more)

### Community 47 - "UserRole"
Cohesion: 0.17
Nodes (14): UserRole, authenticateToken(), authorizeRoles(), express, router, express, express, router (+6 more)

### Community 49 - "useActiveRentalSession.js"
Cohesion: 0.22
Nodes (9): FloatingRentalWidget(), RentalLogoutConfirm(), RentalWidgetButton(), formatDateTime(), formatRemainingTime(), RentalWidgetContent(), RentalWidgetPanel(), useActiveRentalSession() (+1 more)

### Community 51 - "NotificationItem"
Cohesion: 0.13
Nodes (12): NotificationItem, CreatedAt, GroupTitle, GroupType, Id, IsGrouped, IsRead, Message (+4 more)

### Community 52 - "OrderService"
Cohesion: 0.10
Nodes (3): OrderService, BusinessLogicError, createOrderHarness()

### Community 53 - "MachineService"
Cohesion: 0.16
Nodes (8): assertMemberAccountActive(), extractMemberIdentifier(), normalizeCategory(), normalizePaymentMethod(), TransactionService, validateSafeText(), validateTransactionAmount(), ValidationError

### Community 54 - "PerformanceData"
Cohesion: 0.12
Nodes (16): IpcAction, ClientLogin, ClientLogout, HideOverlay, LaunchGame, LaunchGameResult, LegacyClientLogin, LoginResult (+8 more)

### Community 55 - "StaffPendingOrderDto"
Cohesion: 0.17
Nodes (8): HardwareProfileDto, createHttpError(), createTelemetryService(), executeWithDeadlockRetry(), handleServiceError(), HardwareProfileService, { Op }, TelemetryService

### Community 57 - "computerSocketService.js"
Cohesion: 0.13
Nodes (14): crypto, registerMachineSocket(), broadcastMachineUpdate(), cancelActiveRemotePairings(), closeActiveSessions(), reconcileDisconnectedDbState(), syncComputerStatus(), assert (+6 more)

### Community 58 - "NotFoundError"
Cohesion: 0.11
Nodes (6): AnnouncementType, AnnouncementRepository, AnnouncementService, NotFoundError, assert, test

### Community 59 - "e_tlcn_game_tlcn_backend_src_constants_enums_userrole"
Cohesion: 0.12
Nodes (15): env, BACKEND_IMAGE_NAME, FRONTEND_IMAGE_NAME, REGISTRY, jobs, stage-1-build, name, on (+7 more)

### Community 60 - "OrderController"
Cohesion: 0.09
Nodes (3): OrderController, assert, test

### Community 64 - "MachineService"
Cohesion: 0.04
Nodes (4): AnnouncementService, MachineService, MemberService, SupportService

### Community 65 - "MachineStatus"
Cohesion: 0.20
Nodes (18): steps, stage-2-lint, name, needs, runs-on, steps, steps, steps (+10 more)

### Community 66 - "transactionService.test.js"
Cohesion: 0.18
Nodes (3): WebhookController, assert, test

### Community 68 - "transactionService.js"
Cohesion: 0.14
Nodes (11): TransactionStatusEnum, { Op }, USER_PROFILE_ATTRIBUTES, { Op }, CATEGORY_ALIAS, DEFAULT_TRANSACTION_CONFIG, PAYMENT_METHOD_ALIAS, assert (+3 more)

### Community 70 - "ref_node_assert"
Cohesion: 0.10
Nodes (15): ComputerStatus, computerServiceInstance, { Op }, assert, test, assert, test, assert (+7 more)

### Community 74 - "name"
Cohesion: 0.22
Nodes (4): NetClient.UI.Forms, NetClient.Shared.Models, NetClient.UI, IpcConstants

### Community 76 - "ref_node_assert"
Cohesion: 0.15
Nodes (13): depends_on, env_file, environment, image, networks, ports, restart, stop_grace_period (+5 more)

### Community 77 - "ServiceCatalogPage.jsx"
Cohesion: 0.27
Nodes (5): CatalogTable(), getStockBadgeClass(), ItemStatusToggle(), ItemStockCell(), CreateItemModal()

### Community 79 - "CreateCounterOrderModal.jsx"
Cohesion: 0.31
Nodes (12): CreateCounterOrderModal(), getMenuItemStatus(), getStockLimit(), isItemTracked(), LockedOrderMemberCard(), MenuItemButton(), SelectedOrderItemRow(), DropdownResultsList() (+4 more)

### Community 80 - "machineSocket.integration.test.js"
Cohesion: 0.17
Nodes (5): assert, http, { io: createClient }, { Server }, test

### Community 82 - "env"
Cohesion: 0.14
Nodes (14): DB_HOST, DB_NAME, DB_PASSWORD, DB_PORT, DB_USER, GH_TOKEN, JWT_EXPIRES_IN, JWT_SECRET (+6 more)

### Community 83 - "NetClient.UI/Program.cs"
Cohesion: 0.17
Nodes (11): RegisterPayload, Hostname, Ipv6, LocalIp, MacAddress, MachineId, MemberId, SessionStartedAt (+3 more)

### Community 84 - "reportController.test.js"
Cohesion: 0.22
Nodes (3): ReportController, assert, { describe, it }

### Community 90 - "Program.Main"
Cohesion: 0.16
Nodes (6): Program, SunshineCredentialSetup, SunshineCredentials, Password, Username, SunshineCredentialStore

### Community 91 - "OrderService"
Cohesion: 0.22
Nodes (9): condition, backend, container_name, depends_on, image, networks, ports, restart (+1 more)

### Community 92 - "BillingService"
Cohesion: 0.22
Nodes (9): container_name, env_file, image, networks, ports, restart, stop_grace_period, volumes (+1 more)

### Community 93 - "services"
Cohesion: 0.20
Nodes (9): networks, nexus_network, driver, services, volumes, mysql_data, sonarqube_data, sonarqube_extensions (+1 more)

### Community 94 - "models/index.js"
Cohesion: 0.20
Nodes (10): SONAR_ES_BOOTSTRAP_CHECKS_DISABLE, sonarqube, container_name, environment, image, networks, ports, profiles (+2 more)

### Community 95 - "MachineStore"
Cohesion: 0.29
Nodes (7): SONAR_HOST_URL, SONAR_TOKEN, stage-4-security-scan, env, name, needs, runs-on

### Community 100 - "steps"
Cohesion: 0.54
Nodes (8): healthcheck, healthcheck, interval, retries, start_period, test, timeout, healthcheck

### Community 103 - "healthcheck"
Cohesion: 0.40
Nodes (3): buildCounterPayload(), syncMemberSessionSafe(), TransactionController

### Community 107 - "stage-3-test"
Cohesion: 0.15
Nodes (13): MYSQL_DATABASE, MYSQL_ROOT_PASSWORD, stage-3-test, env, image, options, ports, mysql (+5 more)

### Community 109 - "StaffDashboardPage.jsx"
Cohesion: 0.16
Nodes (21): CancelOrderModal(), INCIDENT_RESOLUTION_TEMPLATES, LogOrderIncidentModal(), buildStaffTabs(), buildTicketProcessPayload(), CompletedOrdersSearchBar(), ConnectionStatusBadge(), filterCompletedOrders() (+13 more)

### Community 110 - "TransactionManagementPage.jsx"
Cohesion: 0.11
Nodes (16): TransactionDetailDrawer(), RANGE_TITLE_MAP, TransactionKpiCards(), CATEGORY_MAP, CategoryBadge(), EmptyTransactionsState(), formatCurrency(), formatDateTime() (+8 more)

### Community 111 - "computer.route.test.js"
Cohesion: 0.17
Nodes (11): supertest@^7.3.2, app, assert, { describe, it, beforeEach, after }, getSessionStub, logoutSessionStub, request, sinon (+3 more)

### Community 112 - "Nexus Control API Client — AI Reference"
Cohesion: 0.22
Nodes (10): permissions, stage-5-package-docker, contents, packages, if, name, needs, permissions (+2 more)

### Community 113 - "frontend/package.json"
Cohesion: 0.22
Nodes (8): MachineInfo, Hostname, Ipv6, LocalIp, MacAddress, MachineId, Status, WindowsUser

### Community 114 - "StaffSupportTicketSection.jsx"
Cohesion: 0.30
Nodes (11): ActiveTicketsGrid(), getOrderRefundInfo(), getTicketStatusMeta(), RefundTicketModal(), RejectTicketModal(), ResolveTicketModal(), StaffSupportTicketSection(), TICKET_STATUS_META (+3 more)

### Community 115 - "googleAuthController.js"
Cohesion: 0.42
Nodes (6): crypto, GoogleAuthController, buildGoogleAuthUrl(), exchangeCodeForUserProfile(), getGoogleOAuthConfig(), isGoogleOAuthConfigured()

### Community 116 - "googleAuthService.js"
Cohesion: 0.18
Nodes (7): bcrypt, crypto, { Op }, assert, bcrypt, test, bcryptjs

### Community 117 - "ActiveOrderTracker.jsx"
Cohesion: 0.36
Nodes (10): ActiveOrdersList(), ActiveOrderTracker(), ConfirmCancelOrderModal(), CUSTOMER_STATUS_META, getCustomerStatusBadge(), getStepActiveIndex(), OrderHistoryList(), OrderHistoryModal() (+2 more)

### Community 118 - "ReportService"
Cohesion: 0.09
Nodes (17): ALLOWED_SECTIONS, applyBanner(), buildOperationsSheet(), buildOverviewSheet(), buildRevenueSheet(), buildRevenueWorkbook(), buildSoldItemsSheet(), buildWalletLedgerSheet() (+9 more)

### Community 121 - "2. Các Ràng Buộc Bất Biến Bắt Buộc Tuân Thủ (Critical Invariants)"
Cohesion: 0.20
Nodes (9): 1. Vai Trò & Tổng Quan Hệ Thống, 2. Các Ràng Buộc Bất Biến Bắt Buộc Tuân Thủ (Critical Invariants), 3. Bản Đồ File Quan Trọng (File Map), Hướng Dẫn & Quy Tắc Dành Cho AI Code Agent (Backend ⇄ NetClient), ⚠️ NGUYÊN TẮC 1: ĐỊNH DANH MÁY TRẠM TRONG CSDL, ⚠️ NGUYÊN TẮC 2: BẢO VỆ SCHEMA & MODEL CSDL, ⚠️ NGUYÊN TẮC 4: AN TOÀN ĐA LUỒNG WINFORMS (UI THREAD SAFETY), ⚠️ NGUYÊN TẮC 5: AN TOÀN IPC NAMED PIPE (+1 more)

### Community 124 - "AdminDashboardPage.jsx"
Cohesion: 0.17
Nodes (12): StationCard(), typeIconMap, SendNotificationModal(), AdminDashboardPage(), buildLockedMemberFromStation(), isRemoteStation(), submitStationWalletTransaction(), AnnouncementManagementModal() (+4 more)

### Community 125 - "SunshinePairingManagerTests"
Cohesion: 0.17
Nodes (5): SunshinePairingManager, IsDetecting, MockHttpMessageHandler, SunshinePairingManagerTests, MockHttpMessageHandler

### Community 127 - "4. Quy Trình 6 Bước Chuẩn Khi Thêm Tính Năng Mới"
Cohesion: 0.22
Nodes (9): broadcastUpdate(), 4. Quy Trình 6 Bước Chuẩn Khi Thêm Tính Năng Mới, Bước 1: Khai báo Contract chung, Bước 2: Xử lý tại `NetClient.Service`, Bước 3: Xử lý trên UI (`NetClientApp` hoặc `NetClient.UI`), Bước 4: Xử lý tại Backend, Bước 5: Kiểm thử tự động (Testing), Bước 6: Tự kiểm tra Checklist (Self-Verification) (+1 more)

### Community 128 - "RefundOrderModal.jsx"
Cohesion: 0.47
Nodes (8): buildRefundPayload(), getRefundItemKey(), isNonRefundableComboItem(), RefundHistorySection(), RefundItemRow(), RefundMethodSelector(), RefundModeFields(), RefundOrderModal()

### Community 129 - "OrderManagementView"
Cohesion: 0.40
Nodes (4): BillingMode, { Model, DataTypes }, RentalSession, RentalSessionStatus

### Community 132 - "StaffOrderCard.jsx"
Cohesion: 0.43
Nodes (7): COMBINED_STATUS_META, CompletedOrderActionButtons(), getCardThemeClass(), getCombinedStatusMeta(), getRefundButtonLabel(), OrderActionButtons(), StaffOrderCard()

### Community 133 - "SocketContracts.cs"
Cohesion: 0.25
Nodes (7): LogoutPayload, Command, PairingStopDetectionPayload, IntentId, SessionRejectPayload, Code, Message

### Community 135 - "check-staging-runner"
Cohesion: 0.29
Nodes (7): if, name, needs, outputs, runs-on, check-staging-runner, runner_online

### Community 136 - "SunshinePairing"
Cohesion: 0.29
Nodes (4): SunshinePairing, Address, Id, Name

### Community 137 - "PairingDetectedPayload"
Cohesion: 0.29
Nodes (7): PairingDetectedPayload, ComputerId, DeviceAddress, DeviceName, IntentId, MachineId, PairingId

### Community 138 - "stage-6-deploy"
Cohesion: 0.20
Nodes (10): run, IMAGE_TAG, stage-6-deploy, shell, defaults, env, if, name (+2 more)

### Community 141 - "LoginAck"
Cohesion: 0.33
Nodes (6): LoginAck, Error, MachineId, Password, Success, Username

### Community 144 - "PairingAck"
Cohesion: 0.40
Nodes (5): PairingAck, Error, IntentId, MachineId, Success

### Community 145 - "vite"
Cohesion: 0.67
Nodes (3): CYBER_GAME_PRESETS, extractSteamAppId(), findPresetByQuery()

### Community 146 - "PairingConfirmPayload"
Cohesion: 0.40
Nodes (5): PairingConfirmPayload, DeviceName, IntentId, PairingId, Pin

### Community 148 - "backend_src_models_index"
Cohesion: 0.06
Nodes (22): RemotePairingStatus, { Op }, computerZoneServiceInstance, { Op }, DashboardService, { Op }, assert, test (+14 more)

### Community 151 - "LoginPayload"
Cohesion: 0.50
Nodes (4): LoginPayload, Command, IsRemote, Username

### Community 155 - "NotificationPayload"
Cohesion: 0.50
Nodes (4): NotificationPayload, DurationSeconds, Message, Title

### Community 156 - "NotificationGroup"
Cohesion: 0.29
Nodes (6): NotificationGroup, Count, Items, Title, Type, UnreadCount

### Community 158 - "PairingStartDetectionPayload"
Cohesion: 0.50
Nodes (4): PairingStartDetectionPayload, ComputerId, IntentId, TimeoutSeconds

## Knowledge Gaps
- **192 isolated node(s):** `Pin`, `DeviceName`, `net10.0-windows`, `Microsoft.Extensions.Hosting (11.0.0)`, `Microsoft.Extensions.Hosting.WindowsServices (11.0.0)` (+187 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1181 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **73 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `2. Các Ràng Buộc Bất Biến Bắt Buộc Tuân Thủ (Critical Invariants)` connect `2. Các Ràng Buộc Bất Biến Bắt Buộc Tuân Thủ (Critical Invariants)` to `4. Quy Trình 6 Bước Chuẩn Khi Thêm Tính Năng Mới`?**
  _High betweenness centrality (0.201) - this node is a cross-community bridge._
- **What connects `Pin`, `DeviceName`, `net10.0-windows` to the rest of the system?**
  _192 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `index.js` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._
- **Why does `⚠️ NGUYÊN TẮC 5: AN TOÀN IPC NAMED PIPE` connect `2. Các Ràng Buộc Bất Biến Bắt Buộc Tuân Thủ (Critical Invariants)` to `Fact`, `transactionService.js`?**
  _High betweenness centrality (0.184) - this node is a cross-community bridge._
- **Should `enums.js` be split into smaller, more focused modules?**
  _Cohesion score 0.055501460564751706 - nodes in this community are weakly interconnected._
- **Why does `IpcServerService` connect `Fact` to `Task`, `SocketService`, `NetClient.Service.Services`, `UserSessionService`, `SessionService`, `2. Các Ràng Buộc Bất Biến Bắt Buộc Tuân Thủ (Critical Invariants)`, `Program.Main`, `SunshinePairingManagerTests`, `CommandService`?**
  _High betweenness centrality (0.156) - this node is a cross-community bridge._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.11497584541062802 - nodes in this community are weakly interconnected._