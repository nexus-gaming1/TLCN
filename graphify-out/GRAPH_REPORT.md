# Graph Report - TLCN  (2026-12-10)

## Corpus Check
- 422 files · ~280,168 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 78 file(s) not represented in the graph (top: .dll 45, (none) 8, .bat 6)

## Summary
- 1982 nodes · 3578 edges · 177 communities (84 shown, 93 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 136 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `48469112`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- backend/index.js
- constants/enums.js
- react
- SessionService
- MemberRepository
- models/index.js
- LoginPage.jsx
- IpcMessage
- NetClient.Shared.Models
- AdminDashboardPage.jsx
- SocketContracts.cs
- IpcClientService
- PerformanceData
- SessionService
- jwt.js
- NetClient.Service.Services
- ComputerController
- ServiceCatalogService
- AccountManagementPage.jsx
- NetClient.Tests
- frontend/package.json
- App.jsx
- RevenueReportPage.jsx
- LockOverlay
- MemberController
- pricing-plans/pricingPlanRoutes.test.js
- MachineManagementPage.jsx
- transactionService.js
- scripts
- gameService.test.js
- HardwareProfileFormModal.jsx
- with
- dependencies
- test-server/package.json
- AuthApiService
- GameRepository
- TransactionManagementPage.jsx
- PricingPlanManagementPage.jsx
- GameManagementPage.jsx
- backend/package.json
- ComboTimeService
- ref_express
- IpcMessages.cs
- ComboService
- ComboController
- ServiceCatalogRepository
- BusinessLogicError
- ValidationError
- IpcAction
- HardwareProfileService
- ComputerService
- remoteNewCodeCoverage.test.js
- NotFoundError
- jobs
- OrderController
- TransactionRepository
- pricingPlanService.js
- MachineService
- steps
- transactionService.js
- Computer
- Member
- OrderRepository
- ref_node_assert
- ComboTime
- GameAssignmentService
- ComputerSocketService
- NetClient.Shared.Models
- dashboardRoutes.js
- backend
- lucide-react
- GameService
- server.js
- Nexus Control API Client — AI Reference
- MemberService
- RevenueChart.jsx
- RegisterPayload
- ReportService
- User
- Game
- BillingService
- MachineStore
- system_text
- NetClient.Service/Program.cs
- frontend
- mysql
- services
- sonarqube
- stage-4-security-scan
- ServiceItem
- computer.route.test.js
- healthcheck
- OrderService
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
- gameService.js
- BillingWorker
- PairingManagementService
- MemberService
- .oxlintrc.json
- Mandatory Graphify-First Workflow
- SupportService
- ComboItem.js
- GameCategory.js
- MembershipRank.js
- RentalSession.js
- ServiceOrderItem.js
- BootromGateway
- SePayService
- constants.js
- hardwareSpecValidator.js
- Member Real & Bonus Balance Lifecycle
- migrationRunner.js
- LoginAck
- stage-6-deploy
- ComputerZone
- FinancialTransaction
- sequelize
- cookie-parser
- gamePresets.js
- vercel.json
- ComputerStatus
- socket.io@^4.8.4
- NetClient Service & App Architecture
- Quickstart Tương Tác Backend Client

## God Nodes (most connected - your core abstractions)
1. `react` - 94 edges
2. `lucide-react` - 78 edges
3. `sequelize` - 36 edges
4. `LockOverlay` - 34 edges
5. `IpcMessage` - 33 edges
6. `db` - 30 edges
7. `SessionService` - 28 edges
8. `IpcServerService` - 27 edges
9. `ComputerController` - 25 edges
10. `SocketService` - 25 edges

## Surprising Connections (you probably didn't know these)
- `Nexus Cyber Management System Overview` --conceptually_related_to--> `NetClient Service & App Architecture`  [INFERRED]
  README.md → NetClient/README.md
- `StationDrawer()` --calls--> `AmountInputModal()`  [EXTRACTED]
  frontend/src/features/station-drawer/ui/StationDrawer.jsx → frontend/src/features/transactions/ui/AmountInputModal.jsx
- `AdminDashboardPage()` --calls--> `StationDrawer()`  [EXTRACTED]
  frontend/src/pages/admin/AdminDashboardPage.jsx → frontend/src/features/station-drawer/ui/StationDrawer.jsx
- `AdminWrapper()` --calls--> `AdminDashboardPage()`  [EXTRACTED]
  frontend/src/App.jsx → frontend/src/pages/admin/AdminDashboardPage.jsx
- `AdminDashboardPage()` --calls--> `BootromLogModal()`  [EXTRACTED]
  frontend/src/pages/admin/AdminDashboardPage.jsx → frontend/src/features/bootrom/BootromLogModal.jsx

## Import Cycles
- None detected.

## Communities (177 total, 93 thin omitted)

### Community 0 - "backend/index.js"
Cohesion: 0.09
Nodes (20): allowedOrigins, app, cookieParser, cors, express, http, io, server (+12 more)

### Community 1 - "constants/enums.js"
Cohesion: 0.13
Nodes (23): ComboTimeStatus, OrderStatus, PaymentMethodEnum, PaymentStatus, SessionType, TransactionCategory, TransactionStatusEnum, TransactionType (+15 more)

### Community 2 - "react"
Cohesion: 0.14
Nodes (14): ProfileAccountForm(), ProfileIdentityHeader(), RankRewardsWidget(), TopUpModal(), WalletBalanceWidget(), CustomerProfileView(), useCustomerProfile(), CustomerDashboardPage() (+6 more)

### Community 4 - "SessionService"
Cohesion: 0.15
Nodes (11): CommandService, CommandAck, Command, Error, MachineId, Success, CommandPayload, Command (+3 more)

### Community 5 - "MemberRepository"
Cohesion: 0.07
Nodes (9): ProfileDto, MemberRepository, ProfileService, assert, MockMemberRepository, test, assert, MockMemberRepository (+1 more)

### Community 6 - "models/index.js"
Cohesion: 0.09
Nodes (14): path, db, fs, path, sequelize, { Sequelize, DataTypes }, computerServiceInstance, { Op } (+6 more)

### Community 7 - "LoginPage.jsx"
Cohesion: 0.22
Nodes (9): LiveStats(), LoginForm(), ShowcaseVisuals(), SocialAuthOptions(), LoginPage(), useToggle(), GlassBadge(), SocialIcon() (+1 more)

### Community 11 - "AdminDashboardPage.jsx"
Cohesion: 0.08
Nodes (16): BootromLogModal(), AmountInputModal(), PRESET_AMOUNTS, AdminDashboardPage(), DEFAULT_STATUS_CONFIG, mapComputerToMachineDTO(), STATUS_CONFIG_MAP, ZONE_ICON_MAP (+8 more)

### Community 12 - "SocketContracts.cs"
Cohesion: 0.07
Nodes (27): LoginAck, Error, MachineId, Password, Success, Username, LoginPayload, Command (+19 more)

### Community 13 - "IpcClientService"
Cohesion: 0.14
Nodes (13): IpcMessage, Action, MachineId, Message, Password, Status, Success, Title (+5 more)

### Community 14 - "PerformanceData"
Cohesion: 0.08
Nodes (21): MEMORYSTATUSEX, PerformanceMonitor, PerformanceData, CpuUsage, DiskUsage, GpuMemoryUsageMb, GpuTemperature, GpuUsage (+13 more)

### Community 15 - "SessionService"
Cohesion: 0.10
Nodes (14): SessionService, CurrentMemberId, CurrentSessionStartedAt, CurrentStatus, CurrentUser, Hostname, MachineId, Password (+6 more)

### Community 16 - "jwt.js"
Cohesion: 0.13
Nodes (13): AuthController, AuthService, bcrypt, crypto, ensureSecretsLoaded(), generateAccessToken(), generateRefreshToken(), hashToken() (+5 more)

### Community 18 - "NetClient.Service.Services"
Cohesion: 0.29
Nodes (3): NetClient.Service.Services, NetClient.Tests, IpcCommunicationTests

### Community 19 - "ComputerController"
Cohesion: 0.08
Nodes (3): ComputerController, findMachineByAddress(), machineNotFoundResponse()

### Community 21 - "AccountManagementPage.jsx"
Cohesion: 0.17
Nodes (15): CreateMemberModal(), EditMemberModal(), ExportMemberModal(), MemberDetailModal(), MemberFilterBar(), MemberKpiCards(), MemberPrintView(), AccountStatusBadge() (+7 more)

### Community 22 - "NetClient.Tests"
Cohesion: 0.10
Nodes (23): net10.0, NetClient.Service, net10.0-windows, SocketIOClient (4.0.5), Microsoft.NET.Sdk, Microsoft.NET.Sdk, NetClient.Tests, net10.0-windows (+15 more)

### Community 23 - "frontend/package.json"
Cohesion: 0.11
Nodes (25): devDependencies, autoprefixer@^10.5.4, eslint@^8.57.1, eslint-plugin-react@^7.37.5, oxlint@^1.79.0, postcss@^8.5.28, tailwindcss@^3.4.19, @tailwindcss/container-queries@^0.1.1 (+17 more)

### Community 24 - "App.jsx"
Cohesion: 0.18
Nodes (23): AccountMembersWrapper(), AdminWrapper(), App(), CustomerComboWrapper(), CustomerProfileWrapper(), CustomerWrapper(), GameManagementWrapper(), LoginWrapper() (+15 more)

### Community 27 - "RevenueReportPage.jsx"
Cohesion: 0.14
Nodes (20): CatalogTable(), ItemStatusBadge(), CreateItemModal(), HardwareFilterBar(), HardwareKpiBento(), HardwareTelemetryModal(), CustomPieTooltip(), METHOD_COLORS (+12 more)

### Community 28 - "LockOverlay"
Cohesion: 0.06
Nodes (8): NetClientApp, NetClient.App.Forms, NetClient.App.Services, LockOverlay, CreateParams, Program, MainScreen, Program

### Community 29 - "MemberController"
Cohesion: 0.18
Nodes (5): MemberController, express, router, assert, test

### Community 31 - "pricing-plans/pricingPlanRoutes.test.js"
Cohesion: 0.50
Nodes (3): router, assert, test

### Community 32 - "MachineManagementPage.jsx"
Cohesion: 0.15
Nodes (17): StationCard(), typeIconMap, CreateMachineModal(), EditMachineModal(), MachineBulkActionBar(), MachineFilterBar(), MachineKpiCards(), MachineTable() (+9 more)

### Community 33 - "transactionService.js"
Cohesion: 0.21
Nodes (6): WebhookController, verifySePayWebhook(), express, router, express, router

### Community 34 - "scripts"
Cohesion: 0.10
Nodes (20): scripts, coverage, coverage:combo, coverage:hardware, coverage:members, coverage:pricing, coverage:transactions, db:migrate (+12 more)

### Community 35 - "gameService.test.js"
Cohesion: 0.19
Nodes (9): CategoryController, defaultInstance, defaultInstance, GameController, express, router, express, router (+1 more)

### Community 36 - "HardwareProfileFormModal.jsx"
Cohesion: 0.48
Nodes (4): CreateHardwareModal(), EditHardwareModal(), HARDWARE_FIELDS, HardwareProfileFormModal()

### Community 37 - "with"
Cohesion: 0.10
Nodes (20): with, args, cache, cache-dependency-path, cache-from, cache-to, context, file (+12 more)

### Community 38 - "dependencies"
Cohesion: 0.11
Nodes (19): dependencies, bcryptjs@^3.0.3, cookie-parser@^1.4.7, cors@^2.8.6, dotenv@^17.4.2, express@^5.2.1, jsonwebtoken@^9.0.3, mysql2@^3.24.3 (+11 more)

### Community 39 - "test-server/package.json"
Cohesion: 0.12
Nodes (18): author, dependencies, cors@^2.8.5, express@^4.21.2, socket.io@^4.8.3, description, cors, express (+10 more)

### Community 40 - "AuthApiService"
Cohesion: 0.09
Nodes (14): AuthApiService, AuthLoginData, User, AuthLoginResponse, Data, Message, Status, AuthLoginResult (+6 more)

### Community 42 - "TransactionManagementPage.jsx"
Cohesion: 0.33
Nodes (8): TransactionDetailDrawer(), buildReceiptTemplate(), DEFAULT_RECEIPT_CONFIG, escapeHtml(), formatReceiptData(), numberToWordsVietnamese(), printTransactionReceipt(), printViaIframe()

### Community 43 - "PricingPlanManagementPage.jsx"
Cohesion: 0.27
Nodes (10): CreatePricingPlanModal(), PricingPlanDetailModal(), PricingPlanFilterBar(), PricingPlanKpiCards(), PlanTypeBadge(), PricingPlanTable(), PricingPlanManagementPage(), formatNumberWithCommas() (+2 more)

### Community 44 - "GameManagementPage.jsx"
Cohesion: 0.23
Nodes (9): CreateGameModal(), EditGameModal(), FilterDropdown(), GameFilterBar(), GameFormModal(), GameKpiCards(), GameTable(), GameTableSkeleton() (+1 more)

### Community 45 - "backend/package.json"
Cohesion: 0.15
Nodes (15): author, description, devDependencies, c8@^12.0.0, eslint@^8.57.1, nodemon@^3.1.14, eslint, keywords (+7 more)

### Community 47 - "ref_express"
Cohesion: 0.16
Nodes (11): authenticateToken(), authorizeRoles(), express, router, express, optionalAuth(), express, express (+3 more)

### Community 54 - "IpcAction"
Cohesion: 0.15
Nodes (13): IpcAction, ClientLogin, ClientLogout, HideOverlay, LegacyClientLogin, LoginResult, Ping, Pong (+5 more)

### Community 57 - "remoteNewCodeCoverage.test.js"
Cohesion: 0.27
Nodes (4): recordStatusChange(), { Op }, registerMachineSocket(), syncComputerStatus()

### Community 59 - "jobs"
Cohesion: 0.14
Nodes (13): env, BACKEND_IMAGE_NAME, FRONTEND_IMAGE_NAME, REGISTRY, jobs, stage-1-build, stage-3-test, name (+5 more)

### Community 62 - "pricingPlanService.js"
Cohesion: 0.12
Nodes (9): PricingPlanController, PricingPlanService, sanitizeTime(), syncZoneAssociations(), validatePlanName(), validatePricePerHour(), validateTimeRange(), assert (+1 more)

### Community 64 - "MachineService"
Cohesion: 0.06
Nodes (3): CatalogService, MachineService, MemberService

### Community 65 - "steps"
Cohesion: 0.23
Nodes (13): stage-2-lint, steps, name, needs, runs-on, steps, steps, steps (+5 more)

### Community 66 - "transactionService.js"
Cohesion: 0.19
Nodes (4): { Op }, DEFAULT_TRANSACTION_CONFIG, assert, test

### Community 70 - "ref_node_assert"
Cohesion: 0.09
Nodes (19): calculateDuration(), extractGameFromLog(), formatStationDTO(), STATUS_MAP, SYSTEM_LOG_PREFIXES, assert, test, assert (+11 more)

### Community 72 - "GameAssignmentService"
Cohesion: 0.29
Nodes (3): AppError, ConflictError, UnauthorizedError

### Community 74 - "NetClient.Shared.Models"
Cohesion: 0.25
Nodes (3): NetClient.UI.Forms, NetClient.UI, NetClient.UI.Services

### Community 75 - "dashboardRoutes.js"
Cohesion: 0.33
Nodes (3): DashboardController, express, router

### Community 76 - "backend"
Cohesion: 0.18
Nodes (11): container_name, depends_on, env_file, environment, networks, ports, restart, stop_grace_period (+3 more)

### Community 77 - "lucide-react"
Cohesion: 0.18
Nodes (8): ComboManagementSection(), CreateEditComboModal(), ActivateComboModal(), PurchaseComboModal(), SwitchComboStationModal(), CustomerComboPage(), comboService, lucide-react

### Community 79 - "server.js"
Cohesion: 0.11
Nodes (10): app, broadcastUpdate(), cors, express, http, io, MachineStore, path (+2 more)

### Community 80 - "Nexus Control API Client — AI Reference"
Cohesion: 0.22
Nodes (9): dependencies, lucide-react@^1.50.0, react@^19.2.8, react-hot-toast@^2.6.1, react-router-dom@^7.18.3, socket.io-client@^4.8.4, @tanstack/react-query@^5.104.1, react-hot-toast (+1 more)

### Community 82 - "RevenueChart.jsx"
Cohesion: 0.40
Nodes (4): recharts@^3.10.1, CustomTooltip(), RevenueChart(), recharts

### Community 83 - "RegisterPayload"
Cohesion: 0.18
Nodes (10): RegisterPayload, Hostname, LocalIp, MacAddress, MachineId, MemberId, SessionStartedAt, Status (+2 more)

### Community 84 - "ReportService"
Cohesion: 0.22
Nodes (4): exceljs@^4.4.0, ReportController, ExcelJS, exceljs

### Community 91 - "frontend"
Cohesion: 0.22
Nodes (9): condition, backend, container_name, depends_on, networks, ports, restart, stop_grace_period (+1 more)

### Community 92 - "mysql"
Cohesion: 0.22
Nodes (9): container_name, env_file, image, networks, ports, restart, stop_grace_period, volumes (+1 more)

### Community 93 - "services"
Cohesion: 0.22
Nodes (9): driver, driver, driver, driver, volumes, mysql_data, sonarqube_data, sonarqube_extensions (+1 more)

### Community 94 - "sonarqube"
Cohesion: 0.22
Nodes (9): sonarqube, container_name, environment, image, networks, ports, profiles, restart (+1 more)

### Community 95 - "stage-4-security-scan"
Cohesion: 0.22
Nodes (9): SONAR_HOST_URL, SONAR_TOKEN, stage-4-security-scan, name, needs, runs-on, steps, continue-on-error (+1 more)

### Community 99 - "computer.route.test.js"
Cohesion: 0.25
Nodes (8): deploy, resources, deploy, cpus, memory, deploy, limits, deploy

### Community 100 - "healthcheck"
Cohesion: 0.54
Nodes (8): healthcheck, healthcheck, interval, retries, start_period, test, timeout, healthcheck

### Community 109 - "lucide-react"
Cohesion: 0.38
Nodes (4): react-dom@^19.2.8, queryClient, react-dom, @tanstack/react-query

### Community 110 - "TransactionManagementPage.jsx"
Cohesion: 0.14
Nodes (9): HardwareSpecsTable(), CreateTopUpModal(), RefundConfirmModal(), TransactionFilterBar(), TransactionKpiCards(), TransactionTable(), TransactionManagementPage(), TransactionService (+1 more)

### Community 111 - "config/enums.js"
Cohesion: 0.29
Nodes (6): ComputerStatus, OrderStatus, SessionStatus, TransactionCategory, TransactionType, UserRole

### Community 112 - "stage-5-package-docker"
Cohesion: 0.29
Nodes (7): stage-5-package-docker, contents, packages, name, needs, permissions, runs-on

### Community 113 - "MachineInfo"
Cohesion: 0.29
Nodes (7): MachineInfo, Hostname, LocalIp, MacAddress, MachineId, Status, WindowsUser

### Community 114 - "env"
Cohesion: 0.27
Nodes (3): ProfileController, express, router

### Community 116 - "gameService.js"
Cohesion: 0.18
Nodes (6): CategoryRepository, defaultInstance, defaultInstance, { Op }, defaultInstance, defaultInstance

### Community 120 - "MemberService"
Cohesion: 0.33
Nodes (5): networks, nexus_network, driver, services, version

### Community 121 - ".oxlintrc.json"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 122 - "Mandatory Graphify-First Workflow"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, preview, test

### Community 124 - "SupportService"
Cohesion: 0.67
Nodes (4): useMachineSocket(), connectSocket(), disconnectSocket(), socket

### Community 129 - "RentalSession.js"
Cohesion: 0.40
Nodes (4): BillingMode, { Model, DataTypes }, RentalSession, RentalSessionStatus

### Community 133 - "constants.js"
Cohesion: 0.40
Nodes (4): PAYMENT_METHODS, TRANSACTION_CATEGORIES, TRANSACTION_STATUS, TRANSACTION_TYPES

### Community 134 - "hardwareSpecValidator.js"
Cohesion: 0.70
Nodes (3): checkComponentField(), createValidationError(), validateHardwareSpecInput()

### Community 135 - "Member Real & Bonus Balance Lifecycle"
Cohesion: 0.40
Nodes (5): Member Real & Bonus Balance Lifecycle, Socket.IO Real-time Machine & Session Protocol, AI Agent Backend Client Guidelines, Quy Trình Tương Tác Backend Client, NexusControl API Client Specifications

### Community 136 - "migrationRunner.js"
Cohesion: 0.40
Nodes (4): vite@^8.2.2, @vitejs/plugin-react@^6.1.0, vite, @vitejs/plugin-react

### Community 138 - "stage-6-deploy"
Cohesion: 0.40
Nodes (5): stage-6-deploy, if, name, needs, runs-on

### Community 139 - "ComputerZone"
Cohesion: 0.40
Nodes (5): on, pull_request, push, branches, branches

### Community 142 - "sequelize"
Cohesion: 0.09
Nodes (14): ComputerGame, { Model, DataTypes }, HardwareComponent, { Model, DataTypes }, HardwareProfile, { Model, DataTypes }, { Model, DataTypes }, RefreshToken (+6 more)

### Community 144 - "cookie-parser"
Cohesion: 0.67
Nodes (4): build, context, dockerfile, build

### Community 145 - "gamePresets.js"
Cohesion: 0.67
Nodes (3): CYBER_GAME_PRESETS, extractSteamAppId(), findPresetByQuery()

### Community 148 - "ComputerStatus"
Cohesion: 0.13
Nodes (7): ComputerStatus, { Model, DataTypes }, ComputerStatusLog, { Model, DataTypes }, ComputerZone, { Model, DataTypes }, { Op }

## Knowledge Gaps
- **125 isolated node(s):** `Hostname`, `LocalIp`, `MacAddress`, `MachineId`, `Status` (+120 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 924 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **93 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `sequelize` connect `sequelize` to `MembershipRank.js`, `constants/enums.js`, `RentalSession.js`, `ServiceItem`, `Member`, `ServiceOrderItem.js`, `dependencies`, `models/index.js`, `ComboPackage`, `transactionService.js`, `backend/package.json`, `ComputerStatus`, `gameService.js`, `Game`, `remoteNewCodeCoverage.test.js`, `ComboItem.js`, `GameCategory.js`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **What connects `Hostname`, `LocalIp`, `MacAddress` to the rest of the system?**
  _125 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `backend/index.js` be split into smaller, more focused modules?**
  _Cohesion score 0.09230769230769231 - nodes in this community are weakly interconnected._
- **Why does `db` connect `models/index.js` to `backend/index.js`, `constants/enums.js`, `transactionService.js`, `ref_node_assert`, `sequelize`, `jwt.js`, `gameService.js`, `ComputerStatus`, `remoteNewCodeCoverage.test.js`, `MemberController`, `pricingPlanService.js`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `constants/enums.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12857142857142856 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `MachineManagementPage.jsx`, `HardwareProfileFormModal.jsx`, `LoginPage.jsx`, `TransactionManagementPage.jsx`, `AdminDashboardPage.jsx`, `GameManagementPage.jsx`, `lucide-react`, `TransactionManagementPage.jsx`, `PricingPlanManagementPage.jsx`, `Nexus Control API Client — AI Reference`, `lucide-react`, `RevenueChart.jsx`, `AccountManagementPage.jsx`, `frontend/package.json`, `App.jsx`, `RevenueReportPage.jsx`, `SupportService`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.13911290322580644 - nodes in this community are weakly interconnected._