# Optical FAQ Templates

Ứng dụng web nhỏ giúp cửa hàng kính tìm kiếm, sao chép và quản lý các mẫu trả lời khách hàng. Giao diện được viết bằng HTML/CSS/JavaScript thuần; Supabase cung cấp PostgreSQL, Data API và đăng nhập quản trị.

## Tính năng

- Tìm theo tiêu đề, tag hoặc nội dung; lọc nhanh theo tag.
- Sao chép câu trả lời, phím `/` để tìm và `Enter` để sao chép kết quả đầu tiên.
- Lưu danh sách dùng gần đây và giao diện sáng/tối trên thiết bị.
- Dữ liệu FAQ dùng chung được đọc từ Supabase.
- Quản trị viên đăng nhập để thêm, sửa và xóa mẫu.
- Row Level Security (RLS): khách chỉ được đọc, tài khoản đã đăng nhập mới được ghi.

## Khởi tạo lần đầu

### 1. Tạo dự án Supabase

1. Đăng nhập [Supabase](https://supabase.com/dashboard) và chọn **New project**.
2. Chờ dự án được khởi tạo, mở **SQL Editor**.
3. Chạy toàn bộ nội dung file `supabase/schema.sql`.
4. Chạy toàn bộ nội dung file `supabase/seed.sql` để nhập dữ liệu hiện có. Seed dùng `upsert`, vì vậy có thể chạy lại mà không tạo bản ghi trùng ID.

### 2. Tạo tài khoản quản trị

Trong Supabase Dashboard, vào **Authentication → Users → Add user**, tạo user bằng email và password. Không cần bật đăng ký công khai trên website.

> Policy hiện tại cho phép mọi user Supabase đã đăng nhập quản lý FAQ. Chỉ tạo tài khoản cho người được phép quản trị dự án.

### 3. Cấu hình frontend

Mở **Project Settings → API** trong Supabase và sửa `config.js`:

```js
window.APP_CONFIG = {
  supabaseUrl: "https://YOUR_PROJECT_ID.supabase.co",
  supabasePublishableKey: "YOUR_PUBLISHABLE_OR_ANON_KEY",
};
```

Publishable key (hoặc anon key của dự án cũ) được thiết kế để dùng trên trình duyệt và được bảo vệ bởi RLS. **Không bao giờ** đưa `service_role` key hoặc secret key vào `config.js`.

### 4. Chạy dự án

Dự án không cần build. Từ thư mục dự án, chạy một static server:

```bash
python3 -m http.server 8000
```

Mở <http://localhost:8000>. Dữ liệu FAQ hiển thị công khai; chọn **Admin Sign In** để đăng nhập, sau đó chọn **Edit Mode** để quản lý dữ liệu.

Không nên mở trực tiếp `index.html` bằng URL `file://`, vì một số tính năng trình duyệt và request tới Supabase có thể không hoạt động đúng.

## Cấu trúc dự án

```text
.
├── index.html              # Giao diện
├── style.css               # Style và responsive layout
├── app.js                  # UI, Auth và truy vấn Supabase
├── config.js               # URL + publishable key của Supabase
├── faq.json                # Dữ liệu JSON cũ, giữ để đối chiếu/backup
└── supabase/
    ├── schema.sql          # Bảng, trigger, grants và RLS policies
    └── seed.sql            # Dữ liệu chuyển từ faq.json
```

## Triển khai

Đây vẫn là website tĩnh nên có thể deploy lên GitHub Pages, Netlify, Vercel hoặc dịch vụ static hosting khác. Cần deploy cả `config.js`. Nếu Supabase Auth yêu cầu cấu hình URL cho phương thức đăng nhập khác trong tương lai, thêm domain production tại **Authentication → URL Configuration**.

## Ghi chú bảo mật

- RLS phải luôn được bật; `schema.sql` đã thực hiện việc này.
- Không dùng service-role/secret key ở frontend.
- `Recent` và theme vẫn dùng `localStorage`; FAQ không còn được thêm/sửa/xóa trong `localStorage`.
- Nếu cần nhiều cấp quyền (ví dụ editor/admin), nên thêm bảng role và siết policy trước khi mở đăng ký user.

## Tài liệu tham khảo

- [Supabase JavaScript client](https://supabase.com/docs/reference/javascript/installing)
- [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Securing the Data API](https://supabase.com/docs/guides/api/securing-your-api)
