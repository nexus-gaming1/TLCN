# Graph Report - TLCN  (2026-11-08)

## Corpus Check
- 373 files · ~188,718 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 94 file(s) not represented in the graph (top: .dll 45, (none) 10, .resx 8)
- WARNING: 94 of 467 files seen (20%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 2276 nodes · 4268 edges · 164 communities (86 shown, 78 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 179 edges (avg confidence: 0.85)
- Token cost: 2,500 input · 1,200 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74
- Community 75
- Community 76
- Community 77
- Community 78
- Community 79
- Community 80
- Community 81
- Community 82
- Community 83
- Community 84
- Community 85
- Community 86
- Community 87
- Community 88
- Community 89
- Community 90
- Community 91
- Community 92
- Community 93
- Community 94
- Community 95
- Community 96
- Community 97
- Community 99
- Community 100
- Community 101
- Community 102
- Community 103
- Community 104
- Community 105
- Community 106
- Community 107
- Community 108
- Community 109
- Community 110
- Community 111
- Community 112
- Community 113
- Community 114
- Community 115
- Community 116
- Community 117
- Community 118
- Community 119
- Community 120
- Community 121
- Community 122
- Community 123
- Community 124
- Community 125
- Community 126
- Community 127
- Community 128
- Community 129
- Community 130
- Community 131
- Community 132
- Community 133
- Community 134
- Community 135
- Community 136
- Community 137
- Community 138
- Community 139
- Community 140
- Community 141
- Community 142
- Community 143
- Community 144
- Community 145
- Community 146
- Community 147
- Community 148
- Community 149
- Community 150
- Community 151
- Community 153
- Community 154
- Community 155
- Community 156
- Community 157
- Community 161

## God Nodes (most connected - your core abstractions)
1. `react` - 94 edges
2. `lucide-react` - 80 edges
3. `ComputersScreen` - 41 edges
4. `sequelize` - 36 edges
5. `LockOverlay` - 34 edges
6. `IpcMessage` - 33 edges
7. `AmountInputForm` - 31 edges
8. `db` - 31 edges
9. `SessionService` - 28 edges
10. `IpcServerService` - 27 edges

## Surprising Connections (you probably didn't know these)
- `Nexus Cyber Management System Overview` --conceptually_related_to--> `NetClient Service & App Architecture`  [INFERRED]
  README.md → NetClient/README.md
- `SocketService` --references--> `AuthApiService`  [EXTRACTED]
  NetClient/NetClient.Service/Services/SocketService.cs → NetClient/NetClient.Service/Services/AuthApiService.cs
- `CommandService` --references--> `IpcServerService`  [EXTRACTED]
  NetClient/NetClient.Service/Services/CommandService.cs → NetClient/NetClient.Service/Services/IpcServerService.cs
- `SocketService` --references--> `CommandService`  [EXTRACTED]
  NetClient/NetClient.Service/Services/SocketService.cs → NetClient/NetClient.Service/Services/CommandService.cs
- `IpcServerService` --references--> `SessionService`  [EXTRACTED]
  NetClient/NetClient.Service/Services/IpcServerService.cs → NetClient/NetClient.Service/Services/SessionService.cs

## Import Cycles
- None detected.

## Communities (164 total, 78 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.05
Nodes (39): allowedOrigins, app, cookieParser, cors, express, http, io, server (+31 more)

### Community 1 - "Community 1"
Cohesion: 0.09
Nodes (32): ComboTimeStatus, ComputerStatus, OrderStatus, PaymentMethodEnum, PaymentStatus, SessionType, TransactionCategory, TransactionStatusEnum (+24 more)

### Community 2 - "Community 2"
Cohesion: 0.08
Nodes (19): ActivateComboModal(), PurchaseComboModal(), SwitchComboStationModal(), ProfileAccountForm(), ProfileIdentityHeader(), RankRewardsWidget(), TopUpModal(), WalletBalanceWidget() (+11 more)

### Community 3 - "Community 3"
Cohesion: 0.12
Nodes (12): ApiResponse, Data, ErrorMessage, IsSuccess, Message, Status, ApiClient, BaseUrl (+4 more)

### Community 4 - "Community 4"
Cohesion: 0.08
Nodes (20): CommandService, SessionService, CurrentMemberId, CurrentSessionStartedAt, CurrentStatus, CurrentUser, Hostname, MachineId (+12 more)

### Community 5 - "Community 5"
Cohesion: 0.07
Nodes (9): ProfileDto, MemberRepository, ProfileService, assert, MockMemberRepository, test, assert, MockMemberRepository (+1 more)

### Community 6 - "Community 6"
Cohesion: 0.08
Nodes (16): path, db, fs, path, sequelize, { Sequelize, DataTypes }, defaultInstance, { Op } (+8 more)

### Community 7 - "Community 7"
Cohesion: 0.10
Nodes (15): LiveStats(), LoginForm(), ShowcaseVisuals(), SocialAuthOptions(), CreateTopUpModal(), RefundConfirmModal(), TransactionFilterBar(), TransactionKpiCards() (+7 more)

### Community 8 - "Community 8"
Cohesion: 0.13
Nodes (3): Program, IpcServerService, SocketService

### Community 9 - "Community 9"
Cohesion: 0.09
Nodes (8): BalanceAction, BonusAdd, BonusDeduct, TopUp, Withdraw, IconService, MachineSocketService, ComputersScreen

### Community 10 - "Community 10"
Cohesion: 0.12
Nodes (4): NexusControl.Services, NexusControl.Enums, NexusControl.Constants, AppColors

### Community 11 - "Community 11"
Cohesion: 0.12
Nodes (19): BootromLogModal(), StationDrawer(), AmountInputModal(), PRESET_AMOUNTS, AdminDashboardPage(), MemberDashboardPage(), DEFAULT_STATUS_CONFIG, mapComputerToMachineDTO() (+11 more)

### Community 12 - "Community 12"
Cohesion: 0.06
Nodes (32): MachineStatus, IN_USE, LOCKED, OFFLINE, ONLINE, LoginAck, Error, MachineId (+24 more)

### Community 13 - "Community 13"
Cohesion: 0.12
Nodes (13): IpcMessage, Action, MachineId, Message, Password, Status, Success, Title (+5 more)

### Community 14 - "Community 14"
Cohesion: 0.08
Nodes (21): MEMORYSTATUSEX, PerformanceMonitor, PerformanceData, CpuUsage, DiskUsage, GpuMemoryUsageMb, GpuTemperature, GpuUsage (+13 more)

### Community 15 - "Community 15"
Cohesion: 0.06
Nodes (30): LoginResponseData, AccessToken, RefreshToken, Token, TokenType, User, UserDto, AvatarUrl (+22 more)

### Community 16 - "Community 16"
Cohesion: 0.13
Nodes (13): AuthController, AuthService, bcrypt, crypto, ensureSecretsLoaded(), generateAccessToken(), generateRefreshToken(), hashToken() (+5 more)

### Community 18 - "Community 18"
Cohesion: 0.14
Nodes (5): NetClient.Shared.Models, NetClient.Service, NetClient.Service.Services, NetClient.Tests, IpcCommunicationTests

### Community 19 - "Community 19"
Cohesion: 0.08
Nodes (3): ComputerController, findMachineByAddress(), machineNotFoundResponse()

### Community 21 - "Community 21"
Cohesion: 0.16
Nodes (16): CreateMemberModal(), EditMemberModal(), ExportMemberModal(), MemberBulkActionBar(), MemberDetailModal(), MemberFilterBar(), MemberKpiCards(), MemberPrintView() (+8 more)

### Community 22 - "Community 22"
Cohesion: 0.10
Nodes (23): net10.0, NetClient.Service, net10.0-windows, SocketIOClient (4.0.5), Microsoft.NET.Sdk, Microsoft.NET.Sdk, NetClient.Tests, net10.0-windows (+15 more)

### Community 23 - "Community 23"
Cohesion: 0.11
Nodes (25): devDependencies, autoprefixer@^10.5.4, eslint@^8.57.1, eslint-plugin-react@^7.37.5, oxlint@^1.79.0, postcss@^8.5.28, tailwindcss@^3.4.19, @tailwindcss/container-queries@^0.1.1 (+17 more)

### Community 24 - "Community 24"
Cohesion: 0.20
Nodes (22): AccountMembersWrapper(), AdminWrapper(), App(), CustomerComboWrapper(), CustomerProfileWrapper(), CustomerWrapper(), GameManagementWrapper(), LoginWrapper() (+14 more)

### Community 27 - "Community 27"
Cohesion: 0.15
Nodes (15): CustomPieTooltip(), METHOD_COLORS, METHOD_LABELS, PaymentMethodChart(), CustomTooltip(), RevenueChart(), RankBadge(), TopMembersTable() (+7 more)

### Community 29 - "Community 29"
Cohesion: 0.10
Nodes (9): UserStatus, MemberController, express, router, bcrypt, MemberService, assert, test (+1 more)

### Community 31 - "Community 31"
Cohesion: 0.12
Nodes (11): router, assert, test, assert, test, assert, test, assert (+3 more)

### Community 32 - "Community 32"
Cohesion: 0.19
Nodes (13): StationCard(), typeIconMap, CreateMachineModal(), EditMachineModal(), MachineBulkActionBar(), MachineFilterBar(), MachineKpiCards(), MachineTable() (+5 more)

### Community 33 - "Community 33"
Cohesion: 0.13
Nodes (8): WebhookController, verifySePayWebhook(), express, router, express, router, assert, test

### Community 34 - "Community 34"
Cohesion: 0.10
Nodes (20): scripts, coverage, coverage:combo, coverage:hardware, coverage:members, coverage:pricing, coverage:transactions, db:migrate (+12 more)

### Community 35 - "Community 35"
Cohesion: 0.16
Nodes (11): CategoryController, defaultInstance, defaultInstance, GameController, defaultInstance, express, router, defaultInstance (+3 more)

### Community 36 - "Community 36"
Cohesion: 0.20
Nodes (10): CreateHardwareModal(), EditHardwareModal(), HardwareDiagnostics(), HardwareFilterBar(), HardwareKpiBento(), HARDWARE_FIELDS, HardwareProfileFormModal(), HardwareTelemetryModal() (+2 more)

### Community 37 - "Community 37"
Cohesion: 0.10
Nodes (20): with, args, cache, cache-dependency-path, cache-from, cache-to, context, file (+12 more)

### Community 38 - "Community 38"
Cohesion: 0.11
Nodes (19): dependencies, bcryptjs@^3.0.3, cookie-parser@^1.4.7, cors@^2.8.6, dotenv@^17.4.2, express@^5.2.1, jsonwebtoken@^9.0.3, mysql2@^3.24.3 (+11 more)

### Community 39 - "Community 39"
Cohesion: 0.12
Nodes (18): author, dependencies, cors@^2.8.5, express@^4.21.2, socket.io@^4.8.3, description, cors, express (+10 more)

### Community 40 - "Community 40"
Cohesion: 0.11
Nodes (13): AuthApiService, AuthLoginData, User, AuthLoginResponse, Data, Message, Status, AuthMemberProfile (+5 more)

### Community 42 - "Community 42"
Cohesion: 0.21
Nodes (11): HardwareSpecsTable(), TransactionDetailDrawer(), TransactionTable(), buildReceiptTemplate(), DEFAULT_RECEIPT_CONFIG, escapeHtml(), formatReceiptData(), numberToWordsVietnamese() (+3 more)

### Community 43 - "Community 43"
Cohesion: 0.27
Nodes (10): CreatePricingPlanModal(), PricingPlanDetailModal(), PricingPlanFilterBar(), PricingPlanKpiCards(), PlanTypeBadge(), PricingPlanTable(), PricingPlanManagementPage(), formatNumberWithCommas() (+2 more)

### Community 44 - "Community 44"
Cohesion: 0.23
Nodes (9): CreateGameModal(), EditGameModal(), FilterDropdown(), GameFilterBar(), GameFormModal(), GameKpiCards(), GameTable(), GameTableSkeleton() (+1 more)

### Community 45 - "Community 45"
Cohesion: 0.15
Nodes (15): author, description, devDependencies, c8@^12.0.0, eslint@^8.57.1, nodemon@^3.1.14, eslint, keywords (+7 more)

### Community 47 - "Community 47"
Cohesion: 0.17
Nodes (4): NetClientApp, NetClient.App.Forms, NetClient.App.Services, MainScreen

### Community 48 - "Community 48"
Cohesion: 0.17
Nodes (9): NexusControl.Models, LoginRequest, Password, Username, UserProfileResponseData, User, MemberBalanceDto, BonusBalance (+1 more)

### Community 49 - "Community 49"
Cohesion: 0.16
Nodes (12): ComputerGridRow, ComputerName, CurrentUsername, HasActiveCombo, HourlyRate, IpAddress, MacAddress, MemberId (+4 more)

### Community 54 - "Community 54"
Cohesion: 0.13
Nodes (14): IpcAction, ClientLogin, ClientLogout, HideOverlay, LegacyClientLogin, LoginResult, Ping, Pong (+6 more)

### Community 57 - "Community 57"
Cohesion: 0.20
Nodes (6): recordStatusChange(), initSocket(), { Server }, { Op }, registerMachineSocket(), syncComputerStatus()

### Community 59 - "Community 59"
Cohesion: 0.14
Nodes (13): env, BACKEND_IMAGE_NAME, FRONTEND_IMAGE_NAME, REGISTRY, jobs, stage-1-build, stage-3-test, name (+5 more)

### Community 62 - "Community 62"
Cohesion: 0.29
Nodes (6): PricingPlanService, sanitizeTime(), syncZoneAssociations(), validatePlanName(), validatePricePerHour(), validateTimeRange()

### Community 63 - "Community 63"
Cohesion: 0.15
Nodes (8): NexusControl.Properties, Resources, Culture, eye, eye_off, _lock, ResourceManager, user

### Community 65 - "Community 65"
Cohesion: 0.23
Nodes (13): stage-2-lint, steps, name, needs, runs-on, steps, steps, steps (+5 more)

### Community 66 - "Community 66"
Cohesion: 0.15
Nodes (13): ComputerOverviewDto, ComputerId, ComputerName, CurrentUsername, HasActiveCombo, HourlyRate, IpAddress, MacAddress (+5 more)

### Community 70 - "Community 70"
Cohesion: 0.29
Nodes (9): calculateDuration(), extractGameFromLog(), formatStationDTO(), STATUS_MAP, SYSTEM_LOG_PREFIXES, assert, test, assert (+1 more)

### Community 72 - "Community 72"
Cohesion: 0.27
Nodes (4): defaultInstance, AppError, ConflictError, UnauthorizedError

### Community 74 - "Community 74"
Cohesion: 0.18
Nodes (5): NetClient.UI.Forms, NetClient.UI, NetClient.UI.Services, Program, Program

### Community 75 - "Community 75"
Cohesion: 0.18
Nodes (4): NexusControl.UserControls, NexusControl, NexusControl.Forms, Program

### Community 76 - "Community 76"
Cohesion: 0.18
Nodes (11): container_name, depends_on, env_file, environment, networks, ports, restart, stop_grace_period (+3 more)

### Community 77 - "Community 77"
Cohesion: 0.35
Nodes (6): CatalogTable(), ItemStatusBadge(), ComboManagementSection(), CreateEditComboModal(), CreateItemModal(), ServiceCatalogPage()

### Community 79 - "Community 79"
Cohesion: 0.18
Nodes (8): app, cors, express, http, io, path, { Server }, store

### Community 80 - "Community 80"
Cohesion: 0.20
Nodes (10): dependencies, lucide-react@^1.50.0, react@^19.2.8, react-hot-toast@^2.6.1, react-router-dom@^7.18.3, recharts@^3.10.1, socket.io-client@^4.8.4, @tanstack/react-query@^5.104.1 (+2 more)

### Community 83 - "Community 83"
Cohesion: 0.20
Nodes (10): RegisterPayload, Hostname, LocalIp, MacAddress, MachineId, MemberId, SessionStartedAt, Status (+2 more)

### Community 84 - "Community 84"
Cohesion: 0.22
Nodes (4): exceljs@^4.4.0, ReportController, ExcelJS, exceljs

### Community 85 - "Community 85"
Cohesion: 0.22
Nodes (4): assert, test, assert, test

### Community 90 - "Community 90"
Cohesion: 0.22
Nodes (8): MachineSocketDto, CurrentUser, LocalIp, MacAddress, MachineId, MemberId, SessionStartedAt, Status

### Community 91 - "Community 91"
Cohesion: 0.22
Nodes (9): condition, backend, container_name, depends_on, networks, ports, restart, stop_grace_period (+1 more)

### Community 92 - "Community 92"
Cohesion: 0.22
Nodes (9): container_name, env_file, image, networks, ports, restart, stop_grace_period, volumes (+1 more)

### Community 93 - "Community 93"
Cohesion: 0.22
Nodes (9): driver, driver, driver, driver, volumes, mysql_data, sonarqube_data, sonarqube_extensions (+1 more)

### Community 94 - "Community 94"
Cohesion: 0.22
Nodes (9): sonarqube, container_name, environment, image, networks, ports, profiles, restart (+1 more)

### Community 95 - "Community 95"
Cohesion: 0.22
Nodes (9): SONAR_HOST_URL, SONAR_TOKEN, stage-4-security-scan, name, needs, runs-on, steps, continue-on-error (+1 more)

### Community 99 - "Community 99"
Cohesion: 0.25
Nodes (8): deploy, resources, deploy, cpus, memory, deploy, limits, deploy

### Community 100 - "Community 100"
Cohesion: 0.54
Nodes (8): healthcheck, healthcheck, interval, retries, start_period, test, timeout, healthcheck

### Community 109 - "Community 109"
Cohesion: 0.38
Nodes (4): react-dom@^19.2.8, queryClient, react-dom, @tanstack/react-query

### Community 111 - "Community 111"
Cohesion: 0.29
Nodes (6): ComputerStatus, OrderStatus, SessionStatus, TransactionCategory, TransactionType, UserRole

### Community 112 - "Community 112"
Cohesion: 0.29
Nodes (7): stage-5-package-docker, contents, packages, name, needs, permissions, runs-on

### Community 113 - "Community 113"
Cohesion: 0.29
Nodes (7): MachineInfo, Hostname, LocalIp, MacAddress, MachineId, Status, WindowsUser

### Community 120 - "Community 120"
Cohesion: 0.33
Nodes (5): networks, nexus_network, driver, services, version

### Community 121 - "Community 121"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 122 - "Community 122"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, preview, test

### Community 124 - "Community 124"
Cohesion: 0.67
Nodes (4): useMachineSocket(), connectSocket(), disconnectSocket(), socket

### Community 125 - "Community 125"
Cohesion: 0.33
Nodes (4): net10.0-windows, SocketIOClient (4.0.5), Microsoft.NET.Sdk, AntdUI (2.4.18)

### Community 129 - "Community 129"
Cohesion: 0.40
Nodes (4): BillingMode, { Model, DataTypes }, RentalSession, RentalSessionStatus

### Community 133 - "Community 133"
Cohesion: 0.40
Nodes (4): PAYMENT_METHODS, TRANSACTION_CATEGORIES, TRANSACTION_STATUS, TRANSACTION_TYPES

### Community 134 - "Community 134"
Cohesion: 0.70
Nodes (3): checkComponentField(), createValidationError(), validateHardwareSpecInput()

### Community 135 - "Community 135"
Cohesion: 0.40
Nodes (5): Member Real & Bonus Balance Lifecycle, Socket.IO Real-time Machine & Session Protocol, AI Agent Backend Client Guidelines, Quy Trình Tương Tác Backend Client, NexusControl API Client Specifications

### Community 136 - "Community 136"
Cohesion: 0.40
Nodes (4): vite@^8.2.2, @vitejs/plugin-react@^6.1.0, vite, @vitejs/plugin-react

### Community 138 - "Community 138"
Cohesion: 0.40
Nodes (5): stage-6-deploy, if, name, needs, runs-on

### Community 139 - "Community 139"
Cohesion: 0.40
Nodes (5): on, pull_request, push, branches, branches

### Community 144 - "Community 144"
Cohesion: 0.67
Nodes (4): build, context, dockerfile, build

### Community 145 - "Community 145"
Cohesion: 0.67
Nodes (3): CYBER_GAME_PRESETS, extractSteamAppId(), findPresetByQuery()

## Knowledge Gaps
- **211 isolated node(s):** `net10.0-windows`, `Microsoft.Extensions.Hosting (10.0.12)`, `Microsoft.Extensions.Hosting.WindowsServices (10.0.12)`, `SocketIOClient (4.0.5)`, `System.Management (10.0.12)` (+206 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1025 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **78 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `sequelize` connect `Community 1` to `Community 128`, `Community 129`, `Community 130`, `Community 0`, `Community 6`, `Community 142`, `Community 143`, `Community 147`, `Community 149`, `Community 150`, `Community 151`, `Community 38`, `Community 45`, `Community 57`, `Community 68`, `Community 86`, `Community 97`, `Community 104`, `Community 126`, `Community 127`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **What connects `net10.0-windows`, `Microsoft.Extensions.Hosting (10.0.12)`, `Microsoft.Extensions.Hosting.WindowsServices (10.0.12)` to the rest of the system?**
  _211 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.052884615384615384 - nodes in this community are weakly interconnected._
- **Why does `ComputersScreen` connect `Community 9` to `Community 98`, `Community 3`, `Community 10`, `Community 75`, `Community 13`, `Community 15`, `Community 17`, `Community 49`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.0859538784067086 - nodes in this community are weakly interconnected._
- **Why does `db` connect `Community 6` to `Community 0`, `Community 1`, `Community 33`, `Community 16`, `Community 119`, `Community 57`, `Community 29`, `Community 62`, `Community 31`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.07653061224489796 - nodes in this community are weakly interconnected._