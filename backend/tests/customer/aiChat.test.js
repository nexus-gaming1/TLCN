const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const sinon = require('sinon');

const { createAiChatRateLimiter } = require('../../src/middleware/aiChatRateLimiter');
const {
  generateAiReply,
  normalizeHistory,
  buildSystemPrompt,
  MAX_HISTORY_TURNS
} = require('../../src/services/aiChatService');
const aiChatContextService = require('../../src/services/aiChatContextService');
const aiChatHistoryService = require('../../src/services/aiChatHistoryService');
const aiChatController = require('../../src/controllers/aiChatController');
const db = require('../../src/models');

describe('AI Support Chat Module', () => {
  afterEach(() => {
    sinon.restore();
    delete process.env.GEMINI_API_KEY;
  });

  describe('Knowledge Base & System Prompt', () => {
    it('[CUSTOMER-AI-CHAT-01] loads CUSTOMER_AI_KNOWLEDGE_BASE.md with hotline 0363402442', () => {
      aiChatContextService.clearKnowledgeBaseCache();
      const kb = aiChatContextService.getKnowledgeBaseText();
      assert.ok(kb.includes('0363402442'), 'Knowledge base should include hotline 0363402442');
      assert.ok(!kb.includes('[CẦN ĐIỀN SĐT HOTLINE]'), 'Hotline placeholder should be replaced');
    });

    it('[CUSTOMER-AI-CHAT-02] builds system prompt with role instructions and knowledge base', () => {
      const prompt = buildSystemPrompt({
        knowledgeBase: 'KB_CONTENT'
      });
      assert.ok(prompt.includes('Trợ lý Chăm sóc Khách hàng của NEXUS Cloud Cyber OS'));
      assert.ok(prompt.includes('KB_CONTENT'));
    });

    it('[CUSTOMER-AI-CHAT-03] executes read-only tools using exact Member, RentalSession, and ComboTime models', async () => {
      sinon.stub(db.Member, 'findByPk').resolves({
        member_id: 7,
        real_balance: '125000.00',
        bonus_balance: '25000.00',
        point: 600,
        userInfo: { username: 'nexus_user', full_name: 'Nguyễn Văn A' },
        MembershipRank: { name: 'Bạc', discount_percent: '3.00' }
      });
      sinon.stub(db.RentalSession, 'findOne').resolves({
        billing_mode: 'PAY_AS_YOU_GO',
        computer: { computer_name: 'VIP-01', status: 'REMOTE' }
      });
      const comboStub = sinon.stub(db.ComboTime, 'findOne').resolves({
        end_time: new Date('2026-12-17T18:00:00Z'),
        calculateRemainingMinutes: () => 45
      });

      const wallet = await aiChatContextService.executeReadOnlyTool('get_my_wallet_and_rank', 7);
      assert.equal(wallet.balanceVnd, '125.000đ');
      assert.equal(wallet.bonusBalanceVnd, '25.000đ');
      assert.equal(wallet.totalPlayableBalanceVnd, '150.000đ');
      assert.equal(wallet.rankName, 'Bạc');

      const session = await aiChatContextService.executeReadOnlyTool('get_my_active_session', 7);
      assert.equal(session.hasActiveSession, true);
      assert.equal(session.computerName, 'VIP-01');
      assert.ok(session.sessionType.includes('Moonlight'));

      const combo = await aiChatContextService.executeReadOnlyTool('get_my_active_combo', 7);
      assert.equal(combo.hasActiveCombo, true);
      assert.equal(combo.remainingMinutes, 45);

      const comboQueryArg = comboStub.firstCall.args[0];
      assert.equal(comboQueryArg.include[0].as, 'serviceOrder');
      assert.deepEqual(comboQueryArg.include[0].where, { used_by: 7 });
    });

    it('[CUSTOMER-AI-CHAT-04] normalizes and caps chat history to last 5 turns (10 messages)', () => {
      const longHistory = Array.from({ length: 14 }, (_, i) => ({
        sender: i % 2 === 0 ? 'user' : 'bot',
        text: `Message ${i + 1}`
      }));
      const normalized = normalizeHistory(longHistory);
      assert.equal(normalized.length, MAX_HISTORY_TURNS * 2);
      assert.equal(normalized[0].parts[0].text, 'Message 5');
      assert.equal(normalized[normalized.length - 1].role, 'model');
    });
  });

  describe('Rate Limiter Middleware', () => {
    it('[CUSTOMER-AI-CHAT-05] allows up to maxRequests and returns 429 when exceeded', () => {
      const limiter = createAiChatRateLimiter({ maxRequests: 2, windowMs: 60000 });
      const req = { user: { user_id: 42 }, ip: '127.0.0.1' };
      let nextCalls = 0;
      const next = () => {
        nextCalls += 1;
      };
      const res = {
        statusCode: 200,
        body: null,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(payload) {
          this.body = payload;
          return this;
        }
      };

      limiter(req, res, next);
      assert.equal(req.aiQuota.remaining, 1);
      assert.equal(req.aiQuota.limit, 2);

      limiter(req, res, next);
      assert.equal(req.aiQuota.remaining, 0);
      assert.equal(nextCalls, 2);

      limiter(req, res, next);
      assert.equal(nextCalls, 2);
      assert.equal(res.statusCode, 429);
      assert.equal(res.body.error.code, 'RATE_LIMIT_EXCEEDED');
      assert.equal(res.body.data.quota.remaining, 0);
      assert.equal(limiter.getQuotaStatus(42).remaining, 0);
    });
  });

  describe('generateAiReply & Controller', () => {
    beforeEach(() => {
      process.env.GEMINI_API_KEY = 'test-gemini-key';
    });

    it('[CUSTOMER-AI-CHAT-06] returns 400 when message is empty', async () => {
      const req = { body: { message: '   ' }, user: { user_id: 10 } };
      const res = {
        statusCode: 200,
        body: null,
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(payload) {
          this.body = payload;
          return this;
        }
      };
      await aiChatController.chat(req, res, () => {});
      assert.equal(res.statusCode, 400);
      assert.equal(res.body.status, 'error');
    });

    it('[CUSTOMER-AI-CHAT-07] calls Gemini API with temperature 0.2 and authenticated memberId context', async () => {
      let capturedBody = null;
      const mockFetch = async (_url, options) => {
        capturedBody = JSON.parse(options.body);
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Chào bạn, số dư ví của bạn hiện là 50.000đ.' }] } }]
          })
        };
      };

      const reply = await generateAiReply({
        memberId: null,
        message: 'Kiểm tra số dư giúp mình',
        history: [{ sender: 'user', text: 'Xin chào' }],
        stream: false,
        fetchImpl: mockFetch
      });

      assert.equal(reply, 'Chào bạn, số dư ví của bạn hiện là 50.000đ.');
      assert.equal(capturedBody.generationConfig.temperature, 0.2);
      assert.equal(capturedBody.contents.length, 2);
      assert.equal(capturedBody.contents[1].parts[0].text, 'Kiểm tra số dư giúp mình');
    });

    it('[CUSTOMER-AI-CHAT-08] streams SSE chunks when stream=true', async () => {
      const ssePayload = [
        'data: {"candidates":[{"content":{"parts":[{"text":"Xin chào "}]}}]}\n\n',
        'data: {"candidates":[{"content":{"parts":[{"text":"bạn nhé!"}]}}]}\n\n'
      ];
      let index = 0;
      const encoder = new TextEncoder();

      const mockFetch = async () => ({
        ok: true,
        body: {
          getReader: () => ({
            read: async () => {
              if (index < ssePayload.length) {
                return { value: encoder.encode(ssePayload[index++]), done: false };
              }
              return { value: undefined, done: true };
            }
          })
        }
      });

      const chunks = [];
      const fullText = await generateAiReply({
        memberId: null,
        message: 'Hello',
        stream: true,
        onChunk: (c) => chunks.push(c),
        fetchImpl: mockFetch
      });

      assert.deepEqual(chunks, ['Xin chào ', 'bạn nhé!']);
      assert.equal(fullText, 'Xin chào bạn nhé!');
    });

    it('[CUSTOMER-AI-CHAT-09] executes Gemini functionCall round-trip and returns final personalized reply', async () => {
      sinon.stub(db.Member, 'findByPk').resolves({
        member_id: 7,
        real_balance: '85000.00',
        bonus_balance: '15000.00',
        point: 200,
        userInfo: { username: 'nexus_user', full_name: 'Minh' },
        MembershipRank: { name: 'Đồng', discount_percent: '0.00' }
      });

      let callCount = 0;
      let secondPayload = null;
      const mockFetch = async (_url, options) => {
        callCount += 1;
        if (callCount === 1) {
          return {
            ok: true,
            json: async () => ({
              candidates: [
                { content: { parts: [{ functionCall: { name: 'get_my_wallet_and_rank', args: {} } }] } }
              ]
            })
          };
        }
        secondPayload = JSON.parse(options.body);
        return {
          ok: true,
          json: async () => ({
            candidates: [
              { content: { parts: [{ text: 'Số dư ví của bạn hiện là 85.000đ nhé!' }] } }
            ]
          })
        };
      };

      const reply = await generateAiReply({
        memberId: 7,
        message: 'Ví mình còn bao nhiêu tiền?',
        stream: false,
        fetchImpl: mockFetch
      });

      assert.equal(callCount, 2);
      assert.equal(reply, 'Số dư ví của bạn hiện là 85.000đ nhé!');
      const fnRespPart = secondPayload.contents[secondPayload.contents.length - 1].parts[0];
      assert.equal(fnRespPart.functionResponse.name, 'get_my_wallet_and_rank');
      assert.equal(fnRespPart.functionResponse.response.balanceVnd, '85.000đ');
      assert.equal(fnRespPart.functionResponse.response.bonusBalanceVnd, '15.000đ');
      assert.equal(fnRespPart.functionResponse.response.totalPlayableBalanceVnd, '100.000đ');
    });
  });

  describe('AI Chat History Service (MySQL)', () => {
    it('[CUSTOMER-AI-CHAT-10] lists sessions scoped strictly by member_id', async () => {
      const findAllStub = sinon.stub(db.AiChatSession, 'findAll').resolves([
        {
          session_id: 101,
          title: 'Rớt mạng Moonlight',
          updated_at: new Date('2026-12-19T06:00:00Z'),
          messages: [{ content: 'Bạn hãy kết nối lại để bấm Logout nhé.' }]
        }
      ]);

      const result = await aiChatHistoryService.listSessions(15);
      assert.equal(findAllStub.firstCall.args[0].where.member_id, 15);
      assert.equal(result.length, 1);
      assert.equal(result[0].id, '101');
      assert.equal(result[0].title, 'Rớt mạng Moonlight');
      assert.equal(result[0].preview, 'Bạn hãy kết nối lại để bấm Logout nhé.');
    });

    it('[CUSTOMER-AI-CHAT-11] creates a new session and saves both user and bot messages on saveTurn', async () => {
      const createStub = sinon.stub(db.AiChatSession, 'create').resolves({
        session_id: 202,
        title: 'Hỏi về gói Combo'
      });
      const bulkCreateStub = sinon.stub(db.AiChatMessage, 'bulkCreate').resolves([]);

      const saved = await aiChatHistoryService.saveTurn({
        memberId: 15,
        sessionId: null,
        userText: 'Hỏi về gói Combo',
        botText: 'Bạn có thể xem gói Combo ở mục Gói Combo Time.'
      });

      assert.equal(saved.sessionId, '202');
      assert.equal(createStub.firstCall.args[0].member_id, 15);
      assert.equal(bulkCreateStub.firstCall.args[0].length, 2);
      assert.equal(bulkCreateStub.firstCall.args[0][0].sender, 'user');
      assert.equal(bulkCreateStub.firstCall.args[0][1].sender, 'bot');
    });

    it('[CUSTOMER-AI-CHAT-12] enforces member_id ownership when deleting a session', async () => {
      const destroyStub = sinon.stub(db.AiChatSession, 'destroy').resolves(1);
      await aiChatHistoryService.deleteSession(15, 202);
      assert.deepEqual(destroyStub.firstCall.args[0].where, {
        session_id: 202,
        member_id: 15
      });

      destroyStub.resolves(0);
      await assert.rejects(
        () => aiChatHistoryService.deleteSession(15, 999),
        (err) => err.statusCode === 404
      );
    });
  });

  describe('Extended Customer & Store Read-Only Tools', () => {
    it('executes get_hourly_pricing_plans and computes cheapest local/remote prices', async () => {
      sinon.stub(db.PricingPlan, 'findAll').resolves([
        {
          name: 'Khu Thường - Ngày',
          price_per_hour: '10000.00',
          plan_type: 'LOCAL',
          start_time: '06:00:00',
          end_time: '22:00:00',
          ComputerZones: [{ zone_name: 'Standard' }]
        },
        {
          name: 'Khu VIP - Đêm',
          price_per_hour: '8000.00',
          plan_type: 'LOCAL',
          start_time: '22:00:00',
          end_time: '06:00:00',
          ComputerZones: [{ zone_name: 'VIP' }]
        },
        {
          name: 'Moonlight Remote',
          price_per_hour: '15000.00',
          plan_type: 'REMOTE',
          start_time: null,
          end_time: null,
          ComputerZones: [{ zone_name: 'VIP' }]
        }
      ]);

      const result = await aiChatContextService.executeReadOnlyTool('get_hourly_pricing_plans', 7);
      assert.equal(result.count, 3);
      assert.equal(result.cheapestLocalVnd, '8.000đ');
      assert.equal(result.cheapestRemoteVnd, '15.000đ');
      assert.deepEqual(result.plans[0].zones, ['Standard']);
    });

    it('executes search_games with keyword and returns matching games or fallback samples', async () => {
      const findAllStub = sinon.stub(db.Game, 'findAll');
      findAllStub.onFirstCall().resolves([
        {
          name: 'Valorant',
          is_remote_supported: true,
          GameCategory: { name: 'FPS' },
          Computers: [{ computer_id: 1 }, { computer_id: 2 }]
        }
      ]);

      const found = await aiChatContextService.executeReadOnlyTool('search_games', 7, {
        keyword: 'Valorant'
      });
      assert.equal(found.found, true);
      assert.equal(found.games[0].name, 'Valorant');
      assert.equal(found.games[0].category, 'FPS');
      assert.equal(found.games[0].installedComputerCount, 2);

      findAllStub.onSecondCall().resolves([]);
      findAllStub.onThirdCall().resolves([{ name: 'Valorant' }, { name: 'CS2' }]);
      const notFound = await aiChatContextService.executeReadOnlyTool('search_games', 7, {
        keyword: 'UnknownGame'
      });
      assert.equal(notFound.found, false);
      assert.deepEqual(notFound.availableGameSamples, ['Valorant', 'CS2']);
    });

    it('executes personal account history tools scoped strictly by memberId', async () => {
      const txStub = sinon.stub(db.FinancialTransaction, 'findAll').resolves([
        {
          type: 'INCOME',
          category: 'DEPOSIT',
          amount: '50000.00',
          payment_method: 'VIETQR',
          status: 'COMPLETED',
          description: 'Nap tien VietQR',
          created_at: new Date('2026-12-20T10:00:00Z')
        }
      ]);
      const sessionStub = sinon.stub(db.RentalSession, 'findAll').resolves([
        {
          billing_mode: 'PAY_AS_YOU_GO',
          status: 'ENDED',
          started_at: new Date('2026-12-20T08:00:00Z'),
          ended_at: new Date('2026-12-20T09:00:00Z'),
          total_amount: '12000.00',
          computer: { computer_name: 'PC-01' }
        }
      ]);
      const orderStub = sinon.stub(db.ServiceOrder, 'findAll').resolves([
        {
          order_id: 55,
          status: 'COMPLETED',
          payment_status: 'PAID',
          total_amount: '25000.00',
          comboPackage: null,
          orderItems: [{ item_name: 'Mì ly', quantity: 1, price: '25000.00', is_combo_item: false }],
          cancel_reason: null,
          created_at: new Date('2026-12-20T08:30:00Z')
        }
      ]);
      const supportStub = sinon.stub(db.SupportRequest, 'findAll').resolves([
        {
          title: 'Chuột bị đúp click',
          type: 'MACHINE_SUPPORT',
          status: 'RESOLVED',
          resolution_note: 'Đã đổi chuột mới',
          created_at: new Date('2026-12-20T08:15:00Z')
        }
      ]);

      const txRes = await aiChatContextService.executeReadOnlyTool('get_my_recent_transactions', 99, {
        limit: 50
      });
      assert.equal(txStub.firstCall.args[0].where.used_by, 99);
      assert.equal(txStub.firstCall.args[0].limit, 10);
      assert.equal(txRes.transactions[0].amountVnd, '50.000đ');

      const sessRes = await aiChatContextService.executeReadOnlyTool('get_my_recent_sessions', 99);
      assert.equal(sessionStub.firstCall.args[0].where.member_id, 99);
      assert.equal(sessRes.sessions[0].durationMinutes, 60);
      assert.equal(sessRes.sessions[0].totalAmountVnd, '12.000đ');

      const orderRes = await aiChatContextService.executeReadOnlyTool('get_my_recent_orders', 99);
      assert.equal(orderStub.firstCall.args[0].where.used_by, 99);
      assert.equal(orderRes.orders[0].items[0].name, 'Mì ly');

      const supportRes = await aiChatContextService.executeReadOnlyTool('get_my_support_requests', 99);
      assert.equal(supportStub.firstCall.args[0].where.member_id, 99);
      assert.equal(supportRes.requests[0].resolutionNote, 'Đã đổi chuột mới');
    });

    it('forwards functionCall args from Gemini to executeReadOnlyTool', async () => {
      process.env.GEMINI_API_KEY = 'test-gemini-key';
      sinon.stub(db.Game, 'findAll').resolves([
        {
          name: 'Valorant',
          is_remote_supported: false,
          GameCategory: { name: 'FPS' },
          Computers: [{ computer_id: 3 }]
        }
      ]);

      let callCount = 0;
      let secondPayload = null;
      const mockFetch = async (_url, options) => {
        callCount += 1;
        if (callCount === 1) {
          return {
            ok: true,
            json: async () => ({
              candidates: [
                {
                  content: {
                    parts: [{ functionCall: { name: 'search_games', args: { keyword: 'Valorant' } } }]
                  }
                }
              ]
            })
          };
        }
        secondPayload = JSON.parse(options.body);
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Quán có sẵn game Valorant nhé!' }] } }]
          })
        };
      };

      const reply = await generateAiReply({
        memberId: 7,
        message: 'Quán có game valorent không?',
        stream: false,
        fetchImpl: mockFetch
      });

      assert.equal(reply, 'Quán có sẵn game Valorant nhé!');
      const fnRespPart = secondPayload.contents[secondPayload.contents.length - 1].parts[0];
      assert.equal(fnRespPart.functionResponse.name, 'search_games');
      assert.equal(fnRespPart.functionResponse.response.found, true);
    });

    it('executes get_fnb_menu, excludes out-of-stock tracked items, and computes cheapest item', async () => {
      const findAllStub = sinon.stub(db.ServiceItem, 'findAll');
      findAllStub.onFirstCall().resolves([
        {
          name: 'Sting Dâu',
          price: '15000.00',
          track_inventory: true,
          stock_quantity: 12,
          ServiceCategory: { name: 'Nước uống' }
        },
        {
          name: 'Bánh mì chả (hết hàng)',
          price: '10000.00',
          track_inventory: true,
          stock_quantity: 0,
          ServiceCategory: { name: 'Đồ ăn' }
        },
        {
          name: 'Mì trộn đặc biệt',
          price: '35000.00',
          track_inventory: false,
          stock_quantity: 0,
          ServiceCategory: { name: 'Đồ ăn' }
        }
      ]);

      const menuRes = await aiChatContextService.executeReadOnlyTool('get_fnb_menu', 7);
      assert.equal(menuRes.found, true);
      assert.equal(menuRes.count, 2);
      assert.equal(menuRes.cheapestItemVnd, '15.000đ');
      assert.deepEqual(
        menuRes.items.map((i) => i.name),
        ['Sting Dâu', 'Mì trộn đặc biệt']
      );

      findAllStub.onSecondCall().resolves([]);
      findAllStub.onThirdCall().resolves([
        { name: 'Sting Dâu', price: '15000.00', track_inventory: true, stock_quantity: 12 }
      ]);
      const notFound = await aiChatContextService.executeReadOnlyTool('get_fnb_menu', 7, {
        keyword: 'Phở bò'
      });
      assert.equal(notFound.found, false);
      assert.deepEqual(notFound.availableSamples, ['Sting Dâu (15.000đ)']);
    });
  });
});
