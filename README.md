# Soạn đề cùng trợ lý AI (ai.khaothihaian.vn)

Giao diện cho giáo viên THPT Hải An: lập ma trận, soạn câu hỏi, nhờ trợ lý AI (Gemini), tổ chuyên môn duyệt, xuất tệp để nhập vào Moodle.

- Giao diện (thư mục này) chạy trên GitHub Pages. Dữ liệu và khóa Gemini nằm ở Google Apps Script + Google Sheet, không nằm trong kho này.
- `config.js` chỉ chứa Client ID và địa chỉ Apps Script, là thông tin công khai. Không bao giờ đặt khóa bí mật, danh sách học sinh hay đề thi thật vào kho.
- Chạy thử trên máy: `python3 -m http.server 8080` rồi mở http://localhost:8080 (địa chỉ này đã được cho phép trong Google Cloud).
