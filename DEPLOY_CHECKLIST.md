# Kiểm tra trước khi triển khai

## Kết quả kiểm tra local

- `npm run build`: frontend production build và backend TypeScript.
- `npm test`: API thật qua HTTP và MongoDB local, database tạm `moc_validation_test_<timestamp>`, tự xóa database test sau khi chạy.
- `npm run test:e2e`: chạy Chromium với frontend/API thật, database tạm riêng và cổng riêng; cần `npx playwright install chromium` lần đầu. Phạm vi và kết quả thực tế được báo sau mỗi lần chạy, không suy ra từ việc đã thêm test.
- `npm audit`: kiểm tra dependency theo cơ sở advisory tại thời điểm chạy; không phải cam kết không còn lỗi bảo mật.
- Test không dùng database trong `.env` và không gọi SePay thật.

## Quy ước validation hiện tại

| Trường | Quy tắc |
| --- | --- |
| Họ tên khách | Trim, 2–80 ký tự, chữ Unicode và dấu cách/chấm/gạch nối/nháy |
| Số điện thoại | Số di động Việt Nam, 10 chữ số đầu 03/05/07/08/09; nhận +84 và chuẩn hóa về 0 |
| Ngày / giờ | Ngày hợp lệ, thời điểm tương lai theo Asia/Ho_Chi_Minh; giờ do API cung cấp, trong 09:00–20:00 theo thời lượng |
| Ghi chú | Trim, tối đa 500 ký tự |
| Email admin | Trim, lowercase, email hợp lệ, tối đa 254 ký tự |
| Mật khẩu đăng nhập | 1–128 ký tự; không trim mật khẩu |
| Tên dịch vụ | Trim, 2–100 ký tự |
| Mô tả dịch vụ | Trim, tối đa 1000 ký tự |
| Thời lượng | Số nguyên 15–660 phút |
| Giá dịch vụ | Số nguyên 0–100.000.000 VNĐ |
| Thợ | ObjectId hợp lệ, tồn tại, đang hoạt động; null để bỏ gán |
| Trạng thái / phương thức thanh toán | Chỉ nhận các enum được API định nghĩa |

## Bắt buộc trước khi public

- Dùng Node.js 22.12+ (khuyến nghị Node.js 24 LTS). Dependency Mongoose 9 cần runtime mới; không dùng hướng dẫn Node.js 20.0 cũ.
- Cài đầy đủ dependency để build/chạy: backend `start` hiện dùng `tsx` trong devDependencies. Không prune devDependencies trước khi chạy backend nếu chưa chuyển sang build JS.
- `NODE_ENV=production`; `JWT_SECRET` ngẫu nhiên tối thiểu 32 ký tự; `WEB_ORIGIN` chính xác dạng `https://ten-mien.vn`, không dùng `*`.
- Cấu hình `MONGODB_URI` qua secret của hosting. Bật database auth, giới hạn IP/network và backup. Không public cổng 27017.
- Seed production bắt buộc `ADMIN_EMAIL` và mật khẩu không mặc định, tối thiểu 12 ký tự. Seed KHÔNG đổi mật khẩu admin đã tồn tại: phải thay tài khoản/mật khẩu cũ trước khi public.
- `VITE_API_BASE_URL=https://api.ten-mien.vn` khi frontend/backend tách domain. Build lại sau khi đổi biến môi trường frontend.
- Hosting frontend cần SPA rewrite `/admin` và `/thong-tin` về `/index.html`; kiểm tra reload trực tiếp các đường dẫn này.
- Bật HTTPS ở frontend và API. Kiểm tra CORS bằng domain thật.
- Địa chỉ mặc định và cấu hình local đã đổi sang `244, Cụm 5, Tân Lập, Đan Phượng, Hà Nội`. Google Maps dùng link tìm kiếm theo địa chỉ, chưa xác minh được pin/Place ID cụ thể. Hosting có `SHOP_ADDRESS` cũ phải sửa biến môi trường rồi restart backend. Vẫn cần chốt tên, số điện thoại và giờ mở cửa thật; nếu giao diện hiển thị 08:30–21:00 thì lưu ý giờ nhận lịch API hiện là 09:00–20:00.
- Thanh toán online chỉ dùng khi đủ `SEPAY_BANK_ACCOUNT`, `SEPAY_BANK`, `SEPAY_WEBHOOK_TOKEN`. Xác minh cơ chế/header webhook của tài khoản SePay thực tế tương thích với API hiện tại (Bearer).
- Với reverse proxy, cấu hình trust proxy phù hợp đúng topology trước khi bật public. Rate limiter hiện dùng bộ nhớ từng tiến trình; nhiều instance cần shared store hoặc rate limiting tại gateway.

## Các phần chưa đủ bằng chứng để coi là production-ready

1. Đã chạy browser E2E Chromium desktop/mobile cho đăng nhập, lịch sắp tới/theo ngày/tất cả, đặt lịch từ khách rồi tự cập nhật admin, xác nhận hủy/khôi phục/thu tiền mặt, sửa/ẩn dịch vụ, lỗi mạng, hết phiên, stale response, địa chỉ/Google Maps/giới thiệu. Cần tiếp tục kiểm tra Safari/Firefox và thiết bị thật. Admin đã bỏ phần thợ theo yêu cầu; dữ liệu tham chiếu cũ không bị xóa.
2. Chưa chạy giao dịch SePay/sandbox thật; chưa xác minh callback thực tế, retry, đối soát tài khoản ngân hàng và hoàn tiền.
3. Thu tiền và cập nhật lịch hiện ghi nhiều document, chưa có transaction bao phủ. Hai admin cùng thu tiền hoặc webhook đua với thu tiền mặt cần xử lý atomic/idempotency trước khi dùng thanh toán production. Test hiện chỉ xác nhận thu tiền lặp tuần tự không tạo bản ghi trùng.
4. Hủy/khôi phục lịch song song và lỗi DB giữa chừng cần thêm transaction/kiểm soát phiên bản; chưa được stress/fault-injection test.
5. Theo yêu cầu hiện tại, admin không có phần phân thợ; khóa lịch vẫn toàn tiệm (một lịch tại một thời điểm), không phải công suất nhiều ghế. Nếu sau này nhận nhiều khách song song thì cần thiết kế lại công suất/khóa lịch.
6. Trang kiểm kê hiện lấy tổng hợp riêng theo ngày hẹn, độc lập với tìm kiếm/phân trang; lịch đã hủy nhưng đã trả tiền được cảnh báo riêng. Đây vẫn không phải sổ kế toán hay báo cáo tiền thực nhận/hoàn tiền theo ngày giao dịch. Không dùng để quyết toán trước khi hoàn thiện nghiệp vụ này.
7. JWT đang lưu localStorage; cần cân nhắc cookie HttpOnly và CSP cho hệ thống public, cùng cơ chế đổi mật khẩu/revoke phiên.

## Chạy lại

```sh
docker compose up -d db
npm install
npm run build
npm test
npm audit
```

Không chạy `docker compose down -v` trên dữ liệu cần giữ. Test tự tạo/xóa database riêng, không cần xóa volume.
