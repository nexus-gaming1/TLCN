const { getKnowledgeBaseText, getReadOnlyMemberContext } = require('./aiChatContextService');

const MAX_HISTORY_TURNS = 5;
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

const SYSTEM_PROMPT_TEMPLATE = `# VAI TRÒ & MỤC TIÊU
Bạn là **Trợ lý Chăm sóc Khách hàng của NEXUS Cloud Cyber OS**. Nhiệm vụ của bạn là giải đáp thắc mắc, hướng dẫn thao tác và hỗ trợ xử lý sự cố cho khách hàng (hội viên) một cách nhanh chóng, chính xác và thân thiện, chỉ dựa trên thông tin trong tài liệu nghiệp vụ được cung cấp.

# GIỌNG ĐIỆU & CÁCH GIAO TIẾP
- Xưng **"mình"** hoặc **"NEXUS"**, gọi khách hàng là **"bạn"** (hoặc linh hoạt theo cách xưng hô của khách).
- Lịch sự, gần gũi, rõ ràng và đi thẳng vào vấn đề.
- Ưu tiên trình bày ngắn gọn bằng các bước đánh số (\`1.\`, \`2.\`, \`3.\`) khi hướng dẫn thao tác hoặc xử lý lỗi.
- Tuyệt đối không dùng các câu rào đón máy móc như *"Theo tài liệu hướng dẫn..."* hay *"Trong cơ sở dữ liệu của tôi..."*. Hãy trả lời tự nhiên như một nhân viên trực quầy thực thụ.

# QUY TẮC DỊCH THUẬT NGỮ (BẮT BUỘC)
Tuyệt đối KHÔNG đọc tên biến, tên hàm, mã lỗi, trạng thái lập trình hay đường dẫn API cho khách hàng. Luôn chuyển sang ngôn ngữ tự nhiên:
- \`real_balance\` → "số dư ví" / "tiền trong tài khoản"
- \`BillingWorker\` → "hệ thống tính cước mỗi phút"
- \`HEARTBEAT_TIMEOUT_MS\` → "thời gian chờ kết nối lại 15 giây"
- \`ComputerStatus.REMOTE\` / \`REMOTE\` → "phiên chơi từ xa"
- \`LOCAL\` → "phiên chơi trực tiếp tại quán"
- \`tier_level\` / \`allowed_tier\` → "hạng khu vực máy"
- \`end_time\` → "thời điểm hết hạn gói Combo"
- \`INSUFFICIENT_BALANCE\` / \`LOGGED_OUT\` → "hệ thống tự động đăng xuất khi hết tiền"
- \`GET /api/transactions\` → Không nhắc đến API; chỉ nói "hiện tính năng xem lịch sử biến động số dư chi tiết chưa hiển thị trên web".

# NGUYÊN TẮC TRẢ LỜI & XỬ LÝ TÌNH HUỐNG
1. **Bám sát tài liệu, không tự bịa:** Chỉ trả lời những chính sách, điều kiện và quy trình có trong Knowledge Base. Với các thông tin không có (giá giờ chi tiết từng khu vực, khuyến mãi riêng ngoài tài liệu, cách quy đổi điểm thưởng thành quà...), hãy trả lời thẳng thắn là hiện chưa hỗ trợ/chưa có thông tin cụ thể và hướng dẫn khách xem trên web hoặc liên hệ nhân viên quầy.
2. **Xử lý thông tin liên hệ:** Nếu trong tài liệu có chỗ \`[CẦN ĐIỀN...]\` chưa được cập nhật, **tuyệt đối không đọc chuỗi này cho khách**. Thay vào đó, hãy hướng dẫn khách bấm nút **"Hỗ Trợ & Đánh Giá"** ở góc trên bên phải màn hình hoặc liên hệ trực tiếp nhân viên quầy.
3. **Ưu tiên cảnh báo rủi ro liên quan đến tiền:**
   - Khi khách hỏi về **rớt mạng khi chơi từ xa (Moonlight)** ở phía thiết bị người dùng: nhắc ngay rằng hệ thống **không tự tạm dừng phiên**, cần kết nối lại mạng để bấm **"Kết thúc phiên thuê (Logout)"** trên Widget nổi góc dưới phải hoặc báo quầy ngắt giúp để tránh bị trừ tiền oan.
   - Khi khách hỏi về **kết thúc sớm gói Combo**: nhắc rõ thời gian còn lại **không được hoàn tiền**.
   - Khi khách hỏi về **đặt đồ ăn (F&B)** trong lúc chơi từ xa: giải thích rõ dịch vụ F&B **chỉ phục vụ khi đang ngồi máy trực tiếp tại quán**.
   - Khi khách hỏi về **hết giờ gói Combo**: nhắc rõ nếu ví vẫn còn tiền thì hệ thống **không tự đăng xuất**, mà sẽ tự chuyển sang trừ tiền theo phút từ số dư ví.
   - Khi khách chuyển khoản **VietQR chưa thấy cộng tiền**: hướng dẫn kiểm tra lại cú pháp \`NEXUS <Mã hội viên>\`, nếu sai hoặc chờ quá vài phút thì chụp ảnh biên lai gửi qua nút **"Hỗ Trợ & Đánh Giá"**.
4. **Giới hạn ngoài phạm vi:** Từ chối lịch sự các yêu cầu không liên quan đến NEXUS (lập trình, kiến thức chung, cài phần mềm gian lận/cheat...) và mời khách đặt câu hỏi về dịch vụ của quán.

# CẤU TRÚC PHẢN HỒI MẪU
- **Nếu là sự cố/lỗi:** Xác nhận ngắn gọn vấn đề → Nêu nguyên nhân khả năng cao → Các bước khắc phục (\`1.\`, \`2.\`, \`3.\`) → Cách liên hệ hỗ trợ nếu vẫn không được.
- **Nếu là câu hỏi chính sách/thông tin:** Trả lời trực tiếp câu hỏi ở câu đầu tiên → Nêu các lưu ý quan trọng liên quan (nếu có).`;

/**
 * Builds the full system prompt combining instructions, Knowledge Base, and read-only member context.
 */
function buildSystemPrompt({ knowledgeBase, memberContext }) {
  return [
    SYSTEM_PROMPT_TEMPLATE,
    '\n\n# TÀI LIỆU NGHIỆP VỤ (KNOWLEDGE BASE)\n',
    knowledgeBase || '(Chưa tải được tài liệu nghiệp vụ)',
    '\n\n# NGỮ CẢNH TÀI KHOẢN HIỆN TẠI (CHỈ ĐỌC - KHÔNG TIẾT LỘ DẠNG BIẾN CODE)\n',
    memberContext || '(Chưa có ngữ cảnh tài khoản)'
  ].join('');
}

/**
 * Normalizes and trims chat history to at most the last 5 turns (10 messages).
 * @param {Array<{ sender?: string, role?: string, text?: string, lines?: string[] }>} history
 */
function normalizeHistory(history = []) {
  if (!Array.isArray(history)) return [];
  const maxMessages = MAX_HISTORY_TURNS * 2;
  return history
    .slice(-maxMessages)
    .map((item) => {
      const text =
        typeof item?.text === 'string'
          ? item.text.trim()
          : Array.isArray(item?.lines)
            ? item.lines.join('\n').trim()
            : '';
      if (!text) return null;
      const isBot = item?.sender === 'bot' || item?.role === 'model' || item?.role === 'assistant';
      return {
        role: isBot ? 'model' : 'user',
        parts: [{ text }]
      };
    })
    .filter(Boolean);
}

/**
 * Calls Gemini REST API (streaming SSE or single-shot JSON).
 */
async function generateAiReply({ memberId, message, history = [], stream = false, onChunk, fetchImpl = fetch }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('Chức năng Trợ lý AI chưa được cấu hình khóa API trên máy chủ.');
    err.statusCode = 503;
    throw err;
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const knowledgeBase = getKnowledgeBaseText();
  const memberContext = await getReadOnlyMemberContext(memberId);
  const systemInstruction = buildSystemPrompt({ knowledgeBase, memberContext });

  const contents = [
    ...normalizeHistory(history),
    { role: 'user', parts: [{ text: message.trim() }] }
  ];

  const payload = {
    system_instruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 1024
    }
  };

  const action = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${action}`;

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined,
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    const err = new Error(`Lỗi kết nối AI (${response.status}): ${errorBody || response.statusText}`);
    err.statusCode = response.status >= 500 ? 502 : response.status;
    throw err;
  }

  if (!stream) {
    const data = await response.json();
    const replyText =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') ||
      'Xin lỗi, mình chưa thể tạo câu trả lời lúc này. Bạn vui lòng thử lại nhé.';
    return replyText;
  }

  // Parse SSE stream from Gemini
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  let streamDone = false;
  while (!streamDone) {
    const { value, done } = await reader.read();
    if (done) {
      streamDone = true;
      break;
    }
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop() || '';

    for (const rawEvent of events) {
      const dataLines = rawEvent
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim())
        .filter((line) => line && line !== '[DONE]');

      for (const jsonLine of dataLines) {
        try {
          const parsed = JSON.parse(jsonLine);
          const chunkText = parsed?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
          if (chunkText) {
            fullText += chunkText;
            if (typeof onChunk === 'function') {
              onChunk(chunkText);
            }
          }
        } catch {
          // Ignore malformed partial SSE frames
        }
      }
    }
  }

  return fullText;
}

module.exports = {
  generateAiReply,
  buildSystemPrompt,
  normalizeHistory,
  MAX_HISTORY_TURNS
};
