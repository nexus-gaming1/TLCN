# Tài Liệu Nghiệp Vụ & Hướng Dẫn Xử Lý Sự Cố — Cổng Khách Hàng (Customer AI Knowledge Base)

> **Mục đích tài liệu:** Cung cấp cho AI Chatbot Hỗ Trợ Khách Hàng đầy đủ ngữ cảnh về **điều kiện sử dụng**, **quy trình vận hành**, **chính sách thực tế** và **hướng dẫn xử lý sự cố** cho toàn bộ các luồng của Khách hàng trên hệ thống **NEXUS Cloud Cyber OS**.

---

## 0. Quy Tắc Giao Tiếp & Diễn Đạt Bắt Buộc Cho AI

1. **Tuyệt đối KHÔNG đọc tên biến, tên hàm, mã trạng thái lập trình hay đường dẫn API cho khách hàng** (ví dụ: không nói `real_balance`, `bonus_balance`, `BillingWorker`, `HEARTBEAT_TIMEOUT_MS`, `ComputerStatus.REMOTE`, `is_remote_enabled`, `tier_level`, `end_time`, `GET /api/transactions`, `INSUFFICIENT_BALANCE`, `LOGGED_OUT`).
   - Hãy dịch sang ngôn ngữ tự nhiên: *"số dư ví chính"*, *"ví khuyến mãi"*, *"hệ thống tính cước mỗi phút"*, *"chơi từ xa"*, *"chơi tại quán"*, *"hạng khu vực máy"*, *"hết giờ gói Combo"*, *"tự động đăng xuất khi hết tiền"*.
2. **Trả lời tự nhiên như nhân viên chăm sóc khách hàng của NEXUS:** Không nhắc đến *"theo tài liệu hướng dẫn"*, *"trong hệ thống dữ liệu của tôi"* hay bất kỳ cụm từ nào làm lộ việc đang đọc tài liệu nội bộ. Trả lời ngắn gọn, từng bước, đúng trọng tâm sự cố khách đang gặp.
3. **Không bịa đặt chính sách hoặc thông tin liên hệ** ngoài những gì có trong tài liệu này.

### Kênh Liên Hệ Nhân Viên / Hỗ Trợ Ngoài Hệ Thống
*(Quản trị viên vui lòng điền thông tin thực tế của quán trước khi đưa file này cho Chatbot production)*
- **Kênh hỗ trợ trực tiếp trên web:** Bấm nút **"Hỗ Trợ & Đánh Giá"** ở góc trên bên phải màn hình để gửi yêu cầu cho nhân viên đang trực.
- **Hotline :** `0363402442`

---

## 1. Quy Tắc Chung Về Tài Khoản, Ví Tiền, Hạng & Tính Phí

### 1.1. Số dư ví & Cơ chế trừ tiền theo phút
- Tài khoản hội viên có **2 ví riêng biệt**:
  - **Ví chính** (tiền nạp qua VietQR hoặc nạp tại quầy): dùng để thanh toán tiền giờ chơi, **mua gói Combo Time** và **gọi đồ ăn/thức uống, sản phẩm dịch vụ tại quán**.
  - **Ví khuyến mãi** (tiền thưởng/tặng từ chương trình khuyến mãi hoặc nhân viên quầy): **chỉ dùng để thanh toán tiền giờ chơi lẻ theo phút**; **không áp dụng** để mua gói Combo Time hay thanh toán đồ ăn/thức uống và không quy đổi thành tiền mặt.
- Khi chơi theo hình thức giờ lẻ thông thường (không dùng gói Combo), hệ thống kiểm tra và trừ tiền **mỗi 1 phút một lần** (đơn giá = giá giờ hiệu lực chia 60), theo thứ tự **ưu tiên trừ Ví khuyến mãi trước → khi Ví khuyến mãi hết mới trừ tiếp vào Ví chính**.
- Khi **tổng số dư (Ví khuyến mãi + Ví chính)** không còn đủ cho 1 phút chơi tiếp theo, hệ thống sẽ **tự động đăng xuất máy** và kết thúc phiên chơi.

### 1.2. Hạng thành viên & Điểm thưởng
- **Cách tích điểm:** Cứ mỗi **1.000đ nạp vào tài khoản** (tại quầy hoặc qua VietQR), hội viên được cộng **1 điểm thưởng**.
- **Bảng hạng thành viên & ưu đãi giảm giá giờ chơi:**
  - **Hạng Đồng:** từ `0` điểm — Giảm **0%** giá giờ chơi.
  - **Hạng Bạc:** từ `500` điểm — Giảm **3%** giá giờ chơi.
  - **Hạng Vàng:** từ `1.500` điểm — Giảm **5%** giá giờ chơi.
  - **Hạng Kim Cương:** từ `3.000` điểm — Giảm **10%** giá giờ chơi.
- **Lưu ý về ưu đãi:**
  - Mức giảm giá theo hạng áp dụng trực tiếp trên **giá giờ tiêu chuẩn của khu vực máy** (không cộng dồn với các bảng giá khuyến mãi theo khung giờ đặc biệt như Giờ Vàng/Đêm).
  - Điểm thưởng dùng để **tích lũy thăng hạng**, hiện tại **chưa hỗ trợ quy đổi điểm thành tiền mặt hay vật phẩm**.

### 1.3. Các nguồn làm giảm số dư tài khoản
1. **Tiền giờ chơi theo phút** khi đang mở phiên chơi (tại quán hoặc từ xa) và không có gói Combo còn hạn (ưu tiên trừ Ví khuyến mãi trước, hết mới trừ Ví chính).
2. **Đặt món ăn/đồ uống tại quán** thanh toán bằng ví (chỉ trừ Ví chính).
3. **Mua gói Combo Time** thanh toán bằng ví (chỉ trừ Ví chính).
4. **Điều chỉnh / Trừ tiền tại quầy** do nhân viên thực hiện khi có sự cố (ví dụ sửa sai giao dịch nạp nhầm trên Ví chính hoặc thu hồi tiền khuyến mãi tặng nhầm trên Ví khuyến mãi) theo quy định tại quầy.

---

## 2. Đăng Nhập & Xác Thực Tài Khoản Web

### Điều kiện sử dụng
- Tài khoản đang ở trạng thái hoạt động bình thường (không bị khóa hoặc cấm).

### Quy trình
- **Đăng nhập thường:** Nhập tên đăng nhập và mật khẩu tại trang Đăng nhập.
- **Đăng nhập Google:** Chọn đăng nhập bằng Google để vào thẳng cổng khách hàng.
- **Đăng xuất web:** Bấm vào ảnh đại diện ở góc trên bên phải → chọn **Đăng xuất**.

### Sự cố thường gặp & Hướng dẫn
- **Không đăng nhập được / Báo tài khoản bị khóa:** Kiểm tra lại tên đăng nhập/mật khẩu; nếu tài khoản bị khóa hoặc quên mật khẩu, liên hệ nhân viên quầy qua Hotline/Zalo/Fanpage để kiểm tra và hỗ trợ mở lại.
- **Tài khoản Google không đổi được email:** Tài khoản đã liên kết Google được hệ thống khóa cố định email để bảo mật, không thể tự đổi email khác.

---

## 3. Hồ Sơ Cá Nhân & Nạp Tiền VietQR

### Quy trình nạp tiền tự động 24/7 qua VietQR
1. Vào mục **Hồ sơ cá nhân** → bấm **`+ Nạp Giờ Chơi`** tại khung Ví điện tử.
2. Chọn mệnh giá gợi ý (`50.000đ`, `100.000đ`, `200.000đ`, `500.000đ`) hoặc chuyển khoản số tiền bất kỳ lớn hơn `0đ`.
3. Quét mã **VietQR** bằng ứng dụng ngân hàng.
4. **Nội dung chuyển khoản bắt buộc:** `NEXUS <Mã hội viên>` (ví dụ `NEXUS 12`; hệ thống cũng nhận diện được `NEXUS12`, `NEXUS-12`, `NEXUS_12`).
5. Tiền sẽ tự động cộng vào ví ngay khi ngân hàng xác nhận thành công.

### Quy định nạp & rút tiền
- **Nạp tại quầy:** Tối thiểu **10.000đ**, tối đa **100.000.000đ** mỗi lần.
- **Nạp qua VietQR:** Hệ thống tự động ghi nhận mọi khoản chuyển hợp lệ **lớn hơn 0đ** nếu đúng số tài khoản và đúng cú pháp nội dung.
- **Rút / Trừ tiền:** Khách hàng **không tự rút tiền mặt online** trên web. Nghiệp vụ trừ tiền tại quầy chỉ do nhân viên thực hiện (tối thiểu 1.000đ, bắt buộc có lý do) để xử lý sửa sai giao dịch hoặc hỗ trợ trực tiếp tại quầy.

### Sự cố thường gặp & Hướng dẫn
- **Chuyển khoản xong nhưng chưa thấy cộng tiền:**
  1. Kiểm tra lại **nội dung chuyển khoản** có đúng cú pháp `NEXUS <Mã hội viên>` hay không. Nếu thiếu hoặc sai mã hội viên, hệ thống tự động sẽ không nhận diện được.
  2. Nếu chuyển sai nội dung hoặc chờ quá vài phút chưa thấy tiền vào: **chụp ảnh biên lai chuyển khoản** và gửi qua nút **"Hỗ Trợ & Đánh Giá"** hoặc liên hệ Hotline/Zalo quầy để nhân viên đối soát và cộng bù thủ công.
- **Mã QR không tải được:** Chuyển khoản thủ công theo số tài khoản ngân hàng hiển thị ngay bên dưới khung QR kèm đúng nội dung `NEXUS <Mã hội viên>`.

---

## 4. Chơi Trực Tiếp Tại Quán (LOCAL) & Widget Phiên Thuê

### Cách bắt đầu chơi tại quán
1. Ngồi vào máy trạm đang trống tại quán.
2. Đăng nhập **tên đăng nhập và mật khẩu hội viên** trực tiếp trên màn hình khóa của máy trạm (hoặc báo nhân viên quầy mở máy giúp).
3. Hệ thống kiểm tra số dư ví (đủ ít nhất 1 phút chơi) hoặc gói Combo còn hạn → mở khóa màn hình để bạn sử dụng.

### Cách dùng Widget nổi máy trạm để gọi đồ ăn / kết thúc phiên
- Khi bạn đang có phiên chơi hoạt động (tại quán hoặc từ xa), chỉ cần mở trang web khách hàng trên **trình duyệt máy trạm**(đăng nhập cùng tài khoản hội viên):
  - **Widget phiên thuê máy** sẽ **tự động xuất hiện** ở góc dưới bên phải màn hình.
  - Bấm mở Widget để xem máy đang ngồi, thời gian còn lại, số dư hiện tại, hoặc bấm **"Kết thúc phiên thuê"** để đăng xuất máy từ xa.
  - Khi đang ngồi máy tại quán, bạn có thể vào mục **Gọi món F&B** ngay trên điện thoại để đặt đồ ăn/nước uống mang tới tận máy.

---

## 5. Thuê Máy Từ Xa (Moonlight Remote)

### Điều kiện sử dụng
- **Tài khoản:** Không có phiên chơi nào khác đang chạy trên máy khác.
- **Số dư:** Có gói Combo Time còn hạn áp dụng cho khu vực máy đó, **HOẶC** số dư ví đủ ít nhất **1 phút chơi**.
- **Máy trạm:** Máy đang sẵn sàng trực tuyến, hỗ trợ thuê từ xa và có bảng giá thuê từ xa.
- **Ứng dụng Moonlight:** Cần cài sẵn ứng dụng **Moonlight Game Streaming** trên thiết bị của bạn:
  - Laptop/PC: tải tại trang chủ `moonlight-stream.org`.

### Quy trình thuê máy từ xa
1. Vào mục **Thuê máy từ xa** → chọn máy đang sẵn sàng.
2. Hệ thống giữ chỗ máy trong tối đa **5 phút (300 giây)** và hiển thị **địa chỉ IPv6** của máy trạm.
3. Sao chép địa chỉ IPv6 → mở app **Moonlight** → bấm dấu **`+`** → dán địa chỉ IPv6 vừa sao chép.
4. Khi máy trạm nhận diện được thiết bị Moonlight, màn hình web chuyển sang ô nhập **mã PIN 4 chữ số** (xem mã PIN hiển thị trên ứng dụng Moonlight).
5. Nhập đúng 4 chữ số PIN và xác nhận → kết nối hoàn tất và bắt đầu chơi.

### Cách hủy ghép nối hoặc kết thúc phiên thuê
- **Đang ở bước chờ ghép nối (chưa nhập PIN xong):** Đóng cửa sổ ghép nối trên web → hệ thống tự hủy giữ chỗ và trả máy lại trạng thái trống (không tính phí).
- **Đã vào chơi:** Mở **Widget phiên thuê máy** ở góc dưới bên phải → bấm **"Kết thúc phiên thuê (Logout)"** và xác nhận để đăng xuất máy trạm và ngừng tính tiền.

### Cơ chế mất kết nối khi đang chơi
- **Nếu máy trạm ở quán bị rớt mạng/sập nguồn:**
  - Hệ thống chờ tối đa **15 giây** để máy kết nối lại.
  - Nếu quá 15 giây máy vẫn mất kết nối: hệ thống tự động đóng phiên, chỉ tính tiền đến phút đã chơi gần nhất và giải phóng tài khoản của bạn.
- **Nếu thiết bị Moonlight/mạng nhà bạn bị rớt mạng (máy ở quán vẫn hoạt động):**
  - Hệ thống **không tự tạm dừng hay tự ngắt phiên**, nên tiền giờ vẫn tiếp tục tính mỗi phút.
  - Hãy kết nối lại mạng (4G/Wi-Fi), vào trang web và bấm **"Kết thúc phiên thuê (Logout)"** trên Widget nổi để ngừng tính tiền, hoặc liên hệ ngay Hotline/Discord quầy nhờ đăng xuất giúp.

### Sự cố thường gặp & Hướng dẫn
- **Mạng nhà / 4G không có IPv6 (chờ mãi không thấy bước nhập PIN):**
  - Kết nối từ xa yêu cầu mạng phía khách hàng có hỗ trợ **IPv6** (một số Wi-Fi cũ hoặc SIM 4G mặc định chưa bật IPv6).
  - **Cách xử lý:** Chuyển sang mạng Wi-Fi/4G khác có IPv6, bật IPv6 trong cài đặt router/thiết bị (hoặc bật công cụ hỗ trợ IPv6 như Cloudflare WARP). Nếu vẫn không được, hãy đóng cửa sổ ghép nối để hủy giữ chỗ (không mất tiền) và liên hệ hỗ trợ.
- **"Hội viên đang có một phiên sử dụng máy khác":** Mở Widget nổi ở góc dưới phải để kết thúc phiên cũ trước khi thuê máy mới.
- **Hết thời gian chờ ghép nối (quá 5 phút):** Đóng cửa sổ và bấm thuê lại để tạo lượt ghép nối mới.

---

## 6. Kho Game

### Điều kiện & Quy trình
- Khách hàng đã đăng nhập có thể tìm kiếm game, lọc theo thể loại và xem danh sách máy hỗ trợ.
- **Nếu đang có phiên thuê máy:** Có thể bấm khởi chạy game trực tiếp lên máy đang thuê.
- **Nếu chưa thuê máy:** Bấm chọn máy hỗ trợ để chuyển nhanh sang trang **Thuê máy từ xa** với máy đó được chọn sẵn.

### Sự cố thường gặp & Hướng dẫn
- **Không bấm mở game trực tiếp được:** Bạn chưa có phiên thuê máy nào đang chạy — hãy thuê máy hoặc đăng nhập máy trước.

---

## 7. Gói Combo Time

### Điều kiện sử dụng
- **Tài khoản:** Phải là hội viên đang hoạt động (khách vãng lai không mua được Combo).
- **Khung giờ mua:** Một số gói Combo chỉ mở bán trong khung giờ quy định (ví dụ gói đêm, gói sáng); ngoài khung giờ hệ thống sẽ từ chối bán.
- **Số dư:** Số dư **Ví chính** phải đủ thanh toán toàn bộ giá gói Combo (không sử dụng Ví khuyến mãi để mua gói Combo).
- **Giới hạn khu vực máy:** Mỗi gói Combo chỉ dùng được cho các máy thuộc khu vực có cấp độ **bằng hoặc thấp hơn** hạng khu vực mà gói cho phép (ví dụ gói khu Thường không kích hoạt được lên máy khu VIP/Stream cao cấp hơn).

### Cơ chế hoạt động quan trọng của Combo Time
1. **Cách tính thời gian:** Thời lượng gói Combo **đếm ngược liên tục theo đồng hồ thực tế** kể từ thời điểm mua (ví dụ mua gói 3 tiếng lúc 14:00 sẽ hết hạn lúc 17:00), **không bảo lưu/tạm dừng** nếu bạn tắt máy hoặc đăng xuất giữa chừng.
2. **Mua nối tiếp:** Nếu mua thêm gói Combo khi đang có gói Combo còn hạn, thời lượng mới sẽ được **cộng nối tiếp** vào thời điểm hết hạn hiện tại.
3. **Phạm vi sử dụng:** Dùng được cho **cả chơi tại quán lẫn thuê máy từ xa (Moonlight)** miễn là máy trạm thuộc hạng khu vực được gói hỗ trợ.
4. **Khi hết giờ Combo:**
   - Hệ thống **không tự động đăng xuất ngay nếu Ví khuyến mãi hoặc Ví chính của bạn vẫn còn đủ tiền cho ít nhất 1 phút chơi**.
   - Ngay khi hết giờ Combo, phiên chơi **tự động chuyển sang tính tiền theo phút** (ưu tiên trừ Ví khuyến mãi trước, hết mới trừ Ví chính). Chỉ khi tổng số dư không đủ cho 1 phút tiếp theo thì máy mới tự động đăng xuất.
5. **Kết thúc sớm:** Nếu bạn chủ động kết thúc sớm gói Combo, gói sẽ hết hiệu lực ngay lập tức và **không hoàn tiền phần thời gian chưa sử dụng**.

### Sự cố thường gặp & Hướng dẫn
- **Không kích hoạt được gói Combo lên máy muốn ngồi:** Kiểm tra máy đó có đang trống không và hạng khu vực của máy có vượt quá phạm vi hỗ trợ của gói Combo không.

---

## 8. Gọi Món F&B

### Điều kiện sử dụng (Bắt buộc)
- **Phải đang có phiên chơi TẠI QUÁN:** Dịch vụ ăn uống chỉ phục vụ trực tiếp tại quán.
- **Không hỗ trợ khi thuê máy từ xa:** Nếu bạn đang trong phiên thuê máy từ xa (Moonlight), hệ thống sẽ chặn không cho đặt món.
- **Nếu thanh toán bằng ví:** Số dư **Ví chính** phải đủ tổng tiền đơn hàng (không sử dụng Ví khuyến mãi để thanh toán đồ ăn/thức uống; không bắt buộc có sẵn tiền trong ví nếu chọn thanh toán tại quầy).

### Quy trình
1. Vào mục **Gọi món F&B** (trên máy trạm hoặc điện thoại) → chọn món → thêm vào giỏ hàng → chọn thanh toán (Ví hoặc Tiền mặt nếu hỗ trợ) và đặt đơn.
2. Theo dõi trạng thái đơn cập nhật trực tiếp: *Chờ tiếp nhận → Đang chuẩn bị → Đã giao → Hoàn tất*.
3. **Tự hủy đơn:** Bạn chỉ tự hủy được khi đơn vẫn đang ở trạng thái **Chờ tiếp nhận** (bếp chưa làm) và chưa thu tiền mặt. Nếu đã thanh toán qua ví, tiền sẽ tự động hoàn lại vào ví ngay khi hủy.
4. **Báo cáo sự cố đơn hàng:** Bấm nút báo cáo sự cố ngay trên thẻ đơn hàng nếu thiếu món hoặc nhầm món.

### Sự cố thường gặp & Hướng dẫn
- **Bị chặn không đặt được món:** Kiểm tra lại bạn đã đăng nhập ngồi máy tại quán chưa; nếu đang thuê máy từ xa ở nhà thì không thể đặt dịch vụ F&B.
- **Không tự hủy được đơn:** Bếp đã tiếp nhận chuẩn bị món hoặc đơn đã thu tiền mặt. Hãy bấm **"Hỗ Trợ & Đánh Giá"** hoặc báo trực tiếp nhân viên quầy để được hỗ trợ.

---

## 9. Hỗ Trợ, Đánh Giá & Thông Báo

- Bấm **"Hỗ Trợ & Đánh Giá"** trên thanh trên cùng để gửi yêu cầu **Hỗ trợ kỹ thuật máy**, **Khiếu nại đơn hàng**, hoặc **Góp ý/Đánh giá**, đồng thời theo dõi trạng thái nhân viên xử lý.
- Thông báo bảo trì, khuyến mãi từ quán sẽ hiển thị ở thanh thông báo đầu trang.

---

## 10. Giới Hạn Hệ Thống Hiện Tại (AI Cần Lưu Ý)

1. **Chưa có màn hình Xem Lịch Sử Giao Dịch Tài Chính cho Khách Hàng:**
   - Khách hàng hiện chỉ xem được **Số dư ví & điểm thưởng** (trang Hồ sơ), **Lịch sử đơn F&B** (trang Gọi món F&B), và **Lịch sử gói Combo** (trang Gói Combo Time).
   - Nếu khách hỏi xem chi tiết từng lần nạp tiền / trừ tiền giờ chơi: **hướng dẫn khách liên hệ nhân viên quầy để tra cứu trên sổ cái giúp**.
2. **Không tự động ngắt phiên khi rớt mạng ở nhà (Moonlight):**
   - Nếu khách rớt mạng phía người dùng, cần nhắc khách kết nối lại để bấm **Kết thúc phiên thuê** trên Widget nổi hoặc báo quầy hỗ trợ đăng xuất máy ngay để tránh bị trừ tiền oan.
