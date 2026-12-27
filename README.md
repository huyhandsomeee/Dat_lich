# Tiệm Tóc Mộc

Website đặt lịch cắt tóc gồm hai phần riêng: frontend React cho khách và admin, backend Express cung cấp API, MongoDB lưu dữ liệu thông qua Mongoose.

## Cấu trúc dự án

```text
tiem-toc-moc/
├─ frontend/                 # React + TypeScript + Vite
│  ├─ src/                   # Giao diện khách và trang /admin
│  ├─ index.html
│  ├─ vite.config.ts         # Proxy /api sang backend:4000
│  ├─ .env.example           # API URL nếu frontend/backend tách domain
│  └─ package.json
├─ backend/                  # Express + TypeScript + Mongoose
│  ├─ src/
│  │  ├─ index.ts            # API, booking, admin, SePay webhook
│  │  ├─ models.ts           # MongoDB models
│  │  └─ seed.ts             # Dịch vụ, thợ và admin mẫu
│  ├─ .env.example           # Mẫu cấu hình backend
│  ├─ tsconfig.json
│  └─ package.json
├─ docker-compose.yml        # MongoDB local
└─ package.json              # npm workspaces và lệnh chạy chung
```

## Yêu cầu cài đặt

- Node.js 22.12 trở lên và npm (khuyến nghị Node.js 24 LTS).
- Docker Desktop để chạy MongoDB local. Có thể thay bằng MongoDB đã cài sẵn hoặc MongoDB Atlas.

Trước khi public, xem [checklist triển khai và giới hạn kiểm thử](DEPLOY_CHECKLIST.md). Hướng dẫn lọc lịch, tự cập nhật và quản lý dịch vụ tại [hướng dẫn admin](ADMIN_GUIDE.md). Chạy `npm test` với MongoDB local để kiểm tra API trên database test riêng; `npm run test:e2e` kiểm tra admin trong Chromium trên database và cổng riêng.

Kiểm tra Node.js và npm trong PowerShell:

```powershell
node --version
npm --version
```

## Cài đặt lần đầu trên Windows

Mở PowerShell tại thư mục gốc dự án (`E:\Project`) và chạy:

```powershell
npm install
if (-not (Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
docker compose up -d db
npm run db:seed
npm run dev
```

`npm install` cài dependency cho cả hai workspace. `Copy-Item` tạo cấu hình riêng cho backend; frontend không cần `.env` khi chạy local vì Vite proxy `/api` sang `localhost:4000`.

Mở các địa chỉ:

- Website khách: [http://localhost:5173](http://localhost:5173)
- Trang admin: [http://localhost:5173/admin](http://localhost:5173/admin)
- API health: [http://localhost:4000/api/health](http://localhost:4000/api/health)

## Cấu hình backend

Mở `backend\.env` và sửa các giá trị phù hợp:

```env
MONGODB_URI="mongodb://127.0.0.1:27017/tiemtocmoc"
PORT=4000
JWT_SECRET="thay-bang-chuoi-bi-mat-dai-va-ngau-nhien"
ADMIN_EMAIL="admin@tiemtocmoc.vn"
ADMIN_PASSWORD="DoiMatKhau123!"
SHOP_NAME="Tiệm Tóc Mộc"
SHOP_ADDRESS="244, Cụm 5, Tân Lập, Đan Phượng, Hà Nội"
SHOP_PHONE="090 123 4567"
SEPAY_BANK_ACCOUNT=""
SEPAY_BANK=""
SEPAY_WEBHOOK_TOKEN=""
```

Đổi `ADMIN_PASSWORD` trước khi chạy seed. Admin mặc định với cấu hình mẫu là `admin@tiemtocmoc.vn` / `DoiMatKhau123!`. Seed chỉ tạo admin khi email chưa tồn tại; nếu đổi mật khẩu sau lần seed đầu tiên, cần đổi mật khẩu trong MongoDB hoặc xóa tài khoản admin rồi seed lại.

## Chạy riêng frontend hoặc backend

Chạy backend và MongoDB:

```powershell
docker compose up -d db
npm run dev:backend
```

Chạy frontend trong một cửa sổ PowerShell khác:

```powershell
npm run dev:frontend
```

Hoặc chạy cả hai bằng `npm run dev` sau khi MongoDB đã hoạt động.

## Các lệnh thường dùng

```powershell
npm run build       # Build frontend và kiểm tra kiểu TypeScript backend
npm run db:seed     # Tạo dữ liệu dịch vụ, thợ và admin mẫu
npm run start:backend
docker compose down
```

`docker compose down` dừng MongoDB nhưng giữ dữ liệu trong volume. Muốn xóa dữ liệu local hoàn toàn, dùng `docker compose down -v`.

## SePay

Để hiện mã QR chuyển khoản, cấu hình `SEPAY_BANK_ACCOUNT` và `SEPAY_BANK` trong `backend\.env`. Tạo webhook SePay trỏ tới:

```text
https://<api-domain>/api/payments/sepay/webhook
```

Đặt `SEPAY_WEBHOOK_TOKEN` và cấu hình header `Authorization: Bearer <token>` giống nhau ở SePay. Nội dung chuyển khoản cần có mã lịch dạng `MOC...` mà trang xác nhận hiển thị. Hãy thử webhook và thanh toán sandbox trước khi dùng tài khoản production.

## Triển khai production

1. Deploy frontend `frontend/` lên Vercel hoặc Cloudflare Pages.
2. Deploy backend `backend/` lên dịch vụ Node.js; start command là `npm run start --workspace @moc/backend` từ root workspace.
3. Tạo MongoDB Atlas database và đặt URI vào `MONGODB_URI` của backend hosting.
4. Đặt `JWT_SECRET`, thông tin admin, thông tin cửa hàng và cấu hình SePay trong biến môi trường của backend; không đưa `backend/.env` lên Git.
5. Đặt `WEB_ORIGIN` bằng domain frontend để giới hạn CORS. Nếu frontend và backend tách domain, tạo `frontend/.env.production` với `VITE_API_BASE_URL=https://<api-domain>` rồi build frontend lại.
6. Gắn webhook SePay tới API domain production và kiểm tra giao dịch thử.

## Nếu gặp lỗi

- **Không kết nối được MongoDB:** kiểm tra Docker Desktop đang chạy, sau đó chạy `docker compose up -d db`. Xem trạng thái bằng `docker compose ps`.
- **Port 4000 hoặc 5173 đang bận:** tắt tiến trình đang dùng port hoặc đổi `PORT` cho backend và cập nhật proxy trong `frontend/vite.config.ts`.
- **Không đăng nhập được admin:** kiểm tra `ADMIN_EMAIL` và `ADMIN_PASSWORD` trong `backend/.env`, rồi chạy `npm run db:seed`. Seed không ghi đè tài khoản đã tồn tại.
- **Không thấy QR:** kiểm tra `SEPAY_BANK_ACCOUNT` và `SEPAY_BANK`; thiếu hai giá trị này thì lịch vẫn tạo được nhưng không có QR.
- **`npm install` không chạy được:** kiểm tra kết nối mạng tới npm registry rồi chạy lại ở thư mục gốc dự án.
