# 📏 Personal Wallet — Development Rules & Standards

กฎเหล็กและมาตรฐานในการพัฒนาโค้ดสำหรับโปรเจกต์ **Personal Wallet** (ต้องปฏิบัติตามทุกครั้งที่มีการแก้ไขหรือเพิ่มฟีเจอร์)

---

## 1. กฎเหล็กทางสถาปัตยกรรม (Core Architecture Rules)

1. **100% Offline-First & Zero External Dependencies:**
   - ห้ามใช้ CDN หรือ Library ภายนอกเด็ดขาด (เช่น ห้ามโหลด Chart.js, Tailwind CDN, FontAwesome จากอินเทอร์เน็ต)
   - กราฟและไอคอนต้องใช้ **Pure SVG**, **CSS**, หรือ **Unicode Emoji** เท่านั้น เพื่อให้ทำงานออฟไลน์บนมือถือได้ทันที
2. **Dual Local Persistence (LocalStorage + IndexedDB Mirror):**
   - การบันทึกข้อมูลทุกครั้งต้องเรียกผ่าน `safeStorageSet()` หรือฟังก์ชัน `save...()` ประจำโมดูล เพื่อให้ข้อมูลถูก Mirror ลง `IndexedDB` อัตโนมัติ ป้องกันข้อมูลหายเมื่อ Safari/Chrome ล้างแคช
3. **Backward Compatibility (ห้ามทำข้อมูลเก่าพัง):**
   - ห้ามเปลี่ยนชื่อ `STORAGE_KEYS` (`pw_v2_...`) และห้ามเปลี่ยนโครงสร้าง JSON หลักของ Backup (`payload.data`) เพื่อให้งานที่ Export ไว้ก่อนหน้ายัง Restore กลับมาได้ 100%
4. **Mobile-First & Dark Theme UX:**
   - ออกแบบสำหรับหน้าจอมือถือเป็นหลัก (`max-width: 760px` บนจอใหญ่), ปุ่มกดต้องมีขนาดใหญ่แตะง่าย (`min-height: 34px–48px`), ใช้โทนสี Dark Mode (`--bg: #070b14`)

---

## 2. สูตรคำนวณทางการเงินที่ห้ามคลาดเคลื่อน (Financial Logic)

1. **Safe-to-Spend (เงินเหลือใช้จริงเดือนนี้):**
   $$\text{Safe-to-Spend} = \text{เงินสดพร้อมใช้รวม} - \text{งวดผ่อนรอชำระเดือนนี้} - \text{บิลรอชำระเดือนนี้} - \text{เงินกันสำรองเพิ่มเติม}$$
2. **ความมั่งคั่งสุทธิ (Net Worth):**
   $$\text{Net Worth} = (\text{เงินสดพร้อมใช้รวม} + \text{เงินลงทุนทั้งหมด}) - \text{หนี้ผ่อนคงเหลือสุทธิทั้งหมด}$$
3. **การตัดยอดเมื่อกดจ่ายบิลประจำ (`payRecurringBill`):**
   - หากเป็นบิลประเภท `'รายจ่าย'` $\rightarrow$ หักเงินจากบัญชีหลัก (`acc-ktb-main`)
   - หากเป็นบิลประเภท `'ลงทุน'` (เช่น DCA S&P 500) $\rightarrow$ หักเงินสดจากบัญชีหลัก **และ** บวกเพิ่มเข้ามูลค่าพอร์ตกองทุนนั้นอัตโนมัติ
4. **การล้าง History แบบคงยอด (`clearAccountHistoryKeepBalance` / `clearInvestmentGroupHistoryKeepBalance`):**
   - ห้ามลบ `transactions` ออกจากระบบหลัก (เพราะจะกระทบประวัติรวมและกราฟรายรับ-รายจ่าย) แต่ให้เก็บ Fingerprint ลง `hiddenTxKeys` และปรับค่า `opening` หรือ `base` ให้ยอดคงเหลือปัจจุบันเท่าเดิม

---

## 3. กฎการอัปเดตเวอร์ชันและไฟล์ (Workflow Rules)

1. **อัปเดต Service Worker (`sw.js`) ทุกครั้ง:**
   - เมื่อแก้ไขไฟล์ `.html`, `.css`, หรือ `.js` ต้องเปลี่ยนเลขเวอร์ชันของ `CACHE_NAME` ใน `sw.js` (เช่น `personal-wallet-v2.4-local`) และอัปเดตเลขเวอร์ชันใน `index.html` กับ `config.js` ให้ตรงกันเสมอ
2. **Security & XSS Prevention:**
   - ข้อความที่ผู้ใช้กรอกเองทั้งหมด (ชื่อรายการ, โน้ต, ชื่อบัญชี, หมวดหมู่) ต้องผ่านฟังก์ชัน `escapeHTML()` เสมอก่อนนำไป `innerHTML`
3. **ส่งเฉพาะไฟล์ที่เกี่ยวข้อง:**
   - เมื่อพี่กันต้องการแก้ไขฟีเจอร์ใด ให้ดูจาก `index.md` แล้วอัปโหลดเฉพาะไฟล์ที่ต้องแก้ + ไฟล์ `sw.js` (สำหรับอัปเดต Cache) เพื่อความรวดเร็วและแม่นยำ