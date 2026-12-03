# 📜 Personal Wallet — Changelog

บันทึกประวัติการพัฒนาและการเปลี่ยนแปลงในแต่ละเวอร์ชันของแอป **Personal Wallet**

## [v2.8.1-public] — 2026-12-03 (Current Version)
### ✨ Improved
- **ค่าเริ่มต้นซ่อนข้อมูลทุกหัวข้อแบบพับ/กาง (All Collapsible Sections Default Collapsed):**
  - ตั้งค่าเริ่มต้นให้ทุกหัวข้อแบบกดเลื่อนเปิด/ปิด (ทั้งหน้าจดบัญชี, หน้าสรุปยอด, หน้าทรัพย์สิน และหน้าสำรองข้อมูล/ตั้งค่า) ซ่อนข้อมูลไว้ทั้งหมดตั้งแต่เปิดแอป (ยกเว้นกรณีผู้ใช้กดกางค้างไว้ซึ่งระบบจะจำสถานะให้ และหากกดรีเซ็ตจะกลับไปซ่อนทั้งหมด)
- อัปเดต Service Worker cache เป็น `personal-wallet-v2.8.1-public`

## [v2.8-public] — 2026-12-03
### ✨ Added & Improved
- **รายการจ่ายประจำหลายความถี่ (Daily / Weekly / Monthly Recurring Bills):**
  - เปลี่ยนชื่อหัวข้อและฟอร์มจาก "รายจ่ายประจำทุกเดือน" เป็น **"รายการจ่ายประจำ"** พร้อมตัวเลือกความถี่ **รายวัน / รายสัปดาห์ / รายเดือน**
  - สลับช่องกรอกอัตโนมัติตามความถี่ที่เลือก:
    - **รายวัน:** กรอกยอดเงินต่อวัน ซ่อนช่องเลือกวัน และตั้งรอบบิลถัดไปเป็นวันพรุ่งนี้อัตโนมัติ
    - **รายสัปดาห์:** กรอกยอดเงินต่อสัปดาห์ แสดงตัวเลือกวันจันทร์–อาทิตย์ และคำนวณรอบบิลถัดไปตามวันนั้นอัตโนมัติ
    - **รายเดือน:** กรอกยอดเงินต่อเดือนและวันตัดรอบ 1–31 ตามเดิม
  - คำนวณจำนวนครั้งและยอดเงินรอจ่ายที่เหลือในเดือนปัจจุบันตามปฏิทินจริง เพื่อนำไปหักออกจาก **Safe-to-Spend** อัตโนมัติ
- **แยกยอด "เงินยกยอดจากเดือนก่อน" ในข้อความสรุป AI (หัวข้อ 2):**
  - เพิ่มบรรทัด `• เงินยกยอดจากเดือนก่อน` ในหัวข้อ 2 (สภาพคล่องและเงินเหลือใช้จริงเดือนนี้) ของฟังก์ชัน `buildDynamicFinancialSummaryText()` เพื่อแยกเงินก้อนยกยอดออกจากกระแสเงินสดเฉพาะเดือนปัจจุบันอย่างชัดเจน
- **เพิ่มเอกสาร `UI_MAP.md` และ `KNOWN_ISSUES.md`** สำหรับใช้อ้างอิงการพัฒนาในอนาคต
- อัปเดตเวอร์ชันและ Service Worker cache เป็น `personal-wallet-v2.8-public`

## [v2.7-public] — 2026-11-26
### ✨ Added & Improved
- เพิ่มปุ่มลัด 3 ปุ่มต่อประเภท รายจ่าย/รายรับ/โอนเงิน รวม 9 ปุ่ม พร้อมตัวเลือกแสดง/ซ่อนจากหน้าตั้งค่า
- เพิ่มหน้าตั้งค่าปุ่มลัด: ชื่อ, บัญชี, หมวดหมู่, ยอดเงินเริ่มต้น และคำอธิบาย
- เพิ่มปุ่มย่อ/ขยายหัวข้อจัดการหมวดหมู่และ Keyword เสียงพูด และกำหนดสถานะเริ่มต้นแบบย่อ พร้อมจำสถานะที่ผู้ใช้เลือกไว้
- รายการล่าสุดกำหนดจำนวนได้ 3, 5, 10, 15 หรือ 20 รายการ (ค่าเริ่มต้น 3)
- อัปเดต Service Worker cache เป็น `personal-wallet-v2.7-public`

## [v2.4-local] — 2026-11-26
### 🛠 Fixed & Improved
- **Local `file://` Compatibility**: ดักโปรโตคอล `file://` ตอนลงทะเบียน Service Worker ใน `app.js` และกรอง scheme เฉพาะ `http:` / `https:` ใน `sw.js`
- **Version Bump**: อัปเดตเวอร์ชันเป็น `v2.4-local`

## [v2.3-local] — 2026-11-23
### ✨ Added
- **Offline Pure SVG Analytics Dashboard** (Donut Chart, Grouped Bar Chart, Dual Line Trend Chart)
- **Dynamic AI Clipboard Summary** (`copyFinancialSummaryForAI`)

## [v2.2-local]
### ✨ Added
- **Transaction History Manager Modal (`allHistoryModal`)** และ **Add Past / Edit Transaction (`txEditorModal`)**
- **Compact UI & Collapsible Sections**

## [v2.1-local]
### ✨ Added
- **Recurring Bills (`recurringBills`)** หักยอดออกจาก Safe-to-Spend อัตโนมัติ

## [v2.0-local]
### 🚀 Initial Local-First Release
- สถาปัตยกรรม 100% Local Storage + IndexedDB Mirror (`PersonalWalletDB_v2`), ระบบผ่อนชำระ, สั่งจดด้วยเสียง `th-TH`, และ Backup/Restore JSON/CSV
