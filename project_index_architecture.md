# 🗂️ Personal Wallet v2.7-public — Project Index

สารบัญโครงสร้างไฟล์ หน้าที่การทำงาน ฟังก์ชันหลัก และฐานข้อมูลในเครื่อง สำหรับใช้อ้างอิงและเลือกอัปโหลดเฉพาะไฟล์ที่เกี่ยวข้องเมื่อต้องการแก้ไข

---

## 1. โครงสร้างไฟล์ทั้งหมด (File Directory)

| ชื่อไฟล์ | หน้าที่หลัก | แก้ไขเมื่อต้องการ... |
| :--- | :--- | :--- |
| **`index.html`** | โครงสร้างหน้าเว็บ 6 แท็บ และ Modal ทั้งหมด | เพิ่ม/ลบแท็บ, แก้ไขฟอร์มกรอกข้อมูล, เพิ่ม Modal ใหม่, เปลี่ยนข้อความ/ป้ายชื่อบนหน้าจอ |
| **`app.js`** | ลอจิกหลักทั้งหมดแบ่งเป็น 11 ส่วน (Storage, คำนวณยอด, เสียงพูด, กราฟ SVG, AI Summary) | แก้สูตรคำนวณ, เพิ่มฟีเจอร์ใหม่, แก้บั๊กการทำงาน, ปรับรูปแบบข้อความสรุป AI |
| **`style.css`** | ธีม Dark Mode, Layout มือถือ, สไตล์กราฟ SVG และ Animation | ปรับสี, ขนาดตัวอักษร, ระยะห่าง, การจัดวางบนมือถือ/แท็บเล็ต |
| **`config.js`** | ค่าตั้งต้นของพี่กัน (Seed Data) เมื่อเปิดใช้ครั้งแรกหรือกดรีเซ็ต | แก้ยอดตั้งต้นบัญชี, รายการผ่อนเริ่มต้น, รายการบิลประจำเริ่มต้น, เลขเวอร์ชันใน Config |
| **`sw.js`** | Service Worker จัดการ Cache สำหรับใช้งาน Offline 100% | อัปเดตชื่อ `CACHE_NAME` ทุกครั้งที่มีการแก้ไขโค้ดเพื่อให้เบราว์เซอร์โหลดไฟล์ใหม่ |
| **`manifest.json`** | ตั้งค่า PWA (Progressive Web App) สำหรับติดตั้งลงหน้าจอมือถือ | เปลี่ยนชื่อแอปบนหน้าจอโฮม, สี Theme, หรือไอคอนแอป |
| **`icon-192.png` / `icon-512.png`** | ไอคอนแอปขนาด 192x192 และ 512x512 px | เปลี่ยนรูปไอคอนแอป |

---

## 2. แผนผังการทำงานใน `app.js` (Sections 1–11)

เวลาต้องการแก้เฉพาะจุดใน `app.js` สามารถอ้างอิงตามหัวข้อนี้ได้เลยค่ะ:

1. **Section 1: Storage & IndexedDB Mirror Layer**
   - `STORAGE_KEYS`, `safeStorageGet/Set`, `safeJSON`, `mirrorToIndexedDB`, `restoreFromIndexedDBIfNeeded`
   - เก็บข้อมูลลง `localStorage` และสำรองอัตโนมัติลง `IndexedDB` (`PersonalWalletDB_v2`)
2. **Section 2: Default Categories & Voice Keywords**
   - `DEFAULT_CATEGORY_GROUPS`: หมวดหมู่เริ่มต้นและคำศัพท์จับคู่เสียงพูด (`expense`, `income`, `transfer`, `investment`)
3. **Section 3: Application State & Seed Initialization**
   - ตัวแปร Global State (`transactions`, `accounts`, `investState`, `installments`, `recurringBills`, `categoryGroups`, `fixedMonthlyReserve`)
   - `seedInitialDataIfFirstRun()`, `loadAllStateFromStorage()`
4. **Section 4: Installment & Recurring Bill Calculations**
   - `calcInstallmentMetrics(plan)`: คำนวณหนี้คงเหลือ, งวดที่เหลือ, ยอดงวดถัดไป (รองรับงวดสุดท้ายยอดไม่เท่ากัน)
   - `payNextInstallment(planId)`, `payRecurringBill(billId)`
5. **Section 5: Account & Portfolio Balance Calculations**
   - `accountBalance(acc)`: คำนวณยอดเงินคงเหลือ (รองรับ `hiddenTxKeys` กรณีล้าง History แต่คงยอดเงินไว้)
   - `totalLiquidCashBalance()`, `getInvestmentGroupBalance()`, `totalInvestmentPortfolio()`
6. **Section 6: Voice Recognition (Thai Date, Amount & Category Extraction)**
   - `parseSpokenDate()`, `extractSpokenAmount()`, `processSpokenCommand()`, `startVoice()`
7. **Section 7 / 7B / 7C: Calculator, History Manager & AI Clipboard Summary**
   - **7:** `addItem()`, `deleteTransaction()`, `addInvestment()`
   - **7B:** `openAllHistoryModal()`, `renderAllHistoryModal()`, `openTransactionEditor()`, `saveTransactionEdit()`
   - **7C:** `buildDynamicFinancialSummaryText()`, `copyFinancialSummaryForAI()`
8. **Section 8 / 8B: Rendering & Offline SVG Analytics Dashboard**
   - **8:** `renderDueAlerts()`, `renderRecentHistory()`, `renderSummary()`, `renderInvestments()`, `renderAssets()`, `renderBottomBar()`, `renderCalendar()`
   - **8B:** `renderAnalyticsDashboard()` — วาดกราฟ Pure SVG 3 ตัว (Donut โครงสร้างภาระ, Bar รายรับ-รายจ่าย, Line แนวโน้มพอร์ต vs หนี้)
9. **Section 9: Editors & Quick 3-Buttons Drawer**
   - จัดการบัญชี, กองทุน, สัญญาผ่อน, บิลประจำ, โอนเงิน และปุ่มลัด 3 ปุ่ม (`แก้ไขตัวเลข`, `เคลียร์เป็นศูนย์`, `เคลียร์ History`)
10. **Section 10: Backup (JSON / CSV), Restore & Settings**
    - `downloadBackupJSON()`, `downloadTransactionsCSV()`, `handleRestoreFile()`, จัดการ Keyword เสียงพูด
11. **Section 11: Navigation & Boot Sequence**
    - `switchTab(tab)`, `refreshEverything()`, `bootApp()`

---

### ฟีเจอร์ปุ่มลัด (v2.7-public)
- `index.html`: จุดแสดง `quickShortcutBar` และส่วนตั้งค่า `quickShortcutSettings`
- `app.js`: `loadQuickShortcuts`, `saveQuickShortcuts`, `renderQuickShortcutBar`, `renderQuickShortcutSettings`, `applyQuickShortcut`
- `style.css`: ปุ่มลัด 3 ปุ่มต่อแถว แยกสีตามรายจ่าย/รายรับ/โอนเงิน
- Storage key ใหม่: `pw_v2_quick_shortcuts` (LocalStorage + IndexedDB Mirror)
- Backup/Restore: เก็บการตั้งค่าปุ่มลัดไว้ใน `payload.data.quickShortcuts`

### UI Preferences (v2.7-public)
- `pw_v2_ui_preferences`: `{ showQuickShortcuts, recentCount, collapsed }` เก็บค่าการแสดงปุ่มลัด จำนวนรายการล่าสุด และสถานะย่อ/ขยายของแต่ละหัวข้อ

## 3. โครงสร้างฐานข้อมูลในเครื่อง (Data Schema)

- **`pw_v2_transactions`**: `Array<{ id, date, time, type, category, accountId?, fromAccountId?, toAccountId?, amount, note }>`
  - `type` มี 4 ค่า: `'รายจ่าย'`, `'รายรับ'`, `'โอน'`, `'ลงทุน'`
- **`pw_v2_accounts`**: `Array<{ id, name, type, opening, hiddenTxKeys: string[] }>`
- **`pw_v2_invest_state`**: `Record<assetName, { base: number, hiddenKeys: string[] }>`
- **`pw_v2_installments`**: `Array<{ id, name, totalInstallments, paidCount, regularAmount, lastAmount, dueDay, nextDueDate, note }>`
- **`pw_v2_recurring_bills`**: `Array<{ id, name, amount, dueDay, nextDueDate, txType, category, note, lastPaidDate? }>`
- **`pw_v2_categories`**: `Record<'expense'|'income'|'transfer'|'investment', Array<{ name, keywords: string[] }>>`
- **`pw_v2_fixed_reserve`**: `string` (ตัวเลขเงินกันสำรองฉุกเฉินเพิ่มเติมต่อเดือน)
- **`pw_v2_quick_shortcuts`**: `Record<expense|income|transfer, Array<{ id, label, fromAccountId, toAccountId, category, amount, note }>>`