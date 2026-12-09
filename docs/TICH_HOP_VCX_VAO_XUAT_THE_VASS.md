# Hướng dẫn gộp VCX thành một tính năng của Xuất thẻ VASS

Dành cho người/AI làm việc trên repo **Xuất thẻ VASS** (`D:\CODE\1.Xuat the VASS\1.Xuat the VASS`, monorepo `apps/api` + `apps/web`).
Nguồn VCX: `D:\CODE\4.Auto VCX`, nhánh **`test`** (bản mới nhất, commit "feat(commission)...").

## 0. Quy tắc bắt buộc
- Làm trên nhánh/staging riêng, **không deploy prod** khi chưa được chủ dự án đồng ý.
- **Không ghi mật khẩu/token vào tài liệu hay chat.** Mật khẩu VCX đang lưu plaintext trong DB (`users.passwordHash`); không copy hàng loạt sang nơi khác.
- Mỗi tài khoản chỉ thấy hoa hồng của chính mình (xem mục 4). Không được làm lộ qua API/log/export.
- Đã có quy tắc dữ liệu: loại xe/đời/model không có trong bảng phí = 0, không đoán (EV tách riêng xe xăng).

## 1. VCX là gì
Công cụ báo phí bảo hiểm vật chất xe (VCX) nhiều hãng, tính phí theo loại xe, giá trị xe, tuổi xe, trừ hoa hồng/chuyên thu ngân hàng ra "giá giảm còn".
- Frontend: React 19 + Vite + Tailwind 4, gần như toàn bộ nằm trong `src/App.tsx` (+ `src/components`, `src/utils`).
- Backend: Express 4 (`server/server.ts`) + SQLite qua **sql.js** (DB nằm trong bộ nhớ, ghi file `server/data/db.sqlite`; `writeDb` xóa và ghi lại toàn bộ bảng).
- Logic dùng chung client/server: `server/commissionForm.ts` (App.tsx import trực tiếp).
- Biến môi trường: `JWT_SECRET`, `PORT`, `ALLOWED_ORIGINS`, `NODE_ENV`, `GEMINI_API_KEY` (tùy chọn, cho phần AI đọc file).

## 2. Cách hoạt động (tóm tắt)
- **Vai trò**: master > admin > client > user. Master quản lý hãng, loại xe, biểu phí, chuyên thu ngân hàng.
- **Biểu phí** (`rates`): theo hãng × loại xe × bậc giá trị × nhóm tuổi; chương trình riêng từng hãng ở `src/utils/insurerPrograms.ts` (DBV, PTI, PVI, Bảo Việt, MIC, Mazda...). Mặc định là xe **mới** (không phải tái tục).
- **Hoa hồng**: bảng `commissions` = mặc định hệ thống (chỉ master sửa). `userCommissions` = hoa hồng riêng từng tài khoản. Báo giá dùng hoa hồng của người đang đăng nhập.
- **Biểu mẫu hoa hồng 2026** (`COMMISSION_FORM_ROWS`): PJICO (khác/taxi/xe xanh), PVI (4 bậc giá trị), Bảo Minh Ninh Bình, Bảo Long (nhóm xe hiệu quả/không), Bảo Việt, DBV Kinh Đô, MIC (thường/EV × 2 bậc), PTI (2 bậc), TASCO, VASS, Liberty. Mỗi dòng có `key` ổn định (cột ẩn trong Excel).
- **Tài khoản mới**: `commissionReady=false`, hoa hồng = 0, API `/api/commissions` trả toàn 0, giao diện ẩn giá và hiện ghi chú cho tới khi tự lưu hoa hồng (ít nhất một hãng > 0).
- **Migration một lần** `applyCommissionDefaultsOnce()` (meta key `commissionDefaults2026`): nạp hoa hồng mặc định mới vào `commissions` và xóa override cũ của các hãng trong form. Chạy một lần mỗi DB.
- API chính (`server/server.ts`): `/api/auth/*`, `/api/users*`, `/api/companies*`, `/api/vehicles*`, `/api/rates`, `/api/commissions*`, `/api/bank-referrals*`, `/api/bonbanh/*` (tra giá xe), `/api/logs`, `/api/sync/*`, `/api/ai/*`.

## 3. Mục tiêu và phương án tích hợp
Mục tiêu: người dùng Xuất thẻ VASS bấm một mục "Báo VCX" trong menu, **không mở domain mới, không đăng nhập lần hai**.

Khuyến nghị làm 3 giai đoạn (mỗi giai đoạn chạy được độc lập):

**Giai đoạn 1 – Chạy VCX như service nội bộ + proxy (nhanh, ít rủi ro)**
1. Copy `server/` của VCX vào `apps/vcx-api/` (hoặc chạy nguyên repo VCX làm process thứ hai, chỉ lắng nghe `127.0.0.1`, ví dụ cổng 5055; **không** public cổng này).
2. Trong `apps/api` thêm route `/api/vcx/*` (sau middleware xác thực JWT của VASS) → proxy sang VCX, kèm header nội bộ định danh người dùng (ví dụ `X-VASS-User-Id`, `X-VASS-Phone`) và một secret nội bộ chung để VCX chỉ tin proxy.
3. Sửa VCX: bỏ trang đăng nhập; middleware xác thực đọc header trên, tìm/tạo user VCX theo **SĐT** (chuẩn hóa: bỏ khoảng trắng, +84→0). Vì vậy **không cần đồng bộ mật khẩu** – mật khẩu chỉ còn một nơi là VASS.
4. Ánh xạ vai trò VASS → VCX (ví dụ MASTER→master, ADMIN→admin, CTV→user) và nhánh (`branchCode`) nếu muốn tách theo nhánh.

**Giai đoạn 2 – Đưa giao diện vào web VASS**
1. Copy `src/App.tsx`, `src/BetaCalculatorForm.tsx`, `src/components/*`, `src/utils/*`, `src/types`, `src/constants` vào `apps/web/src/features/vcx/`; đổi `App` thành `VcxPage`, bỏ màn hình đăng nhập/Navbar riêng, dùng layout VASS (`AppLayout.tsx`) và token của `AuthContext`.
2. Đổi mọi `fetch('/api/...')` thành `/api/vcx/...` (một hàm helper dùng `lib/api.ts` của VASS).
3. Thêm route `/vcx` trong `App.tsx` của web VASS + mục menu; kiểm tra quyền bằng `lib/permissions.ts` (thêm permission `vcx`).
4. **CSS**: VCX dùng Tailwind 4, VASS dùng Tailwind 3. Cách ít rủi ro nhất: build riêng phần VCX (vite lib/chunk với CSS scope trong một container `.vcx-root`) hoặc port class sang Tailwind 3; kiểm tra kỹ không làm vỡ giao diện VASS. `import ... from '../server/commissionForm'` phải chuyển thành file dùng chung trong `features/vcx`.
5. Nên chia nhỏ `App.tsx` (rất lớn) khi port, nhưng đừng đổi logic tính phí.

**Giai đoạn 3 – Hợp nhất dữ liệu (tùy chọn, làm sau)**
Chuyển các bảng VCX (companies, vehicles, rates, commissions, userCommissions, bankReferrals, logs) sang Prisma/PostgreSQL của VASS để bỏ sql.js. Chỉ làm khi giai đoạn 1–2 đã ổn; cần script migrate và kiểm thử đối chiếu giá trước/sau.

## 4. Bảo mật hoa hồng (giữ nguyên khi tích hợp)
- `GET /api/commissions/user/:id` chỉ cho chính chủ hoặc master; `PUT` chỉ chính chủ (không ai sửa hộ, kể cả cấp trên).
- `/api/logs` ẩn `oldValue/newValue` của `UPDATE_COMMISSIONS` người khác.
- Khi proxy: không được cache dùng chung phản hồi `/api/vcx/commissions*` giữa các người dùng; không ghi body hoa hồng vào audit log của VASS.
- Frontend: không có ô chọn tài khoản khác ở tab Hoa hồng.

## 5. Chuyển tài khoản
- Đã chốt: tài khoản VCX được nối với tài khoản VASS **theo SĐT**. Với phương án SSO ở mục 3, không cần chuyển mật khẩu.
- Nếu vẫn muốn nạp tài khoản cũ vào VASS: viết script chạy trên máy chủ, đọc `users` từ `server/data/db.sqlite` (cột `username, name, phone, role, parentId`), chuẩn hóa SĐT, bỏ trùng; tài khoản chưa có ở VASS thì tạo mới và **đặt mật khẩu tạm / buộc đổi**, không in mật khẩu ra log.
- SĐT `0906643381` đang trùng ở 3 tài khoản VCX (`admin`, `master`, `0906643381`) → gộp về một master khi nối.
- Tài khoản test (`qa_local`) không đưa sang.
- Hoa hồng từng tài khoản (`userCommissions`) giữ nguyên theo user; khi gộp, ánh xạ theo SĐT. Tài khoản VASS chưa từng dùng VCX bắt đầu với `commissionReady=false`.

## 6. Triển khai và kiểm thử
1. Làm trên máy/staging; sao lưu `server/data/db.sqlite` trước khi chạy migration.
2. Chạy thử: đăng nhập bằng tài khoản VASS (CTV mới) → vào "Báo VCX" → thấy ghi chú chưa nhập hoa hồng, không thấy giá → tải Excel mẫu (mọi ô = 0) → điền, tải lên, áp dụng → thấy giá.
3. Kiểm tra tài khoản A không đọc được hoa hồng của B qua API (thử gọi trực tiếp `/api/vcx/commissions/user/<id của B>` phải bị 403).
4. Đối chiếu giá một số xe mẫu (xe cá nhân dưới 9 chỗ, EV, taxi, xe tải) giữa VCX cũ và bản tích hợp phải khớp.
5. Khi cutover prod: để domain VCX cũ **redirect** sang `/vcx` trên domain VASS; giữ DB VCX cũ làm bản sao lưu.
6. Không dùng `scripts/deploy_vps.cjs` của VCX (deploy VPS riêng của VCX); dùng quy trình deploy của VASS. Các file `scripts/backup_pc.js` và `scripts/deploy_vps.cjs` của VCX đang chứa mật khẩu VPS dạng chữ – **không copy sang VASS**, nên xóa khỏi git và đổi mật khẩu VPS.

## 7. Việc còn tồn đọng bên VCX
- Server chưa chặn tài khoản `commissionReady=false` lấy dữ liệu giá (hiện chỉ ẩn ở giao diện; `/api/commissions` đã trả 0).
- Cần xác nhận cách hiểu mốc giá trị PVI (500tr/700tr/1 tỷ: nhỏ hơn mốc thì áp bậc đó).
- PJI_STAR không có trong file hoa hồng mới, giữ nguyên.
- Mật khẩu plaintext trong DB nên chuyển sang bcrypt khi gộp (VASS dùng `passwordHash`).
