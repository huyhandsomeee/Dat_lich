# Sử dụng trang quản trị

## Vì sao đã đặt lịch nhưng không thấy?

Phiên bản cũ chỉ tải lịch của ngày đang chọn, mặc định là hôm nay. Ví dụ đang xem ngày 27/12 thì lịch hẹn ngày 28/12 hoặc 29/12 không nằm trong danh sách. Trang cũng chỉ tải lại khi đổi bộ lọc hoặc thao tác, không tự nhận lịch mới.

Phiên bản cập nhật mở mặc định ở **Hôm nay & sắp tới**, hiển thị cả ngày và giờ hẹn. Không cần xóa lịch hoặc seed lại database.

## Xem và tìm lịch

- **Hôm nay & sắp tới:** xem lịch từ ngày hôm nay trở đi, theo giờ Việt Nam.
- **Theo ngày:** chỉ xem ngày được chọn. Dùng khi chuẩn bị ca làm cụ thể.
- **Tất cả ngày:** tìm cả lịch cũ và lịch tương lai.
- Tìm bằng tên khách, số điện thoại hoặc mã lịch. Từ khóa được tìm như văn bản, không phải biểu thức regex.
- Kết hợp lọc trạng thái và thanh toán; dùng phân trang để xem hết kết quả.
- Nếu không có kết quả, kiểm tra phạm vi ngày và xóa các bộ lọc trước khi kết luận mất lịch.

Trang tự làm mới mỗi **15 giây khi đang hiển thị**, làm mới khi quay lại tab và có nút **Làm mới** để tải ngay. Khi mạng lỗi, trang báo lỗi thay vì tự đăng xuất. Chỉ phiên không hợp lệ/hết hạn mới yêu cầu đăng nhập lại.

## Quản lý lịch

- Mở **Chi tiết** để xem ngày hẹn, mã lịch, ghi chú và số điện thoại khách.
- Trang admin không hiển thị phân công thợ theo cấu hình hiện tại. Các tham chiếu nhân sự trong lịch cũ được giữ nguyên, không xóa dữ liệu.
- Cập nhật trạng thái chờ xác nhận/đã xác nhận/hoàn thành/hủy theo lựa chọn trên trang.
- Hủy lịch sẽ giải phóng khung giờ. Khôi phục chỉ thành công nếu khung giờ chưa được người khác đặt.
- Chỉ xác nhận **đã thu tiền mặt** sau khi thực sự nhận tiền; thao tác có bước xác nhận.
- Không sửa số liệu thanh toán bằng cách sửa trực tiếp MongoDB. Hoàn tiền và đối soát giao dịch thật chưa nằm trong luồng quản trị này.

## Dịch vụ và giới thiệu người thợ

- **Dịch vụ:** thêm, sửa tên/mô tả/thời lượng/giá; ẩn hoặc mở lại. Ẩn không xóa lịch sử lịch đã đặt.
- Không có cột phân thợ hay tab quản lý thợ trong admin. Backend giữ tương thích với tham chiếu nhân sự cũ.
- Trang thông tin quán có phần giới thiệu người thợ, không liên quan đến phân công lịch. Có thể thay nội dung bằng tên, ảnh và giới thiệu thật khi cửa hàng cung cấp.
- Dữ liệu mới phải vượt qua validation ở cả form và API; lỗi lưu được hiển thị để sửa hoặc thử lại.

## Hiểu số liệu kiểm kê

Phần tổng hợp luôn thuộc **ngày kiểm kê được chọn**, độc lập với tìm kiếm và trang kết quả của danh sách lịch. Mở rộng phạm vi danh sách sang tất cả ngày không có nghĩa phần tổng hợp là tổng toàn bộ lịch sử.

- Dự kiến: giá trị các lịch chưa hủy của ngày được chọn.
- Đã thanh toán: giá trị lịch có trạng thái đã trả tiền, tách chuyển khoản/tiền mặt/phương thức khác.
- Lịch đã hủy nhưng đã trả tiền vẫn được ghi nhận riêng để theo dõi; không tự coi là đã hoàn tiền.
- Đây là tổng hợp **theo ngày hẹn**, không phải số tiền thực nhận trong ngày, không phải sổ kế toán.
- Doanh thu tháng là tổng payment đã trả theo thời điểm thanh toán trong tháng hiện tại theo giờ Việt Nam.

## Địa chỉ và Google Maps

Địa chỉ hiển thị hiện tại: **244, Cụm 5, Tân Lập, Đan Phượng, Hà Nội**. Nút Google Maps mở tìm kiếm bằng nguyên địa chỉ; chưa có xác nhận Place ID hay tọa độ chính xác của cửa hàng. Khi có link chia sẻ địa điểm thật từ Google Maps, có thể thay link tìm kiếm bằng link đã xác minh.

Backend ưu tiên `SHOP_ADDRESS` trong biến môi trường; địa chỉ local và mẫu cấu hình đã đổi. Nếu hosting còn địa chỉ cũ, cập nhật biến môi trường của hosting rồi restart/redeploy backend. Không cần đổi MongoDB.

## Khi vừa cập nhật code

Nếu frontend/backend đang chạy từ bản cũ, khởi động lại bằng các lệnh tương ứng trong hai terminal đang chạy của bạn, sau đó tải lại trình duyệt:

```sh
npm run dev:backend
npm run dev:frontend
```

Không khởi chạy thêm một bản backend trên cùng cổng nếu bản cũ chưa dừng. Không cần chạy seed, không cần xóa database. Với production cần build/deploy lại cả frontend và backend.

## Kiểm tra tự động

```sh
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

MongoDB local cần chạy ở `127.0.0.1:27017`. API test và browser test dùng database tạm riêng có tiền tố `moc_validation_test_`/`moc_admin_e2e_test_`, không đọc database từ `.env`. Browser test chạy frontend ở cổng `4176` và backend ở cổng tự cấp riêng, không sử dụng server local/dữ liệu thật đang mở.
